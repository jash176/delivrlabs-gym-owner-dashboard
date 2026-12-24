-- Write paths. Each function is one transaction: either every row it touches changes, or none do.
-- Staff-facing functions check access with assert_staff(); `internal` ones are callable only
-- with the service role (from Edge Functions that recompute amounts first).

-- ───────────────────────────── Small helpers ─────────────────────────────
create or replace function public.gym_today(p_gym_id uuid)
returns date language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from public.gyms where id = p_gym_id), 'Asia/Kolkata'))::date;
$$;

create or replace function public.gym_now_hhmi(p_gym_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select to_char(now() at time zone coalesce((select timezone from public.gyms where id = p_gym_id), 'Asia/Kolkata'), 'HH24:MI');
$$;

create or replace function public.phone_digits(p text)
returns text language sql immutable as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10); $$;

/** Same rule as `financialYear()` in src/lib/payment-quote.ts: Apr–Mar, "26-27". */
create or replace function public.financial_year(p_on date)
returns text language sql immutable as $$
  select lpad((s % 100)::text, 2, '0') || '-' || lpad(((s + 1) % 100)::text, 2, '0')
  from (select case when extract(month from p_on) >= 4 then extract(year from p_on)::int else extract(year from p_on)::int - 1 end as s) x;
$$;

/** Same rule as memberStatus() in src/shared/services/derive.ts. */
create or replace function public.member_status(p_end_on date, p_today date)
returns text language sql immutable as $$
  select case
    when p_end_on < p_today then case when p_end_on >= p_today - 30 then 'overdue' else 'lapsed' end
    when p_end_on <= p_today + 7 then 'expiring'
    else 'active' end;
$$;

create or replace function public.assert_can_read(p_gym_id uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' or public.is_gym_staff(p_gym_id) or public.is_platform_admin() then return; end if;
  raise exception 'You don''t have access to this gym' using errcode = '42501';
end;
$$;

create or replace function public.set_carried(p_gym_id uuid, p_member_id uuid, p_amount int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount > 0 then
    insert into public.member_balances (member_id, gym_id, carried) values (p_member_id, p_gym_id, p_amount)
    on conflict (member_id) do update set carried = excluded.carried;
  else
    delete from public.member_balances where member_id = p_member_id;
  end if;
end;
$$;

create or replace function public.staff_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select full_name from public.profiles where user_id = auth.uid()), ''), 'Front desk');
$$;

-- ───────────────────────────── Receipt numbers ─────────────────────────────
/**
 * Next receipt number for the gym's financial year, e.g. IP/26-27/0403. The upsert takes a row
 * lock on the counter, so concurrent payments queue up and never get the same number.
 */
create or replace function public.next_receipt_number(p_gym_id uuid, p_issued_on date)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_fy text := public.financial_year(p_issued_on);
  v_n int;
  v_prefix text;
begin
  select receipt_prefix into v_prefix from public.gyms where id = p_gym_id;
  insert into public.receipt_counters (gym_id, financial_year, last_number) values (p_gym_id, v_fy, 1)
  on conflict (gym_id, financial_year) do update set last_number = public.receipt_counters.last_number + 1
  returning last_number into v_n;
  return v_prefix || '/' || v_fy || '/' || lpad(v_n::text, 4, '0');
end;
$$;

