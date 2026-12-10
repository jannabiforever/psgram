-- GitHub Actions challenges: the author links a public skeleton repo; a solver
-- submits their repo + commit SHA. The `check-actions` Edge Function asks GitHub
-- whether every check run on that commit succeeded and records the attempt here.
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('math', 'code', 'tests', 'actions'));

create table if not exists public.post_repos (
  post_id bigint primary key references public.posts(id) on delete cascade,
  skeleton_url text not null check (skeleton_url ~ '^https://github\.com/[^/]+/[^/]+')
);
alter table public.post_repos enable row level security;
drop policy if exists "repos visible" on public.post_repos;
create policy "repos visible" on public.post_repos for select to authenticated using (public.can_see_post(post_id));
drop policy if exists "repos author insert" on public.post_repos;
create policy "repos author insert" on public.post_repos for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
grant select, insert on public.post_repos to authenticated;

-- Only the Edge Function (service role) may call this, after it verified the user's JWT
-- and the GitHub check runs.
create or replace function public.record_actions_attempt(p_user uuid, p_post_id bigint, p_ref text, p_correct boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_contest bigint; v_starts timestamptz; v_ends timestamptz; v_private boolean; v_kind text;
begin
  select p.user_id, p.contest_id, c.starts_at, c.ends_at, coalesce(c.is_private, false), p.kind
    into v_author, v_contest, v_starts, v_ends, v_private, v_kind
    from public.posts p left join public.contests c on c.id = p.contest_id
   where p.id = p_post_id;
  if not found or v_kind <> 'actions' then raise exception 'post not found'; end if;
  if v_author = p_user then raise exception 'cannot answer your own problem'; end if;
  if v_contest is not null and v_starts is null then raise exception 'contest not started'; end if;
  if v_contest is not null and v_private and not exists (
       select 1 from public.contest_members m where m.contest_id = v_contest and m.user_id = p_user) then
    raise exception 'not a member of this contest';
  end if;
  insert into public.attempts (post_id, user_id, guess, correct, contest_id)
  values (p_post_id, p_user, left(p_ref, 500), p_correct,
          case when v_contest is not null and now() < v_ends then v_contest end);
  return jsonb_build_object('correct', p_correct);
end $$;
revoke execute on function public.record_actions_attempt(uuid, bigint, text, boolean) from public, anon, authenticated;
grant execute on function public.record_actions_attempt(uuid, bigint, text, boolean) to service_role;
