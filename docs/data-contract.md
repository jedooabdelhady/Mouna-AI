# Mouna AI: data contract (backend, role 2)

This is the contract the frontend (roles 1 and 4) and the prediction engine (role 6) code against.
Backend: Supabase (Postgres + Auth + Storage + Realtime). Everything here is enforced in the database
with Row Level Security (RLS) and grants, not in the UI.

- **Money:** `numeric(10,2)`, EGP. **Quantities:** `numeric(12,3)`, always in the product's `base_unit` (`kg`, `L` or `piece`).
- **IDs:** `uuid`. **Timestamps:** `timestamptz` (ISO strings in JSON).
- **Roles:** `customer` (every sign-up), `store`, `admin`. Store and admin accounts are created by `scripts/create-accounts.mjs`.
- `anon` (not signed in) can read **nothing**. Every call needs a signed-in user.

## 1. Tables

"Read" and "Write" say who can do it through the Data API (supabase-js). "Functions only" means there is no
direct write grant: use the RPC functions in section 2.

### `stores`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| slug | text | unique, e.g. `elnour` |
| name_en, name_ar | text | |
| area | text | e.g. `Smouha` |
| delivery_fee | numeric(10,2) | ≥ 0 |
| delivery_min, delivery_max | int | delivery time window, minutes |
| opens_at, closes_at | time | |
| is_active | bool | inactive stores count as unavailable everywhere |

Read: any signed-in user. Write: admin only.

### `products`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| key | text | unique snake_case, e.g. `sunflower_oil` |
| name_en, name_ar | text | |
| category | text | |
| base_unit | text | `kg` \| `L` \| `piece` |
| shelf_life_days | int | nullable |
| image_path | text | nullable, e.g. `products/milk.jpg` (see section 5) |
| image_source, image_license | text | attribution |

Read: any signed-in user. Write: admin only.

### `store_products`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| store_id | uuid | → stores |
| product_id | uuid | → products; unique(store_id, product_id) |
| pack_size | numeric(12,3) | > 0, in base_unit (e.g. `0.8` L) |
| pack_label_en, pack_label_ar | text | e.g. `800 ml` / `٨٠٠ مل` |
| price_egp | numeric(10,2) | price of one pack |
| stock_qty | int | packs in stock, ≥ 0 |
| is_available | bool | |
| updated_at | timestamptz | auto |

Read: customers and admin see all rows; a **store sees only its own rows**.
Write: a store may update **only** `price_egp`, `stock_qty`, `is_available` on its own rows (column grant).
Admin may insert / delete rows and update those three columns on any row. Pack fields (`pack_size`, labels) are changed through the seed or the service role.

### `store_products_baseline`
Seed snapshot (`store_id, product_id, price_egp, stock_qty, is_available`) used by `reset_demo()`.
**No client access** (RLS on, no grants).

### `profiles`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK = `auth.users.id` |
| name | text | from sign-up metadata `name`, falls back to the e-mail's local part |
| role | text | `customer` \| `store` \| `admin`, default `customer` |
| store_id | uuid | set only when role = `store` (enforced by a check) |
| lang | text | `ar` \| `en`, default `ar` |
| created_at | timestamptz | |

Read: own row; admin reads all. Write: own `name` and `lang` only. **Nobody can change their own `role` or `store_id`** (the update is rejected with a permission error).

Created automatically on sign-up. Pass metadata like this:
```js
await supabase.auth.signUp({ email, password, options: { data: { name: 'Mona', lang: 'ar' } } })
```
Any `role` in metadata is ignored.

### `households`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| name | text | |
| type | text | `individual` ("أنا بس") \| `shared` ("سكن مشترك") |
| invite_code | text | unique, `MNA-XXXX` from `A-H J-N P-Z 2-9` |
| owner_id | uuid | → profiles |
| created_at | timestamptz | |

Read: own household; admin all. Write: functions only (`create_household`, `join_household`).

