-- orders.test.sql: place_orders, set_order_status, cancel_order, delivered -> pantry
-- Uses its own fixtures, independent of the seed CSVs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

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

-- store A / store B / admin accounts
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-00000000000a', 'authenticated', 'authenticated', 'sa@t.test'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-00000000000b', 'authenticated', 'authenticated', 'sb@t.test'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000099', 'authenticated', 'authenticated', 'admin@t.test');
update public.profiles set role = 'store', store_id = 'aaaaaaaa-0000-0000-0000-00000000000a' where id = 'dddddddd-0000-0000-0000-00000000000a';
update public.profiles set role = 'store', store_id = 'aaaaaaaa-0000-0000-0000-00000000000b' where id = 'dddddddd-0000-0000-0000-00000000000b';
update public.profiles set role = 'admin' where id = 'dddddddd-0000-0000-0000-000000000099';

-- ---------------------------------------------------------------- place_orders (as c1)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.create_household('Order home', 'individual', '{"display_name":"Mona","sex":"female","age_group":"adult"}') is not null;

insert into public.cart_items (household_id, store_product_id, qty, added_by) values
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a1', 2, auth.uid()),  -- A milk 2 x 40
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a3', 1, auth.uid()),  -- A eggs 1 x 60
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000b2', 3, auth.uid());  -- B rice 3 x 30

select throws_ok($$ select public.place_orders(null, '   ') $$, 'P0001', 'invalid_input', 'address is required');

select set_config('t.res', public.place_orders(null, '12 Test Street')::text, true);
select set_config('t.oa', (select o ->> 'order_id' from jsonb_array_elements(current_setting('t.res')::jsonb -> 'orders') o
                          where o ->> 'store_id' = 'aaaaaaaa-0000-0000-0000-00000000000a'), true);
select set_config('t.ob', (select o ->> 'order_id' from jsonb_array_elements(current_setting('t.res')::jsonb -> 'orders') o
                          where o ->> 'store_id' = 'aaaaaaaa-0000-0000-0000-00000000000b'), true);

select is((select count(*)::int from public.orders), 2, 'two stores => two orders');
select is(
  (select array_agg(distinct checkout_id::text) from public.orders),
  array[current_setting('t.res')::jsonb ->> 'checkout_id'], 'both orders share one checkout_id');
select is((select total from public.orders where id = current_setting('t.oa')::uuid), 150.00::numeric,
  'store A total = 2*40 + 60 + fee 10');
select is((select total from public.orders where id = current_setting('t.ob')::uuid), 110.00::numeric,
  'store B total = 3*30 + fee 20');
select is(
  (select array[unit_price, pack_size] from public.order_items
    where order_id = current_setting('t.oa')::uuid and store_product_id = 'cccccccc-0000-0000-0000-0000000000a3'),
  array[60.00, 12.000]::numeric[], 'order_items snapshot pack price and pack size');
