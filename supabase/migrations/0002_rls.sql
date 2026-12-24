-- Mouna AI · 0002 row level security
-- The anon key lives in the website; these policies are what keep data apart.
-- Helpers live in the private schema (not exposed through the API) and are
-- security definer so policies on household_members do not recurse.

grant usage on schema private to authenticated, anon;

create or replace function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function private.my_store_id() returns int
language sql stable security definer set search_path = '' as $$
  select store_id from public.profiles where id = auth.uid() and role = 'store'
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function private.my_household_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members where user_id = auth.uid()
  union
  select id from public.households where owner_id = auth.uid()
$$;

create or replace function private.my_household_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select h from private.my_household_ids() h limit 1
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

alter table public.stores              enable row level security;
alter table public.products            enable row level security;
alter table public.store_products      enable row level security;
alter table public.profiles            enable row level security;
alter table public.households          enable row level security;
alter table public.household_members   enable row level security;
alter table public.cart_items          enable row level security;
alter table public.orders              enable row level security;
alter table public.order_items         enable row level security;
alter table public.pantry_items        enable row level security;
alter table public.consumption_events  enable row level security;
alter table public.consumption_norms   enable row level security;
alter table private.seed_store_products enable row level security;  -- no policies: nobody reads it from the API

-- catalogue: everyone signed in can read stores and products
create policy stores_read on public.stores for select to anon, authenticated using (true);
create policy products_read on public.products for select to anon, authenticated using (true);
create policy norms_read on public.consumption_norms for select to authenticated using (true);

-- prices: customers compare all stores; a store account only sees its own rows
create policy store_products_read on public.store_products for select to authenticated
  using (private.my_role() is distinct from 'store' or store_id = private.my_store_id());
create policy store_products_store_update on public.store_products for update to authenticated
  using (store_id = private.my_store_id())
  with check (store_id = private.my_store_id());
revoke update on public.store_products from authenticated, anon;
grant update (price_egp, stock_qty, is_available, updated_at) on public.store_products to authenticated;

-- profiles: you read and rename yourself; role and store_id are locked
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (name, lang) on public.profiles to authenticated;

-- households: only your own; created and joined through functions
create policy households_read on public.households for select to authenticated
  using (id in (select private.my_household_ids()));
create policy households_update on public.households for update to authenticated
  using (id in (select private.my_household_ids()))
  with check (id in (select private.my_household_ids()));
revoke insert, update, delete on public.households from authenticated, anon;
grant update (name_en, name_ar, area, dismissed_hint) on public.households to authenticated;

create policy members_read on public.household_members for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy members_insert on public.household_members for insert to authenticated
  with check (household_id in (select private.my_household_ids()) and (user_id is null or user_id = auth.uid()));
create policy members_update on public.household_members for update to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
create policy members_delete on public.household_members for delete to authenticated
  using (household_id in (select private.my_household_ids()) and user_id is null);
revoke update on public.household_members from authenticated, anon;
grant update (display_name, sex, age_group, position) on public.household_members to authenticated;

-- cart: shared by everyone in the household
create policy cart_read on public.cart_items for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy cart_insert on public.cart_items for insert to authenticated
  with check (household_id in (select private.my_household_ids()) and added_by = auth.uid());
create policy cart_update on public.cart_items for update to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
create policy cart_delete on public.cart_items for delete to authenticated
  using (household_id in (select private.my_household_ids()));
revoke update on public.cart_items from authenticated, anon;
grant update (qty) on public.cart_items to authenticated;

-- orders: the household sees its orders, a store sees only its own; no direct writes
create policy orders_read on public.orders for select to authenticated
  using (household_id in (select private.my_household_ids())
         or store_id = private.my_store_id()
         or private.is_admin());
revoke insert, update, delete on public.orders from authenticated, anon;

create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));  -- orders RLS applies here
create policy order_items_expiry on public.order_items for update to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and o.store_id = private.my_store_id() and o.status in ('placed','preparing')))
  with check (exists (select 1 from public.orders o where o.id = order_id
                 and o.store_id = private.my_store_id()));
revoke insert, update, delete on public.order_items from authenticated, anon;
grant update (expiry_date) on public.order_items to authenticated;

-- pantry and consumption: read your household; writes go through functions
create policy pantry_read on public.pantry_items for select to authenticated
  using (household_id in (select private.my_household_ids()));
revoke insert, update, delete on public.pantry_items from authenticated, anon;

create policy events_read on public.consumption_events for select to authenticated
  using (household_id in (select private.my_household_ids()));
revoke insert, update, delete on public.consumption_events from authenticated, anon;

-- catalogue tables are read-only from the API
revoke insert, update, delete on public.stores, public.products, public.consumption_norms from authenticated, anon;
revoke insert, delete on public.store_products from authenticated, anon;
