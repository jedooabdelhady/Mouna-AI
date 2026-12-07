-- rls_isolation.test.sql: store isolation, household isolation, anon, grants, RLS everywhere
-- Uses its own fixtures, independent of the seed CSVs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- ---------------------------------------------------------------- fixtures (as owner)
insert into public.stores (id, slug, name_en, name_ar, area, delivery_fee, delivery_min, delivery_max) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 't_a', 'Test A', 'اختبار أ', 'Area A', 10, 30, 40),
  ('aaaaaaaa-0000-0000-0000-00000000000b', 't_b', 'Test B', 'اختبار ب', 'Area B', 20, 20, 30),
  ('aaaaaaaa-0000-0000-0000-00000000000c', 't_c', 'Test C', 'اختبار ج', 'Area C', 10, 50, 60);
insert into public.products (id, key, name_en, name_ar, category, base_unit) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 't_milk', 'T Milk', 'لبن', 'dairy', 'L'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 't_rice', 'T Rice', 'رز', 'grains', 'kg'),
  ('bbbbbbbb-0000-0000-0000-000000000003', 't_egg', 'T Egg', 'بيض', 'eggs', 'piece'),
  ('bbbbbbbb-0000-0000-0000-000000000004', 't_only_b', 'T Only B', 'فقط ب', 'misc', 'kg');
insert into public.store_products (id, store_id, product_id, pack_size, pack_label_en, pack_label_ar, price_egp, stock_qty, is_available) values
  -- milk: A 1 L @ 40 (40/L), B 2 L @ 76 (38/L, higher pack price but cheaper), C unavailable
  ('cccccccc-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000001', 1, '1 L', '1 L', 40, 50, true),
  ('cccccccc-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000001', 2, '2 L', '2 L', 76, 50, true),
  ('cccccccc-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-00000000000c', 'bbbbbbbb-0000-0000-0000-000000000001', 1, '1 L', '1 L', 42, 50, false),
  -- rice: all 30/kg. A fee 10 / max 40, C fee 10 / max 60, B fee 20 => A, C, B
  ('cccccccc-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000002', 1, '1 kg', '1 kg', 30, 50, true),
  ('cccccccc-0000-0000-0000-0000000000b2', 'aaaaaaaa-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 1, '1 kg', '1 kg', 30, 50, true),
  ('cccccccc-0000-0000-0000-0000000000c2', 'aaaaaaaa-0000-0000-0000-00000000000c', 'bbbbbbbb-0000-0000-0000-000000000002', 2, '2 kg', '2 kg', 60, 50, true),
  -- eggs: A 12 @ 60, B 30 @ 160, C out of stock
  ('cccccccc-0000-0000-0000-0000000000a3', 'aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000003', 12, '12 eggs', '12', 60, 50, true),
  ('cccccccc-0000-0000-0000-0000000000b3', 'aaaaaaaa-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000003', 30, '30 eggs', '30', 160, 50, true),
  ('cccccccc-0000-0000-0000-0000000000c3', 'aaaaaaaa-0000-0000-0000-00000000000c', 'bbbbbbbb-0000-0000-0000-000000000003', 10, '10 eggs', '10', 55, 0, true),
  -- only in B
  ('cccccccc-0000-0000-0000-0000000000b4', 'aaaaaaaa-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000004', 1, '1 kg', '1 kg', 25, 50, true);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'c1@t.test', '{"name":"C One"}'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'c2@t.test', '{"name":"C Two"}'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'c3@t.test', '{"name":"C Three"}'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'c4@t.test', '{"name":"C Four"}');

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-00000000000a', 'authenticated', 'authenticated', 'sa@t.test'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-00000000000b', 'authenticated', 'authenticated', 'sb@t.test'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000099', 'authenticated', 'authenticated', 'admin@t.test');
update public.profiles set role = 'store', store_id = 'aaaaaaaa-0000-0000-0000-00000000000a' where id = 'dddddddd-0000-0000-0000-00000000000a';
update public.profiles set role = 'store', store_id = 'aaaaaaaa-0000-0000-0000-00000000000b' where id = 'dddddddd-0000-0000-0000-00000000000b';
update public.profiles set role = 'admin' where id = 'dddddddd-0000-0000-0000-000000000099';

set local role authenticated;

-- c1: household, orders to store A and store B
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
select set_config('t.hh1', public.create_household('Home 1', 'shared',
  '{"display_name":"Mona","sex":"female","age_group":"adult"}', '[{"display_name":"Kid","sex":"male","age_group":"child"}]') ->> 'id', true);
insert into public.cart_items (household_id, store_product_id, qty, added_by) values
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a1', 1, auth.uid()),
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000b2', 1, auth.uid());
select public.place_orders(null, '1 Test St') is not null;
insert into public.cart_items (household_id, store_product_id, qty, added_by)
values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a2', 1, auth.uid());
insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source)
values (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000002', 1, 1, 'kg', 'manual');

-- c2: separate household with its own cart row
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.create_household('Home 2', 'individual', '{"display_name":"Ali","sex":"male","age_group":"adult"}') is not null;
insert into public.cart_items (household_id, store_product_id, qty, added_by)
values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a1', 1, auth.uid());

-- ---------------------------------------------------------------- store isolation (as store A)
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.orders where store_id = 'aaaaaaaa-0000-0000-0000-00000000000b'), 0, 'store A sees no store B orders');
select is((select count(*)::int from public.orders), 1, 'store A sees its own order');
select is((select count(*)::int from public.order_items where store_product_id in (
             'cccccccc-0000-0000-0000-0000000000b1', 'cccccccc-0000-0000-0000-0000000000b2',
             'cccccccc-0000-0000-0000-0000000000b3', 'cccccccc-0000-0000-0000-0000000000b4')), 0,
  'store A sees no store B order_items');
