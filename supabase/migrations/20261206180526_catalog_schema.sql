-- Business settings: exactly one row (the id can only ever be true).
create table public.business_settings (
  id boolean primary key default true check (id),
  name text not null check (char_length(name) between 1 and 120),
  timezone text not null default 'Asia/Manila',
  currency text not null default 'PHP' check (currency = 'PHP'),
  min_notice_days integer not null default 7 check (min_notice_days >= 0),
  deposit_deadline_hours integer not null default 48 check (deposit_deadline_hours > 0)
);
insert into public.business_settings (name) values ('Demo Event Styling');

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  event_type text not null check (event_type in ('birthday', 'proposal', 'wedding', 'other')),
  description text not null default '' check (char_length(description) <= 2000),
  inclusions text[] not null default '{}' check (cardinality(inclusions) <= 30),
  price_centavos bigint not null check (price_centavos >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.package_photos (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.packages (id) on delete restrict,
  path text not null check (char_length(path) <= 300),
  alt_text text not null check (char_length(alt_text) between 1 and 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index package_photos_package_idx on public.package_photos (package_id, sort_order);

-- Policy rules must hold five whole numbers, and full refunds must need more notice than partial ones.
create function private.policy_rules_valid(rules jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(rules) = 'object'
    and jsonb_typeof(rules -> 'full_refund_days') = 'number'
    and jsonb_typeof(rules -> 'partial_refund_days') = 'number'
    and jsonb_typeof(rules -> 'partial_refund_pct') = 'number'
    and jsonb_typeof(rules -> 'free_reschedule_notice_days') = 'number'
    and jsonb_typeof(rules -> 'free_reschedule_count') = 'number'
    and (rules ->> 'full_refund_days') ~ '^[0-9]{1,4}$'
    and (rules ->> 'partial_refund_days') ~ '^[0-9]{1,4}$'
    and (rules ->> 'partial_refund_pct') ~ '^[0-9]{1,3}$'
    and (rules ->> 'free_reschedule_notice_days') ~ '^[0-9]{1,4}$'
    and (rules ->> 'free_reschedule_count') ~ '^[0-9]{1,2}$'
    and (rules ->> 'full_refund_days')::int > (rules ->> 'partial_refund_days')::int
    and (rules ->> 'partial_refund_pct')::int <= 100,
    false
  );
$$;

create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  version integer not null unique check (version > 0),
  body text not null check (char_length(body) between 1 and 10000),
  rules jsonb not null check (private.policy_rules_valid(rules)),
  published_at timestamptz not null default now(),
  published_by uuid references public.profiles (id) on delete restrict
);

-- Access: grants first, then row security on top.
alter table public.business_settings enable row level security;
alter table public.service_areas enable row level security;
alter table public.packages enable row level security;
alter table public.package_photos enable row level security;
alter table public.policy_versions enable row level security;

revoke all on public.business_settings, public.service_areas, public.packages,
  public.package_photos, public.policy_versions from anon, authenticated;

grant select on public.business_settings, public.service_areas, public.packages,
  public.package_photos, public.policy_versions to anon, authenticated;
grant update on public.business_settings to authenticated;
grant insert, update on public.service_areas, public.packages to authenticated;
grant insert, update, delete on public.package_photos to authenticated;
grant insert on public.policy_versions to authenticated;

-- Business settings: everyone reads, the Owner updates.
create policy "anyone reads settings" on public.business_settings
  for select to anon, authenticated using (true);
create policy "owner updates settings" on public.business_settings
  for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- Service areas: visitors see active ones, the Owner sees and edits all.
create policy "visitors read active areas" on public.service_areas
  for select to anon using (is_active);
create policy "signed-in users read areas" on public.service_areas
  for select to authenticated using (is_active or (select private.is_owner()));
create policy "owner adds areas" on public.service_areas
  for insert to authenticated with check ((select private.is_owner()));
create policy "owner edits areas" on public.service_areas
  for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- Packages: same pattern. No delete grant exists, so packages can only be deactivated.
create policy "visitors read active packages" on public.packages
  for select to anon using (is_active);
create policy "signed-in users read packages" on public.packages
  for select to authenticated using (is_active or (select private.is_owner()));
create policy "owner adds packages" on public.packages
  for insert to authenticated with check ((select private.is_owner()));
create policy "owner edits packages" on public.packages
  for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- Photos: visible whenever their package is visible (the packages rules above filter the lookup).
create policy "visitors read visible photos" on public.package_photos
  for select to anon
  using (exists (select 1 from public.packages p where p.id = package_photos.package_id));
create policy "signed-in users read visible photos" on public.package_photos
  for select to authenticated
  using (exists (select 1 from public.packages p where p.id = package_photos.package_id));
create policy "owner adds photos" on public.package_photos
  for insert to authenticated with check ((select private.is_owner()));
create policy "owner edits photos" on public.package_photos
  for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner removes photos" on public.package_photos
  for delete to authenticated using ((select private.is_owner()));

-- Policy versions: everyone reads, only the Owner adds, nobody edits or deletes.
create policy "anyone reads policies" on public.policy_versions
  for select to anon, authenticated using (true);
create policy "owner publishes policies" on public.policy_versions
  for insert to authenticated
  with check ((select private.is_owner()) and published_by = (select auth.uid()));