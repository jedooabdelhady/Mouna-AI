-- compare_cart.test.sql: households, compare_product, cart_summary, move_cart_section
-- Uses its own fixtures (stores t_a/t_b/t_c, products t_*), independent of the seed CSVs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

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

-- ---------------------------------------------------------------- households
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);

select ok(
  (public.create_household('Test home', 'shared',
     '{"display_name":"Mona","sex":"female","age_group":"adult"}',
     '[{"display_name":"Kid","sex":"male","age_group":"child"}]') ->> 'invite_code') ~ '^MNA-[A-HJ-NP-Z2-9]{4}$',
  'create_household returns a valid invite code');
select is((select count(*)::int from public.household_members), 2, 'household has the caller + 1 member');
select throws_ok(
  $$ select public.create_household('Again', 'individual', '{"display_name":"a","sex":"male","age_group":"adult"}') $$,
  'P0001', 'already_in_household', 'cannot create a second household');
select set_config('t.code', (select invite_code from public.households), true);

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ select public.create_household('Solo', 'individual', '{"display_name":"a","sex":"male","age_group":"adult"}', '[{"display_name":"b","sex":"male","age_group":"adult"}]') $$,
  'P0001', 'invalid_input', 'individual household cannot have extra members');
select throws_ok(
  $$ select public.create_household('Solo', 'individual', '{"display_name":"a","sex":"male","age_group":"teen"}') $$,
  'P0001', 'invalid_input', 'account holder must be adult or older_adult');
select is(
  jsonb_array_length(public.join_household(current_setting('t.code'), 'Ali', 'male', 'teen') -> 'members'), 3,
  'join_household adds the caller to the shared household');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is(
  public.create_household('Just me', 'individual', '{"display_name":"Omar","sex":"male","age_group":"older_adult"}') ->> 'type',
  'individual', 'individual household created');
select set_config('t.code3', (select invite_code from public.households), true);

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  format($$ select public.join_household(%L, 'X', 'male', 'adult') $$, current_setting('t.code3')),
  'P0001', 'household_not_joinable', 'individual households cannot be joined');
select throws_ok(
  $$ select public.join_household('MNA-ZZZZ', 'X', 'male', 'adult') $$,
  'P0001', 'invalid_invite_code', 'unknown invite code is rejected');

-- ---------------------------------------------------------------- compare_product (as c1)
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}', true);

select is(
  (select store_slug from public.compare_product('bbbbbbbb-0000-0000-0000-000000000001') where rank = 1),
  't_b', 'ranking uses unit price: 2 L @ 76 beats 1 L @ 40');
select is(
  (select array_agg(c.store_slug order by c.ordinality) from public.compare_product('bbbbbbbb-0000-0000-0000-000000000001') with ordinality c),
  array['t_b', 't_a', 't_c'], 'unavailable store is listed last');
select ok(
  (select not available and rank is null and not is_cheapest
     from public.compare_product('bbbbbbbb-0000-0000-0000-000000000001') where store_slug = 't_c'),
  'unavailable row: available=false, rank null, not cheapest');
select is(
  (select array_agg(c.store_slug order by c.ordinality) from public.compare_product('bbbbbbbb-0000-0000-0000-000000000002') with ordinality c),
  array['t_a', 't_c', 't_b'], 'equal unit price: lower delivery fee first, then faster delivery');
select is(
  (select array[saving_per_unit, saving_per_pack] from public.compare_product('bbbbbbbb-0000-0000-0000-000000000001') where store_slug = 't_b'),
  array[2.0000, 4.00]::numeric[], 'saving_per_unit and saving_per_pack are correct');
select is(
  (select count(*)::int from public.compare_product('bbbbbbbb-0000-0000-0000-000000000003') where is_cheapest),
  1, 'exactly one cheapest row');
select is(
  (select store_slug from public.compare_product('bbbbbbbb-0000-0000-0000-000000000003') where not available),
  't_c', 'out-of-stock store counts as unavailable');

