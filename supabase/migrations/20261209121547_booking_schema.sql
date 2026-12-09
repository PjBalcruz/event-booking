/*
 * Booking tables and the single entry point for creating a booking.
 * Clients can only read their own rows. Nobody writes to these tables
 * directly: every change goes through a database function that checks the
 * caller, the rules and the limits in one transaction.
 */

-- The abuse limit is business data, so the Owner can change it without a code change.
alter table public.business_settings
  add column max_open_inquiries integer not null default 3
  check (max_open_inquiries between 1 and 20);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique
    default 'EB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  client_id uuid not null references public.profiles (id) on delete restrict,
  package_id uuid references public.packages (id) on delete restrict,
  -- A copy of the package as it was booked, so later price edits don't change old bookings.
  package_snapshot jsonb,
  event_type text not null check (event_type in ('birthday', 'proposal', 'wedding', 'other')),
  event_date date not null,
  start_time time not null,
  venue text not null check (char_length(venue) between 1 and 200),
  service_area_id uuid references public.service_areas (id) on delete restrict,
  contact_phone text not null check (char_length(contact_phone) between 7 and 30),
  details text not null default '' check (char_length(details) <= 2000),
  status text not null default 'inquiry'
    check (status in ('inquiry', 'quoted', 'deposit_paid', 'confirmed', 'completed', 'cancelled')),
  issue text check (issue in ('date_conflict', 'weather_emergency')),
  created_at timestamptz not null default now(),
  check ((package_id is null) = (package_snapshot is null))
);
create index bookings_client_idx on public.bookings (client_id, status);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  version_no integer not null check (version_no >= 1),
  event_date date not null,
  scope text not null check (char_length(scope) between 1 and 2000),
  total_centavos bigint not null check (total_centavos > 0),
  deposit_centavos bigint not null,
  status text not null default 'sent'
    check (status in ('sent', 'accepted', 'expired', 'superseded', 'withdrawn')),
  sent_at timestamptz not null default now(),
  deposit_due_at timestamptz not null,
  unique (booking_id, version_no),
  check (deposit_centavos > 0 and deposit_centavos <= total_centavos)
);
-- At most one open quote per booking, enforced by the database.
create unique index quotes_one_open_per_booking on public.quotes (booking_id)
  where status in ('sent', 'accepted');

-- Append-only audit trail: nobody gets update or delete rights.
create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete restrict,
  action text not null check (char_length(action) between 1 and 60),
  from_status text,
  to_status text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Kept in its own table because RLS hides rows, not columns, from clients.
create table public.owner_notes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete restrict,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.bookings enable row level security;
alter table public.quotes enable row level security;
alter table public.booking_events enable row level security;
alter table public.owner_notes enable row level security;

revoke all on public.bookings, public.quotes, public.booking_events, public.owner_notes
  from anon, authenticated;
grant select on public.bookings, public.quotes, public.booking_events, public.owner_notes
  to authenticated;

create policy "client reads own bookings" on public.bookings
  for select to authenticated using (client_id = (select auth.uid()));
create policy "owner reads all bookings" on public.bookings
  for select to authenticated using ((select private.is_owner()));

create policy "client reads own quotes" on public.quotes
  for select to authenticated
  using (exists (select 1 from public.bookings b
                 where b.id = quotes.booking_id and b.client_id = (select auth.uid())));
create policy "owner reads all quotes" on public.quotes
  for select to authenticated using ((select private.is_owner()));

create policy "owner reads audit trail" on public.booking_events
  for select to authenticated using ((select private.is_owner()));
create policy "owner reads notes" on public.owner_notes
  for select to authenticated using ((select private.is_owner()));

/*
 * Creates an inquiry for the signed-in client. It locks the client's profile
 * row first, so two requests sent at the same moment cannot both pass the
 * open-inquiry limit. Notice period, date availability and the limit all come
 * from the settings or the calendar table. Errors use short codes that the
 * app maps to friendly messages, so raw database errors never reach the user.
 */
create function private.create_booking(
  p_package_id uuid, p_event_type text, p_event_date date, p_start_time time,
  p_venue text, p_service_area_id uuid, p_contact_phone text, p_details text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  s public.business_settings;
  v_pkg public.packages;
  v_type text := p_event_type;
  v_snapshot jsonb;
  v_open integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_event_date is null or p_start_time is null then
    raise exception 'INVALID_INPUT';
  end if;

  perform 1 from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into s from public.business_settings;

  if p_event_date < (now() at time zone s.timezone)::date + s.min_notice_days then
    raise exception 'TOO_SOON';
  end if;
  if exists (select 1 from public.calendar_days where day = p_event_date) then
    raise exception 'DATE_TAKEN';
  end if;

  select count(*) into v_open from public.bookings
    where client_id = v_uid and status in ('inquiry', 'quoted');
  if v_open >= s.max_open_inquiries then
    raise exception 'TOO_MANY_OPEN';
  end if;

  if p_package_id is not null then
    select * into v_pkg from public.packages where id = p_package_id and is_active;
    if not found then
      raise exception 'PACKAGE_NOT_FOUND';
    end if;
    v_type := v_pkg.event_type;
    v_snapshot := jsonb_build_object(
      'name', v_pkg.name, 'slug', v_pkg.slug,
      'price_centavos', v_pkg.price_centavos, 'inclusions', to_jsonb(v_pkg.inclusions));
  end if;

  if p_service_area_id is not null
     and not exists (select 1 from public.service_areas where id = p_service_area_id and is_active) then
    raise exception 'AREA_NOT_FOUND';
  end if;

  insert into public.bookings (client_id, package_id, package_snapshot, event_type, event_date,
                               start_time, venue, service_area_id, contact_phone, details)
  values (v_uid, p_package_id, v_snapshot, v_type, p_event_date, p_start_time,
          p_venue, p_service_area_id, p_contact_phone, coalesce(p_details, ''))
  returning id into v_id;

  insert into public.booking_events (booking_id, actor_id, action, to_status)
  values (v_id, v_uid, 'created', 'inquiry');

  return v_id;
end;
$$;

-- Thin public wrapper so the Data API can call it. The privileged work stays in the private schema.
create function public.create_booking(
  p_package_id uuid, p_event_type text, p_event_date date, p_start_time time,
  p_venue text, p_service_area_id uuid, p_contact_phone text, p_details text
) returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_booking(p_package_id, p_event_type, p_event_date, p_start_time,
                                p_venue, p_service_area_id, p_contact_phone, p_details);
$$;

revoke all on function private.create_booking(uuid, text, date, time, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function private.create_booking(uuid, text, date, time, text, uuid, text, text)
  to authenticated;
revoke all on function public.create_booking(uuid, text, date, time, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_booking(uuid, text, date, time, text, uuid, text, text)
  to authenticated;