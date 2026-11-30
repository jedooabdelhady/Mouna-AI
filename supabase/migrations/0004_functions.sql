-- 0004_functions.sql
-- All RPC functions + the engine_predict stub.
-- Conventions:
--   * parameters are prefixed p_ (supabase.rpc('name', { p_x }))
--   * read-only functions are security invoker (RLS applies)
--   * functions that write several tables are security definer, set search_path = '',
--     use fully-qualified names and check auth.uid(), role and household/store themselves
--   * errors: raise P0001 with message = <code>, detail = JSON text (see private.fail)

-- ===========================================================================
-- Private helpers (not exposed; called from definer functions)
-- ===========================================================================

-- Signed-in user id or not_signed_in.
create or replace function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare v uuid := auth.uid();
begin
  if v is null then perform private.fail('not_signed_in'); end if;
  return v;
end;
$$;

-- Signed-in customer id or not_signed_in / not_allowed.
create or replace function private.require_customer()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_role text;
begin
  select p.role into v_role from public.profiles p where p.id = v_uid;
  if v_role is distinct from 'customer' then
    perform private.fail('not_allowed', jsonb_build_object('reason', 'customers_only'));
  end if;
  return v_uid;
end;
$$;

-- Household id of the signed-in customer or no_household.
create or replace function private.require_household()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_hh uuid;
begin
  perform private.require_customer();
  v_hh := private.my_household_id();
  if v_hh is null then perform private.fail('no_household'); end if;
  return v_hh;
end;
$$;

-- New unique invite code MNA-XXXX from A-H J-N P-Z 2-9 (no I, O, 0, 1).
create or replace function private.new_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := 'MNA-';
    for i in 1..4 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households h where h.invite_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Validate one member object {display_name, sex, age_group}; raises invalid_input.
create or replace function private.check_member(p_member jsonb, p_adult_only boolean, p_path text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text;
begin
  if p_member is null or jsonb_typeof(p_member) <> 'object' then
    perform private.fail('invalid_input', jsonb_build_object('field', p_path, 'reason', 'must be an object'));
  end if;
  v_name := trim(p_member ->> 'display_name');
  if v_name is null or length(v_name) < 1 or length(v_name) > 60 then
    perform private.fail('invalid_input', jsonb_build_object('field', p_path || '.display_name', 'reason', '1-60 characters'));
  end if;
  if coalesce(p_member ->> 'sex', '') not in ('male', 'female') then
    perform private.fail('invalid_input', jsonb_build_object('field', p_path || '.sex', 'reason', 'male or female'));
  end if;
  if coalesce(p_member ->> 'age_group', '') not in ('child', 'teen', 'adult', 'older_adult') then
    perform private.fail('invalid_input', jsonb_build_object('field', p_path || '.age_group', 'reason', 'child, teen, adult or older_adult'));
  end if;
  if p_adult_only and p_member ->> 'age_group' not in ('adult', 'older_adult') then
    perform private.fail('invalid_input', jsonb_build_object('field', p_path || '.age_group', 'reason', 'account holder must be adult or older_adult'));
  end if;
end;
$$;

-- Household + members as JSON.
create or replace function private.household_json(p_household_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', h.id,
    'name', h.name,
    'type', h.type,
    'invite_code', h.invite_code,
    'owner_id', h.owner_id,
    'created_at', h.created_at,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'user_id', m.user_id, 'display_name', m.display_name,
        'sex', m.sex, 'age_group', m.age_group, 'created_at', m.created_at
      ) order by m.created_at, m.id)
      from public.household_members m where m.household_id = h.id
    ), '[]'::jsonb)
  )
  from public.households h
  where h.id = p_household_id;
$$;

-- ===========================================================================
-- Households
-- ===========================================================================

