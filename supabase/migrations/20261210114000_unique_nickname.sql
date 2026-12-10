-- Nicknames must be unique (case-insensitive) for new or changed names.
-- A trigger instead of a unique index because one duplicate already exists.
create or replace function public.profiles_unique_username() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where lower(username) = lower(new.username) and id <> new.id) then
    raise exception 'Nickname "%" is already taken.', new.username using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists profiles_unique_username on public.profiles;
create trigger profiles_unique_username before insert or update of username on public.profiles
  for each row execute function public.profiles_unique_username();
