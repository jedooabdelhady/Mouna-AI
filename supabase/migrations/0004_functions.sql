-- Mouna AI · 0004 functions (RPC)
-- Anything that writes to more than one table, or needs a calculation, is a function.
-- Writers are security definer with search_path = '' and check auth.uid() themselves.

-- ---------- households ----------
create or replace function private.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare c text; chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    c := 'MNA-' || (select string_agg(substr(chars, 1 + floor(random() * length(chars))::int, 1), '')
                   from generate_series(1, 4));
    exit when not exists (select 1 from public.households where invite_code = c);
  end loop;
  return c;
end $$;

-- create_household('shared', 'Mona''s home', 'بيت منى', '[{"display_name":"Mona","sex":"female","age_group":"adult"}, ...]')
-- the first member is you
create or replace function public.create_household(p_type text, p_name_en text, p_name_ar text, p_members jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare hid uuid; m jsonb; i int := 0;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'already_in_household';
  end if;
  if p_type not in ('individual','shared') then raise exception 'bad_type'; end if;
  if jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) < 1 or jsonb_array_length(p_members) > 15 then
    raise exception 'bad_members';
  end if;
  insert into public.households (name_en, name_ar, type, invite_code, owner_id)
  values (left(coalesce(nullif(trim(p_name_en), ''), 'My home'), 60), left(coalesce(nullif(trim(p_name_ar), ''), 'بيتي'), 60),
          p_type, private.new_invite_code(), auth.uid())
  returning id into hid;
  for m in select * from jsonb_array_elements(p_members) loop
    insert into public.household_members (household_id, user_id, display_name, sex, age_group, position)
    values (hid, case when i = 0 then auth.uid() end, left(coalesce(m->>'display_name', ''), 40),
            m->>'sex', m->>'age_group', i);
    i := i + 1;
  end loop;
  return hid;
end $$;

-- look a shared household up by its invite code before joining (RLS hides it until you are in)
create or replace function public.find_household(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', h.id, 'name_en', h.name_en, 'name_ar', h.name_ar, 'type', h.type,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'display_name', m.display_name, 'sex', m.sex, 'age_group', m.age_group,
        'claimed', m.user_id is not null) order by m.position)
      from public.household_members m where m.household_id = h.id), '[]'::jsonb))
  from public.households h
  where upper(trim(p_code)) = h.invite_code and h.type = 'shared' and auth.uid() is not null
$$;

