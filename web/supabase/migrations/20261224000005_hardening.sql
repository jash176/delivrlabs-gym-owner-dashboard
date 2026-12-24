-- Security hardening.

-- 1. gym_public_config is read-only. A plain single-table view is auto-updatable and runs with its
--    owner's rights, so the default grants would have let anyone UPDATE gyms through it.
--    OFFSET 0 makes it non-updatable; the grants allow SELECT only.
create or replace view public.gym_public_config as
  select id, slug, name, short_name, monogram, logo_url, primary_color, accent_color, mode, display_font,
         radius, tagline, contact, locale, timezone, currency, plan, feature_overrides, status
  from public.gyms
  offset 0;
revoke all on public.gym_public_config from public, anon, authenticated;
grant select on public.gym_public_config to anon, authenticated;

-- 2. A profile's email mirrors the verified auth email; users can edit only their name and phone.
--    (Invites look accounts up in auth.users, never by the profile's email.)
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = coalesce(new.email, '') where user_id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.sync_profile_email();

/** Service role only: the account for an email, from auth itself. */
create or replace function public.auth_user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;
revoke execute on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

-- 3. Referrals and credits can only point at members of the same gym.
alter table public.referrals
  add constraint referrals_referrer_same_gym foreign key (gym_id, referrer_id) references public.members (gym_id, id) on delete cascade;
alter table public.member_credits
  add constraint member_credits_member_same_gym foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade;

create or replace function public.referral_on_join(p_gym_id uuid, p_member_id uuid, p_referrer_id uuid, p_from_inquiry uuid, p_phone text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ref uuid; v_referrer uuid;
begin
  -- Ignore a referrer or inquiry from another gym.
  select id into v_referrer from public.members where id = p_referrer_id and gym_id = p_gym_id and id <> p_member_id;
  if p_from_inquiry is not null and not exists (select 1 from public.inquiries where id = p_from_inquiry and gym_id = p_gym_id) then
    p_from_inquiry := null;
  end if;
  if p_from_inquiry is not null then
    select id into v_ref from public.referrals where gym_id = p_gym_id and inquiry_id = p_from_inquiry and member_id is null order by seq limit 1;
  end if;
  if v_ref is null then
    select id into v_ref from public.referrals
      where gym_id = p_gym_id and member_id is null and status = 'lead' and public.phone_digits(referred_phone) = public.phone_digits(p_phone)
      order by seq limit 1;
  end if;
  if v_ref is null and v_referrer is not null then
    insert into public.referrals (gym_id, referrer_id, referred_name, referred_phone, inquiry_id, created_on, via)
    values (p_gym_id, v_referrer, p_name, p_phone, p_from_inquiry, public.gym_today(p_gym_id), 'member')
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
revoke execute on function public.referral_on_join(uuid, uuid, uuid, uuid, text, text) from public, anon, authenticated;
