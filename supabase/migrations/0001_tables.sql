-- Mouna AI · 0001 tables
-- Every quantity is stored in the product's base_unit (kg, L or piece) so prices and
-- consumption compare correctly across stores and pack sizes.

create schema if not exists private;

create table public.stores (
  id            int generated always as identity primary key,
  slug          text not null unique,
  name_en       text not null,
  name_ar       text not null,
  area_en       text not null,
  area_ar       text not null,
  delivery_fee  numeric(8,2) not null default 0 check (delivery_fee >= 0),
  delivery_min  int not null check (delivery_min > 0),
  delivery_max  int not null check (delivery_max >= delivery_min),
  opens_at      time not null,
  closes_at     time not null,
  is_active     boolean not null default true,
  login_email   text
);

create table public.products (
  id                 int generated always as identity primary key,
  key                text not null unique,
  brand_en           text not null,
  brand_ar           text not null,
  name_en            text not null,
  name_ar            text not null,
  category           text not null check (category in ('dairy','staples','oils','canned','drinks','snacks')),
  base_unit          text not null check (base_unit in ('kg','L','piece')),
  shelf_life_days    int not null check (shelf_life_days > 0),
  shelf_life_source  text,
  barcode            text,
  image_path         text,
  image_source       text,
  image_license      text,
  sort               int not null default 0
);

create table public.store_products (
  id             int generated always as identity primary key,
  store_id       int not null references public.stores(id) on delete cascade,
  product_id     int not null references public.products(id) on delete cascade,
  pack_size      numeric(10,3) not null check (pack_size > 0),
  pack_label_en  text not null,
  pack_label_ar  text not null,
  price_egp      numeric(10,2) not null check (price_egp > 0),
  stock_qty      int not null default 0 check (stock_qty >= 0),
  is_available   boolean not null default true,
  price_source   text,
  price_date     date,
  updated_at     timestamptz not null default now(),
  unique (store_id, product_id)
);
create index on public.store_products (product_id);

-- untouched copy of the starting catalogue, used by reset_demo()
create table private.seed_store_products (like public.store_products including defaults);
alter table private.seed_store_products alter column id drop identity if exists;

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '',
  role        text not null default 'customer' check (role in ('customer','store','admin')),
  store_id    int references public.stores(id) on delete set null,
  lang        text not null default 'ar' check (lang in ('ar','en')),
  created_at  timestamptz not null default now(),
  check (role <> 'store' or store_id is not null)
);

create table public.households (
  id              uuid primary key default gen_random_uuid(),
  name_en         text not null,
  name_ar         text not null,
  type            text not null check (type in ('individual','shared')),
  invite_code     text not null unique,
  owner_id        uuid references auth.users(id) on delete set null,
  area            text not null default 'Smouha',
  dismissed_hint  text,
  created_at      timestamptz not null default now()
);

create table public.household_members (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  user_id       uuid references auth.users(id) on delete set null,
  display_name  text not null default '',
  sex           text not null check (sex in ('male','female')),
  age_group     text not null check (age_group in ('child','teen','adult','older_adult')),
  position      int not null default 0,
  created_at    timestamptz not null default now()
);
create index on public.household_members (household_id);
create unique index household_members_one_home on public.household_members (user_id) where user_id is not null;

create table public.cart_items (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households(id) on delete cascade,
  store_product_id  int not null references public.store_products(id) on delete cascade,
  qty               int not null check (qty > 0 and qty <= 99),
  added_by          uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (household_id, store_product_id)
);

create table public.orders (
  id              bigint generated always as identity (start with 1001) primary key,
  household_id    uuid not null references public.households(id) on delete cascade,
  store_id        int not null references public.stores(id),
  checkout_id     uuid not null,
  status          text not null default 'placed'
                  check (status in ('placed','preparing','ready','out_for_delivery','delivered','cancelled')),
  subtotal        numeric(10,2) not null,
  delivery_fee    numeric(8,2) not null,
  total           numeric(10,2) not null,
  payment_method  text not null default 'cash_on_delivery',
  address         text,
  placed_by       uuid references auth.users(id) on delete set null,
  placed_at       timestamptz not null default now(),
  preparing_at    timestamptz,
  ready_at        timestamptz,
  out_at          timestamptz,
  delivered_at    timestamptz,
  cancelled_at    timestamptz
);
create index on public.orders (store_id, status);
create index on public.orders (household_id);

create table public.order_items (
  id                bigint generated always as identity primary key,
  order_id          bigint not null references public.orders(id) on delete cascade,
  store_product_id  int not null references public.store_products(id),
  product_id        int not null references public.products(id),
  qty               int not null check (qty > 0),
  pack_size         numeric(10,3) not null,
  unit_price        numeric(10,2) not null,
  expiry_date       date
);
create index on public.order_items (order_id);

create table public.pantry_items (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  product_id     int not null references public.products(id),
  quantity       numeric(10,3) not null check (quantity >= 0),
  initial_qty    numeric(10,3) not null check (initial_qty > 0),
  base_unit      text not null,
  expiry_date    date,
  source         text not null check (source in ('order','scan','manual')),
  order_item_id  bigint references public.order_items(id) on delete set null,
  added_at       timestamptz not null default now(),
  finished_at    timestamptz
);
create index on public.pantry_items (household_id, product_id);

create table public.consumption_events (
  id              bigint generated always as identity primary key,
  pantry_item_id  uuid not null references public.pantry_items(id) on delete cascade,
  household_id    uuid not null references public.households(id) on delete cascade,
  member_id       uuid references public.household_members(id) on delete set null,
  user_id         uuid references auth.users(id) on delete set null,
  amount          numeric(10,3) not null check (amount >= 0),
  kind            text not null check (kind in ('used','finished','thrown')),
  created_at      timestamptz not null default now()
);
create index on public.consumption_events (household_id);

create table public.consumption_norms (
  id            int generated always as identity primary key,
  product_id    int not null references public.products(id) on delete cascade,
  age_group     text not null check (age_group in ('child','teen','adult','older_adult')),
  sex           text not null check (sex in ('male','female')),
  daily_amount  numeric(10,5) not null check (daily_amount >= 0),
  base_unit     text not null,
  source        text not null,
  version       text not null,
  unique (product_id, age_group, sex, version)
);
