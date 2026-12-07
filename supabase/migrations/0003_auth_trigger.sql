-- 0003_auth_trigger.sql
-- Every new auth user gets a profile. The role is ALWAYS 'customer':
-- metadata is never trusted for role or store. Store and admin accounts are
-- promoted afterwards by scripts/create-accounts.mjs (service role).

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(trim(new.raw_user_meta_data ->> 'name'), '');
  v_lang text := new.raw_user_meta_data ->> 'lang';
begin
  if v_name is null and new.email is not null then
    v_name := split_part(new.email, '@', 1);
  end if;

  insert into public.profiles (id, name, role, store_id, lang)
  values (
    new.id,
    left(v_name, 80),
    'customer',
    null,
    case when v_lang in ('ar', 'en') then v_lang else 'ar' end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
