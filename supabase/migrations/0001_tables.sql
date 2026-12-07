-- 0001_tables.sql
-- Mouna AI: tables, constraints, indexes and updated_at triggers.
-- Security (grants + RLS) is in 0002_rls.sql.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- updated_at trigger function
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- stores
-- ---------------------------------------------------------------------------
create table public.stores (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9_-]+$'),
  name_en       text not null check (length(trim(name_en)) > 0),
  name_ar       text not null check (length(trim(name_ar)) > 0),
  area          text not null,
  delivery_fee  numeric(10,2) not null default 0 check (delivery_fee >= 0),
  delivery_min  int not null check (delivery_min >= 0),
  delivery_max  int not null,
  opens_at      time,
  closes_at     time,
  is_active     boolean not null default true,
  constraint stores_delivery_range check (delivery_max >= delivery_min)
);

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  key              text not null unique check (key ~ '^[a-z0-9_]+$'),
  name_en          text not null check (length(trim(name_en)) > 0),
  name_ar          text not null check (length(trim(name_ar)) > 0),
  category         text not null,
  base_unit        text not null check (base_unit in ('kg', 'L', 'piece')),
  shelf_life_days  int check (shelf_life_days > 0),
  image_path       text,
  image_source     text,
  image_license    text
);

-- ---------------------------------------------------------------------------
-- store_products: what each store sells, at what pack size and price
-- ---------------------------------------------------------------------------
create table public.store_products (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references public.stores (id) on delete cascade,
  product_id     uuid not null references public.products (id) on delete cascade,
  pack_size      numeric(12,3) not null check (pack_size > 0),
  pack_label_en  text not null,
  pack_label_ar  text not null,
  price_egp      numeric(10,2) not null check (price_egp > 0),
  stock_qty      int not null default 0 check (stock_qty >= 0),
  is_available   boolean not null default true,
  updated_at     timestamptz not null default now(),
  constraint store_products_store_product_key unique (store_id, product_id)
);
-- store_id is covered by the unique index (leading column)
create index store_products_product_id_idx on public.store_products (product_id);

create trigger store_products_set_updated_at
  before update on public.store_products
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- store_products_baseline: seed snapshot used by reset_demo(). No client access.
-- ---------------------------------------------------------------------------
create table public.store_products_baseline (
  store_id      uuid not null references public.stores (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  price_egp     numeric(10,2) not null check (price_egp > 0),
  stock_qty     int not null check (stock_qty >= 0),
  is_available  boolean not null,
  primary key (store_id, product_id)
);
create index store_products_baseline_product_id_idx on public.store_products_baseline (product_id);

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user (created by the auth trigger, 0003)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text,
  role        text not null default 'customer' check (role in ('customer', 'store', 'admin')),
  store_id    uuid references public.stores (id),
  lang        text not null default 'ar' check (lang in ('ar', 'en')),
  created_at  timestamptz not null default now(),
  constraint profiles_store_role check ((role = 'store') = (store_id is not null))
);
create index profiles_store_id_idx on public.profiles (store_id);

-- ---------------------------------------------------------------------------
-- households
-- ---------------------------------------------------------------------------
create table public.households (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(trim(name)) > 0),
  type         text not null check (type in ('individual', 'shared')),
  invite_code  text not null unique check (invite_code ~ '^MNA-[A-HJ-NP-Z2-9]{4}$'),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index households_owner_id_idx on public.households (owner_id);

-- ---------------------------------------------------------------------------
-- household_members: people in a household (with or without an account)
-- ---------------------------------------------------------------------------
create table public.household_members (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  user_id       uuid references public.profiles (id) on delete set null,
  display_name  text not null check (length(trim(display_name)) between 1 and 60),
  sex           text not null check (sex in ('male', 'female')),
  age_group     text not null check (age_group in ('child', 'teen', 'adult', 'older_adult')),
  created_at    timestamptz not null default now()
);
create index household_members_household_id_idx on public.household_members (household_id);
-- a user belongs to at most one household
create unique index household_members_user_id_key
  on public.household_members (user_id) where user_id is not null;

-- ---------------------------------------------------------------------------
-- cart_items: one shared cart per household
-- ---------------------------------------------------------------------------
create table public.cart_items (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households (id) on delete cascade,
  store_product_id  uuid not null references public.store_products (id) on delete cascade,
  qty               int not null check (qty > 0),
  added_by          uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  constraint cart_items_household_store_product_key unique (household_id, store_product_id)
);
-- household_id is covered by the unique index (leading column)
create index cart_items_store_product_id_idx on public.cart_items (store_product_id);
create index cart_items_added_by_idx on public.cart_items (added_by);

