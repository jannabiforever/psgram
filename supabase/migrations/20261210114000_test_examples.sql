-- The first 3 test cases of a problem are public examples; the rest stay hidden.
create or replace function public.get_test_examples(p_post_id bigint)
returns table (idx int, input text, expected text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_see_post(p_post_id) then raise exception 'post not found'; end if;
  return query select t.idx, t.input, t.expected from public.post_tests t
   where t.post_id = p_post_id order by t.idx limit 3;
end $$;
revoke execute on function public.get_test_examples(bigint) from public;
grant execute on function public.get_test_examples(bigint) to anon, authenticated;
