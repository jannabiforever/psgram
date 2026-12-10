-- Guests (anonymous sign-ins) can solve and compete, but only email accounts can post puzzles or host contests.
create policy "no guest posts" on public.posts as restrictive for insert to authenticated
  with check (coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) is false);
create policy "no guest contests" on public.contests as restrictive for insert to authenticated
  with check (coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) is false);
