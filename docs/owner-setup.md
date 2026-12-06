# Owner setup

The Owner is the one account that can see and manage everything. There is exactly one Owner.
The role is stored in the `profiles` table, not in the sign-in token, so a change takes effect
on the account's next request.

Run every SQL step in the Supabase dashboard's SQL Editor (it runs with full rights).
Never put a real email address in a file in this repository. It is public.

## Steps

1. Add the Owner's Google email to the tester list. This is needed on the demo project only.
   Use lowercase.

   ```sql
   insert into private.signup_allowlist (email) values ('<owner-email>');
   ```

2. Sign in once with that Google account on the app. This creates the profile as a `client`.

3. Promote the profile to Owner:

   ```sql
   update public.profiles set role = 'owner' where email = '<owner-email>';
   ```

4. Check that exactly one Owner exists and it is the right account:

   ```sql
   select email, role from public.profiles where role = 'owner';
   ```

## Undo

```sql
update public.profiles set role = 'client' where email = '<owner-email>';
```

## Rules

- Only run these steps from the dashboard. Clients cannot change their own role (a database
  test checks this).
- Keep one Owner. If the Owner account changes, demote the old one first.
- Local development: use your own Gmail the same way, but skip step 1 because the tester list
  hook is off on the local setup.