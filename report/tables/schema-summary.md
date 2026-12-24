# Schema summary

Generated from `supabase/migrations/0001`–`0009` by `report/build/schema_summary.py`. The live project could not be read as an administrator on 24 Dec 2026, so this is what the migrations define; the table names and row counts of the public catalogue were confirmed through the site's API (`data-summary.md`).

13 public tables, 23 policies, 25 foreign keys.

| Table | Columns | Row-level security | Policies |
|---|---|---|---|
| `cart_items` | 6 | on | cart_read (select), cart_insert (insert), cart_update (update), cart_delete (delete) |
| `consumption_events` | 8 | on | events_read (select) |
| `consumption_norms` | 8 | on | norms_read (select) |
| `household_members` | 8 | on | members_read (select), members_insert (insert), members_update (update), members_delete (delete) |
| `households` | 9 | on | households_read (select), households_update (update) |
| `order_items` | 8 | on | order_items_read (select), order_items_expiry (update) |
| `orders` | 17 | on | orders_read (select) |
| `pantry_items` | 11 | on | pantry_read (select) |
| `product_families` | 8 | on | families_read (select) |
| `products` | 20 | on | products_read (select) |
| `profiles` | 6 | on | profiles_self_read (select), profiles_self_update (update) |
| `store_products` | 12 | on | store_products_read (select), store_products_store_update (update) |
| `stores` | 13 | on | stores_read (select) |

## Foreign keys

| From | To |
|---|---|
| `store_products.store_id` | `stores` |
| `store_products.product_id` | `products` |
| `profiles.id` | `auth.users` |
| `profiles.store_id` | `stores` |
| `households.owner_id` | `auth.users` |
| `household_members.household_id` | `households` |
| `household_members.user_id` | `auth.users` |
| `cart_items.household_id` | `households` |
| `cart_items.store_product_id` | `store_products` |
| `cart_items.added_by` | `auth.users` |
| `orders.household_id` | `households` |
| `orders.store_id` | `stores` |
| `orders.placed_by` | `auth.users` |
| `order_items.order_id` | `orders` |
| `order_items.store_product_id` | `store_products` |
| `order_items.product_id` | `products` |
| `pantry_items.household_id` | `households` |
| `pantry_items.product_id` | `products` |
| `pantry_items.order_item_id` | `order_items` |
| `consumption_events.pantry_item_id` | `pantry_items` |
| `consumption_events.household_id` | `households` |
| `consumption_events.member_id` | `household_members` |
| `consumption_events.user_id` | `auth.users` |
| `consumption_norms.product_id` | `products` |
| `products.family_key` | `product_families` |

## Functions

| Function | Runs as |
|---|---|
| `public.use_pantry_item` | its owner (security definer) |
| `public.set_order_status` | its owner (security definer) |
| `public.reset_my_demo` | its owner (security definer) |
| `public.reset_demo` | its owner (security definer) |
| `public.place_orders` | its owner (security definer) |
| `public.move_cart_section` | its owner (security definer) |
| `public.join_household` | its owner (security definer) |
| `public.finish_pantry_item` | its owner (security definer) |
| `public.find_household` | its owner (security definer) |
| `public.engine_days` | the caller |
| `public.engine_blend` | the caller |
| `public.create_household` | its owner (security definer) |
| `public.compare_product` | the caller |
| `public.cart_summary` | the caller |
| `public.cancel_order` | its owner (security definer) |
| `public.admin_stats` | its owner (security definer) |
| `public.add_pantry_item` | its owner (security definer) |
| `private.seed_demo` | its owner (security definer) |
| `private.new_invite_code` | the caller |
| `private.my_store_id` | its owner (security definer) |
| `private.my_role` | its owner (security definer) |
| `private.my_household_ids` | its owner (security definer) |
| `private.my_household_id` | its owner (security definer) |
| `private.make_user` | its owner (security definer) |
| `private.log_use` | its owner (security definer) |
| `private.is_admin` | its owner (security definer) |
| `private.handle_new_user` | its owner (security definer) |
| `private.engine_observed` | its owner (security definer) |
| `private.engine_baseline` | its owner (security definer) |
