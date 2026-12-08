-- Demo data only. Runs on local `supabase db reset`. Fake names and prices.
insert into public.service_areas (name) values
  ('Demo City North'),
  ('Demo City South')
on conflict (name) do nothing;

insert into public.packages (name, slug, event_type, description, inclusions, price_centavos, is_active) values
  ('Little Star Birthday', 'little-star-birthday', 'birthday',
   'Balloon and backdrop setup for a small kids party.',
   array['Balloon garland', 'Themed backdrop', 'Cake table styling'], 450000, true),
  ('Yes Please Proposal', 'yes-please-proposal', 'proposal',
   'Private, romantic proposal setup with lights and flowers.',
   array['Fairy light arch', 'Flower petals', 'Candle lanterns', 'Seating for two'], 800000, true),
  ('Garden Wedding Styling', 'garden-wedding-styling', 'wedding',
   'Aisle, arch and table styling for a small wedding.',
   array['Floral arch', 'Aisle decor', 'Head table styling', 'Setup and teardown'], 2500000, true),
  ('Custom Celebration', 'custom-celebration', 'other',
   'Anniversaries, graduations and other events. Price depends on the quote.',
   array['Planning call', 'Custom styling'], 600000, true),
  ('Retired Demo Package', 'retired-demo-package', 'other',
   'Inactive on purpose. Visitors must not see this.',
   array[]::text[], 100000, false)
on conflict (slug) do nothing;

-- Demo taken dates, relative to today in Manila.
insert into public.calendar_days (day, kind, note)
select (now() at time zone (select timezone from public.business_settings))::date + n, 'block', 'Demo: unavailable'
from unnest(array[12, 13, 30]) as n
on conflict (day) do nothing;