select is((select stock_qty from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000a1'), 48, 'stock decremented (A milk 50 -> 48)');
select is((select stock_qty from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000b2'), 47, 'stock decremented (B rice 50 -> 47)');
select is((select count(*)::int from public.cart_items), 0, 'ordered cart rows are removed');
select is((select customer_name from public.orders where id = current_setting('t.oa')::uuid), 'C One', 'customer_name snapshot');
select is((select payment_method from public.orders where id = current_setting('t.oa')::uuid), 'cash_on_delivery', 'cash on delivery');

-- not enough stock: nothing changes
reset role;
update public.store_products set stock_qty = 3 where id = 'cccccccc-0000-0000-0000-0000000000a3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
insert into public.cart_items (household_id, store_product_id, qty, added_by) values
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a3', 5, auth.uid()),
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a2', 1, auth.uid());
select throws_ok($$ select public.place_orders(null, '12 Test Street') $$, 'P0001', 'not_enough_stock', 'ordering more than stock fails');
select is((select count(*)::int from public.cart_items), 2, 'cart unchanged after not_enough_stock');
select is((select stock_qty from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000a2'), 50, 'stock unchanged after not_enough_stock');
select is((select count(*)::int from public.orders), 2, 'no order created after not_enough_stock');
delete from public.cart_items;

-- ---------------------------------------------------------------- status flow
select throws_ok(format($$ select public.set_order_status(%L, 'preparing') $$, current_setting('t.oa')),
  'P0001', 'not_allowed', 'a customer cannot change order status');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok(format($$ select public.set_order_status(%L, 'preparing') $$, current_setting('t.oa')),
  'P0001', 'not_allowed', 'store B cannot change store A order');
with u as (update public.order_items set expiry_date = '2030-01-15' where order_id = current_setting('t.oa')::uuid returning 1)
select is(count(*)::int, 0, 'store B cannot set expiry on store A items') from u;

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(format($$ select public.set_order_status(%L, 'ready') $$, current_setting('t.oa')),
  'P0001', 'invalid_status_transition', 'skipping a status fails');
select is(public.set_order_status(current_setting('t.oa')::uuid, 'preparing') ->> 'status', 'preparing', 'placed -> preparing');
select throws_ok(format($$ select public.set_order_status(%L, 'ready') $$, current_setting('t.oa')),
  'P0001', 'expiry_dates_missing', 'ready requires every expiry_date');
with u as (update public.order_items set expiry_date = '2030-01-15' where order_id = current_setting('t.oa')::uuid returning 1)
select is(count(*)::int, 2, 'store A fills expiry dates on its own order') from u;
select is(public.set_order_status(current_setting('t.oa')::uuid, 'ready') ->> 'status', 'ready', 'preparing -> ready');
with u as (update public.order_items set expiry_date = '2031-01-01' where order_id = current_setting('t.oa')::uuid returning 1)
select is(count(*)::int, 0, 'expiry cannot change after ready') from u;
select is(public.set_order_status(current_setting('t.oa')::uuid, 'out_for_delivery') ->> 'status', 'out_for_delivery', 'ready -> out_for_delivery');
select ok((public.set_order_status(current_setting('t.oa')::uuid, 'delivered') ->> 'delivered_at') is not null, 'delivered sets delivered_at');
select throws_ok(format($$ select public.set_order_status(%L, 'cancelled') $$, current_setting('t.oa')),
  'P0001', 'invalid_status_transition', 'no status after delivered');

-- ---------------------------------------------------------------- delivered -> pantry (as c1)
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.pantry_items), 2, 'one pantry item per order item');
select is(
  (select array_agg(quantity order by quantity) from public.pantry_items),
  array[2.000, 12.000]::numeric[], 'pantry quantity = qty * pack_size (2 x 1 L, 1 x 12 eggs)');
select ok(
  (select bool_and(expiry_date = '2030-01-15' and source = 'order' and initial_quantity = quantity and order_item_id is not null)
     from public.pantry_items),
  'pantry items carry expiry, source=order, initial_quantity, order_item_id');
select is(
  (select array_agg(base_unit order by quantity) from public.pantry_items),
  array['L', 'piece'], 'pantry base_unit from the product');

-- ---------------------------------------------------------------- cancel
select is(public.cancel_order(current_setting('t.ob')::uuid) ->> 'status', 'cancelled', 'customer cancels a placed order');
select is((select stock_qty from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000b2'), 50, 'cancel restores stock');
select ok((select cancelled_at is not null from public.orders where id = current_setting('t.ob')::uuid), 'cancelled_at is set');
select throws_ok(format($$ select public.cancel_order(%L) $$, current_setting('t.oa')),
  'P0001', 'cannot_cancel', 'cannot cancel a delivered order');

-- an order in preparing can be cancelled by its store; one in ready cannot
insert into public.cart_items (household_id, store_product_id, qty, added_by)
values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a2', 2, auth.uid());
select set_config('t.o2', public.place_orders(array['aaaaaaaa-0000-0000-0000-00000000000a']::uuid[], 'x st') -> 'orders' -> 0 ->> 'order_id', true);
insert into public.cart_items (household_id, store_product_id, qty, added_by)
values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a2', 1, auth.uid());
select set_config('t.o3', public.place_orders(null, 'x st') -> 'orders' -> 0 ->> 'order_id', true);

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is(public.set_order_status(current_setting('t.o2')::uuid, 'preparing') ->> 'status', 'preparing', 'second order preparing');
select is(public.cancel_order(current_setting('t.o2')::uuid) ->> 'status', 'cancelled', 'store cancels its own order in preparing');
select is((select stock_qty from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000a2'), 49,
  'stock restored after store cancel (50 - 2 + 2 - 1)');
select is(public.set_order_status(current_setting('t.o3')::uuid, 'preparing') ->> 'status', 'preparing', 'third order preparing');
update public.order_items set expiry_date = '2030-02-01' where order_id = current_setting('t.o3')::uuid;
select is(public.set_order_status(current_setting('t.o3')::uuid, 'ready') ->> 'status', 'ready', 'third order ready');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(format($$ select public.cancel_order(%L) $$, current_setting('t.o3')),
  'P0001', 'cannot_cancel', 'cannot cancel after ready');

-- admin can move any order
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000099","role":"authenticated"}', true);
select is(public.set_order_status(current_setting('t.o3')::uuid, 'out_for_delivery') ->> 'status', 'out_for_delivery', 'admin can advance any order');

reset role;
select * from finish();
rollback;
