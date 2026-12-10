-- When a guest (anonymous user) signs out, delete their account so the nickname is free again.
-- Their likes, comments, attempts and contest memberships go with it (all FKs cascade).
-- Guests who already have posts (made before posting needed an account) are kept, so demo posts never vanish.
create or replace function public.leave_guest() returns text
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) is false then return 'not_guest'; end if;
  if exists (select 1 from public.posts where user_id = uid) or exists (select 1 from public.contests where user_id = uid) then
    return 'kept';
  end if;
  delete from auth.users where id = uid;
  return 'deleted';
end $$;
revoke all on function public.leave_guest() from public, anon;
grant execute on function public.leave_guest() to authenticated;
