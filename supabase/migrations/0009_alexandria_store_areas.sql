-- 0009: the three prototype stores move from Cairo areas to Alexandria, where the pilot is planned.
-- NOT YET APPLIED to the live project (needs the project owner's approval).
update public.stores s set area_en = v.en, area_ar = v.ar
from (values
  ('store-a', 'Smouha', 'سموحة'),
  ('store-b', 'Bahary', 'بحري'),
  ('store-c', 'Sidi Gaber', 'سيدي جابر')
) v(slug, en, ar)
where s.slug = v.slug;
