-- Follows, and private contests joined with an invite code.
-- Safe to run more than once.

create table if not exists public.follows (
  follower_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

alter table public.contests add column if not exists is_private boolean not null default false;

-- The code lives apart from contests because every contest row is publicly readable.
create table if not exists public.contest_invites (
  contest_id bigint primary key references public.contests(id) on delete cascade,
  code text not null unique
);

create table if not exists public.contest_members (
  contest_id bigint not null references public.contests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (contest_id, user_id)
);

alter table public.follows enable row level security;
alter table public.contest_invites enable row level security;
alter table public.contest_members enable row level security;

drop policy if exists "follows readable" on public.follows;
create policy "follows readable" on public.follows for select using (true);
drop policy if exists "follows insert own" on public.follows;
create policy "follows insert own" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()));
drop policy if exists "follows delete own" on public.follows;
create policy "follows delete own" on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

drop policy if exists "invites host reads" on public.contest_invites;
create policy "invites host reads" on public.contest_invites for select to authenticated
  using (exists (select 1 from public.contests c where c.id = contest_id and c.user_id = (select auth.uid())));

-- Membership rows are written only by the trigger and join_contest().
drop policy if exists "members readable" on public.contest_members;
create policy "members readable" on public.contest_members for select using (true);

grant select on public.follows, public.contest_members to anon, authenticated;
grant insert, delete on public.follows to authenticated;
grant select on public.contest_invites to authenticated;

create or replace function public.make_contest_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_private then
    insert into public.contest_invites (contest_id, code)
    values (new.id, upper(substr(md5(gen_random_uuid()::text), 1, 6)))
    on conflict (contest_id) do nothing;
    insert into public.contest_members (contest_id, user_id)
    values (new.id, new.user_id)
    on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists contests_make_invite on public.contests;
create trigger contests_make_invite after insert on public.contests
  for each row execute function public.make_contest_invite();

create or replace function public.join_contest(p_code text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select contest_id into v_id from public.contest_invites where code = upper(btrim(p_code));
  if v_id is null then raise exception 'invalid invite code'; end if;
  insert into public.contest_members (contest_id, user_id)
  values (v_id, auth.uid())
  on conflict do nothing;
  return v_id;
end $$;

-- Puzzles of a private contest are visible only to its members once it starts.
drop policy if exists "posts readable" on public.posts;
create policy "posts readable" on public.posts for select using (
  contest_id is null
  or user_id = (select auth.uid())
  or exists (
    select 1 from public.contests c
    where c.id = contest_id
      and c.starts_at is not null
      and (
        not c.is_private
        or exists (
          select 1 from public.contest_members m
          where m.contest_id = c.id and m.user_id = (select auth.uid())
        )
      )
  )
);

create or replace function public.check_answer(p_post_id bigint, p_guess text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_answer text; v_correct boolean;
  v_author uuid; v_contest bigint; v_starts timestamptz; v_ends timestamptz; v_private boolean;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select p.user_id, p.contest_id, c.starts_at, c.ends_at, c.is_private
    into v_author, v_contest, v_starts, v_ends, v_private
    from public.posts p left join public.contests c on c.id = p.contest_id
   where p.id = p_post_id;
  if not found then raise exception 'post not found'; end if;
  if v_author = auth.uid() then raise exception 'cannot answer your own problem'; end if;
  if v_contest is not null and v_starts is null then raise exception 'contest not started'; end if;
  if v_private and not exists (
    select 1 from public.contest_members m where m.contest_id = v_contest and m.user_id = auth.uid()
  ) then
    raise exception 'join this contest with its invite code first';
  end if;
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
declare v_answer text; v_author uuid; v_ends timestamptz; v_contest bigint; v_private boolean;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select p.user_id, p.contest_id, c.ends_at, c.is_private into v_author, v_contest, v_ends, v_private
    from public.posts p left join public.contests c on c.id = p.contest_id
   where p.id = p_post_id;
  if not found then raise exception 'post not found'; end if;
  if v_author <> auth.uid() then
    if v_contest is not null and (v_ends is null or now() < v_ends) then
      raise exception 'contest in progress';
    end if;
    if v_private and not exists (
      select 1 from public.contest_members m where m.contest_id = v_contest and m.user_id = auth.uid()
    ) then
      raise exception 'join this contest with its invite code first';
    end if;
    if not exists (select 1 from public.attempts where post_id = p_post_id and user_id = auth.uid()) then
      raise exception 'try at least once before revealing';
    end if;
  end if;
  select answer into v_answer from public.post_answers where post_id = p_post_id;
  return v_answer;
end $$;

revoke execute on function public.join_contest(text) from public, anon;
revoke execute on function public.check_answer(bigint, text) from public, anon;
revoke execute on function public.reveal_answer(bigint) from public, anon;
grant execute on function public.join_contest(text) to authenticated;
grant execute on function public.check_answer(bigint, text) to authenticated;
grant execute on function public.reveal_answer(bigint) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.contest_members;
exception when duplicate_object then null;
end $$;