### `household_members`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| household_id | uuid | → households |
| user_id | uuid | nullable; set for members with an account. A user is in at most one household |
| display_name | text | 1–60 chars |
| sex | text | `male` \| `female` |
| age_group | text | `child` \| `teen` \| `adult` \| `older_adult` |
| created_at | timestamptz | |

Read: own household; admin all. Write: rows are created by functions. Any member may update
`display_name`, `sex`, `age_group` of rows in their own household.

### `cart_items`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| household_id | uuid | the cart belongs to the household |
| store_product_id | uuid | → store_products; unique(household_id, store_product_id) |
| qty | int | number of packs, > 0 |
| added_by | uuid | must equal the caller |
| created_at | timestamptz | |

Read: own household. Insert: own household, `added_by = auth.uid()`, and the store_product must be available
(`is_available`, `stock_qty > 0`, store active). Update: `qty` only. Delete: own household.

```js
const { data: { user } } = await supabase.auth.getUser()
const { data: me } = await supabase.from('household_members').select('household_id').eq('user_id', user.id).single()

// add a new line
await supabase.from('cart_items').insert({ household_id: me.household_id, store_product_id, qty: 1, added_by: user.id })
// change quantity of an existing line (only qty is writable)
await supabase.from('cart_items').update({ qty: 3 }).eq('id', cartItemId)
// remove a line
await supabase.from('cart_items').delete().eq('id', cartItemId)
```
Adding a product already in the cart violates `unique(household_id, store_product_id)` (Postgres code `23505`):
update that row's `qty` instead. Use `cart_summary()` to render the cart.

### `orders`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| household_id | uuid | |
| store_id | uuid | one store per order |
| checkout_id | uuid | shared by all orders from one "Order all" |
| status | text | `placed` → `preparing` → `ready` → `out_for_delivery` → `delivered`, or `cancelled` |
| subtotal, delivery_fee, total | numeric(10,2) | computed by the database only |
| payment_method | text | always `cash_on_delivery` |
| delivery_address | text | |
| customer_name | text | snapshot, so the store never reads `profiles` |
| placed_by | uuid | |
| placed_at, updated_at, delivered_at, cancelled_at | timestamptz | |

Read: own household; a store reads its own orders; admin all. **Write: functions only** (`place_orders`, `set_order_status`, `cancel_order`).

### `order_items`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| order_id | uuid | → orders |
| store_product_id, product_id | uuid | |
| qty | int | packs |
| unit_price | numeric(10,2) | **pack** price snapshot at order time |
| pack_size | numeric(12,3) | pack size snapshot |
| expiry_date | date | filled by the store before `ready` |

Read: whoever can read the parent order. Write: a store may update **only** `expiry_date` on its own orders while status is `placed` or `preparing`.

```js
await supabase.from('order_items').update({ expiry_date: '2026-12-20' }).eq('id', itemId)
```

### `pantry_items`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| household_id | uuid | |
| product_id | uuid | |
| quantity | numeric(12,3) | what is left, base_unit |
| initial_quantity | numeric(12,3) | what it started with |
| base_unit | text | must match the product's base_unit |
| expiry_date | date | nullable |
| source | text | `order` \| `scan` \| `manual` |
| order_item_id | uuid | set for `order` items |
| added_at, finished_at | timestamptz | `finished_at` set when used up / thrown |

Read: own household. Insert: own household with `source` `manual` or `scan` and `initial_quantity = quantity`.
Delete: own `manual` items. Every other change goes through `use_pantry_item`, `finish_pantry_item`, `discard_pantry_item`.
Items with `source = 'order'` are created automatically when an order is delivered.

### `consumption_events`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| pantry_item_id | uuid | |
| household_id | uuid | |
| member_id | uuid | who used it (nullable) |
| amount | numeric(12,3) | base_unit |
| kind | text | `used` \| `finished` \| `thrown` |
| created_at | timestamptz | |

Read: own household. Write: functions only. Role 6 learns from these rows.

