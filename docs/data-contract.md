# Data contract

All data lives in Supabase Postgres (project `mouna-ai`, ref `witunktmhkzsdxeuowei`, eu-central-1).
Schema: `supabase/migrations/0001_tables.sql`, families and variants in `0008_product_variants.sql`. Every table has row-level security (`0002_rls.sql`).

| Table | What one row is | Who can read | Who can write |
|---|---|---|---|
| `stores` | A, B, C: area, delivery fee, delivery minutes, hours, login email | everyone | SQL only |
| `product_families` | 30 families a shopper sees as one thing with options (Indomie, Juhayna milk, Zabado, Chipsy, Afia oil, Rayeb, Almarai milk; the rest are families of one): brand, name, category, default image, sort | everyone | SQL only |
| `products` | one of 53 branded products (30 originals + 23 variants): brand, name (EN/AR), category, base unit (kg, L, piece), shelf life, barcode, image + licence, `family_key`, `variant_en/ar` (type, e.g. Half cream, Vegetable), `size_en/ar` (e.g. 1.5 L, Jumbo) | everyone | SQL only |
| `store_products` | a store's offer of a product: pack size, pack label, price (EGP), stock, available | customers: all stores; a store: only its own rows | the owning store: `price_egp`, `stock_qty`, `is_available` only |
| `profiles` | one per auth user: name, role (`customer`/`store`/`admin`), `store_id` | yourself; admin sees all | yourself: `name`, `lang` |
| `households` | a home: type (individual/shared), names, invite code, owner, dismissed bundling hint | its members | members: names, type, area, hint |
| `household_members` | a person in a home: sex, age group, optional name, linked user | members of that home | members (insert/update; delete only unlinked people) |
| `cart_items` | the shared cart: store_product + qty | members | members |
| `orders` | one order per store per checkout (`checkout_id` groups them), status timestamps, totals, address | the household, the store it was placed with, admin | RPC only (`place_orders`, `set_order_status`, `cancel_order`) |
| `order_items` | lines of an order with the price paid and the expiry date the store wrote | same as the order | the store: `expiry_date` while placed/preparing |
| `pantry_items` | a pack in a pantry: quantity left, initial quantity, expiry, source, finished time | members | RPC only |
| `consumption_events` | "used some" / "finished" / "thrown" log | members | RPC only |
| `consumption_norms` | daily amount per product × age group × sex, versioned (424 rows: every product including variants) | signed-in users | SQL only |

## Variants
Each variant is its own `product_id`, so prices, stock, carts, orders, the pantry and `pantry_predictions` work per variant with no change.
The 30 original products are each the default member of their family, so existing demo carts, orders and pantries keep working.
`variant_*` is null when a family has one type; `size_*` is null when all members share a size. The app adds them to the display name only when the family has more than one value.

## RPCs used by the shop screens
`compare_product(p_product_id)` → one row per store: names, delivery fee and minutes, store_product_id, pack size and label, price, unit price, stock, available, is_cheapest, saves_egp, rank.
`cart_summary()` → sections per store (items, subtotal, delivery, total), bundling suggestions, grand total.

## Units
Quantities are stored in the product's **base unit**. A 500 ml bottle of a `L` product is `pack_size = 0.5`;
a box of 100 tea bags of a `piece` product is `pack_size = 100`. Unit price = `price_egp / pack_size`.

## Order status flow
`placed → preparing → ready → out_for_delivery → delivered`, or `cancelled` from placed/preparing.
`ready` needs every item's expiry date. `delivered` creates pantry items (`qty × pack_size`).
Cancelling restores stock.