-- ───────────────────────────── Attendance ─────────────────────────────
/** Records a front-desk check-in unless the member checked in within the last 2 hours (CHECKIN_COOLDOWN_HOURS). */
create or replace function public.check_in(p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_gym uuid;
  v_tz text;
  v_last timestamptz;
begin
  -- Locking the member row serialises two taps on the same member.
  select gym_id into v_gym from public.members where id = p_member_id for update;
  if v_gym is null then raise exception 'Member not found'; end if;
  perform public.assert_staff(v_gym);
  select timezone into v_tz from public.gyms where id = v_gym;
  select max(checked_in_at) into v_last from public.check_ins
    where member_id = p_member_id and checked_in_at > now() - interval '2 hours';
  if v_last is not null then
    return jsonb_build_object('ok', false, 'reason', 'recent', 'hour', extract(hour from v_last at time zone v_tz)::int);
  end if;
  insert into public.check_ins (gym_id, member_id, source) values (v_gym, p_member_id, 'desk');
  return jsonb_build_object('ok', true, 'hour', extract(hour from now() at time zone v_tz)::int);
end;
$$;

/**
 * Check-ins since a date as compact [member_id, date, hour, source] tuples in the gym's timezone.
 * The dashboard only ever looks back 13 weeks, so the client asks for that window, not all history.
 */
create or replace function public.attendance_window(p_gym_id uuid, p_since date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_tz text; v_out jsonb;
begin
  perform public.assert_can_read(p_gym_id);
  select timezone into v_tz from public.gyms where id = p_gym_id;
  select coalesce(jsonb_agg(jsonb_build_array(member_id, to_char(l, 'YYYY-MM-DD'), extract(hour from l)::int, source) order by checked_in_at), '[]'::jsonb)
    into v_out
  from (
    select member_id, checked_in_at, source, checked_in_at at time zone v_tz as l
    from public.check_ins
    where gym_id = p_gym_id and checked_in_at >= (p_since::timestamp at time zone v_tz)
  ) x;
  return v_out;
end;
$$;

-- ───────────────────────────── Inquiries & referrals ─────────────────────────────
create or replace function public.create_inquiry(p_gym_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_today date := public.gym_today(p_gym_id);
begin
  perform public.assert_staff(p_gym_id);
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Add a name'; end if;
  insert into public.inquiries (gym_id, name, phone, source, interest, created_on, follow_up_on, status, via)
  values (p_gym_id, trim(p ->> 'name'), trim(coalesce(p ->> 'phone', '')), p ->> 'source', coalesce(p ->> 'interest', 'General fitness'),
          v_today, coalesce((p ->> 'followUpOn')::date, v_today), 'new', 'manual')
  returning id into v_id;
  if nullif(p ->> 'referrerId', '') is not null then
    insert into public.referrals (gym_id, referrer_id, referred_name, referred_phone, inquiry_id, created_on, via)
    select p_gym_id, m.id, trim(p ->> 'name'), trim(coalesce(p ->> 'phone', '')), v_id, v_today, 'inquiry'
    from public.members m where m.id = (p ->> 'referrerId')::uuid and m.gym_id = p_gym_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.set_inquiry_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid;
begin
  select gym_id into v_gym from public.inquiries where id = p_id;
  if v_gym is null then raise exception 'Inquiry not found'; end if;
  perform public.assert_staff(v_gym);
  update public.inquiries set status = p_status where id = p_id;
  -- A lead that's lost closes its open referral; reopening it reopens the referral.
  if p_status = 'lost' then
    update public.referrals set status = 'declined' where inquiry_id = p_id and status = 'lead';
  elsif p_status in ('new', 'follow_up') then
    update public.referrals set status = 'lead' where inquiry_id = p_id and status = 'declined' and reward is null;
  end if;
end;
$$;

create or replace function public.mark_inquiry_read(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid;
begin
  select gym_id into v_gym from public.inquiries where id = p_id;
  if v_gym is null then raise exception 'Inquiry not found'; end if;
  perform public.assert_staff(v_gym);
  update public.inquiries set unread = false where id = p_id;
end;
$$;

/** When a member is added: link (or create) their referral and convert the inquiry they came from. */
create or replace function public.referral_on_join(p_gym_id uuid, p_member_id uuid, p_referrer_id uuid, p_from_inquiry uuid, p_phone text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ref uuid;
begin
  if p_from_inquiry is not null then
    select id into v_ref from public.referrals where gym_id = p_gym_id and inquiry_id = p_from_inquiry and member_id is null order by seq limit 1;
  end if;
  if v_ref is null then
    select id into v_ref from public.referrals
      where gym_id = p_gym_id and member_id is null and status = 'lead' and public.phone_digits(referred_phone) = public.phone_digits(p_phone)
      order by seq limit 1;
  end if;
  if v_ref is null and p_referrer_id is not null then
    insert into public.referrals (gym_id, referrer_id, referred_name, referred_phone, inquiry_id, created_on, via)
    values (p_gym_id, p_referrer_id, p_name, p_phone, p_from_inquiry, public.gym_today(p_gym_id), 'member')
    returning id into v_ref;
  end if;
  if v_ref is not null then
    update public.referrals set member_id = p_member_id, status = 'joined' where id = v_ref;
  end if;
  if p_from_inquiry is not null then
    update public.inquiries set status = 'converted' where id = p_from_inquiry and gym_id = p_gym_id;
  end if;
end;
$$;

/**
 * Grant (or decline) a referral reward. Days go straight onto the referrer's running term;
 * otherwise (or for ₹ / %) they wait as a credit for the next renewal. Mirrors rewardReferral().
 */
create or replace function public.reward_referral(p_referral_id uuid, p_choice jsonb, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.referrals;
  m public.members;
  v_today date;
  v_type text := p_choice ->> 'type';
  v_value int;
  v_applied boolean := false;
begin
  select * into r from public.referrals where id = p_referral_id for update;
  if r.id is null then raise exception 'Referral not found'; end if;
  perform public.assert_staff(r.gym_id);
  if r.status in ('rewarded', 'declined') then raise exception 'This referral is already closed'; end if;
  select * into m from public.members where id = r.referrer_id for update;
  if m.id is null then raise exception 'Referrer not found'; end if;
  v_today := public.gym_today(r.gym_id);

  if v_type = 'none' then
    update public.referrals set status = 'declined' where id = r.id;
  elsif v_type in ('days', 'amount', 'percent') then
    v_value := (p_choice ->> case v_type when 'days' then 'days' when 'amount' then 'amount' else 'percent' end)::int;
    if v_value is null or v_value <= 0 then raise exception 'Enter the reward'; end if;
    if v_type = 'days' and public.member_status(m.end_on, v_today) <> 'lapsed' and m.end_on >= v_today then
      update public.members set end_on = end_on + v_value where id = m.id;
      -- Keep a later "void & redo" from wiping these days.
      update public.payment_snapshots
        set before = jsonb_set(before, '{endOn}', to_jsonb(to_char((before ->> 'endOn')::date + v_value, 'YYYY-MM-DD')))
        where member_id = m.id;
      v_applied := true;
    end if;
    if not v_applied then
      insert into public.member_credits (gym_id, member_id, kind, value, label, referral_id)
      values (r.gym_id, m.id, v_type, v_value, 'Referral reward (' || r.referred_name || ')', r.id);
    end if;
    update public.referrals set status = 'rewarded' where id = r.id;
  else
    raise exception 'Unknown reward';
  end if;

  update public.referrals
    set reward = p_choice || jsonb_build_object('on', to_char(v_today, 'YYYY-MM-DD'), 'note', coalesce(trim(p_note), ''), 'appliedNow', v_applied)
    where id = r.id;
  update public.gyms set last_reward = p_choice where id = r.gym_id;
end;
$$;

-- ───────────────────────────── Offers ─────────────────────────────
create or replace function public.save_offer(p_gym_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_code text := upper(trim(coalesce(p ->> 'code', '')));
  v_plans uuid[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'plans', '[]'::jsonb))::uuid), '{}');
begin
  perform public.assert_staff(p_gym_id);
  if v_code = '' then raise exception 'Add a code'; end if;
  if exists (select 1 from public.offers where gym_id = p_gym_id and code = v_code and id is distinct from v_id) then
    raise exception 'Code % is already used by another offer', v_code;
  end if;
  if (p ->> 'validTo')::date < (p ->> 'validFrom')::date then raise exception 'The end date is before the start date'; end if;
  if v_id is not null then
    update public.offers set
      title = p ->> 'title', type = p ->> 'type', value = (p ->> 'value')::int, plans = v_plans,
      for_new = (p ->> 'forNew')::boolean, for_renewals = (p ->> 'forRenewals')::boolean,
      valid_from = (p ->> 'validFrom')::date, valid_to = (p ->> 'validTo')::date, code = v_code,
      max_redemptions = nullif(p ->> 'maxRedemptions', '')::int, message = coalesce(p ->> 'message', '')
    where id = v_id and gym_id = p_gym_id;
    if not found then raise exception 'Offer not found'; end if;
    return v_id;
  end if;
  insert into public.offers (gym_id, title, type, value, plans, for_new, for_renewals, valid_from, valid_to, code, max_redemptions, message, created_on)
  values (p_gym_id, p ->> 'title', p ->> 'type', (p ->> 'value')::int, v_plans, (p ->> 'forNew')::boolean, (p ->> 'forRenewals')::boolean,
          (p ->> 'validFrom')::date, (p ->> 'validTo')::date, v_code, nullif(p ->> 'maxRedemptions', '')::int, coalesce(p ->> 'message', ''),
          public.gym_today(p_gym_id))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.mark_offer_sent(p_offer_id uuid, p_kind text, p_target_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid;
begin
  select gym_id into v_gym from public.offers where id = p_offer_id;
  if v_gym is null then raise exception 'Offer not found'; end if;
  perform public.assert_staff(v_gym);
  insert into public.offer_sends (gym_id, offer_id, target_kind, target_id, sent_on)
  values (v_gym, p_offer_id, p_kind, p_target_id, public.gym_today(v_gym));
end;
$$;

-- ───────────────────────────── Store ─────────────────────────────
create or replace function public.stock_of(p_product_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(qty), 0)::int from public.stock_moves where product_id = p_product_id;
$$;

create or replace function public.save_product(p_gym_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_opening int := coalesce((p ->> 'openingStock')::int, 0);
begin
  perform public.assert_staff(p_gym_id);
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Add a name'; end if;
  if coalesce((p ->> 'price')::int, 0) <= 0 then raise exception 'Enter a selling price'; end if;
  if v_id is not null then
    update public.products set
      name = trim(p ->> 'name'), category = p ->> 'category', unit = trim(coalesce(p ->> 'unit', '')),
      price = (p ->> 'price')::int, cost = nullif(p ->> 'cost', '')::int, low_at = greatest(0, coalesce((p ->> 'lowAt')::int, 0)),
      active = coalesce((p ->> 'active')::boolean, active)
    where id = v_id and gym_id = p_gym_id;
    if not found then raise exception 'Product not found'; end if;
    return v_id;
  end if;
  insert into public.products (gym_id, name, category, unit, price, cost, low_at, created_on)
  values (p_gym_id, trim(p ->> 'name'), p ->> 'category', trim(coalesce(p ->> 'unit', '')), (p ->> 'price')::int,
          nullif(p ->> 'cost', '')::int, greatest(0, coalesce((p ->> 'lowAt')::int, 0)), public.gym_today(p_gym_id))
  returning id into v_id;
  if v_opening > 0 then
    insert into public.stock_moves (gym_id, product_id, kind, qty, "on", unit_cost, supplier)
    values (p_gym_id, v_id, 'restock', v_opening, public.gym_today(p_gym_id), nullif(p ->> 'cost', '')::int, 'Opening stock');
  end if;
  return v_id;
end;
$$;

create or replace function public.restock(p_product_id uuid, p_qty int, p_unit_cost int default null, p_supplier text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid;
begin
  select gym_id into v_gym from public.products where id = p_product_id;
  if v_gym is null then raise exception 'Product not found'; end if;
  perform public.assert_staff(v_gym);
  if coalesce(p_qty, 0) <= 0 then raise exception 'Enter how many came in'; end if;
  insert into public.stock_moves (gym_id, product_id, kind, qty, "on", unit_cost, supplier)
  values (v_gym, p_product_id, 'restock', p_qty, public.gym_today(v_gym), p_unit_cost, nullif(trim(p_supplier), ''));
end;
$$;

/** Manual stock correction. Locks the product so a sale can't slip in between the check and the write. */
create or replace function public.adjust_stock(p_product_id uuid, p_qty int, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid;
begin
  select gym_id into v_gym from public.products where id = p_product_id for update;
  if v_gym is null then raise exception 'Product not found'; end if;
  perform public.assert_staff(v_gym);
  if coalesce(p_qty, 0) = 0 then raise exception 'Enter the change'; end if;
  if public.stock_of(p_product_id) + p_qty < 0 then raise exception 'Stock can’t go below zero'; end if;
  insert into public.stock_moves (gym_id, product_id, kind, qty, "on", reason)
  values (v_gym, p_product_id, 'adjust', p_qty, public.gym_today(v_gym), coalesce(p_reason, ''));
end;
$$;

/**
 * Store sale: prices come from the products table (never the browser), stock is checked under a
 * row lock, then the sale, its stock moves, a numbered receipt and any on-account balance are written.
 */
create or replace function public.apply_sale(p_gym_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_today date := public.gym_today(p_gym_id);
  v_member public.members;
  v_item jsonb;
  v_prod public.products;
  v_qty int;
  v_stock int;
  v_lines jsonb := '[]';
  v_rlines jsonb := '[]';
  v_gross int := 0;
  v_discount int;
  v_total int;
  v_on_account boolean := coalesce((p ->> 'onAccount')::boolean, false);
  v_sale uuid;
  v_receipt uuid;
  v_balance int;
  v_name text;
  v_phone text;
begin
  perform public.assert_staff(p_gym_id);
  if jsonb_array_length(coalesce(p -> 'items', '[]')) = 0 then raise exception 'The cart is empty'; end if;
  if nullif(p ->> 'memberId', '') is not null then
    select * into v_member from public.members where id = (p ->> 'memberId')::uuid and gym_id = p_gym_id;
    if v_member.id is null then raise exception 'Member not found'; end if;
  end if;
  if v_on_account and v_member.id is null then raise exception 'Only members can add a sale to their balance'; end if;

  -- Lock products in a stable order so two sales can't deadlock.
  for v_item in select value from jsonb_array_elements(p -> 'items') order by value ->> 'productId' loop
    select * into v_prod from public.products where id = (v_item ->> 'productId')::uuid and gym_id = p_gym_id for update;
    if v_prod.id is null or not v_prod.active then raise exception 'A product in the cart is not available'; end if;
    v_qty := round((v_item ->> 'qty')::numeric)::int;
    if coalesce(v_qty, 0) <= 0 then raise exception 'Check the quantity of %', v_prod.name; end if;
    v_stock := public.stock_of(v_prod.id);
    if v_stock < v_qty then raise exception 'Only % % left', v_stock, v_prod.name; end if;
    v_lines := v_lines || jsonb_build_object('productId', v_prod.id, 'name', v_prod.name, 'unit', v_prod.unit, 'qty', v_qty, 'price', v_prod.price, 'cost', v_prod.cost);
    v_rlines := v_rlines || jsonb_build_object('kind', 'product', 'label', v_prod.name || ' (' || v_prod.unit || ') × ' || v_qty, 'amount', v_prod.price * v_qty);
    v_gross := v_gross + v_prod.price * v_qty;
  end loop;

  v_discount := least(v_gross, greatest(0, round(coalesce((p ->> 'discount')::numeric, 0))::int));
  v_total := v_gross - v_discount;
  if v_discount > 0 then v_rlines := v_rlines || jsonb_build_object('kind', 'discount', 'label', 'Discount', 'amount', -v_discount); end if;
  v_name := case when v_member.id is not null then v_member.first_name || ' ' || v_member.last_name else coalesce(nullif(trim(p ->> 'name'), ''), 'Walk-in customer') end;
  v_phone := case when v_member.id is not null then v_member.phone else trim(coalesce(p ->> 'phone', '')) end;

  insert into public.sales (gym_id, "on", at, lines, member_id, customer_name, customer_phone, discount, total, method, on_account)
  values (p_gym_id, v_today, public.gym_now_hhmi(p_gym_id), v_lines, v_member.id, v_name, v_phone, v_discount, v_total, p ->> 'method', v_on_account)
  returning id into v_sale;

  insert into public.stock_moves (gym_id, product_id, kind, qty, "on", sale_id)
  select p_gym_id, (l ->> 'productId')::uuid, 'sale', -(l ->> 'qty')::int, v_today, v_sale from jsonb_array_elements(v_lines) l;

  if v_member.id is not null and v_on_account then
    select coalesce((select carried from public.member_balances where member_id = v_member.id for update), 0) + v_total into v_balance;
    perform public.set_carried(p_gym_id, v_member.id, v_balance);
  end if;

  insert into public.receipts (gym_id, number, issued_on, issued_at, kind, purpose, sale_id, on_account, member_id, customer_name, customer_phone,
                               lines, total, paid, method, balance_after, note, received_by)
  values (p_gym_id, public.next_receipt_number(p_gym_id, v_today), v_today, public.gym_now_hhmi(p_gym_id), 'store', 'sale', v_sale, v_on_account,
          v_member.id, v_name, v_phone, v_rlines, v_total, case when v_on_account then 0 else v_total end, p ->> 'method', v_balance,
          case when v_on_account then 'Added to member’s balance' else '' end, public.staff_name())
  returning id into v_receipt;
  update public.sales set receipt_id = v_receipt where id = v_sale;
  return v_receipt;
end;
$$;

-- ───────────────────────────── Payments ─────────────────────────────
/**
 * Internal (service role only). Called by the `record-payment` Edge Function after it recomputed
 * the quote with src/lib/payment-quote.ts from the database state. In one transaction: add the
 * member (when joining), check nothing changed since the quote, update the term and balance,
 * record the payment, number and insert the receipt, keep a snapshot for voiding, use credits
 * and move a referral from joined to ready.
 */
create or replace function public.apply_payment(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_gym uuid := (p ->> 'gymId')::uuid;
  v_today date := public.gym_today(v_gym);
  v_mode text := p ->> 'mode';
  q jsonb := p -> 'quote';
  v_term jsonb := p -> 'quote' -> 'term';
  m public.members;
  v_seq int;
  v_carried int;
  v_before jsonb;
  v_payment uuid;
  v_receipt uuid;
  v_token uuid;
  v_paid int := (q ->> 'paid')::int;
  v_offer public.offers;
  v_used int;
  nm jsonb := p -> 'newMember';
  e jsonb := p -> 'expected';
begin
  if v_mode = 'new' then
    update public.gyms set member_seq = member_seq + 1 where id = v_gym returning member_seq into v_seq;
    insert into public.members (gym_id, code, referral_code, first_name, last_name, gender, phone, birthday, joined_on, plan_id, start_on, end_on, price, paid_amount, weekly_frequency)
    values (v_gym, 'M' || lpad(v_seq::text, 3, '0'), nm ->> 'referralCode', trim(nm ->> 'firstName'), trim(coalesce(nm ->> 'lastName', '')), nm ->> 'gender',
            trim(nm ->> 'phone'), (nm ->> 'birthday')::date, v_today, (nm ->> 'planId')::uuid, (nm ->> 'startOn')::date, (nm ->> 'endOn')::date,
            (nm ->> 'price')::int, 0, 3)
    returning * into m;
    perform public.referral_on_join(v_gym, m.id, nullif(p -> 'join' ->> 'referrerId', '')::uuid, nullif(p -> 'join' ->> 'fromInquiryId', '')::uuid,
                                    m.phone, m.first_name || ' ' || m.last_name);
    if v_paid <= 0 then
      update public.members set start_on = (v_term ->> 'startOn')::date, end_on = (v_term ->> 'endOn')::date, price = (v_term ->> 'price')::int
        where id = m.id;
      return jsonb_build_object('memberId', m.id, 'receiptId', null);
    end if;
  else
    select * into m from public.members where id = (p ->> 'memberId')::uuid and gym_id = v_gym for update;
    if m.id is null then raise exception 'Member not found'; end if;
    v_carried := coalesce((select carried from public.member_balances where member_id = m.id), 0);
    if m.start_on <> (e ->> 'startOn')::date or m.end_on <> (e ->> 'endOn')::date or m.price <> (e ->> 'price')::int
       or m.paid_amount <> (e ->> 'paidAmount')::int or v_carried <> (e ->> 'carried')::int then
      raise exception 'This member changed while you were taking the payment. Please try again.' using errcode = '40001';
    end if;
  end if;

  v_carried := coalesce((select carried from public.member_balances where member_id = m.id), 0);
  v_before := jsonb_build_object('planId', m.plan_id, 'startOn', to_char(m.start_on, 'YYYY-MM-DD'), 'endOn', to_char(m.end_on, 'YYYY-MM-DD'),
                                 'price', m.price, 'paidAmount', m.paid_amount);

  if nullif(p ->> 'offerId', '') is not null then
    select * into v_offer from public.offers where id = (p ->> 'offerId')::uuid and gym_id = v_gym for update;
    if v_offer.id is null then raise exception 'Offer not found'; end if;
    select count(*) into v_used from public.receipts where offer_id = v_offer.id and not voided;
    if v_offer.max_redemptions is not null and v_used >= v_offer.max_redemptions then
      raise exception 'Offer %: All uses taken', v_offer.code;
    end if;
  end if;

  if v_term is not null and v_term <> 'null'::jsonb then
    update public.members set plan_id = (v_term ->> 'planId')::uuid, start_on = (v_term ->> 'startOn')::date, end_on = (v_term ->> 'endOn')::date,
                              price = (v_term ->> 'price')::int, paid_amount = (q ->> 'toTerm')::int
      where id = m.id returning * into m;
  else
    update public.members set paid_amount = paid_amount + (q ->> 'toTerm')::int where id = m.id returning * into m;
  end if;
  perform public.set_carried(v_gym, m.id, (q ->> 'carriedBefore')::int - (q ->> 'toCarried')::int);

  if v_paid > 0 then
    insert into public.payments (gym_id, member_id, amount, paid_on, plan_id, method)
    values (v_gym, m.id, v_paid, v_today, m.plan_id, p ->> 'method') returning id into v_payment;
  end if;

  insert into public.receipts (gym_id, number, issued_on, issued_at, kind, purpose, member_id, customer_name, customer_phone, lines, total, paid,
                               method, balance_after, note, received_by, payment_id, offer_id)
  values (v_gym, public.next_receipt_number(v_gym, v_today), v_today, public.gym_now_hhmi(v_gym), 'membership', v_mode, m.id,
          m.first_name || ' ' || m.last_name, m.phone, q -> 'lines', (q ->> 'total')::int, v_paid, p ->> 'method', (q ->> 'balanceAfter')::int,
          trim(coalesce(p ->> 'note', '')), coalesce(p ->> 'receivedBy', ''), v_payment, v_offer.id)
  returning id, public_token into v_receipt, v_token;

  insert into public.payment_snapshots (receipt_id, gym_id, member_id, before, carried_before, credit_ids)
  values (v_receipt, v_gym, m.id, v_before, v_carried,
          coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'creditIds', '[]'::jsonb))::uuid), '{}'));

  update public.member_credits set used_on_receipt = v_receipt
    where member_id = m.id and used_on_receipt is null
      and id = any (coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'creditIds', '[]'::jsonb))::uuid), '{}'));

  if v_paid > 0 then
    update public.referrals set status = 'ready' where member_id = m.id and status = 'joined';
  end if;
  return jsonb_build_object('memberId', m.id, 'receiptId', v_receipt, 'publicToken', v_token);
end;
$$;

/** Undo the latest payment for a member: restore the previous term and balance, drop the payment, keep the receipt marked void. */
create or replace function public.void_payment(p_receipt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  rc public.receipts;
  s public.payment_snapshots;
  v_latest uuid;
begin
  select * into rc from public.receipts where id = p_receipt_id for update;
  if rc.id is null or rc.member_id is null then raise exception 'Receipt not found'; end if;
  perform public.assert_staff(rc.gym_id);
  perform 1 from public.members where id = rc.member_id for update;
  select id into v_latest from public.receipts where member_id = rc.member_id and not voided and kind = 'membership' order by seq desc limit 1;
  select * into s from public.payment_snapshots where receipt_id = rc.id;
  if rc.voided or v_latest is distinct from rc.id or s.receipt_id is null then
    raise exception 'Only the latest payment for a member can be voided';
  end if;
  update public.members set
    plan_id = (s.before ->> 'planId')::uuid, start_on = (s.before ->> 'startOn')::date, end_on = (s.before ->> 'endOn')::date,
    price = (s.before ->> 'price')::int, paid_amount = (s.before ->> 'paidAmount')::int
  where id = rc.member_id;
  perform public.set_carried(rc.gym_id, rc.member_id, s.carried_before);
  update public.receipts set voided = true where id = rc.id;
  if rc.payment_id is not null then delete from public.payments where id = rc.payment_id; end if;
  delete from public.payment_snapshots where receipt_id = rc.id;
  update public.member_credits set used_on_receipt = null where used_on_receipt = rc.id;
end;
$$;

-- ───────────────────────────── Engagement ─────────────────────────────
create or replace function public.log_reminder(p_member_id uuid, p_kind text, p_channel text default 'WhatsApp')
returns void language plpgsql security definer set search_path = public as $$
declare v_gym uuid;
begin
  select gym_id into v_gym from public.members where id = p_member_id;
  if v_gym is null then raise exception 'Member not found'; end if;
  perform public.assert_staff(v_gym);
  insert into public.reminders_log (gym_id, member_id, kind, sent_on, channel, sent_by)
  values (v_gym, p_member_id, p_kind, public.gym_today(v_gym), coalesce(p_channel, 'WhatsApp'), auth.uid());
end;
$$;

create or replace function public.create_event(p_gym_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.assert_staff(p_gym_id);
  if coalesce(trim(p ->> 'title'), '') = '' then raise exception 'Add a title'; end if;
  insert into public.events (gym_id, title, kind, date, start_hour, start_minute, duration_mins, capacity, host, location, description)
  values (p_gym_id, trim(p ->> 'title'), p ->> 'kind', (p ->> 'date')::date, (p ->> 'startHour')::int, coalesce((p ->> 'startMinute')::int, 0),
          coalesce((p ->> 'durationMins')::int, 60), (p ->> 'capacity')::int, coalesce(p ->> 'host', ''), coalesce(p ->> 'location', ''),
          coalesce(p ->> 'description', ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- ───────────────────────────── Grants ─────────────────────────────
-- Supabase grants EXECUTE on new functions to anon and authenticated; take it back from the
-- internal ones and from anon everywhere, then grant staff functions to signed-in users.
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.apply_payment(jsonb) from authenticated;
revoke execute on function public.next_receipt_number(uuid, date) from authenticated;
revoke execute on function public.referral_on_join(uuid, uuid, uuid, uuid, text, text) from authenticated;
revoke execute on function public.set_carried(uuid, uuid, int) from authenticated;
grant execute on function public.apply_payment(jsonb) to service_role;