-- ---------------------------------------------------------------------------
-- orders: one store per order; written only by functions
-- ---------------------------------------------------------------------------
create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households (id) on delete cascade,
  store_id          uuid not null references public.stores (id),
  checkout_id       uuid not null,
  status            text not null default 'placed'
                    check (status in ('placed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled')),
  subtotal          numeric(10,2) not null check (subtotal >= 0),
  delivery_fee      numeric(10,2) not null check (delivery_fee >= 0),
  total             numeric(10,2) not null check (total >= 0),
  payment_method    text not null default 'cash_on_delivery' check (payment_method in ('cash_on_delivery')),
  delivery_address  text,
  customer_name     text,
  placed_by         uuid references public.profiles (id) on delete set null,
  placed_at         timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  delivered_at      timestamptz,
  cancelled_at      timestamptz
);
create index orders_household_id_idx on public.orders (household_id);
create index orders_store_id_status_idx on public.orders (store_id, status);
create index orders_checkout_id_idx on public.orders (checkout_id);
create index orders_placed_by_idx on public.orders (placed_by);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- order_items: price and pack snapshots
-- ---------------------------------------------------------------------------
create table public.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders (id) on delete cascade,
  store_product_id  uuid not null references public.store_products (id),
  product_id        uuid not null references public.products (id),
  qty               int not null check (qty > 0),
  unit_price        numeric(10,2) not null check (unit_price > 0),
  pack_size         numeric(12,3) not null check (pack_size > 0),
  expiry_date       date
);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_store_product_id_idx on public.order_items (store_product_id);
create index order_items_product_id_idx on public.order_items (product_id);

-- ---------------------------------------------------------------------------
-- pantry_items: quantities in the product's base_unit
-- ---------------------------------------------------------------------------
create table public.pantry_items (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households (id) on delete cascade,
  product_id        uuid not null references public.products (id),
  quantity          numeric(12,3) not null check (quantity >= 0),
  initial_quantity  numeric(12,3) not null check (initial_quantity > 0),
  base_unit         text not null check (base_unit in ('kg', 'L', 'piece')),
  expiry_date       date,
  source            text not null check (source in ('order', 'scan', 'manual')),
  order_item_id     uuid references public.order_items (id) on delete set null,
  added_at          timestamptz not null default now(),
  finished_at       timestamptz,
  constraint pantry_items_quantity_le_initial check (quantity <= initial_quantity)
);
create index pantry_items_household_id_idx on public.pantry_items (household_id);
create index pantry_items_product_id_idx on public.pantry_items (product_id);
create index pantry_items_order_item_id_idx on public.pantry_items (order_item_id);

-- ---------------------------------------------------------------------------
-- consumption_events: every use / finish / discard (input for the engine)
-- ---------------------------------------------------------------------------
create table public.consumption_events (
  id              uuid primary key default gen_random_uuid(),
  pantry_item_id  uuid not null references public.pantry_items (id) on delete cascade,
  household_id    uuid not null references public.households (id) on delete cascade,
  member_id       uuid references public.household_members (id) on delete set null,
  amount          numeric(12,3) not null check (amount >= 0),
  kind            text not null check (kind in ('used', 'finished', 'thrown')),
  created_at      timestamptz not null default now()
);
create index consumption_events_pantry_item_id_idx on public.consumption_events (pantry_item_id);
create index consumption_events_household_id_idx on public.consumption_events (household_id);
create index consumption_events_member_id_idx on public.consumption_events (member_id);

-- ---------------------------------------------------------------------------
-- consumption_norms: per-person daily norms (filled by role 6)
-- ---------------------------------------------------------------------------
create table public.consumption_norms (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products (id) on delete cascade,
  age_group     text not null check (age_group in ('child', 'teen', 'adult', 'older_adult')),
  sex           text not null check (sex in ('male', 'female')),
  daily_amount  numeric(12,3) not null check (daily_amount >= 0),
  base_unit     text not null check (base_unit in ('kg', 'L', 'piece')),
  source        text,
  version       text not null default '1',
  constraint consumption_norms_key unique (product_id, age_group, sex, version)
);
-- product_id is covered by the unique index (leading column)
