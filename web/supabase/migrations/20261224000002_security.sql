-- Row-level security: staff see only their own gym; platform admins can read everything.
-- Money and attendance tables are read-only to clients: they change only through the
-- functions in the next migrations, which run each write as one transaction.

-- ───────────────────────────── Helpers ─────────────────────────────
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

/** Staff of an active gym. A suspended gym's staff lose access to its data. */
create or replace function public.is_gym_staff(p_gym_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.gym_staff s join public.gyms g on g.id = s.gym_id
    where s.gym_id = p_gym_id and s.user_id = auth.uid() and g.status = 'active'
  );
$$;

create or replace function public.staff_role(p_gym_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select s.role from public.gym_staff s join public.gyms g on g.id = s.gym_id
  where s.gym_id = p_gym_id and s.user_id = auth.uid() and g.status = 'active';
$$;

/** Raises unless the caller is staff of the gym (optionally an owner). Used by every write RPC. */
create or replace function public.assert_staff(p_gym_id uuid, p_owner_only boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' then return; end if;
  if not public.is_gym_staff(p_gym_id) then
    raise exception 'You don''t have access to this gym' using errcode = '42501';
  end if;
  if p_owner_only and public.staff_role(p_gym_id) <> 'owner' then
    raise exception 'Only the gym owner can do this' using errcode = '42501';
  end if;
end;
$$;

-- ───────────────────────────── RLS ─────────────────────────────
alter table public.gyms enable row level security;
alter table public.profiles enable row level security;
alter table public.gym_staff enable row level security;
alter table public.platform_admins enable row level security;

create policy gyms_read on public.gyms for select to authenticated
  using (public.is_gym_staff(id) or public.is_platform_admin());
create policy gyms_admin_write on public.gyms for update to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy profiles_self on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin()
    or exists (select 1 from public.gym_staff a join public.gym_staff b on a.gym_id = b.gym_id
               where a.user_id = auth.uid() and b.user_id = profiles.user_id));
create policy profiles_self_update on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy gym_staff_read on public.gym_staff for select to authenticated
  using (user_id = auth.uid() or public.is_gym_staff(gym_id) or public.is_platform_admin());

create policy platform_admins_read on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

-- Tenant tables. `read`: staff + platform admins. Writes listed per table below.
do $$
declare t text;
begin
  foreach t in array array[
    'membership_plans', 'members', 'member_balances', 'payments', 'receipts', 'receipt_counters',
    'payment_snapshots', 'check_ins', 'inquiries', 'lead_forms', 'lead_form_views', 'lead_submissions_log',
    'referrals', 'member_credits', 'offers', 'offer_sends', 'events', 'event_bookings', 'reminders_log',
    'products', 'sales', 'stock_moves'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    if t <> 'lead_submissions_log' then
      execute format(
        'create policy %I on public.%I for select to authenticated using (public.is_gym_staff(gym_id) or public.is_platform_admin())',
        t || '_read', t);
    end if;
  end loop;
end $$;

-- Simple records staff edit directly (no money, no counters).
create policy inquiries_insert on public.inquiries for insert to authenticated with check (public.is_gym_staff(gym_id));
create policy inquiries_update on public.inquiries for update to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy lead_forms_insert on public.lead_forms for insert to authenticated with check (public.is_gym_staff(gym_id));
create policy lead_forms_update on public.lead_forms for update to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy products_insert on public.products for insert to authenticated with check (public.is_gym_staff(gym_id));
create policy products_update on public.products for update to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy products_delete on public.products for delete to authenticated using (public.staff_role(gym_id) = 'owner');
create policy offers_delete on public.offers for delete to authenticated using (public.staff_role(gym_id) = 'owner');
create policy events_update on public.events for update to authenticated
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
-- Platform admins manage a gym's plans from the platform area.
create policy membership_plans_admin on public.membership_plans for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- ───────────────────────────── Public config ─────────────────────────────
/**
 * Branding and features for the login page, lead form and receipt pages. Readable by anyone;
 * runs as the view owner so it bypasses RLS, and carries nothing secret.
 */
create view public.gym_public_config as
  select id, slug, name, short_name, monogram, logo_url, primary_color, accent_color, mode, display_font,
         radius, tagline, contact, locale, timezone, currency, plan, feature_overrides, status
  from public.gyms;
grant select on public.gym_public_config to anon, authenticated;

-- ───────────────────────────── New users ─────────────────────────────
/** Every auth user gets a profile row (name from the invite's metadata). */
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''))
  on conflict (user_id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
