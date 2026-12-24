-- Service role only: delete an account that belongs to no gym and isn't a platform admin, in one
-- statement (the check and the delete can't be split by a failed lookup or a concurrent invite).
-- Returns true when it deleted the account.
create or replace function public.delete_unclaimed_user(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = public, auth as $$
declare v_deleted uuid;
begin
  delete from auth.users u
  where u.id = p_user_id
    and not exists (select 1 from public.gym_staff s where s.user_id = u.id)
    and not exists (select 1 from public.platform_admins a where a.user_id = u.id)
  returning u.id into v_deleted;
  return v_deleted is not null;
end;
$$;
revoke execute on function public.delete_unclaimed_user(uuid) from public, anon, authenticated;
grant execute on function public.delete_unclaimed_user(uuid) to service_role;