### `consumption_norms`
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| product_id | uuid | |
| age_group, sex | text | same values as members |
| daily_amount | numeric(12,3) | per person per day, base_unit |
| base_unit | text | |
| source | text | |
| version | text | unique(product_id, age_group, sex, version) |

Read: any signed-in user. Write: admin (role 6 loads it through the seed).

## 2. Functions (RPC)

Call every function with named parameters:

```js
const { data, error } = await supabase.rpc('compare_product', { p_product_id: productId })
```

### 2.0 Errors

Every business error is raised with Postgres code `P0001`. supabase-js gives you:

```js
error.code     // 'P0001'
error.message  // one of the codes below, e.g. 'not_enough_stock'
error.details  // JSON text with extra info, e.g. '{"product_key":"eggs","store_id":"…","requested":5,"available":3}'
```
```js
if (error?.code === 'P0001') {
  const info = JSON.parse(error.details || '{}')
  showError(error.message, info)   // switch on error.message
}
```

| code | meaning |
| --- | --- |
| `not_signed_in` | no JWT |
| `not_allowed` | wrong role, or the row is not yours (also used for unknown ids, so nothing leaks) |
| `no_household` | the customer has no household yet (call `create_household` / `join_household`) |
| `already_in_household` | a user can be in one household only |
| `invalid_invite_code` | no household with this code |
| `household_not_joinable` | the code belongs to an `individual` household |
| `invalid_input` | bad parameter; `details.field` and `details.reason` say which |
| `empty_section` | nothing to move / order for that store |
| `item_unavailable` | product not sold / not available / store inactive; `details.product_key` |
| `not_enough_stock` | `details.product_key`, `requested`, `available` |
| `invalid_status_transition` | `details.from`, `to`, `expected` |
| `expiry_dates_missing` | `details.order_item_ids` |
| `cannot_cancel` | `details.status` |
| `invalid_amount` | amount ≤ 0, or the pantry item is already finished |

Permission errors from the database itself (writing a column you have no grant on, inserting a row RLS rejects)
come back with code `42501`. Calls without a session get HTTP 401.

### 2.1 `create_household(p_name, p_type, p_self, p_members)`: customer

| param | type | |
| --- | --- | --- |
| `p_name` | text | 1–80 chars |
| `p_type` | text | `individual` \| `shared` |
| `p_self` | jsonb | `{display_name, sex, age_group}`; `age_group` must be `adult` or `older_adult` |
| `p_members` | jsonb | array of the same shape, default `[]`; must be empty for `individual`; max 20 |

Returns the household with its members. Errors: `already_in_household`, `invalid_input`, `not_allowed` (not a customer).

```js
const { data } = await supabase.rpc('create_household', {
  p_name: 'بيت منى', p_type: 'shared',
  p_self: { display_name: 'منى', sex: 'female', age_group: 'adult' },
  p_members: [{ display_name: 'يوسف', sex: 'male', age_group: 'child' }],
})
```
```json
{
  "id": "6f1c…", "name": "بيت منى", "type": "shared", "invite_code": "MNA-48C2",
  "owner_id": "a1b2…", "created_at": "2026-11-30T20:00:00+00:00",
  "members": [
    { "id": "m1…", "user_id": "a1b2…", "display_name": "منى", "sex": "female", "age_group": "adult", "created_at": "…" },
    { "id": "m2…", "user_id": null, "display_name": "يوسف", "sex": "male", "age_group": "child", "created_at": "…" }
  ]
}
```

### 2.2 `join_household(p_invite_code, p_display_name, p_sex, p_age_group, p_member_id?)`: customer

Joins a `shared` household. The code is case-insensitive. Same return shape as `create_household`.

**`p_member_id` (optional, added):** to "pick yourself" from members already listed (ones with `user_id = null`), pass that
member's id. The row is linked to the caller and updated with the given name, sex and age group. Without it, a new member row is added.
Note: RLS hides a household's members until you are in it, so the joiner can't list them before joining. Either
join without `p_member_id`, or get the member id from the inviter (e.g. inside an invite link).