select is((select count(*)::int from public.order_items), 1, 'store A sees its own order_items');
select is((select count(*)::int from public.store_products where store_id <> 'aaaaaaaa-0000-0000-0000-00000000000a'), 0,
  'store A cannot read other stores'' store_products');
select is((select count(*)::int from public.store_products), 3, 'store A reads its own store_products');
with u as (update public.store_products set price_egp = 1 where id = 'cccccccc-0000-0000-0000-0000000000b1' returning 1)
select is(count(*)::int, 0, 'store A update on store B price affects 0 rows') from u;
with u as (update public.store_products set price_egp = 41 where id = 'cccccccc-0000-0000-0000-0000000000a1' returning 1)
select is(count(*)::int, 1, 'store A can update its own price') from u;
select throws_ok($$ update public.store_products set pack_size = 9 where id = 'cccccccc-0000-0000-0000-0000000000a1' $$,
  '42501', null, 'store cannot change pack_size (column grant)');
select throws_ok($$ insert into public.store_products (store_id, product_id, pack_size, pack_label_en, pack_label_ar, price_egp)
                    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000004', 1, 'x', 'x', 1) $$,
  '42501', null, 'store cannot insert store_products');
select is((select count(*)::int from public.cart_items) + (select count(*)::int from public.households)
          + (select count(*)::int from public.pantry_items), 0, 'store sees no carts, households or pantry');
select is((select count(*)::int from public.profiles), 1, 'store sees only its own profile');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.orders where store_id = 'aaaaaaaa-0000-0000-0000-00000000000a'), 0, 'store B sees no store A orders');

-- ---------------------------------------------------------------- customer isolation (as c2)
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.household_members where household_id = current_setting('t.hh1')::uuid), 0,
  'customer cannot see another household''s members');
select is((select count(*)::int from public.households), 1, 'customer sees only their own household');
select is((select count(*)::int from public.cart_items where household_id = current_setting('t.hh1')::uuid), 0,
  'customer cannot see another household''s cart');
select is((select count(*)::int from public.cart_items), 1, 'customer sees their own cart');
select is((select count(*)::int from public.orders), 0, 'customer cannot see another household''s orders');
select is((select count(*)::int from public.order_items), 0, 'customer cannot see another household''s order_items');
select is((select count(*)::int from public.pantry_items), 0, 'customer cannot see another household''s pantry');
select is((select count(*)::int from public.profiles), 1, 'customer sees only their own profile');
select throws_ok($$ update public.profiles set role = 'admin' where id = auth.uid() $$, '42501', null, 'customer cannot change their own role');
select throws_ok($$ update public.profiles set store_id = 'aaaaaaaa-0000-0000-0000-00000000000a' where id = auth.uid() $$, '42501', null,
  'customer cannot change their own store_id');
with u as (update public.profiles set name = 'Ali 2', lang = 'en' where id = auth.uid() returning 1)
select is(count(*)::int, 1, 'customer can update own name and lang') from u;
select throws_ok($$ insert into public.orders (household_id, store_id, checkout_id, subtotal, delivery_fee, total)
                    values (private.my_household_id(), 'aaaaaaaa-0000-0000-0000-00000000000a', gen_random_uuid(), 0, 0, 0) $$,
  '42501', null, 'customer cannot insert into orders directly');
select throws_ok($$ update public.orders set status = 'delivered' $$, '42501', null, 'customer cannot update orders directly');
select throws_ok($$ insert into public.consumption_events (pantry_item_id, household_id, amount, kind)
                    values (gen_random_uuid(), private.my_household_id(), 1, 'used') $$,
  '42501', null, 'customer cannot insert consumption_events directly');
select throws_ok($$ select * from public.store_products_baseline $$, '42501', null, 'baseline is not readable');
with u as (update public.store_products set price_egp = 1 returning 1)
select is(count(*)::int, 0, 'customer cannot change prices') from u;
select throws_ok(
  format($$ insert into public.cart_items (household_id, store_product_id, qty, added_by)
            values (%L, 'cccccccc-0000-0000-0000-0000000000a2', 1, auth.uid()) $$, current_setting('t.hh1')),
  '42501', null, 'customer cannot add to another household''s cart');
with u as (update public.household_members set display_name = 'hacked' where household_id = current_setting('t.hh1')::uuid returning 1)
select is(count(*)::int, 0, 'customer cannot edit another household''s members') from u;

-- ---------------------------------------------------------------- admin
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000099","role":"authenticated"}', true);
select is((select count(*)::int from public.orders), 2, 'admin sees all orders');

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.stores $$, '42501', null, 'anon cannot read stores');
select throws_ok($$ select public.cart_summary() $$, '42501', null, 'anon cannot execute functions');

reset role;
select is(
  (select count(*)::int from pg_tables t
    where t.schemaname = 'public'
      and (has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'select')
        or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'insert')
        or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'update')
        or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'delete'))),
  0, 'anon has no table privileges in public');
select is(
  (select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon cannot execute any public function');
select is(
  (select count(*)::int from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity),
  0, 'every table in public has RLS enabled');
select ok(not has_table_privilege('authenticated', 'public.store_products_baseline', 'select'), 'no client grant on the baseline');
select ok(not has_table_privilege('authenticated', 'public.orders', 'insert')
          and not has_table_privilege('authenticated', 'public.orders', 'update')
          and not has_table_privilege('authenticated', 'public.orders', 'delete'), 'no client write grants on orders');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'),
  'orders are in the realtime publication');
select ok((select public from storage.buckets where id = 'product-images'), 'product-images bucket is public');

select * from finish();
rollback;
