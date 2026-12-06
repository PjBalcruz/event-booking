begin;

insert into private.signup_allowlist (email) values ('tester@example.test');

select 'listed google user allowed' as test,
  (private.hook_signup_allowlist('{"user":{"email":"Tester@Example.test","app_metadata":{"provider":"google"}}}'::jsonb) = '{}'::jsonb) as pass;

select 'unlisted google user refused' as test,
  (private.hook_signup_allowlist('{"user":{"email":"other@example.test","app_metadata":{"provider":"google"}}}'::jsonb) ? 'error') as pass;

select 'listed email on password signup refused' as test,
  (private.hook_signup_allowlist('{"user":{"email":"tester@example.test","app_metadata":{"provider":"email"}}}'::jsonb) ? 'error') as pass;

select 'anonymous refused' as test,
  (private.hook_signup_allowlist('{"user":{"app_metadata":{"provider":"anonymous"}}}'::jsonb) ? 'error') as pass;

select 'empty request refused' as test,
  (private.hook_signup_allowlist('{}'::jsonb) ? 'error') as pass;

select 'API roles cannot run the hook' as test,
  (not has_function_privilege('anon', 'private.hook_signup_allowlist(jsonb)', 'execute')
   and not has_function_privilege('authenticated', 'private.hook_signup_allowlist(jsonb)', 'execute')) as pass;

select 'auth service can run the hook' as test,
  has_function_privilege('supabase_auth_admin', 'private.hook_signup_allowlist(jsonb)', 'execute') as pass;

rollback;