-- Mouna AI · 0005 prediction engine (models 1 and 2)
-- The same formulas live in engine/engine.py; tests/test_parity.py checks both give the same days.
--   model 2 (usual use):  baseline = sum over members of the norm for their age group and sex × habit (1.0 for now)
--   observed:             mean over the last ≤5 finished packs of (pack amount ÷ days from added to finished)
--   blend:                w = n / (n + k), k = 3;  rate = w × observed + (1 − w) × baseline
--   model 1 (run-out):    days = remaining ÷ rate

create or replace function public.engine_blend(p_baseline numeric, p_observed numeric, p_n int, p_k numeric default 3)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_n, 0) = 0 or p_observed is null then p_baseline
    when p_baseline is null then p_observed
    else (p_n::numeric / (p_n + p_k)) * p_observed + (1 - p_n::numeric / (p_n + p_k)) * p_baseline
  end
$$;

create or replace function public.engine_days(p_remaining numeric, p_rate numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case when p_rate is null or p_rate <= 0 or p_remaining is null then null
              else round(p_remaining / p_rate, 2) end
$$;

-- model 2: what a household like yours usually uses per day
create or replace function private.engine_baseline(p_household uuid, p_product int, p_habit numeric default 1.0)
returns numeric language sql stable security definer set search_path = '' as $$
  select case when count(n.id) = 0 then null else sum(n.daily_amount) * p_habit end
  from public.household_members m
  join public.consumption_norms n
    on n.product_id = p_product and n.age_group = m.age_group and n.sex = m.sex
   and n.version = (select max(version) from public.consumption_norms where product_id = p_product)
  where m.household_id = p_household
$$;

-- what this household actually used, from its last five finished packs
create or replace function private.engine_observed(p_household uuid, p_product int, out rate numeric, out n int)
language sql stable security definer set search_path = '' as $$
  select avg(initial_qty / greatest(extract(epoch from (finished_at - added_at)) / 86400.0, 1)),
         count(*)::int
  from (select initial_qty, added_at, finished_at from public.pantry_items
        where household_id = p_household and product_id = p_product and finished_at is not null
          and not exists (select 1 from public.consumption_events e where e.pantry_item_id = pantry_items.id and e.kind = 'thrown')
        order by finished_at desc limit 5) last5
$$;

-- days until each product in your pantry runs out
create or replace function public.pantry_predictions()
returns table (product_id int, remaining numeric, base_unit text, baseline numeric, observed numeric, n_packs int,
               rate numeric, days_left numeric, basis text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare hid uuid := private.my_household_id();
begin
  if hid is null then return; end if;
  return query
  with stock as (
    select p.product_id, sum(p.quantity) as remaining, min(p.base_unit) as base_unit
    from public.pantry_items p where p.household_id = hid and p.finished_at is null
    group by p.product_id
  ), calc as (
    select s.product_id, s.remaining, s.base_unit,
           private.engine_baseline(hid, s.product_id) as baseline,
           (private.engine_observed(hid, s.product_id)).*
    from stock s
  )
  select c.product_id, c.remaining, c.base_unit, round(c.baseline, 4), round(c.rate, 4), c.n,
         round(public.engine_blend(c.baseline, c.rate, c.n), 4),
         public.engine_days(c.remaining, public.engine_blend(c.baseline, c.rate, c.n)),
         case when public.engine_blend(c.baseline, c.rate, c.n) is null or public.engine_blend(c.baseline, c.rate, c.n) <= 0 then 'no_data'
              when c.n = 0 then 'similar_homes' else 'learning' end
  from calc c;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
