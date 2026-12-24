-- Owner-only money decisions, bounded rewards, and a lead form limit that can't be dodged.

-- 1. Voids, offers, referral rewards and the lead form are owner decisions (front desk takes
--    payments and checks people in; it doesn't undo money or hand out discounts).
create or replace function public.void_payment(p_receipt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  rc public.receipts;
  s public.payment_snapshots;
  v_latest uuid;
begin
  select * into rc from public.receipts where id = p_receipt_id for update;
  if rc.id is null or rc.member_id is null then raise exception 'Receipt not found'; end if;
  perform public.assert_staff(rc.gym_id, true);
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

-- save_offer: same body, owner only.
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.save_offer(uuid, jsonb)'::regprocedure) into v_def;
  v_def := replace(v_def, 'perform public.assert_staff(p_gym_id);', 'perform public.assert_staff(p_gym_id, true);');
  execute v_def;
end $$;

-- reward_referral: owner only, and rewards stay within sane bounds.
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.reward_referral(uuid, jsonb, text)'::regprocedure) into v_def;
  v_def := replace(v_def, 'perform public.assert_staff(r.gym_id);', 'perform public.assert_staff(r.gym_id, true);');
  v_def := replace(v_def, 'if v_value is null or v_value <= 0 then raise exception ''Enter the reward''; end if;',
    'if v_value is null or v_value <= 0 then raise exception ''Enter the reward''; end if;
    if (v_type = ''days'' and v_value > 365) or (v_type = ''amount'' and v_value > 100000) or (v_type = ''percent'' and v_value > 100) then
      raise exception ''That reward is too large'';
    end if;');
  execute v_def;
end $$;

drop policy if exists lead_forms_insert on public.lead_forms;
drop policy if exists lead_forms_update on public.lead_forms;
create policy lead_forms_insert on public.lead_forms for insert to authenticated with check (public.staff_role(gym_id) = 'owner');
create policy lead_forms_update on public.lead_forms for update to authenticated
  using (public.staff_role(gym_id) = 'owner') with check (public.staff_role(gym_id) = 'owner');

-- 2. Lead form rate limits: take the client IP from the edge (cf-connecting-ip, else the last
--    X-Forwarded-For hop, which the proxy appends), never exempt a missing IP, and cap each gym.
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.submit_lead(text, jsonb)'::regprocedure) into v_def;
  v_def := replace(v_def,
    'v_ip text := coalesce(split_part(v_headers ->> ''x-forwarded-for'', '','', 1), v_headers ->> ''x-real-ip'', '''');',
    'v_ip text := left(coalesce(nullif(v_headers ->> ''cf-connecting-ip'', ''''),
                              nullif(trim(regexp_replace(coalesce(v_headers ->> ''x-forwarded-for'', ''''), ''^.*,'', '''')), ''''),
                              ''unknown''), 64);');
  v_def := replace(v_def, 'where ip = v_ip and v_ip <> '''' and at > now() - interval ''1 hour'') >= 20',
    'where ip = v_ip and at > now() - interval ''1 hour'') >= 20
     or (select count(*) from public.lead_submissions_log where gym_id = v_gym and at > now() - interval ''1 hour'') >= 200');
  v_def := replace(v_def, 'if char_length(v_digits) < 10 then raise exception ''Enter a valid phone number''; end if;',
    'if char_length(v_digits) < 10 or char_length(v_phone) > 24 then raise exception ''Enter a valid phone number''; end if;
  if char_length(coalesce(v_ref, '''')) > 16 then v_ref := null; end if;');
  execute v_def;
end $$;

-- Re-assert grants for the replaced functions (CREATE OR REPLACE keeps them, but be explicit).
revoke execute on function public.void_payment(uuid), public.save_offer(uuid, jsonb), public.reward_referral(uuid, jsonb, text) from public, anon;
grant execute on function public.submit_lead(text, jsonb) to anon, authenticated;
