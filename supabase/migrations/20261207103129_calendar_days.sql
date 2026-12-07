-- One row per taken day. The primary key is what stops two bookings on one day.
create table public.calendar_days (
  day date primary key,
  kind text not null check (kind in ('booking', 'block')),
  -- The foreign key to bookings is added in the migration that creates bookings (M3).
  booking_id uuid unique,
  note text check (char_length(note) <= 200),
  created_by uuid references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  check ((kind = 'booking') = (booking_id is not null))
);

alter table public.calendar_days enable row level security;
revoke all on public.calendar_days from anon, authenticated;
grant select on public.calendar_days to authenticated;

create policy "owner reads calendar" on public.calendar_days
  for select to authenticated
  using ((select private.is_owner()));

-- Visitors may learn which dates are taken, and nothing else.
create function public.get_unavailable_dates(p_from date, p_to date)
returns setof date
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid date range' using errcode = '22023';
  end if;
  return query
    select d.day from public.calendar_days d
    where d.day between p_from and p_to
    order by d.day;
end;
$$;

revoke all on function public.get_unavailable_dates(date, date) from public, anon, authenticated;
grant execute on function public.get_unavailable_dates(date, date) to anon, authenticated;