Errors: `already_in_household`, `invalid_invite_code`, `household_not_joinable`, `invalid_input`.

```js
await supabase.rpc('join_household', { p_invite_code: 'mna-48c2', p_display_name: 'Ali', p_sex: 'male', p_age_group: 'teen' })
```

### 2.3 `compare_product(p_product_id)`: customer (read-only)

Returns one row per store that sells the product, best first.

- `unit_price = price_egp / pack_size` (per `base_unit`, 4 decimals).
- `available = is_available and stock_qty > 0 and store.is_active`. Unavailable rows come last with `rank = null`, `is_cheapest = false` and null savings.
- Order of available rows: unit price ↑, then `delivery_fee` ↑, then `delivery_max` ↑ (faster), then slug.
- `saving_per_unit` = most expensive available unit price − this row's; `saving_per_pack = saving_per_unit × pack_size` (2 decimals).

| column | type |
| --- | --- |
| store_id, store_slug, store_name_en, store_name_ar, store_area | |
| store_product_id | uuid (use it to add to cart) |
| pack_size, pack_label_en, pack_label_ar, price_egp | |
| unit_price, base_unit | |
| delivery_fee, delivery_min, delivery_max | |
| available | bool |
| rank | int, 1 = best, null if unavailable |
| is_cheapest | bool |
| saving_per_unit, saving_per_pack | numeric |

```js
const { data: rows } = await supabase.rpc('compare_product', { p_product_id })
```
```json
[
  { "store_slug": "bahary", "store_product_id": "…", "pack_size": 1, "pack_label_en": "1 kg", "price_egp": 30.00,
    "unit_price": 30.0000, "base_unit": "kg", "delivery_fee": 10.00, "delivery_min": 40, "delivery_max": 60,
    "available": true, "rank": 1, "is_cheapest": true, "saving_per_unit": 1.0000, "saving_per_pack": 1.00 },
  { "store_slug": "elnour", "unit_price": 30.0000, "delivery_fee": 15.00, "rank": 2, "is_cheapest": false, "saving_per_unit": 1.0000 },
  { "store_slug": "greenbasket", "unit_price": 31.0000, "rank": 3, "is_cheapest": false, "saving_per_unit": 0.0000 }
]
```
(Rows shortened; every row has all columns.)

### 2.4 `cart_summary()`: customer (read-only)

The household cart, one section per store. Sections are ordered **main store first**
(most items → bigger subtotal → slug). `items_count` = number of cart lines (products), not the sum of quantities.

```js
const { data: cart } = await supabase.rpc('cart_summary')
```
```json
{
  "cart_signature": "9e107d9d372bb6826bd81d3542a419d6",
  "grand_total": 328.00,
  "sections": [
    {
      "store_id": "…", "store_slug": "elnour", "store_name_en": "El Nour Market", "store_name_ar": "النور ماركت",
      "store_area": "Smouha", "delivery_fee": 15.00, "delivery_min": 30, "delivery_max": 45,
      "items_count": 3, "subtotal": 273.00, "total": 288.00,
      "items": [
        { "cart_item_id": "…", "store_product_id": "…", "product_id": "…", "key": "milk",
          "name_en": "Full-cream milk", "name_ar": "لبن كامل الدسم", "image_path": null, "base_unit": "L",
          "pack_size": 1, "pack_label_en": "1 L", "pack_label_ar": "١ لتر",
          "qty": 2, "unit_price": 38.00, "line_total": 76.00, "available": true, "stock_qty": 40 }
      ]
    },
    { "store_slug": "bahary", "items_count": 1, "subtotal": 30.00, "delivery_fee": 10.00, "total": 40.00, "items": [] }
  ],
  "suggestion": {
    "main_store_id": "<elnour id>",
    "moves": [
      { "from_store_id": "<bahary id>",
        "items": [ { "product_id": "…", "from_store_product_id": "…", "to_store_product_id": "…",
                     "qty": 4, "needed_qty": 4, "from_price": 7.50, "to_price": 8.00 } ],
        "price_diff": 2.00, "delivery_saved": 10.00, "net": -8.00 }
    ]
  }
}
```

