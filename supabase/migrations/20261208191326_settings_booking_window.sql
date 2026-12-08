-- How many days ahead the availability page shows. Editable by the Owner.
alter table public.business_settings
  add column booking_window_days integer not null default 60
  check (booking_window_days between 1 and 365);