create or replace function public.create_household(
  p_name text,
  p_type text,
  p_self jsonb,
  p_members jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_customer();
  v_name text := trim(p_name);
  v_members jsonb := coalesce(p_members, '[]'::jsonb);
  v_hh uuid;
  v_member jsonb;
  v_i int := 0;
begin
  if exists (select 1 from public.household_members m where m.user_id = v_uid) then
    perform private.fail('already_in_household');
  end if;
  if v_name is null or length(v_name) < 1 or length(v_name) > 80 then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_name', 'reason', '1-80 characters'));
  end if;
  if p_type is null or p_type not in ('individual', 'shared') then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_type', 'reason', 'individual or shared'));
  end if;
  perform private.check_member(p_self, true, 'p_self');
  if jsonb_typeof(v_members) <> 'array' then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_members', 'reason', 'must be an array'));
  end if;
  if p_type = 'individual' and jsonb_array_length(v_members) > 0 then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_members', 'reason', 'must be empty for individual'));
  end if;
  if jsonb_array_length(v_members) > 20 then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_members', 'reason', 'at most 20 members'));
  end if;
  for v_member in select * from jsonb_array_elements(v_members) loop
    perform private.check_member(v_member, false, 'p_members[' || v_i || ']');
    v_i := v_i + 1;
  end loop;

  insert into public.households (name, type, invite_code, owner_id)
  values (v_name, p_type, private.new_invite_code(), v_uid)
  returning id into v_hh;

  insert into public.household_members (household_id, user_id, display_name, sex, age_group)
  values (v_hh, v_uid, trim(p_self ->> 'display_name'), p_self ->> 'sex', p_self ->> 'age_group');

  insert into public.household_members (household_id, user_id, display_name, sex, age_group, created_at)
  select v_hh, null, trim(e.value ->> 'display_name'), e.value ->> 'sex', e.value ->> 'age_group',
         now() + (e.ordinality * interval '1 microsecond')
  from jsonb_array_elements(v_members) with ordinality as e;

  return private.household_json(v_hh);
exception
  when unique_violation then
    -- race: the caller joined/created another household at the same time
    perform private.fail('already_in_household');
end;
$$;

-- Join a shared household. With p_member_id the caller claims an existing member
-- row (one without an account) instead of adding a new one.
create or replace function public.join_household(
  p_invite_code text,
  p_display_name text,
  p_sex text,
  p_age_group text,
  p_member_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_customer();
  v_hh public.households;
  v_member jsonb := jsonb_build_object('display_name', p_display_name, 'sex', p_sex, 'age_group', p_age_group);
begin
  if exists (select 1 from public.household_members m where m.user_id = v_uid) then
    perform private.fail('already_in_household');
  end if;

  select h.* into v_hh from public.households h where h.invite_code = upper(trim(coalesce(p_invite_code, '')));
  if v_hh.id is null then
    perform private.fail('invalid_invite_code');
  end if;
  if v_hh.type <> 'shared' then
    perform private.fail('household_not_joinable');
  end if;

  perform private.check_member(v_member, false, 'member');

  if p_member_id is not null then
    update public.household_members m
       set user_id = v_uid,
           display_name = trim(p_display_name),
           sex = p_sex,
           age_group = p_age_group
     where m.id = p_member_id and m.household_id = v_hh.id and m.user_id is null;
    if not found then
      perform private.fail('invalid_input', jsonb_build_object('field', 'p_member_id', 'reason', 'not an unclaimed member of this household'));
    end if;
  else
    insert into public.household_members (household_id, user_id, display_name, sex, age_group)
    values (v_hh.id, v_uid, trim(p_display_name), p_sex, p_age_group);
  end if;

  return private.household_json(v_hh.id);
exception
  when unique_violation then
    perform private.fail('already_in_household');
end;
$$;

-- ===========================================================================
-- Best price
-- ===========================================================================

create or replace function public.compare_product(p_product_id uuid)
returns table (
  store_id uuid,
  store_slug text,
  store_name_en text,
  store_name_ar text,
  store_area text,
  store_product_id uuid,
  pack_size numeric,
  pack_label_en text,
  pack_label_ar text,
  price_egp numeric,
  unit_price numeric,
  base_unit text,
  delivery_fee numeric,
  delivery_min int,
  delivery_max int,
  available boolean,
  rank int,
  is_cheapest boolean,
  saving_per_unit numeric,
  saving_per_pack numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with sp_rows as (
    select
      s.id as store_id, s.slug, s.name_en as s_name_en, s.name_ar as s_name_ar, s.area,
      sp.id as sp_id, sp.pack_size, sp.pack_label_en, sp.pack_label_ar, sp.price_egp,
      sp.price_egp / sp.pack_size as unit_exact,
      p.base_unit, s.delivery_fee, s.delivery_min, s.delivery_max,
      (sp.is_available and sp.stock_qty > 0 and s.is_active) as available
    from public.store_products sp
    join public.stores s on s.id = sp.store_id
    join public.products p on p.id = sp.product_id
    where sp.product_id = p_product_id
  ),
  ranked as (
    select r.*,
      case when r.available then
        row_number() over (
          partition by r.available
          order by r.unit_exact, r.delivery_fee, r.delivery_max, r.slug
        )
      end as rnk,
      max(r.unit_exact) filter (where r.available) over () as max_unit
    from sp_rows r
  )
  select
    r.store_id, r.slug, r.s_name_en, r.s_name_ar, r.area,
    r.sp_id, r.pack_size, r.pack_label_en, r.pack_label_ar, r.price_egp,
    round(r.unit_exact, 4), r.base_unit, r.delivery_fee, r.delivery_min, r.delivery_max,
    r.available,
    r.rnk::int,
    coalesce(r.rnk = 1, false),
    case when r.available then round(r.max_unit - r.unit_exact, 4) end,
    case when r.available then round((r.max_unit - r.unit_exact) * r.pack_size, 2) end
  from ranked r
  order by r.available desc, r.rnk nulls last, r.unit_exact, r.slug;
$$;

-- ===========================================================================
-- Cart
-- ===========================================================================

-- The household's cart split into one section per store, plus the
-- consolidation suggestion. Read-only.
create or replace function public.cart_summary()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_hh uuid;
  v_result jsonb;
begin
  if auth.uid() is null then perform private.fail('not_signed_in'); end if;
  v_hh := private.my_household_id();
  if v_hh is null then perform private.fail('no_household'); end if;

  with lines as (
    select
      ci.id as cart_item_id, ci.store_product_id, ci.qty, ci.created_at,
      sp.store_id, sp.product_id, sp.pack_size, sp.pack_label_en, sp.pack_label_ar,
      sp.price_egp, sp.stock_qty, sp.is_available,
      p.key, p.name_en, p.name_ar, p.base_unit, p.image_path,
      s.slug, s.name_en as s_name_en, s.name_ar as s_name_ar, s.area,
      s.delivery_fee, s.delivery_min, s.delivery_max, s.is_active
    from public.cart_items ci
    join public.store_products sp on sp.id = ci.store_product_id
    join public.products p on p.id = sp.product_id
    join public.stores s on s.id = sp.store_id
    where ci.household_id = v_hh
  ),
  sections as (
    select
      l.store_id, l.slug, l.s_name_en, l.s_name_ar, l.area,
      l.delivery_fee, l.delivery_min, l.delivery_max,
      count(*)::int as items_count,
      sum(l.price_egp * l.qty) as subtotal,
      jsonb_agg(jsonb_build_object(
        'cart_item_id', l.cart_item_id,
        'store_product_id', l.store_product_id,
        'product_id', l.product_id,
        'key', l.key,
        'name_en', l.name_en,
        'name_ar', l.name_ar,
        'image_path', l.image_path,
        'base_unit', l.base_unit,
        'pack_size', l.pack_size,
        'pack_label_en', l.pack_label_en,
        'pack_label_ar', l.pack_label_ar,
        'qty', l.qty,
        'unit_price', l.price_egp,
        'line_total', l.price_egp * l.qty,
        'available', (l.is_available and l.is_active and l.stock_qty >= l.qty),
        'stock_qty', l.stock_qty
      ) order by l.created_at, l.key) as items
    from lines l
    group by l.store_id, l.slug, l.s_name_en, l.s_name_ar, l.area, l.delivery_fee, l.delivery_min, l.delivery_max
  ),
  ordered as (
    select s.*, row_number() over (order by s.items_count desc, s.subtotal desc, s.slug) as pos
    from sections s
  ),
  main as (
    select o.* from ordered o
    where o.pos = 1 and (select count(*) from ordered) > 1
  ),
  cand as (
    select
      l.store_id as from_store_id,
      l.product_id,
      l.store_product_id as from_spid,
      l.qty,
      l.price_egp as from_price,
      msp.id as to_spid,
      msp.price_egp as to_price,
      case when msp.id is not null then ceil(l.qty * l.pack_size / msp.pack_size)::int end as needed_qty,
      coalesce(
        msp.is_available and ms.is_active
        and msp.stock_qty >= ceil(l.qty * l.pack_size / msp.pack_size)::int + coalesce(mc.qty, 0),
        false
      ) as ok
    from lines l
    cross join main m
    left join public.store_products msp on msp.store_id = m.store_id and msp.product_id = l.product_id
    left join public.stores ms on ms.id = m.store_id
    left join lines mc on mc.store_product_id = msp.id
    where l.store_id <> m.store_id
  ),
  moves as (
    select
      c.from_store_id,
      o.pos,
      bool_and(c.ok) as all_ok,
      jsonb_agg(jsonb_build_object(
        'product_id', c.product_id,
        'from_store_product_id', c.from_spid,
        'to_store_product_id', c.to_spid,
        'qty', c.qty,
        'needed_qty', c.needed_qty,
        'from_price', c.from_price,
        'to_price', c.to_price
      ) order by c.product_id) as items,
      sum(c.to_price * c.needed_qty) - sum(c.from_price * c.qty) as price_diff,
      o.delivery_fee as delivery_saved
    from cand c
    join ordered o on o.store_id = c.from_store_id
    group by c.from_store_id, o.pos, o.delivery_fee
  )
  select jsonb_build_object(
    'cart_signature', md5(coalesce(
      (select string_agg(l.store_product_id::text || ':' || l.qty, ',' order by l.store_product_id::text) from lines l),
      '')),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'store_id', o.store_id,
        'store_slug', o.slug,
        'store_name_en', o.s_name_en,
        'store_name_ar', o.s_name_ar,
        'store_area', o.area,
        'delivery_fee', o.delivery_fee,
        'delivery_min', o.delivery_min,
        'delivery_max', o.delivery_max,
        'items', o.items,
        'items_count', o.items_count,
        'subtotal', o.subtotal,
        'total', o.subtotal + o.delivery_fee
      ) order by o.pos)
      from ordered o), '[]'::jsonb),
    'grand_total', coalesce((select sum(o.subtotal + o.delivery_fee) from ordered o), 0),
    'suggestion', (
      select case when count(*) > 0 then jsonb_build_object(
        'main_store_id', (select m.store_id from main m),
        'moves', jsonb_agg(jsonb_build_object(
          'from_store_id', mv.from_store_id,
          'items', mv.items,
          'price_diff', mv.price_diff,
          'delivery_saved', mv.delivery_saved,
          'net', mv.price_diff - mv.delivery_saved
        ) order by mv.pos)
      ) end
      from moves mv
      where mv.all_ok
    )
  ) into v_result;

  return v_result;