- In cart items, **`unit_price` is the pack price** (same meaning as `order_items.unit_price`). The per-kg/L/piece price is in `compare_product`.
- `available` on an item = still available and `stock_qty >= qty`.
- `suggestion` is JSON `null` unless the cart has more than one store **and** at least one section can move completely
  (every product exists in the main store, available, with stock ≥ `needed_qty` + what the cart already has there).
  Sections that can't move completely are simply not in `moves`.
- `needed_qty = ceil(qty × pack_size_from / pack_size_main)`. `price_diff = Σ(to_price × needed_qty) − Σ(from_price × qty)`.
  `delivery_saved` = the moved store's fee. `net = price_diff − delivery_saved`. **Negative net = the customer saves money.**
  Both numbers are always returned, even when `net > 0`. Nothing moves until `move_cart_section` is called.
- `cart_signature` = md5 of the sorted `store_product_id:qty` pairs. Store it with "no thanks" and hide the suggestion while the signature is the same.

### 2.5 `move_cart_section(p_from_store, p_to_store)`: customer

Re-checks the movability rules, replaces every item of the `p_from_store` section with the `p_to_store` product
(qty = `needed_qty`, merged into an existing line if there is one) and returns the new `cart_summary()`.
Normally `p_to_store = suggestion.main_store_id`, but any store works if every item is there.

Errors: `invalid_input`, `empty_section`, `item_unavailable`, `not_enough_stock`.

```js
const { data: cart } = await supabase.rpc('move_cart_section', { p_from_store: move.from_store_id, p_to_store: suggestion.main_store_id })
```

### 2.6 `place_orders(p_store_ids, p_address)`: customer

| param | type | |
| --- | --- | --- |
| `p_store_ids` | uuid[] \| null | `null` = all stores in the cart ("Order all"); one section's "Order" button = `[storeId]` |
| `p_address` | text | required, 1–500 chars |

Locks cart and stock rows, validates, creates one order per store sharing one `checkout_id`, snapshots prices,
pack sizes and `customer_name`, decrements stock and removes the ordered cart rows. Cash on delivery only.
**Prices come only from the database.** If any line fails, nothing is written.

Errors: `invalid_input`, `empty_section`, `item_unavailable`, `not_enough_stock` (`details.product_key`).

```js
const { data } = await supabase.rpc('place_orders', { p_store_ids: null, p_address: '12 شارع فوزي معاذ، سموحة' })
```
```json
{ "checkout_id": "4c1f…",
  "orders": [
    { "order_id": "…", "store_id": "…", "store_slug": "bahary", "subtotal": 30.00, "delivery_fee": 10.00, "total": 40.00 },
    { "order_id": "…", "store_id": "…", "store_slug": "elnour", "subtotal": 273.00, "delivery_fee": 15.00, "total": 288.00 }
  ] }
```

### 2.7 `set_order_status(p_order_id, p_status)`: store (own orders) or admin

Only the next status is allowed: `placed → preparing → ready → out_for_delivery → delivered`.
`ready` requires every `order_items.expiry_date` (the store fills them with an `update` while `placed`/`preparing`).
`delivered` sets `delivered_at` and creates one pantry item per order item in the same transaction
(`quantity = initial_quantity = qty × pack_size`, `base_unit` from the product, `expiry_date` from the order item, `source = 'order'`).

Returns the order (shape below). Errors: `not_allowed`, `invalid_status_transition`, `expiry_dates_missing`.

