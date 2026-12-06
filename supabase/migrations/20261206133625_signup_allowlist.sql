-- Demo-only tester list. Lives in the private schema, so the API never exposes it.
create table private.signup_allowlist (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- Before User Created hook: allow only Google sign-ups from listed emails.
create function private.hook_signup_allowlist(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_email text := lower(event -> 'user' ->> 'email');
  provider text := event -> 'user' -> 'app_metadata' ->> 'provider';
begin
  if provider = 'google'
     and user_email is not null
     and exists (select 1 from private.signup_allowlist where email = user_email) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Sign-ups are limited to invited testers.'
    )
  );
end;
$$;

grant usage on schema private to supabase_auth_admin;
grant execute on function private.hook_signup_allowlist(jsonb) to supabase_auth_admin;
revoke execute on function private.hook_signup_allowlist(jsonb) from authenticated, anon, public;