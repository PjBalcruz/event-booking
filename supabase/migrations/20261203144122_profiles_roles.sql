-- Profiles: one row per sign-in user. The role lives here, not in user-editable metadata.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  email text not null,
  full_name text check (char_length(full_name) <= 200),
  phone text check (char_length(phone) <= 30),
  role text not null default 'client' check (role in ('client', 'owner')),
  created_at timestamptz not null default now()
);

-- Private schema: not exposed through the API.
create schema if not exists private;
grant usage on schema private to authenticated;

-- Owner check used by policies. Security definer avoids a policy loop on profiles.
create function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'owner'
  );
$$;
revoke all on function private.is_owner() from public;
grant execute on function private.is_owner() to authenticated;

-- Creates the profile at sign-up. Role is never read from metadata, so everyone starts as client.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(new.raw_user_meta_data ->> 'full_name', 200)
  );
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Access: no one by default. Signed-in users read rows (policies below) and edit only name and phone.
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

create policy "read own profile" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "owner reads all profiles" on public.profiles
  for select to authenticated
  using ((select private.is_owner()));

create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));