```js
await supabase.rpc('set_order_status', { p_order_id, p_status: 'preparing' })
```
```json
{ "id": "…", "household_id": "…", "store_id": "…", "store_slug": "elnour", "checkout_id": "…",
  "status": "preparing", "subtotal": 273.00, "delivery_fee": 15.00, "total": 288.00,
  "payment_method": "cash_on_delivery", "delivery_address": "…", "customer_name": "Mona",
  "placed_at": "…", "updated_at": "…", "delivered_at": null, "cancelled_at": null,
  "items": [ { "id": "…", "store_product_id": "…", "product_id": "…", "key": "milk", "name_en": "…", "name_ar": "…",
               "base_unit": "L", "qty": 2, "unit_price": 38.00, "pack_size": 1.000, "line_total": 76.00, "expiry_date": null } ] }
```

### 2.8 `cancel_order(p_order_id)`: household member, the owning store, or admin

Only from `placed` or `preparing`. Restores stock and sets `cancelled_at`. Returns the order (same shape as 2.7).
Errors: `not_allowed`, `cannot_cancel`.

```js
await supabase.rpc('cancel_order', { p_order_id })
```

### 2.9 Pantry: `use_pantry_item`, `finish_pantry_item`, `discard_pantry_item`: customer

| function | params | effect |
| --- | --- | --- |
| `use_pantry_item` | `p_item_id`, `p_amount` (> 0, base_unit), `p_member_id?` | event `used` with `p_amount`; `quantity -= amount`. If `amount ≥ quantity` it behaves exactly like finish (one `finished` event with the remaining amount) |
| `finish_pantry_item` | `p_item_id`, `p_member_id?` | event `finished` with the remaining amount, `quantity = 0`, `finished_at = now()` |
| `discard_pantry_item` | `p_item_id`, `p_member_id?` | same as finish, event kind `thrown` (expired / spoiled) |

