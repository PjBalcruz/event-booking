begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

select 'new users are clients' as test, (count(*) = 2 and bool_and(role = 'client')) as pass from public.profiles;

-- act as client A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

select 'client A sees only own row' as test, (count(*) = 1) as pass from public.profiles;

update public.profiles set full_name = 'Test A' where id = '00000000-0000-0000-0000-00000000000a';
select 'client A can edit own name' as test, (full_name = 'Test A') as pass from public.profiles;

do $$
begin
  update public.profiles set role = 'owner' where id = '00000000-0000-0000-0000-00000000000a';
  raise exception 'FAIL: client changed own role';
exception when insufficient_privilege then
  raise notice 'PASS: client cannot change own role';
end $$;

-- act as Owner B
reset role;
update public.profiles set role = 'owner' where id = '00000000-0000-0000-0000-00000000000b';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

select 'owner B sees all rows' as test, (count(*) = 2) as pass from public.profiles;

rollback;