-- join: claim an unclaimed adult (p_member_id) or be added as a new member (p_new)
create or replace function public.join_household(p_code text, p_member_id uuid default null, p_new jsonb default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare hid uuid; n int;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'already_in_household';
  end if;
  select id into hid from public.households where invite_code = upper(trim(p_code)) and type = 'shared';
  if hid is null then raise exception 'code_not_found'; end if;
  if p_member_id is not null then
    update public.household_members set user_id = auth.uid()
     where id = p_member_id and household_id = hid and user_id is null and age_group in ('adult','older_adult');
    get diagnostics n = row_count;
    if n = 0 then raise exception 'member_taken'; end if;
  else
    if (select count(*) from public.household_members where household_id = hid) >= 15 then raise exception 'home_full'; end if;
    insert into public.household_members (household_id, user_id, display_name, sex, age_group, position)
    values (hid, auth.uid(), left(coalesce(p_new->>'display_name', ''), 40), p_new->>'sex', p_new->>'age_group',
            (select coalesce(max(position), 0) + 1 from public.household_members where household_id = hid));
  end if;
  return hid;
end $$;

-- ---------- price comparison ----------
-- stores that sell the product, cheapest per base unit first; unavailable ones last
create or replace function public.compare_product(p_product_id int)
returns table (
  store_id int, slug text, store_name_en text, store_name_ar text,
  delivery_fee numeric, delivery_min int, delivery_max int,
  store_product_id int, pack_size numeric, pack_label_en text, pack_label_ar text,
  price_egp numeric, unit_price numeric, stock_qty int, available boolean,
  is_cheapest boolean, saves_egp numeric, rank int)
language sql stable security invoker set search_path = '' as $$
  with r as (
    select s.id as store_id, s.slug, s.name_en, s.name_ar, s.delivery_fee, s.delivery_min, s.delivery_max,
           sp.id as spid, sp.pack_size, sp.pack_label_en, sp.pack_label_ar, sp.price_egp,
           round(sp.price_egp / sp.pack_size, 2) as unit_price, sp.stock_qty,
           (sp.is_available and sp.stock_qty > 0 and s.is_active) as available
    from public.store_products sp join public.stores s on s.id = sp.store_id
    where sp.product_id = p_product_id
  ), m as (select max(unit_price) as mx, min(unit_price) as mn from r where available)
  select r.store_id, r.slug, r.name_en, r.name_ar, r.delivery_fee, r.delivery_min, r.delivery_max,
         r.spid, r.pack_size, r.pack_label_en, r.pack_label_ar, r.price_egp, r.unit_price, r.stock_qty, r.available,
         (r.available and r.unit_price = m.mn and (select count(*) from r r2 where r2.available) > 1) as is_cheapest,
         case when r.available then round((m.mx - r.unit_price) * r.pack_size, 2) end as saves_egp,
         (row_number() over (order by r.available desc, r.unit_price, r.delivery_fee, r.delivery_max))::int as rank
  from r cross join m
  order by rank
$$;

-- ---------- cart ----------
-- the household cart split by store, with totals and an optional bundling suggestion
create or replace function public.cart_summary()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare hid uuid := private.my_household_id(); secs jsonb; prim int; sugg jsonb := '[]'::jsonb;
        dism text; sec record; ok boolean; diff numeric; sig text;
begin
  if hid is null then return jsonb_build_object('sections', '[]'::jsonb, 'suggestions', '[]'::jsonb, 'total', 0); end if;
  select dismissed_hint into dism from public.households where id = hid;

  with lines as (
    select c.id as cart_id, c.qty, sp.id as spid, sp.store_id, sp.product_id, sp.price_egp, sp.pack_size,
           sp.pack_label_en, sp.pack_label_ar, sp.stock_qty, (sp.is_available and sp.stock_qty >= c.qty) as ok,
           p.key, p.brand_en, p.brand_ar, p.name_en, p.name_ar, p.image_path
    from public.cart_items c
    join public.store_products sp on sp.id = c.store_product_id
    join public.products p on p.id = sp.product_id
    where c.household_id = hid
  ), per as (
    select s.id, s.slug, s.name_en, s.name_ar, s.delivery_fee, s.delivery_min, s.delivery_max,
           count(l.*) as n, sum(l.price_egp * l.qty) as subtotal,
           jsonb_agg(jsonb_build_object('cart_id', l.cart_id, 'store_product_id', l.spid, 'product_id', l.product_id,
             'key', l.key, 'brand_en', l.brand_en, 'brand_ar', l.brand_ar, 'name_en', l.name_en, 'name_ar', l.name_ar,
             'image', l.image_path, 'pack_label_en', l.pack_label_en, 'pack_label_ar', l.pack_label_ar,
             'qty', l.qty, 'price', l.price_egp, 'line_total', l.price_egp * l.qty, 'stock', l.stock_qty, 'ok', l.ok)
             order by l.name_en) as items
    from lines l join public.stores s on s.id = l.store_id
    group by s.id
  )
  select jsonb_agg(jsonb_build_object('store_id', id, 'slug', slug, 'name_en', name_en, 'name_ar', name_ar,
           'delivery_fee', delivery_fee, 'delivery_min', delivery_min, 'delivery_max', delivery_max,
           'count', n, 'subtotal', subtotal, 'total', subtotal + delivery_fee, 'items', items)
           order by n desc, subtotal desc),
         (array_agg(id order by n desc, subtotal desc))[1]
    into secs, prim
  from per;

  if secs is null then return jsonb_build_object('sections', '[]'::jsonb, 'suggestions', '[]'::jsonb, 'total', 0); end if;

  if jsonb_array_length(secs) > 1 then
    for sec in select (e->>'store_id')::int as sid, (e->>'delivery_fee')::numeric as fee from jsonb_array_elements(secs) e
               where (e->>'store_id')::int <> prim loop
      -- every item of this section must be in stock at the main store, in the same amount
      select bool_and(psp.id is not null and psp.is_available
                      and psp.stock_qty >= ceil(c.qty * sp.pack_size / psp.pack_size)),
             sum(coalesce(psp.price_egp * ceil(c.qty * sp.pack_size / psp.pack_size), 0) - sp.price_egp * c.qty),
             string_agg(sp.id || 'x' || c.qty, ',' order by sp.id)
        into ok, diff, sig
      from public.cart_items c
      join public.store_products sp on sp.id = c.store_product_id
      left join public.store_products psp on psp.product_id = sp.product_id and psp.store_id = prim
      where c.household_id = hid and sp.store_id = sec.sid;
      sig := prim || '<' || sec.sid || ':' || sig;
      if ok and sig is distinct from dism then
        sugg := sugg || jsonb_build_object('from_store', sec.sid, 'to_store', prim,
                  'price_diff', round(diff, 2), 'delivery_saved', sec.fee, 'net', round(diff - sec.fee, 2),
                  'signature', sig);
      end if;
    end loop;
  end if;

  return jsonb_build_object('sections', secs, 'suggestions', sugg, 'main_store', prim,
    'total', (select sum((e->>'total')::numeric) from jsonb_array_elements(secs) e));
end $$;

-- "Move them": move one store's section to another store, same amount in base units
create or replace function public.move_cart_section(p_from_store int, p_to_store int)
returns void language plpgsql security definer set search_path = '' as $$
declare hid uuid := private.my_household_id(); c record; target record; packs int;
begin
  if hid is null then raise exception 'no_household'; end if;
  for c in select ci.id, ci.qty, sp.product_id, sp.pack_size
           from public.cart_items ci join public.store_products sp on sp.id = ci.store_product_id
           where ci.household_id = hid and sp.store_id = p_from_store loop
    select id, pack_size into target from public.store_products
     where store_id = p_to_store and product_id = c.product_id and is_available;
    if target.id is null then raise exception 'not_available_at_target'; end if;
    packs := ceil(c.qty * c.pack_size / target.pack_size);
    insert into public.cart_items (household_id, store_product_id, qty, added_by)
    values (hid, target.id, least(packs, 99), auth.uid())
    on conflict (household_id, store_product_id) do update set qty = least(public.cart_items.qty + excluded.qty, 99);
    delete from public.cart_items where id = c.id;
  end loop;
end $$;

-- ---------- orders ----------
-- one order per store section, all sharing a checkout_id; prices come from the table, stock drops
create or replace function public.place_orders(p_store_ids int[], p_address text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare hid uuid := private.my_household_id(); chk uuid := gen_random_uuid(); sid int; oid bigint;
        sub numeric; fee numeric; ids bigint[] := '{}'; l record;
begin
  if hid is null then raise exception 'no_household'; end if;
  foreach sid in array p_store_ids loop
    if not exists (select 1 from public.cart_items c join public.store_products sp on sp.id = c.store_product_id
                   where c.household_id = hid and sp.store_id = sid) then continue; end if;
    select delivery_fee into fee from public.stores where id = sid and is_active;
    if fee is null then raise exception 'store_closed'; end if;
    -- lock the stock rows, then check them
    perform 1 from public.store_products sp join public.cart_items c on c.store_product_id = sp.id
     where c.household_id = hid and sp.store_id = sid for update of sp;
    for l in select p.key, sp.is_available, sp.stock_qty, c.qty from public.cart_items c
             join public.store_products sp on sp.id = c.store_product_id join public.products p on p.id = sp.product_id
             where c.household_id = hid and sp.store_id = sid loop
      if not l.is_available or l.stock_qty < l.qty then raise exception 'out_of_stock:%', l.key; end if;
    end loop;
    select sum(sp.price_egp * c.qty) into sub from public.cart_items c
      join public.store_products sp on sp.id = c.store_product_id where c.household_id = hid and sp.store_id = sid;
    insert into public.orders (household_id, store_id, checkout_id, subtotal, delivery_fee, total, address, placed_by)
    values (hid, sid, chk, sub, fee, sub + fee, left(p_address, 200), auth.uid()) returning id into oid;
    insert into public.order_items (order_id, store_product_id, product_id, qty, pack_size, unit_price)
    select oid, sp.id, sp.product_id, c.qty, sp.pack_size, sp.price_egp
      from public.cart_items c join public.store_products sp on sp.id = c.store_product_id
     where c.household_id = hid and sp.store_id = sid;
    update public.store_products sp set stock_qty = sp.stock_qty - c.qty, updated_at = now()
      from public.cart_items c where c.store_product_id = sp.id and c.household_id = hid and sp.store_id = sid;
    delete from public.cart_items c using public.store_products sp
     where sp.id = c.store_product_id and c.household_id = hid and sp.store_id = sid;
    ids := ids || oid;
  end loop;
  if array_length(ids, 1) is null then raise exception 'cart_empty'; end if;
  return jsonb_build_object('checkout_id', chk, 'orders', to_jsonb(ids));
end $$;

-- store moves an order forward one step; delivered fills the household pantry
create or replace function public.set_order_status(p_order_id bigint, p_status text)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; nxt text;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if not (o.store_id = private.my_store_id() or private.is_admin()) then raise exception 'not_your_order'; end if;
  nxt := case o.status when 'placed' then 'preparing' when 'preparing' then 'ready'
                       when 'ready' then 'out_for_delivery' when 'out_for_delivery' then 'delivered' end;
  if nxt is null or p_status <> nxt then raise exception 'bad_transition:%->%', o.status, p_status; end if;
  if nxt = 'ready' and exists (select 1 from public.order_items where order_id = o.id and expiry_date is null) then
    raise exception 'expiry_missing';
  end if;
  update public.orders set status = nxt,
    preparing_at = case when nxt = 'preparing' then now() else preparing_at end,
    ready_at     = case when nxt = 'ready' then now() else ready_at end,
    out_at       = case when nxt = 'out_for_delivery' then now() else out_at end,
    delivered_at = case when nxt = 'delivered' then now() else delivered_at end
  where id = o.id;
  if nxt = 'delivered' then
    insert into public.pantry_items (household_id, product_id, quantity, initial_qty, base_unit, expiry_date, source, order_item_id)
    select o.household_id, oi.product_id, oi.qty * oi.pack_size, oi.qty * oi.pack_size, p.base_unit, oi.expiry_date, 'order', oi.id
      from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = o.id;
  end if;
  return nxt;
end $$;

-- cancel before "ready"; stock goes back
create or replace function public.cancel_order(p_order_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if not (o.household_id in (select private.my_household_ids()) or o.store_id = private.my_store_id() or private.is_admin()) then
    raise exception 'not_your_order';
  end if;
  if o.status not in ('placed','preparing') then raise exception 'too_late_to_cancel'; end if;
  update public.store_products sp set stock_qty = sp.stock_qty + oi.qty, updated_at = now()
    from public.order_items oi where oi.order_id = o.id and oi.store_product_id = sp.id;
  update public.orders set status = 'cancelled', cancelled_at = now() where id = o.id;
end $$;

-- ---------- pantry ----------
create or replace function public.add_pantry_item(p_product_id int, p_quantity numeric, p_expiry date default null, p_source text default 'manual')
returns uuid language plpgsql security definer set search_path = '' as $$
declare hid uuid := private.my_household_id(); pid uuid; bu text; life int;
begin
  if hid is null then raise exception 'no_household'; end if;
  if p_source not in ('manual','scan') then raise exception 'bad_source'; end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 1000 then raise exception 'bad_quantity'; end if;
  select base_unit, shelf_life_days into bu, life from public.products where id = p_product_id;
  if bu is null then raise exception 'product_not_found'; end if;
  insert into public.pantry_items (household_id, product_id, quantity, initial_qty, base_unit, expiry_date, source)
  values (hid, p_product_id, p_quantity, p_quantity, bu, coalesce(p_expiry, current_date + life), p_source)
  returning id into pid;
  return pid;
end $$;

create or replace function private.log_use(p_item uuid, p_amount numeric, p_kind text)
returns numeric language plpgsql security definer set search_path = '' as $$
declare it public.pantry_items; left_qty numeric; mid uuid;
begin
  select * into it from public.pantry_items where id = p_item for update;
  if it.id is null or it.household_id not in (select private.my_household_ids()) then raise exception 'item_not_found'; end if;
  if it.finished_at is not null then raise exception 'already_finished'; end if;
  if p_kind = 'used' then
    if p_amount is null or p_amount <= 0 then raise exception 'bad_amount'; end if;
    left_qty := greatest(it.quantity - p_amount, 0);
  else
    left_qty := 0;
  end if;
  select id into mid from public.household_members where user_id = auth.uid() and household_id = it.household_id;
  insert into public.consumption_events (pantry_item_id, household_id, member_id, user_id, amount, kind)
  values (it.id, it.household_id, mid, auth.uid(), it.quantity - left_qty, case when left_qty = 0 and p_kind = 'used' then 'finished' else p_kind end);
  update public.pantry_items set quantity = left_qty, finished_at = case when left_qty = 0 then now() end where id = it.id;
  return left_qty;
end $$;

create or replace function public.use_pantry_item(p_item uuid, p_amount numeric)
returns numeric language sql security definer set search_path = '' as $$ select private.log_use(p_item, p_amount, 'used') $$;

create or replace function public.finish_pantry_item(p_item uuid, p_thrown boolean default false)
returns numeric language sql security definer set search_path = '' as $$
  select private.log_use(p_item, null, case when p_thrown then 'thrown' else 'finished' end)
$$;

-- ---------- admin ----------
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'admins_only'; end if;
  return jsonb_build_object(
    'customers', (select count(*) from public.profiles where role = 'customer'),
    'households', (select count(*) from public.households),
    'pantry_items', (select count(*) from public.pantry_items where finished_at is null),
    'orders', (select count(*) from public.orders),
    'orders_today', (select count(*) from public.orders where placed_at >= date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'),
    'sales', (select coalesce(sum(total), 0) from public.orders where status <> 'cancelled'),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name_en', s.name_en, 'name_ar', s.name_ar,
                 'orders', (select count(*) from public.orders o where o.store_id = s.id),
                 'sales', (select coalesce(sum(total), 0) from public.orders o where o.store_id = s.id and o.status <> 'cancelled'),
                 'products', (select count(*) from public.store_products sp where sp.store_id = s.id),
                 'low', (select count(*) from public.store_products sp where sp.store_id = s.id and sp.stock_qty < 10)) order by s.id), '[]'::jsonb)
               from public.stores s));
end $$;

-- lock function execution down to signed-in users
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