end;
$$;

-- Move a whole store section of the cart to another store (after re-checking
-- every item exists there, is available and has enough stock). Returns the new cart_summary().
create or replace function public.move_cart_section(p_from_store uuid, p_to_store uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_customer();
  v_hh uuid := private.require_household();
  v_line record;
  v_to_active boolean;
  v_count int := 0;
begin
  if p_from_store is null or p_to_store is null or p_from_store = p_to_store then
    perform private.fail('invalid_input', jsonb_build_object('reason', 'two different stores are required'));
  end if;

  select s.is_active into v_to_active from public.stores s where s.id = p_to_store;
  if v_to_active is null then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_to_store', 'reason', 'unknown store'));
  end if;

  -- lock the whole household cart (prevents concurrent edits while moving)
  perform 1 from public.cart_items ci where ci.household_id = v_hh order by ci.id for update;

  for v_line in
    select ci.id as cart_item_id, ci.qty, sp.product_id, sp.pack_size, p.key,
           tsp.id as to_spid, tsp.pack_size as to_pack, tsp.is_available as to_available,
           tsp.stock_qty as to_stock,
           (select c2.qty from public.cart_items c2 where c2.household_id = v_hh and c2.store_product_id = tsp.id) as existing_qty
    from public.cart_items ci
    join public.store_products sp on sp.id = ci.store_product_id
    join public.products p on p.id = sp.product_id
    left join public.store_products tsp on tsp.store_id = p_to_store and tsp.product_id = sp.product_id
    where ci.household_id = v_hh and sp.store_id = p_from_store
    order by ci.id
  loop
    v_count := v_count + 1;
    if v_line.to_spid is null or not v_line.to_available or not v_to_active then
      perform private.fail('item_unavailable', jsonb_build_object('product_key', v_line.key, 'store_id', p_to_store));
    end if;
    if v_line.to_stock < ceil(v_line.qty * v_line.pack_size / v_line.to_pack)::int + coalesce(v_line.existing_qty, 0) then
      perform private.fail('not_enough_stock', jsonb_build_object(
        'product_key', v_line.key, 'store_id', p_to_store,
        'requested', ceil(v_line.qty * v_line.pack_size / v_line.to_pack)::int + coalesce(v_line.existing_qty, 0),
        'available', v_line.to_stock));
    end if;

    delete from public.cart_items ci where ci.id = v_line.cart_item_id;

    insert into public.cart_items (household_id, store_product_id, qty, added_by)
    values (v_hh, v_line.to_spid, ceil(v_line.qty * v_line.pack_size / v_line.to_pack)::int, v_uid)
    on conflict (household_id, store_product_id)
    do update set qty = public.cart_items.qty + excluded.qty;
  end loop;

  if v_count = 0 then
    perform private.fail('empty_section', jsonb_build_object('store_id', p_from_store));
  end if;

  return public.cart_summary();
end;
$$;

-- ===========================================================================
-- Orders
-- ===========================================================================

-- Order + items as JSON.
create or replace function private.order_json(p_order_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'household_id', o.household_id,
    'store_id', o.store_id,
    'store_slug', s.slug,
    'checkout_id', o.checkout_id,
    'status', o.status,
    'subtotal', o.subtotal,
    'delivery_fee', o.delivery_fee,
    'total', o.total,
    'payment_method', o.payment_method,
    'delivery_address', o.delivery_address,
    'customer_name', o.customer_name,
    'placed_at', o.placed_at,
    'updated_at', o.updated_at,
    'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', oi.id,
        'store_product_id', oi.store_product_id,
        'product_id', oi.product_id,
        'key', p.key,
        'name_en', p.name_en,
        'name_ar', p.name_ar,
        'base_unit', p.base_unit,
        'qty', oi.qty,
        'unit_price', oi.unit_price,
        'pack_size', oi.pack_size,
        'line_total', oi.unit_price * oi.qty,
        'expiry_date', oi.expiry_date
      ) order by p.key, oi.id)
      from public.order_items oi
      join public.products p on p.id = oi.product_id
      where oi.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  join public.stores s on s.id = o.store_id
  where o.id = p_order_id;
