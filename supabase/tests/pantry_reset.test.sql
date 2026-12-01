-- pantry_reset.test.sql: use/finish/discard, pantry_predictions, engine stub, reset_demo
-- Uses its own fixtures, independent of the seed CSVs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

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
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-000000000099', 'authenticated', 'authenticated', 'admin@t.test');
update public.profiles set role = 'store', store_id = 'aaaaaaaa-0000-0000-0000-00000000000a' where id = 'dddddddd-0000-0000-0000-00000000000a';
update public.profiles set role = 'admin' where id = 'dddddddd-0000-0000-0000-000000000099';
-- baseline for one fixture row (reset_demo restores it; fixture rows without a baseline are removed)
insert into public.store_products_baseline (store_id, product_id, price_egp, stock_qty, is_available)
values ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000001', 40, 50, true);

set local role authenticated;

-- c2: another household (used for cross-household checks)
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
select set_config('t.c2member',
  public.create_household('Other', 'individual', '{"display_name":"Other","sex":"male","age_group":"adult"}') -> 'members' -> 0 ->> 'id', true);

-- c1: shared household with a child
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
select set_config('t.hh', public.create_household('Pantry home', 'shared',
  '{"display_name":"Mona","sex":"female","age_group":"adult"}',
  '[{"display_name":"Kid","sex":"male","age_group":"child"}]')::text, true);
select set_config('t.me', (select m ->> 'id' from jsonb_array_elements(current_setting('t.hh')::jsonb -> 'members') m where m ->> 'user_id' is not null), true);
select set_config('t.kid', (select m ->> 'id' from jsonb_array_elements(current_setting('t.hh')::jsonb -> 'members') m where m ->> 'user_id' is null), true);

select throws_ok(
  $$ insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source)
     values (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000001', 1, 1, 'kg', 'manual') $$,
  '42501', null, 'manual pantry item must use the product base_unit');
select throws_ok(
  $$ insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source)
     values (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000001', 1, 1, 'L', 'order') $$,
  '42501', null, 'clients cannot insert source=order items');

insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source)
values (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000001', 2, 2, 'L', 'manual');
select set_config('t.p1', (select id::text from public.pantry_items where product_id = 'bbbbbbbb-0000-0000-0000-000000000001'), true);

select is((public.use_pantry_item(current_setting('t.p1')::uuid, 0.5) ->> 'quantity')::numeric, 1.5, 'use 0.5 of 2 L leaves 1.5');
select is(
  (select array[kind, amount::text, member_id::text] from public.consumption_events),
  array['used', '0.500', current_setting('t.me')], 'use writes a used event with amount and the caller as member');
select throws_ok(format($$ select public.use_pantry_item(%L, 0) $$, current_setting('t.p1')),
  'P0001', 'invalid_amount', 'amount must be > 0');
select throws_ok(format($$ select public.use_pantry_item(%L, 0.1, %L) $$, current_setting('t.p1'), current_setting('t.c2member')),
  'P0001', 'invalid_input', 'member must belong to the household');
select ok(
  (select (j ->> 'quantity')::numeric = 0 and j ->> 'finished_at' is not null
     from (select public.use_pantry_item(current_setting('t.p1')::uuid, 5) as j) x),
  'using more than remaining finishes the item');
select is(
  (select array_agg(kind || ':' || amount order by created_at, kind desc) from public.consumption_events where pantry_item_id = current_setting('t.p1')::uuid),
  array['used:0.500', 'finished:1.500'], 'finish event carries the remaining amount');
select throws_ok(format($$ select public.use_pantry_item(%L, 1) $$, current_setting('t.p1')),
  'P0001', 'invalid_amount', 'a finished item cannot be used');

insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source)
values (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000002', 1, 1, 'kg', 'scan');
select set_config('t.p2', (select id::text from public.pantry_items where product_id = 'bbbbbbbb-0000-0000-0000-000000000002'), true);
select is((public.finish_pantry_item(current_setting('t.p2')::uuid, current_setting('t.kid')::uuid) ->> 'quantity')::numeric, 0::numeric,
  'finish sets quantity to 0');
select is(
  (select array[kind, amount::text, member_id::text] from public.consumption_events where pantry_item_id = current_setting('t.p2')::uuid),
  array['finished', '1.000', current_setting('t.kid')], 'finish writes a finished event for the given member');

insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source)
values (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000003', 12, 12, 'piece', 'manual');
select set_config('t.p3', (select id::text from public.pantry_items where product_id = 'bbbbbbbb-0000-0000-0000-000000000003'), true);
select ok((public.discard_pantry_item(current_setting('t.p3')::uuid) ->> 'finished_at') is not null, 'discard finishes the item');
select is(
  (select array[kind, amount::text] from public.consumption_events where pantry_item_id = current_setting('t.p3')::uuid),
  array['thrown', '12.000'], 'discard writes a thrown event');

-- predictions: two unfinished milk items, everything else finished
insert into public.pantry_items (household_id, product_id, quantity, initial_quantity, base_unit, source, expiry_date) values
  (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000001', 1, 1, 'L', 'manual', '2030-03-01'),
  (private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000001', 0.5, 0.5, 'L', 'manual', '2030-02-01');
select is((select count(*)::int from public.pantry_predictions()), 1, 'pantry_predictions: one row per product with unfinished items');
select ok(
  (select remaining = 1.5 and nearest_expiry = '2030-02-01' and days_to_runout is null and daily_rate is null
          and basis = 'not_enough_data' and n_packs = 0 and key = 't_milk'
     from public.pantry_predictions()),
  'pantry_predictions sums remaining, nearest expiry, stub engine values');
select is((select days_to_runout from public.engine_predict(private.my_household_id(), 'bbbbbbbb-0000-0000-0000-000000000001', 1)), null::numeric,
  'engine_predict stub returns null');

with d as (delete from public.pantry_items where id = current_setting('t.p3')::uuid returning 1)
select is(count(*)::int, 1, 'a household can delete its own manual item') from d;

-- other household
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(format($$ select public.use_pantry_item(%L, 0.1) $$, current_setting('t.p2')),
  'P0001', 'not_allowed', 'cannot use another household''s pantry item');
select is((select count(*)::int from public.consumption_events), 0, 'cannot see another household''s events');
select is((select count(*)::int from public.pantry_items), 0, 'cannot see another household''s pantry');

-- ---------------------------------------------------------------- reset_demo
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok($$ select public.reset_demo() $$, 'P0001', 'not_allowed', 'reset_demo as a customer raises not_allowed');
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public.reset_demo() $$, 'P0001', 'not_allowed', 'reset_demo as a store raises not_allowed');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000099","role":"authenticated"}', true);
update public.store_products set price_egp = 99, stock_qty = 1, is_available = false
 where id = 'cccccccc-0000-0000-0000-0000000000a1';
select is((select price_egp from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000a1'), 99.00::numeric, 'admin changed a price');
select is((public.reset_demo() ->> 'auth_users_deleted')::boolean, true, 'reset_demo as admin runs and deletes auth users');

reset role;
select is((select count(*)::int from public.households), 0, 'households cleared');
select is((select count(*)::int from public.profiles where role = 'customer'), 0, 'customer profiles cleared');
select is((select count(*)::int from auth.users where id in ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002')), 0,
  'customer auth users deleted');
select is(
  (select count(*)::int from public.pantry_items) + (select count(*)::int from public.consumption_events)
  + (select count(*)::int from public.orders) + (select count(*)::int from public.cart_items)
  + (select count(*)::int from public.household_members), 0,
  'pantry, events, orders, cart and members cleared');
select is(
  (select array[price_egp::text, stock_qty::text, is_available::text] from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000a1'),
  array['40.00', '50', 'true'], 'baseline price, stock and availability restored');
select is((select count(*)::int from public.profiles where id in ('dddddddd-0000-0000-0000-00000000000a', 'dddddddd-0000-0000-0000-000000000099')), 2,
  'store and admin profiles kept');
select is((select count(*)::int from public.store_products where id = 'cccccccc-0000-0000-0000-0000000000b1'), 0,
  'store_products without a baseline row are removed');
select is((select count(*)::int from public.stores where slug in ('t_a', 't_b', 't_c')), 3, 'stores kept');

select * from finish();
rollback;
