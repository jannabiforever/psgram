-- Coding problems + timed contests with a live submission feed.
-- Safe to run more than once.

-- A contest is a draft until start_contest() stamps both timestamps.
create table if not exists public.contests (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  duration_min int not null check (duration_min between 1 and 180),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check ((starts_at is null) = (ends_at is null))
);

alter table public.posts add column if not exists kind text not null default 'math';
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('math', 'code'));
alter table public.posts add column if not exists contest_id bigint references public.contests(id) on delete cascade;

-- Set by check_answer() only while the contest is running, so "counts for the contest" is one column.
alter table public.attempts add column if not exists contest_id bigint references public.contests(id) on delete cascade;

create index if not exists posts_contest_id_idx on public.posts (contest_id);
create index if not exists attempts_contest_id_idx on public.attempts (contest_id, created_at);

alter table public.contests enable row level security;

drop policy if exists "contests readable" on public.contests;
create policy "contests readable" on public.contests for select using (true);
drop policy if exists "contests insert own draft" on public.contests;
create policy "contests insert own draft" on public.contests for insert to authenticated
  with check (user_id = (select auth.uid()) and starts_at is null);

-- Contest problems stay hidden from everyone but the host until the contest starts.
drop policy if exists "posts readable" on public.posts;
create policy "posts readable" on public.posts for select using (
  contest_id is null
  or user_id = (select auth.uid())
  or exists (select 1 from public.contests c where c.id = contest_id and c.starts_at is not null)
);

-- Only the host adds contest problems, and only while it is a draft.
drop policy if exists "posts insert own" on public.posts;
create policy "posts insert own" on public.posts for insert to authenticated with check (
  user_id = (select auth.uid())
  and (
    contest_id is null
    or exists (
      select 1 from public.contests c
      where c.id = contest_id and c.user_id = (select auth.uid()) and c.starts_at is null
    )
  )
);

-- Guesses are private: a correct guess is the answer.
revoke all on public.attempts from anon, authenticated;
grant select (id, post_id, user_id, correct, created_at, contest_id) on public.attempts to anon, authenticated;

grant select on public.contests to anon, authenticated;
grant insert on public.contests to authenticated;

create or replace function public.start_contest(p_contest_id bigint)
returns public.contests language plpgsql security definer set search_path = '' as $$
declare v public.contests;
begin
  update public.contests
     set starts_at = now(), ends_at = now() + make_interval(mins => duration_min)
   where id = p_contest_id and user_id = auth.uid() and starts_at is null
     and exists (select 1 from public.posts p where p.contest_id = p_contest_id);
  select * into v from public.contests where id = p_contest_id;
  return v;
end $$;

create or replace function public.check_answer(p_post_id bigint, p_guess text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_answer text; v_correct boolean;
  v_author uuid; v_contest bigint; v_starts timestamptz; v_ends timestamptz;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select p.user_id, p.contest_id, c.starts_at, c.ends_at
    into v_author, v_contest, v_starts, v_ends
    from public.posts p left join public.contests c on c.id = p.contest_id
   where p.id = p_post_id;
  if not found then raise exception 'post not found'; end if;
  if v_author = auth.uid() then raise exception 'cannot answer your own problem'; end if;
  if v_contest is not null and v_starts is null then raise exception 'contest not started'; end if;
  select answer into v_answer from public.post_answers where post_id = p_post_id;
  if v_answer is null then raise exception 'no answer registered'; end if;
  v_correct := public.normalize_answer(v_answer) = public.normalize_answer(p_guess);
  insert into public.attempts (post_id, user_id, guess, correct, contest_id)
  values (p_post_id, auth.uid(), p_guess, v_correct,
          case when v_contest is not null and now() < v_ends then v_contest end);
  return jsonb_build_object('correct', v_correct, 'answer', case when v_correct then v_answer end);
end $$;

create or replace function public.reveal_answer(p_post_id bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare v_answer text; v_author uuid; v_ends timestamptz; v_contest bigint;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select p.user_id, p.contest_id, c.ends_at into v_author, v_contest, v_ends
    from public.posts p left join public.contests c on c.id = p.contest_id
   where p.id = p_post_id;
  if not found then raise exception 'post not found'; end if;
  if v_author <> auth.uid() then
    if v_contest is not null and (v_ends is null or now() < v_ends) then
      raise exception 'contest in progress';
    end if;
    if not exists (select 1 from public.attempts where post_id = p_post_id and user_id = auth.uid()) then
      raise exception 'try at least once before revealing';
    end if;
  end if;
  select answer into v_answer from public.post_answers where post_id = p_post_id;
  return v_answer;
end $$;

revoke execute on function public.start_contest(bigint) from public, anon;
revoke execute on function public.check_answer(bigint, text) from public, anon;
revoke execute on function public.reveal_answer(bigint) from public, anon;
grant execute on function public.start_contest(bigint) to authenticated;
grant execute on function public.check_answer(bigint, text) to authenticated;
grant execute on function public.reveal_answer(bigint) to authenticated;

-- p.* is frozen when a view is created, so rebuild it to pick up kind and contest_id.
drop view if exists public.feed;
create view public.feed with (security_invoker = true) as
select p.*, pr.username,
  (select count(*) from public.likes l where l.post_id = p.id) as like_count,
  (select count(*) from public.comments c where c.post_id = p.id) as comment_count,
  (select count(*) from public.attempts a where a.post_id = p.id) as attempt_count,
  (select count(*) from public.attempts a where a.post_id = p.id and a.correct) as solved_count
from public.posts p join public.profiles pr on pr.id = p.user_id;
grant select on public.feed to anon, authenticated;

do $$
begin
  alter publication supabase_realtime add table public.contests;
exception when duplicate_object then null;
end $$;
