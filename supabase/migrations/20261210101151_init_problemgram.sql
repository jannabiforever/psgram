-- Problemgram schema: profiles, posts, hidden answers, likes, comments, attempts
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (char_length(username) between 1 and 30),
  created_at timestamptz not null default now()
);
create table public.posts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '',
  image_path text,
  created_at timestamptz not null default now()
);
create table public.post_answers (
  post_id bigint primary key references public.posts(id) on delete cascade,
  answer text not null
);
create table public.likes (
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create table public.attempts (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  guess text not null,
  correct boolean not null,
  created_at timestamptz not null default now()
);
create index on public.posts (created_at desc);
create index on public.comments (post_id, created_at);
create index on public.attempts (post_id, user_id);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_answers enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.attempts enable row level security;

create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles insert self" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles update self" on public.profiles for update to authenticated using (id = (select auth.uid()));

create policy "posts readable" on public.posts for select using (true);
create policy "posts insert own" on public.posts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "posts delete own" on public.posts for delete to authenticated using (user_id = (select auth.uid()));

-- answers: only the author can read/write directly; others go through RPCs
create policy "answers author select" on public.post_answers for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
create policy "answers author insert" on public.post_answers for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));

create policy "likes readable" on public.likes for select using (true);
create policy "likes insert own" on public.likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "likes delete own" on public.likes for delete to authenticated using (user_id = (select auth.uid()));

create policy "comments readable" on public.comments for select using (true);
create policy "comments insert own" on public.comments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "comments delete own" on public.comments for delete to authenticated using (user_id = (select auth.uid()));

create policy "attempts readable" on public.attempts for select using (true);
-- inserts only via check_answer()

create or replace function public.normalize_answer(t text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(coalesce(t,''), '\s+', '', 'g'))
$$;

create or replace function public.check_answer(p_post_id bigint, p_guess text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_answer text; v_correct boolean;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select answer into v_answer from public.post_answers where post_id = p_post_id;
  if v_answer is null then raise exception 'no answer registered'; end if;
  v_correct := public.normalize_answer(v_answer) = public.normalize_answer(p_guess);
  insert into public.attempts (post_id, user_id, guess, correct) values (p_post_id, auth.uid(), p_guess, v_correct);
  return jsonb_build_object('correct', v_correct, 'answer', case when v_correct then v_answer end);
end $$;

create or replace function public.reveal_answer(p_post_id bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare v_answer text;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if not exists (select 1 from public.attempts where post_id = p_post_id and user_id = auth.uid())
     and not exists (select 1 from public.posts where id = p_post_id and user_id = auth.uid()) then
    raise exception 'try at least once before revealing';
  end if;
  select answer into v_answer from public.post_answers where post_id = p_post_id;
  return v_answer;
end $$;

revoke execute on function public.check_answer(bigint, text) from public, anon;
revoke execute on function public.reveal_answer(bigint) from public, anon;
grant execute on function public.check_answer(bigint, text) to authenticated;
grant execute on function public.reveal_answer(bigint) to authenticated;

create or replace view public.feed with (security_invoker = true) as
select p.*, pr.username,
  (select count(*) from public.likes l where l.post_id = p.id) as like_count,
  (select count(*) from public.comments c where c.post_id = p.id) as comment_count,
  (select count(*) from public.attempts a where a.post_id = p.id) as attempt_count,
  (select count(*) from public.attempts a where a.post_id = p.id and a.correct) as solved_count
from public.posts p join public.profiles pr on pr.id = p.user_id;

insert into storage.buckets (id, name, public) values ('post-images', 'post-images', true);
create policy "images upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

alter publication supabase_realtime add table public.likes, public.comments, public.posts, public.attempts;