`p_member_id` = who used it (a member of the caller's household). **Default: the caller's own member row.**
Each returns the updated `pantry_items` row as JSON. Errors: `not_allowed` (not your household), `invalid_amount`
(amount ≤ 0 or already finished), `invalid_input` (member not in household).

```js
await supabase.rpc('use_pantry_item', { p_item_id, p_amount: 0.25 })         // used 250 ml of milk
await supabase.rpc('finish_pantry_item', { p_item_id, p_member_id: kidId })
await supabase.rpc('discard_pantry_item', { p_item_id })
```
```json
{ "id": "…", "household_id": "…", "product_id": "…", "quantity": 1.750, "initial_quantity": 2.000, "base_unit": "L",
  "expiry_date": "2026-12-20", "source": "order", "order_item_id": "…", "added_at": "…", "finished_at": null }
```

Adding by hand / scan is a plain insert:
```js
await supabase.from('pantry_items').insert({ household_id, product_id, quantity: 1, initial_quantity: 1, base_unit: 'kg', source: 'manual' })
```

### 2.10 `pantry_predictions()`: customer (read-only)

One row per product that has unfinished pantry items in the caller's household, nearest expiry first.

| column | |
| --- | --- |
| product_id, key, name_en, name_ar | |
| remaining | sum of `quantity` of unfinished items, base_unit |
| base_unit | |
| nearest_expiry | date or null |
| days_to_runout, daily_rate, basis, n_packs | from `engine_predict` (today the stub: `null, null, 'not_enough_data', 0`) |

```js
const { data } = await supabase.rpc('pantry_predictions')
```
```json
[ { "product_id": "…", "key": "milk", "name_en": "Full-cream milk", "name_ar": "لبن كامل الدسم", "remaining": 1.750,
    "base_unit": "L", "nearest_expiry": "2026-12-20", "days_to_runout": null, "daily_rate": null,
    "basis": "not_enough_data", "n_packs": 0 } ]
```

### 2.11 `reset_demo()`: admin only

Deletes every customer account (from `auth.users`, cascading to profiles) and all households, members, carts,
orders, pantry items and consumption events, then restores every store's `price_egp`, `stock_qty` and `is_available`
from `store_products_baseline`. Store rows that are not in the baseline (added by an admin) are removed.
Store and admin accounts, stores, products and norms stay. Errors: `not_allowed`.

```js
const { data } = await supabase.rpc('reset_demo')
```
```json
{ "customers_deleted": 4, "households_deleted": 3, "orders_deleted": 7,
  "store_products_restored": 23, "store_products_removed": 0, "auth_users_deleted": true }
```
If `auth_users_deleted` is `false` (the database was not allowed to delete auth users), run
`node --env-file=.env.local scripts/reset-demo.mjs`, which deletes them through the Auth Admin API.

## 3. Realtime: store dashboard

`public.orders` is in the `supabase_realtime` publication. RLS applies, so a store only receives its own orders
(and a household only its own). Filtering by `store_id` is optional but saves traffic.

```js
const { data: profile } = await supabase.from('profiles').select('store_id').single()

const channel = supabase
  .channel('store-orders')
  .on('postgres_changes',
      { event: '*', schema: 'public', table: 'orders', filter: `store_id=eq.${profile.store_id}` },
      (payload) => {
        // payload.eventType: 'INSERT' | 'UPDATE'; payload.new: the order row
        refreshOrder(payload.new.id)
      })
  .subscribe()
// later: supabase.removeChannel(channel)
```
The payload carries the `orders` row only. Read the items with
`supabase.from('order_items').select('*, products(key, name_en, name_ar, base_unit)').eq('order_id', id)`.

## 4. Auth quick reference

```js
// customer sign-up (email confirmation is off, you get a session immediately)
await supabase.auth.signUp({ email, password, options: { data: { name: 'Mona', lang: 'ar' } } })
await supabase.auth.signInWithPassword({ email, password })
const { data: profile } = await supabase.from('profiles').select('role, store_id, name, lang').single()
// route: role === 'store' → store.html, 'admin' → admin.html, else app.html
```
Demo logins: `admin@mouna.test`, `elnour@stores.mouna.test`, `bahary@stores.mouna.test`, `greenbasket@stores.mouna.test`.
Passwords live in each developer's `.env.local` (never in the repo). Use only the **anon / publishable key** in the browser.

## 5. Images

Bucket `product-images` is public. Object path = `products.image_path` (e.g. `products/milk.jpg`).

```
<SUPABASE_URL>/storage/v1/object/public/product-images/<image_path>
```
```js
const url = p.image_path
  ? supabase.storage.from('product-images').getPublicUrl(p.image_path).data.publicUrl
  : PLACEHOLDER
```
`image_path` is `null` when the CSV has no `image_file`: show a placeholder. Only admins (or the service role,
used by `scripts/upload-images.mjs`) can upload, replace or delete images. Max 5 MB; jpeg, png or webp.

## 6. `engine_predict`: contract for role 6

```sql
public.engine_predict(p_household_id uuid, p_product_id uuid, p_remaining numeric)
returns table (days_to_runout numeric, daily_rate numeric, basis text, n_packs int)
```
- Return **exactly one row**. `p_remaining` is in the product's `base_unit`.
- `daily_rate`: expected use per day (base_unit/day). `days_to_runout`: days until `p_remaining` is used up.
- `basis`: short text code of what the numbers are based on, e.g. `'not_enough_data'` (stub), `'norms'`, `'history'`, `'blend'`.
- `n_packs`: suggested packs to buy (0 = nothing).
- Inputs: `consumption_events` (kind, amount, member_id, created_at), `pantry_items`, `household_members`
  (sex, age_group), `consumption_norms` (daily_amount per age_group / sex / version), `products`.
- Replace it in a **new** migration `supabase/migrations/0006_engine.sql` with `create or replace function` and the **same signature**.
  Keep it `stable security invoker set search_path = ''` (RLS then limits it to the caller's household) with fully-qualified names, and end with:
  ```sql
  revoke execute on function public.engine_predict(uuid, uuid, numeric) from public, anon;
  grant execute on function public.engine_predict(uuid, uuid, numeric) to authenticated;
  ```
  (New functions in `public` get `EXECUTE` for `PUBLIC` by default, so always revoke it.)
- `pantry_predictions()` calls it once per product.
- Optional `supabase/seed/consumption_norms.csv` headers: `product_key,age_group,sex,daily_amount,base_unit,source,version`
  (`version` defaults to `1`). `build-seed.mjs` loads it when the file exists.

## 7. Changes from the plan

| # | change | why |
| --- | --- | --- |
| 1 | `supabase/config.jsonc` instead of `config.toml` | Supabase CLI 3.4 generates and reads `config.jsonc`. Same settings: seed `./seed.sql`, email confirmations off, `http://localhost:8797` as `site_url` and in the redirect URLs |
| 2 | Added table `store_products_baseline` | seed snapshot so `reset_demo()` can restore prices, stock and availability |
| 3 | Added `orders.delivery_address` | cash on delivery needs an address; `place_orders` requires it (`invalid_input` if empty) |
| 4 | Added `orders.customer_name` | snapshot, so the store dashboard never needs to read `profiles` |
| 5 | Added `orders.placed_by` | which member placed the order |
| 6 | Added `orders.updated_at` | sorting and realtime freshness, kept by a trigger |
| 7 | Added `orders.cancelled_at` | when the order was cancelled |
| 8 | Added `order_items.pack_size` | pack snapshot: the pantry quantity stays right even if the store changes the pack later |
| 9 | Added `pantry_items.initial_quantity` | progress bars and the engine need the starting amount |
| 10 | `join_household` has an optional 5th param `p_member_id` | the README flow lets a joiner pick themselves from listed members. Default `null` keeps the planned call working |
| 11 | "Account holder is adult / older_adult" is enforced for the household **creator** (`p_self`) | joiners with their own account may be teens; the safest reading that doesn't block shared homes |
| 12 | `items_count` = number of cart lines; sections come main-store first | "most items" read as most products |
| 13 | Inactive stores (`is_active = false`) count as unavailable in compare, cart and orders | safest |
| 14 | Cart item `unit_price` = pack price; `compare_product.unit_price` = per base unit | matches `order_items.unit_price`; see 2.4 |
| 15 | `use_pantry_item` with `amount ≥ quantity` writes one `finished` event (not `used`) | "behaves like finish"; the amount is the remaining quantity, so totals stay right |
| 16 | `p_member_id` default = the caller's own member row | gives the engine a member for every event |
| 17 | Admins can't change `pack_size` / pack labels through the API | the planned column grant (price, stock, availability) applies to the whole `authenticated` role, admins included. Pack fields change through the seed CSVs or the service role. Admins can still insert / delete rows and update price, stock and availability |
| 18 | Cart availability is checked on insert only | lowering `qty` of an item that became unavailable must still work; `place_orders` re-validates everything |
| 19 | `reset_demo()` also removes `store_products` rows with no baseline row, and returns counts | restores the seed exactly |
| 20 | Added `scripts/reset-demo.mjs`, though `reset_demo()` deletes auth users itself | fallback for hosted projects (`auth_users_deleted = false`), and a one-line reset command |
| 21 | Unconditional deletes inside functions use `where true` | PostgREST loads `pg-safeupdate`, which rejects `DELETE` without `WHERE` even inside functions (found by an API smoke test) |
| 22 | Store opening hours are stored but not enforced in `place_orders` | not in the rules; the UI can show "closed" |
| 23 | An unknown order id and someone else's order both raise `not_allowed` | no information leak |
| 24 | `place_orders` with nothing to order raises `empty_section` | no dedicated code in the list |
| 25 | Empty `image_file` in the CSV → `image_path = null` | avoids broken image links before images exist |
| 26 | `build-seed.mjs` honours a `SEED_DIR` env var | only for testing the validator with broken CSVs |
| 27 | `profiles.store_id` uses `on delete restrict` | a store that has accounts can't be deleted by accident |
| 28 | Admins can't read carts, pantry or consumption events | not listed in the plan's read rules; least privilege. Admin reads households, members, orders and profiles |
