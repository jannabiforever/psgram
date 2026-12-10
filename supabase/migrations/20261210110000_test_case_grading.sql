-- Test-case grading: the solver's JS runs in their browser on each test input,
-- and only the outputs come here; expected outputs never leave the database.
-- Safe to run more than once.

alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('math', 'code', 'tests'));

create table if not exists public.post_tests (
  post_id bigint not null references public.posts(id) on delete cascade,
  idx int not null,
  input text not null default '',
  expected text not null,
  primary key (post_id, idx)
);
alter table public.post_tests enable row level security;

drop policy if exists "tests author select" on public.post_tests;
create policy "tests author select" on public.post_tests for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
drop policy if exists "tests author insert" on public.post_tests;
create policy "tests author insert" on public.post_tests for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
grant select, insert on public.post_tests to authenticated;

create or replace function public.can_see_post(p_post_id bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p left join public.contests c on c.id = p.contest_id
     where p.id = p_post_id
       and (p.contest_id is null or p.user_id = auth.uid()
            or (c.starts_at is not null and (not c.is_private or exists (
                  select 1 from public.contest_members m where m.contest_id = c.id and m.user_id = auth.uid()))))
  )
$$;

-- Inputs are public once the problem is visible; expected outputs are not.
create or replace function public.get_test_inputs(p_post_id bigint)
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_see_post(p_post_id) then raise exception 'post not found'; end if;
  return coalesce((select array_agg(input order by idx) from public.post_tests where post_id = p_post_id), '{}');
end $$;

create or replace function public.submit_tests(p_post_id bigint, p_outputs text[], p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_author uuid; v_contest bigint; v_starts timestamptz; v_ends timestamptz;
  v_results boolean[] := '{}'; v_passed int := 0; v_total int := 0; r record; v_ok boolean;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select p.user_id, p.contest_id, c.starts_at, c.ends_at
    into v_author, v_contest, v_starts, v_ends
    from public.posts p left join public.contests c on c.id = p.contest_id
   where p.id = p_post_id;
  if not found then raise exception 'post not found'; end if;
  if v_author = auth.uid() then raise exception 'cannot answer your own problem'; end if;
  if v_contest is not null and v_starts is null then raise exception 'contest not started'; end if;
  if not public.can_see_post(p_post_id) then raise exception 'not a member of this contest'; end if;
  for r in select idx, expected from public.post_tests where post_id = p_post_id order by idx loop
    v_total := v_total + 1;
    v_ok := public.normalize_answer(r.expected) = public.normalize_answer(p_outputs[v_total]);
    v_results := v_results || v_ok;
    if v_ok then v_passed := v_passed + 1; end if;
  end loop;
  if v_total = 0 then raise exception 'no test cases registered'; end if;
  insert into public.attempts (post_id, user_id, guess, correct, contest_id)
  values (p_post_id, auth.uid(), left(coalesce(p_code, ''), 20000), v_passed = v_total,
          case when v_contest is not null and now() < v_ends then v_contest end);
  return jsonb_build_object('passed', v_passed, 'total', v_total, 'results', to_jsonb(v_results),
                            'correct', v_passed = v_total);
end $$;

revoke execute on function public.can_see_post(bigint) from public, anon;
revoke execute on function public.get_test_inputs(bigint) from public, anon;
revoke execute on function public.submit_tests(bigint, text[], text) from public, anon;
grant execute on function public.get_test_inputs(bigint) to authenticated;
grant execute on function public.submit_tests(bigint, text[], text) to authenticated;
