-- Public endpoints (no login: lead form, receipt links) and the platform-admin helpers.

-- ───────────────────────────── Public: lead form ─────────────────────────────
create or replace function public.active_gym_id(p_slug text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.gyms where slug = lower(p_slug) and status = 'active';
$$;

/** The gym's lead form config, or null when the gym is unknown or suspended (the page then shows "not available"). */
create or replace function public.get_lead_form(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select f.config from public.lead_forms f where f.gym_id = public.active_gym_id(p_slug);
$$;

create or replace function public.record_lead_view(p_slug text, p_channel text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid := public.active_gym_id(p_slug);
begin
  if v_gym is null then return; end if;
  insert into public.lead_form_views (gym_id, day, channel, count)
  values (v_gym, public.gym_today(v_gym), case when p_channel in ('instagram', 'whatsapp', 'google', 'poster') then p_channel else 'direct' end, 1)
  on conflict (gym_id, day, channel) do update set count = public.lead_form_views.count + 1;
end;
$$;

/** First name of the member behind a referral code (shown on the lead form). Nothing else leaks. */
create or replace function public.resolve_referral_code(p_slug text, p_code text)
returns text language sql stable security definer set search_path = public as $$
  select first_name from public.members where gym_id = public.active_gym_id(p_slug) and referral_code = upper(trim(p_code)) limit 1;
$$;

/**
 * Public lead submission. Rate-limited by IP and by phone, then turned into an inquiry with the
 * same rules as ingestSubmission() in src/services/lead-form-service.ts: channel/ref → source,
 * duplicate check on the last 10 phone digits, and the referrer attached from ?ref= or the
 * "Referred by" answer.
 */
create or replace function public.submit_lead(p_slug text, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_gym uuid := public.active_gym_id(p_slug);
  v_today date;
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text := coalesce(split_part(v_headers ->> 'x-forwarded-for', ',', 1), v_headers ->> 'x-real-ip', '');
  v_name text := trim(coalesce(p ->> 'name', ''));
  v_phone text := trim(coalesce(p ->> 'phone', ''));
  v_digits text := public.phone_digits(p ->> 'phone');
  v_channel text := case when p ->> 'channel' in ('instagram', 'whatsapp', 'google', 'poster') then p ->> 'channel' end;
  v_ref text := nullif(upper(trim(coalesce(p ->> 'refCode', ''))), '');
  v_values jsonb := coalesce(p -> 'values', '{}'::jsonb);
  v_source text;
  v_dup jsonb;
  v_referrer uuid;
  v_typed text;
  v_id uuid;
begin
  if v_gym is null then raise exception 'This form isn’t available'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'Enter your name'; end if;
  if char_length(v_digits) < 10 then raise exception 'Enter a valid phone number'; end if;
  if (select count(*) from public.lead_submissions_log where ip = v_ip and v_ip <> '' and at > now() - interval '1 hour') >= 20
     or (select count(*) from public.lead_submissions_log where gym_id = v_gym and phone_digits = v_digits and at > now() - interval '1 hour') >= 3 then
    raise exception 'Too many submissions. Please try again later.' using errcode = '53400';
  end if;
  insert into public.lead_submissions_log (gym_id, ip, phone_digits) values (v_gym, v_ip, v_digits);

  -- Keep only known answer fields, trimmed and bounded.
  select coalesce(jsonb_object_agg(key, left(trim(value), 500)), '{}'::jsonb) into v_values
  from jsonb_each_text(v_values)
  where key in ('email', 'age', 'gender', 'interest', 'preferredTime', 'heardFrom', 'message', 'referredBy') and trim(value) <> '';

  v_today := public.gym_today(v_gym);
  v_source := case when v_ref is not null then 'Referral' when v_channel = 'instagram' then 'Instagram' when v_channel = 'google' then 'Google'
                   when v_channel = 'whatsapp' then 'WhatsApp' else 'Walk-in' end;

  select jsonb_build_object('kind', 'member', 'id', id, 'name', first_name || ' ' || last_name) into v_dup
    from public.members where gym_id = v_gym and public.phone_digits(phone) = v_digits limit 1;
  if v_dup is null then
    select jsonb_build_object('kind', 'inquiry', 'id', id, 'name', name) into v_dup
      from public.inquiries where gym_id = v_gym and status in ('new', 'follow_up') and public.phone_digits(phone) = v_digits
      order by created_at limit 1;
  end if;

  insert into public.inquiries (gym_id, name, phone, source, interest, created_on, follow_up_on, status, via, channel, unread, "values", ref_code, duplicate_of)
  values (v_gym, v_name, v_phone, v_source, coalesce(nullif(v_values ->> 'interest', ''), 'General fitness'), v_today, v_today + 1, 'new', 'form',
          v_channel, true, v_values, v_ref, v_dup)
  returning id into v_id;

  if v_ref is not null then
    select id into v_referrer from public.members where gym_id = v_gym and referral_code = v_ref limit 1;
  end if;
  v_typed := nullif(trim(coalesce(v_values ->> 'referredBy', '')), '');
  if v_referrer is null and v_typed is not null then
    select id into v_referrer from public.members
      where gym_id = v_gym and ((char_length(public.phone_digits(v_typed)) >= 10 and public.phone_digits(phone) = public.phone_digits(v_typed))
                                or lower(first_name || ' ' || last_name) = lower(v_typed))
      limit 1;
  end if;
  if v_referrer is not null then
    insert into public.referrals (gym_id, referrer_id, referred_name, referred_phone, inquiry_id, created_on, via)
    values (v_gym, v_referrer, v_name, v_phone, v_id, v_today, 'form');
  end if;
  return v_id;
end;
$$;

-- ───────────────────────────── Public: receipts ─────────────────────────────
/** A receipt by its unguessable public token, shaped like the app's Receipt, with the gym's details. */
create or replace function public.get_public_receipt(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.public_token, 'number', r.number, 'issuedOn', to_char(r.issued_on, 'YYYY-MM-DD'), 'issuedAt', r.issued_at,
    'kind', r.kind, 'purpose', r.purpose, 'saleId', null, 'onAccount', r.on_account, 'memberId', null,
    'customerName', r.customer_name, 'customerPhone', '', 'lines', r.lines, 'total', r.total, 'paid', r.paid,
    'method', r.method, 'balanceAfter', r.balance_after, 'note', r.note, 'receivedBy', r.received_by, 'paymentId', null,
    'voided', r.voided, 'imported', r.imported, 'taxLines', r.tax_lines, 'offerId', null, 'publicToken', r.public_token, 'canVoid', false,
    'gym', jsonb_build_object('slug', g.slug, 'name', g.name, 'address', coalesce(g.contact ->> 'address', ''), 'phone', coalesce(g.contact ->> 'phone', ''), 'monogram', g.monogram)
  )
  from public.receipts r join public.gyms g on g.id = r.gym_id
  where r.public_token = p_token and g.status = 'active';
$$;

grant execute on function public.get_lead_form(text), public.record_lead_view(text, text), public.resolve_referral_code(text, text),
  public.submit_lead(text, jsonb), public.get_public_receipt(uuid) to anon, authenticated;
-- Used by RLS policies and the helpers above; harmless to expose (they only answer for auth.uid()).
grant execute on function public.is_gym_staff(uuid), public.staff_role(uuid), public.is_platform_admin() to anon;

-- ───────────────────────────── Platform admin ─────────────────────────────
create or replace function public.assert_platform_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' or public.is_platform_admin() then return; end if;
  raise exception 'Platform admins only' using errcode = '42501';
end;
$$;

create or replace function public.slug_available(p_slug text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return lower(p_slug) not in ('admin', 'www', 'api', 'app', 'platform')
     and not exists (select 1 from public.gyms where slug = lower(p_slug));
end;
$$;

/** Every gym with the numbers the platform list shows. */
create or replace function public.platform_gym_list()
returns table (
  id uuid, slug text, name text, short_name text, monogram text, primary_color text, plan text, status text,
  subscription_started_on date, subscription_ends_on date, created_at timestamptz,
  member_count bigint, active_members bigint, owner_name text, owner_email text, staff_count bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  return query
  select g.id, g.slug, g.name, g.short_name, g.monogram, g.primary_color, g.plan, g.status,
         g.subscription_started_on, g.subscription_ends_on, g.created_at,
         (select count(*) from public.members m where m.gym_id = g.id),
         (select count(*) from public.members m where m.gym_id = g.id and m.end_on >= public.gym_today(g.id)),
         o.full_name, o.email,
         (select count(*) from public.gym_staff s where s.gym_id = g.id)
  from public.gyms g
  left join lateral (
    select p.full_name, p.email from public.gym_staff s join public.profiles p on p.user_id = s.user_id
    where s.gym_id = g.id and s.role = 'owner' order by s.created_at limit 1
  ) o on true
  order by g.created_at desc;
end;
$$;

/** Staff of one gym, for the platform's gym detail page. */
create or replace function public.platform_gym_staff(p_gym_id uuid)
returns table (user_id uuid, role text, full_name text, email text, invited_at timestamptz, last_sign_in_at timestamptz, confirmed boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.assert_platform_admin();
  return query
  select s.user_id, s.role, p.full_name, p.email, s.created_at, u.last_sign_in_at, u.email_confirmed_at is not null
  from public.gym_staff s join public.profiles p on p.user_id = s.user_id join auth.users u on u.id = s.user_id
  where s.gym_id = p_gym_id order by s.role, s.created_at;
end;
$$;

/**
 * Internal (service role): the database half of creating a gym, in one transaction: the gym, its
 * membership plans, the default lead form and the receipt counter. The Edge Function then invites the owner.
 */
create or replace function public.platform_create_gym(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_plan jsonb; v_i int := 0;
begin
  if not public.slug_available(p ->> 'slug') then raise exception 'The web address % is taken', p ->> 'slug'; end if;
  insert into public.gyms (slug, name, short_name, monogram, logo_url, primary_color, accent_color, mode, display_font, radius, tagline, contact,
                           locale, timezone, currency, plan, feature_overrides, receipt_prefix, gst_enabled, subscription_started_on, subscription_ends_on)
  values (lower(p ->> 'slug'), p ->> 'name', p ->> 'shortName', upper(p ->> 'monogram'), nullif(p ->> 'logoUrl', ''), p ->> 'primaryColor',
          coalesce(p ->> 'accentColor', '#868E96'), p ->> 'mode', p ->> 'displayFont', (p ->> 'radius')::int, coalesce(p ->> 'tagline', ''),
          p -> 'contact', coalesce(p ->> 'locale', 'en-IN'), coalesce(p ->> 'timezone', 'Asia/Kolkata'), 'INR', p ->> 'plan',
          coalesce(p -> 'featureOverrides', '{}'::jsonb), upper(p ->> 'receiptPrefix'), coalesce((p ->> 'gstEnabled')::boolean, false),
          (p ->> 'subscriptionStartedOn')::date, (p ->> 'subscriptionEndsOn')::date)
  returning id into v_id;
  for v_plan in select value from jsonb_array_elements(p -> 'plans') loop
    v_i := v_i + 1;
    insert into public.membership_plans (gym_id, code, name, months, price, sort)
    values (v_id, coalesce(nullif(v_plan ->> 'code', ''), 'plan' || v_i), v_plan ->> 'name', (v_plan ->> 'months')::int, (v_plan ->> 'price')::int, v_i);
  end loop;
  if v_i = 0 then raise exception 'Add at least one membership plan'; end if;
  insert into public.lead_forms (gym_id, config) values (v_id, p -> 'leadForm');
  insert into public.receipt_counters (gym_id, financial_year, last_number)
  values (v_id, public.financial_year(coalesce((p ->> 'subscriptionStartedOn')::date, current_date)), 0) on conflict do nothing;
  return v_id;
end;
$$;

/** Platform edit of a gym and its plans (plans in use are kept and only renamed/repriced; removed ones are deactivated). */
create or replace function public.platform_update_gym(p_gym_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_plan jsonb; v_i int := 0; v_keep uuid[] := '{}'; v_pid uuid;
begin
  perform public.assert_platform_admin();
  update public.gyms set
    name = p ->> 'name', short_name = p ->> 'shortName', monogram = upper(p ->> 'monogram'), logo_url = nullif(p ->> 'logoUrl', ''),
    primary_color = p ->> 'primaryColor', accent_color = coalesce(p ->> 'accentColor', accent_color), mode = p ->> 'mode',
    display_font = p ->> 'displayFont', radius = (p ->> 'radius')::int, tagline = coalesce(p ->> 'tagline', ''), contact = p -> 'contact',
    locale = coalesce(p ->> 'locale', locale), timezone = coalesce(p ->> 'timezone', timezone), plan = p ->> 'plan',
    feature_overrides = coalesce(p -> 'featureOverrides', '{}'::jsonb), receipt_prefix = upper(p ->> 'receiptPrefix'),
    gst_enabled = coalesce((p ->> 'gstEnabled')::boolean, false),
    subscription_started_on = (p ->> 'subscriptionStartedOn')::date, subscription_ends_on = (p ->> 'subscriptionEndsOn')::date
  where id = p_gym_id;
  if not found then raise exception 'Gym not found'; end if;
  if p ? 'plans' then
    for v_plan in select value from jsonb_array_elements(p -> 'plans') loop
      v_i := v_i + 1;
      v_pid := nullif(v_plan ->> 'id', '')::uuid;
      if v_pid is not null then
        update public.membership_plans set name = v_plan ->> 'name', months = (v_plan ->> 'months')::int, price = (v_plan ->> 'price')::int,
          sort = v_i, active = true where id = v_pid and gym_id = p_gym_id;
      else
        insert into public.membership_plans (gym_id, code, name, months, price, sort)
        values (p_gym_id, 'plan-' || substr(md5(random()::text), 1, 6), v_plan ->> 'name', (v_plan ->> 'months')::int, (v_plan ->> 'price')::int, v_i)
        returning id into v_pid;
      end if;
      v_keep := v_keep || v_pid;
    end loop;
    if v_i = 0 then raise exception 'Add at least one membership plan'; end if;
    update public.membership_plans set active = false where gym_id = p_gym_id and not (id = any (v_keep));
  end if;
end;
$$;

create or replace function public.platform_set_gym_status(p_gym_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_platform_admin();
  update public.gyms set status = p_status where id = p_gym_id;
  if not found then raise exception 'Gym not found'; end if;
end;
$$;

create or replace function public.platform_extend_subscription(p_gym_id uuid, p_months int default 12)
returns date language plpgsql security definer set search_path = public as $$
declare v_end date;
begin
  perform public.assert_platform_admin();
  update public.gyms set subscription_ends_on = (greatest(coalesce(subscription_ends_on, current_date), current_date) + make_interval(months => p_months))::date
  where id = p_gym_id returning subscription_ends_on into v_end;
  if v_end is null then raise exception 'Gym not found'; end if;
  return v_end;
end;
$$;

revoke execute on function public.platform_create_gym(jsonb) from public, anon, authenticated;
grant execute on function public.platform_create_gym(jsonb) to service_role;
revoke execute on function public.active_gym_id(text) from public, anon, authenticated;

-- Final say on who can call what: nothing for anon except the public endpoints above.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.get_lead_form(text), public.record_lead_view(text, text), public.resolve_referral_code(text, text),
  public.submit_lead(text, jsonb), public.get_public_receipt(uuid), public.is_gym_staff(uuid), public.staff_role(uuid),
  public.is_platform_admin() to anon;
-- New functions created later should not be callable by anon unless granted on purpose.
alter default privileges in schema public revoke execute on functions from public, anon;
