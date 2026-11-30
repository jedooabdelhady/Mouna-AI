# Mouna AI: data contract (backend, role 2)

This is the contract the frontend (roles 1 and 4) and the prediction engine (role 6) code against.
Backend: Supabase (Postgres + Auth + Storage + Realtime). Everything here is enforced in the database
with Row Level Security (RLS) and grants, not in the UI.

- **Money:** `numeric(10,2)`, EGP. **Quantities:** `numeric(12,3)`, always in the product's `base_unit` (`kg`, `L` or `piece`).
- **IDs:** `uuid`. **Timestamps:** `timestamptz` (ISO strings in JSON).
- **Roles:** `customer` (every sign-up), `store`, `admin`. Store and admin accounts are created by `scripts/create-accounts.mjs`.
- `anon` (not signed in) can read **nothing**. Every call needs a signed-in user.

<!-- TABLES -->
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
const { data: hh } = await supabase.from('household_members').select('household_id').eq('user_id', user.id).single()
await supabase.from('cart_items').upsert(
  { household_id: hh.household_id, store_product_id, qty: 1, added_by: user.id },
  { onConflict: 'household_id,store_product_id' })
```
(Upsert needs `qty` in the update; to add to an existing row read it first, or update `qty` directly.)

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
<!-- /TABLES -->