-- ---------------------------------------------------------------- cart_summary
insert into public.cart_items (household_id, store_product_id, qty, added_by) values
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a1', 1, auth.uid()),
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a2', 2, auth.uid()),
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000a3', 1, auth.uid()),
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000b1', 1, auth.uid()),
  (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000b3', 1, auth.uid());

select is(
  (select array[jsonb_array_length(s -> 'sections')::text, s -> 'sections' -> 0 ->> 'store_slug', s -> 'sections' -> 0 ->> 'subtotal']
     from public.cart_summary() s),
  array['2', 't_a', '160.00'], 'two sections, main store (most items) first, subtotal from DB prices');
select is(
  public.cart_summary() -> 'suggestion' ->> 'main_store_id', 'aaaaaaaa-0000-0000-0000-00000000000a',
  'suggestion main store is the section with most items');
select is(
  (select array[(m ->> 'price_diff')::numeric, (m ->> 'delivery_saved')::numeric, (m ->> 'net')::numeric]
     from (select public.cart_summary() -> 'suggestion' -> 'moves' -> 0 as m) x),
  array[24, 20, 4]::numeric[], 'price_diff = (40*2 + 60*3) - (76 + 160) = 24, delivery_saved = 20, net = 4');
select is(
  (select (i ->> 'needed_qty')::int
     from jsonb_array_elements(public.cart_summary() -> 'suggestion' -> 'moves' -> 0 -> 'items') i
    where i ->> 'product_id' = 'bbbbbbbb-0000-0000-0000-000000000003'),
  3, 'needed_qty = ceil(1 * 30 / 12) = 3');
select is(length(public.cart_summary() ->> 'cart_signature'), 32, 'cart_signature is an md5');

-- swap B's eggs for a product A does not sell (A keeps the most items, so stays main)
delete from public.cart_items where store_product_id = 'cccccccc-0000-0000-0000-0000000000b3';
insert into public.cart_items (household_id, store_product_id, qty, added_by)
values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000b4', 1, auth.uid());
select ok(public.cart_summary() -> 'suggestion' = 'null'::jsonb or public.cart_summary() -> 'suggestion' is null,
  'no suggestion when one item is missing from the main store');
select throws_ok(
  $$ select public.move_cart_section('aaaaaaaa-0000-0000-0000-00000000000b', 'aaaaaaaa-0000-0000-0000-00000000000a') $$,
  'P0001', 'item_unavailable', 'move_cart_section refuses when an item is missing in the target store');
delete from public.cart_items where store_product_id = 'cccccccc-0000-0000-0000-0000000000b4';
insert into public.cart_items (household_id, store_product_id, qty, added_by)
values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000b3', 1, auth.uid());

select is(
  jsonb_array_length(public.move_cart_section('aaaaaaaa-0000-0000-0000-00000000000b', 'aaaaaaaa-0000-0000-0000-00000000000a') -> 'sections'),
  1, 'move_cart_section leaves one section');
select is((select qty from public.cart_items where store_product_id = 'cccccccc-0000-0000-0000-0000000000a1'), 3,
  'moved milk merged: 1 + ceil(1*2/1) = 3');
select is((select qty from public.cart_items where store_product_id = 'cccccccc-0000-0000-0000-0000000000a3'), 4,
  'moved eggs merged: 1 + ceil(1*30/12) = 4');
select is((select count(*)::int from public.cart_items), 3, 'cart has 3 rows after the move');
select ok(public.cart_summary() -> 'suggestion' = 'null'::jsonb or public.cart_summary() -> 'suggestion' is null,
  'no suggestion with a single store');
select throws_ok(
  $$ select public.move_cart_section('aaaaaaaa-0000-0000-0000-00000000000b', 'aaaaaaaa-0000-0000-0000-00000000000a') $$,
  'P0001', 'empty_section', 'moving an empty section fails');

select throws_ok(
  $$ insert into public.cart_items (household_id, store_product_id, qty, added_by)
     values (private.my_household_id(), 'cccccccc-0000-0000-0000-0000000000c1', 1, auth.uid()) $$,
  '42501', null, 'cannot add an unavailable product to the cart');

-- another member of the same household sees the same cart
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.cart_items), 3, 'household members share one cart');

reset role;
select * from finish();
rollback;