$$;

-- Place one order per store from the household cart. p_store_ids null = every
-- store in the cart. Prices, fees and totals come only from the database.
create or replace function public.place_orders(p_store_ids uuid[] default null, p_address text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_customer();
  v_hh uuid := private.require_household();
  v_address text := nullif(trim(p_address), '');
  v_checkout uuid := gen_random_uuid();
  v_name text;
  v_missing uuid;
  v_bad record;
  v_store record;
  v_order_id uuid;
  v_orders jsonb := '[]'::jsonb;
begin
  if v_address is null or length(v_address) > 500 then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_address', 'reason', 'required, at most 500 characters'));
  end if;
  if p_store_ids is not null and cardinality(p_store_ids) = 0 then
    perform private.fail('invalid_input', jsonb_build_object('field', 'p_store_ids', 'reason', 'null or a non-empty array'));
  end if;

  -- 1. lock the cart rows being ordered
  perform 1
  from public.cart_items ci
  join public.store_products sp on sp.id = ci.store_product_id
  where ci.household_id = v_hh
    and (p_store_ids is null or sp.store_id = any (p_store_ids))
  order by ci.id
  for update of ci;
  if not found then
    perform private.fail('empty_section', jsonb_build_object('reason', 'nothing to order'));
  end if;

  if p_store_ids is not null then
    select x.id into v_missing
    from unnest(p_store_ids) as x(id)
    where not exists (
      select 1 from public.cart_items ci
      join public.store_products sp on sp.id = ci.store_product_id
      where ci.household_id = v_hh and sp.store_id = x.id
    )
    limit 1;
    if v_missing is not null then
      perform private.fail('empty_section', jsonb_build_object('store_id', v_missing));
    end if;
  end if;

  -- 2. lock the store_products rows (id order avoids deadlocks)
  perform 1
  from public.store_products sp
  where sp.id in (
    select ci.store_product_id
    from public.cart_items ci
    join public.store_products sp2 on sp2.id = ci.store_product_id
    where ci.household_id = v_hh
      and (p_store_ids is null or sp2.store_id = any (p_store_ids))
  )
  order by sp.id
  for update;

  -- 3. validate availability and stock (nothing has been written yet)
  select p.key, sp.store_id, ci.qty, sp.stock_qty, (sp.is_available and s.is_active) as avail
  into v_bad
  from public.cart_items ci
  join public.store_products sp on sp.id = ci.store_product_id
  join public.stores s on s.id = sp.store_id
  join public.products p on p.id = sp.product_id
  where ci.household_id = v_hh
    and (p_store_ids is null or sp.store_id = any (p_store_ids))
    and (not (sp.is_available and s.is_active) or sp.stock_qty < ci.qty)
  order by (sp.is_available and s.is_active), p.key
  limit 1;
  if found then
    if not v_bad.avail then
      perform private.fail('item_unavailable', jsonb_build_object('product_key', v_bad.key, 'store_id', v_bad.store_id));
    else
      perform private.fail('not_enough_stock', jsonb_build_object(
        'product_key', v_bad.key, 'store_id', v_bad.store_id,
        'requested', v_bad.qty, 'available', v_bad.stock_qty));
    end if;
  end if;

  -- customer_name snapshot (the store never reads profiles)
  select coalesce(nullif(trim(pr.name), ''), m.display_name)
  into v_name
  from public.profiles pr
  left join public.household_members m on m.user_id = pr.id
  where pr.id = v_uid;

  -- 4. one order per store
  for v_store in
    select sp.store_id, s.slug, s.delivery_fee, sum(sp.price_egp * ci.qty) as subtotal
    from public.cart_items ci
    join public.store_products sp on sp.id = ci.store_product_id
    join public.stores s on s.id = sp.store_id
    where ci.household_id = v_hh
      and (p_store_ids is null or sp.store_id = any (p_store_ids))
    group by sp.store_id, s.slug, s.delivery_fee
    order by s.slug
  loop
    insert into public.orders (
      household_id, store_id, checkout_id, status, subtotal, delivery_fee, total,
      payment_method, delivery_address, customer_name, placed_by
    ) values (
      v_hh, v_store.store_id, v_checkout, 'placed', v_store.subtotal, v_store.delivery_fee,
      v_store.subtotal + v_store.delivery_fee, 'cash_on_delivery', v_address, v_name, v_uid
    )
    returning id into v_order_id;

    insert into public.order_items (order_id, store_product_id, product_id, qty, unit_price, pack_size)
    select v_order_id, sp.id, sp.product_id, ci.qty, sp.price_egp, sp.pack_size
    from public.cart_items ci
    join public.store_products sp on sp.id = ci.store_product_id
    where ci.household_id = v_hh and sp.store_id = v_store.store_id;

    update public.store_products sp
       set stock_qty = sp.stock_qty - ci.qty
      from public.cart_items ci
     where ci.household_id = v_hh
       and ci.store_product_id = sp.id
       and sp.store_id = v_store.store_id;

    delete from public.cart_items ci
     using public.store_products sp
     where sp.id = ci.store_product_id
       and ci.household_id = v_hh
       and sp.store_id = v_store.store_id;

    v_orders := v_orders || jsonb_build_array(jsonb_build_object(
      'order_id', v_order_id,
      'store_id', v_store.store_id,
      'store_slug', v_store.slug,
      'subtotal', v_store.subtotal,
      'delivery_fee', v_store.delivery_fee,
      'total', v_store.subtotal + v_store.delivery_fee
    ));
  end loop;

  return jsonb_build_object('checkout_id', v_checkout, 'orders', v_orders);
end;
$$;

-- Move an order one step forward. Store (own orders) or admin.
create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_role text;
  v_my_store uuid;
  v_order public.orders;
  v_next text;
  v_missing jsonb;
begin
  select pr.role, pr.store_id into v_role, v_my_store from public.profiles pr where pr.id = v_uid;

  select o.* into v_order from public.orders o where o.id = p_order_id for update;
  if v_order.id is null
     or not (v_role = 'admin' or (v_role = 'store' and v_order.store_id = v_my_store)) then
    perform private.fail('not_allowed');
  end if;

  v_next := case v_order.status
    when 'placed' then 'preparing'
    when 'preparing' then 'ready'
    when 'ready' then 'out_for_delivery'
    when 'out_for_delivery' then 'delivered'
  end;
  if p_status is null or p_status is distinct from v_next then
    perform private.fail('invalid_status_transition', jsonb_build_object(
      'from', v_order.status, 'to', p_status, 'expected', v_next));
  end if;

  if p_status = 'ready' then
    select jsonb_agg(oi.id order by oi.id) into v_missing
    from public.order_items oi
    where oi.order_id = p_order_id and oi.expiry_date is null;
    if v_missing is not null then
      perform private.fail('expiry_dates_missing', jsonb_build_object('order_item_ids', v_missing));
    end if;
  end if;

  update public.orders o
     set status = p_status,
         delivered_at = case when p_status = 'delivered' then now() else o.delivered_at end
   where o.id = p_order_id;

  -- delivered => every order item becomes one pantry item, same transaction
  if p_status = 'delivered' then
    insert into public.pantry_items (
      household_id, product_id, quantity, initial_quantity, base_unit, expiry_date, source, order_item_id
    )
    select v_order.household_id, oi.product_id, oi.qty * oi.pack_size, oi.qty * oi.pack_size,
           p.base_unit, oi.expiry_date, 'order', oi.id
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id;
  end if;

  return private.order_json(p_order_id);
end;
$$;

-- Cancel while placed / preparing; restores stock.
-- Allowed for: a member of the ordering household, the owning store, an admin.
create or replace function public.cancel_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_role text;
  v_my_store uuid;
  v_order public.orders;
begin
  select pr.role, pr.store_id into v_role, v_my_store from public.profiles pr where pr.id = v_uid;

  select o.* into v_order from public.orders o where o.id = p_order_id for update;
  if v_order.id is null or not (
       v_role = 'admin'
       or (v_role = 'store' and v_order.store_id = v_my_store)
       or (v_role = 'customer' and v_order.household_id = private.my_household_id())
     ) then
    perform private.fail('not_allowed');
  end if;

  if v_order.status not in ('placed', 'preparing') then
    perform private.fail('cannot_cancel', jsonb_build_object('status', v_order.status));
  end if;

  -- restore stock (lock rows in id order)
  perform 1 from public.store_products sp
  where sp.id in (select oi.store_product_id from public.order_items oi where oi.order_id = p_order_id)
  order by sp.id
  for update;

  update public.store_products sp
     set stock_qty = sp.stock_qty + x.qty
    from (
      select oi.store_product_id, sum(oi.qty) as qty
      from public.order_items oi
      where oi.order_id = p_order_id
      group by oi.store_product_id
    ) x
   where sp.id = x.store_product_id;

  update public.orders o
     set status = 'cancelled', cancelled_at = now()
   where o.id = p_order_id;

  return private.order_json(p_order_id);
end;
$$;

-- ===========================================================================
-- Pantry
-- ===========================================================================

-- Lock a pantry item of the caller's household; resolve the member.
-- p_member_id null => the caller's own member row.
create or replace function private.lock_pantry_item(p_item_id uuid, p_member_id uuid)
returns table (item public.pantry_items, member_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_customer();
  v_hh uuid := private.require_household();
  v_item public.pantry_items;
  v_member uuid;
begin
  select pi.* into v_item from public.pantry_items pi
  where pi.id = p_item_id and pi.household_id = v_hh
  for update;
  if v_item.id is null then
    perform private.fail('not_allowed', jsonb_build_object('reason', 'pantry item not in your household'));
  end if;
  if v_item.finished_at is not null or v_item.quantity <= 0 then
    perform private.fail('invalid_amount', jsonb_build_object('reason', 'item already finished'));
  end if;

  if p_member_id is null then
    select m.id into v_member from public.household_members m where m.user_id = v_uid;
  else
    select m.id into v_member from public.household_members m
    where m.id = p_member_id and m.household_id = v_hh;
    if v_member is null then
      perform private.fail('invalid_input', jsonb_build_object('field', 'p_member_id', 'reason', 'not a member of your household'));
    end if;
  end if;

  return query select v_item, v_member;
end;
$$;

create or replace function private.pantry_item_json(p_item_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select to_jsonb(pi) from public.pantry_items pi where pi.id = p_item_id;
$$;

-- Close an item: event with the remaining amount, quantity 0, finished_at now.
create or replace function private.close_pantry_item(p_item_id uuid, p_member_id uuid, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  select * into v_row from private.lock_pantry_item(p_item_id, p_member_id);

  insert into public.consumption_events (pantry_item_id, household_id, member_id, amount, kind)
  values ((v_row.item).id, (v_row.item).household_id, v_row.member_id, (v_row.item).quantity, p_kind);

  update public.pantry_items pi
     set quantity = 0, finished_at = now()
   where pi.id = p_item_id;

  return private.pantry_item_json(p_item_id);
end;
$$;

-- Use part of an item. amount >= remaining behaves exactly like finish
-- (one 'finished' event with the remaining amount).
create or replace function public.use_pantry_item(p_item_id uuid, p_amount numeric, p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  if p_amount is null or p_amount <= 0 then
    perform private.fail('invalid_amount', jsonb_build_object('reason', 'amount must be > 0'));
  end if;

  select * into v_row from private.lock_pantry_item(p_item_id, p_member_id);

  if p_amount >= (v_row.item).quantity then
    return private.close_pantry_item(p_item_id, p_member_id, 'finished');
  end if;

  insert into public.consumption_events (pantry_item_id, household_id, member_id, amount, kind)
  values ((v_row.item).id, (v_row.item).household_id, v_row.member_id, p_amount, 'used');

  update public.pantry_items pi
     set quantity = pi.quantity - p_amount
   where pi.id = p_item_id;

  return private.pantry_item_json(p_item_id);
end;
$$;

create or replace function public.finish_pantry_item(p_item_id uuid, p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.close_pantry_item(p_item_id, p_member_id, 'finished');
end;
$$;

-- Thrown away (e.g. expired).
create or replace function public.discard_pantry_item(p_item_id uuid, p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.close_pantry_item(p_item_id, p_member_id, 'thrown');
end;
$$;

-- ---------------------------------------------------------------------------
-- engine_predict: STUB.
-- Role 6 replaces this function later with `create or replace` in
-- supabase/migrations/0006_engine.sql, keeping EXACTLY the same signature:
--   public.engine_predict(p_household_id uuid, p_product_id uuid, p_remaining numeric)
--   returns table(days_to_runout numeric, daily_rate numeric, basis text, n_packs int)
-- Keep it `security invoker` (RLS then limits it to the caller's household) and
-- re-run `grant execute ... to authenticated` after replacing it.
-- ---------------------------------------------------------------------------
create or replace function public.engine_predict(p_household_id uuid, p_product_id uuid, p_remaining numeric)
returns table (days_to_runout numeric, daily_rate numeric, basis text, n_packs int)
language sql
stable
security invoker
set search_path = ''
as $$
  select null::numeric, null::numeric, 'not_enough_data'::text, 0::int;
$$;

-- One row per product with unfinished pantry items in the caller's household.
create or replace function public.pantry_predictions()
returns table (
  product_id uuid,
  key text,
  name_en text,
  name_ar text,
  remaining numeric,
  base_unit text,
  nearest_expiry date,
  days_to_runout numeric,
  daily_rate numeric,
  basis text,
  n_packs int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with agg as (
    select pi.household_id, pi.product_id, sum(pi.quantity) as remaining, min(pi.expiry_date) as nearest_expiry
    from public.pantry_items pi
    where pi.household_id = private.my_household_id()
      and pi.finished_at is null
      and pi.quantity > 0
    group by pi.household_id, pi.product_id
  )
  select a.product_id, p.key, p.name_en, p.name_ar, a.remaining, p.base_unit, a.nearest_expiry,
         e.days_to_runout, e.daily_rate, e.basis, e.n_packs
  from agg a
  join public.products p on p.id = a.product_id
  cross join lateral public.engine_predict(a.household_id, a.product_id, a.remaining) e
  order by a.nearest_expiry nulls last, p.key;
$$;

-- ===========================================================================
-- Demo reset (admin only)
-- ===========================================================================
-- Deletes every customer account and all household data, then restores store
-- prices / stock / availability from store_products_baseline. Store and admin
-- accounts stay. If deleting from auth.users is not permitted (hosted), the app
-- data is still cleared and auth_users_deleted is false: then run
-- scripts/reset-demo.mjs, which deletes customer users via the Auth Admin API.
create or replace function public.reset_demo()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customers int;
  v_households int;
  v_orders int;
  v_restored int;
  v_removed int;
  v_auth_deleted boolean := true;
begin
  perform private.require_uid();
  if not private.is_admin() then
    perform private.fail('not_allowed', jsonb_build_object('reason', 'admin only'));
  end if;

  select count(*) into v_customers from public.profiles where role = 'customer';
  select count(*) into v_households from public.households;
  select count(*) into v_orders from public.orders;

  -- all customer-side data
  delete from public.consumption_events where true;   -- explicit where: PostgREST loads pg-safeupdate
  delete from public.pantry_items where true;
  delete from public.orders where true;      -- cascades to order_items
  delete from public.cart_items where true;
  delete from public.household_members where true;
  delete from public.households where true;

  -- store catalogue back to the seed baseline
  update public.store_products sp
     set price_egp = b.price_egp, stock_qty = b.stock_qty, is_available = b.is_available
    from public.store_products_baseline b
   where b.store_id = sp.store_id and b.product_id = sp.product_id;
  get diagnostics v_restored = row_count;

  delete from public.store_products sp
   where not exists (
     select 1 from public.store_products_baseline b
     where b.store_id = sp.store_id and b.product_id = sp.product_id);
  get diagnostics v_removed = row_count;

  -- customer accounts (cascades to profiles)
  begin
    delete from auth.users u
     where u.id in (select pr.id from public.profiles pr where pr.role = 'customer');
  exception when insufficient_privilege then
    v_auth_deleted := false;
  end;

  return jsonb_build_object(
    'customers_deleted', v_customers,
    'households_deleted', v_households,
    'orders_deleted', v_orders,
    'store_products_restored', v_restored,
    'store_products_removed', v_removed,
    'auth_users_deleted', v_auth_deleted
  );
end;
$$;

-- ===========================================================================
-- Function privileges
-- ===========================================================================
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on function
  private.require_uid(), private.require_customer(), private.require_household(),
  private.new_invite_code(), private.check_member(jsonb, boolean, text), private.household_json(uuid),
  private.order_json(uuid),
  private.lock_pantry_item(uuid, uuid), private.pantry_item_json(uuid),
  private.close_pantry_item(uuid, uuid, text)
from public;

grant execute on function public.create_household(text, text, jsonb, jsonb) to authenticated;
grant execute on function public.join_household(text, text, text, text, uuid) to authenticated;
grant execute on function public.compare_product(uuid) to authenticated;
grant execute on function public.cart_summary() to authenticated;
grant execute on function public.move_cart_section(uuid, uuid) to authenticated;
grant execute on function public.place_orders(uuid[], text) to authenticated;
grant execute on function public.set_order_status(uuid, text) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.use_pantry_item(uuid, numeric, uuid) to authenticated;
grant execute on function public.finish_pantry_item(uuid, uuid) to authenticated;
grant execute on function public.discard_pantry_item(uuid, uuid) to authenticated;
grant execute on function public.engine_predict(uuid, uuid, numeric) to authenticated;
grant execute on function public.pantry_predictions() to authenticated;
grant execute on function public.reset_demo() to authenticated;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
