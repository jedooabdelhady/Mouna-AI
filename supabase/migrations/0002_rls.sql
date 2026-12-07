-- 0002_rls.sql
-- Private helper functions, explicit grants and RLS policies.
-- Rule: anon gets nothing; authenticated gets exactly what each table needs;
-- service_role gets everything. RLS is enabled on every public table.

-- ---------------------------------------------------------------------------
-- private schema (not exposed by the Data API)
-- ---------------------------------------------------------------------------
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Raise one of the documented error codes. detail is JSON text.
create or replace function private.fail(p_code text, p_detail jsonb default '{}'::jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = coalesce(p_detail, '{}'::jsonb)::text;
end;
$$;

create or replace function private.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function private.my_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.store_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'store';
$$;

create or replace function private.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id from public.household_members m where m.user_id = (select auth.uid()) limit 1;
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())), false);
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.fail(text, jsonb),
  private.my_role(),
  private.my_store_id(),
  private.my_household_id(),
  private.is_admin()
to authenticated;
grant execute on all functions in schema private to service_role;

-- ---------------------------------------------------------------------------
-- Explicit grants. Start from nothing.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

grant all on all tables in schema public to service_role;

-- profiles: read; update own name + lang only
grant select on public.profiles to authenticated;
grant update (name, lang) on public.profiles to authenticated;

-- catalogue
grant select, insert, update, delete on public.stores to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, delete on public.store_products to authenticated;
grant update (price_egp, stock_qty, is_available) on public.store_products to authenticated;

-- households: read; members may edit their profile fields
grant select on public.households to authenticated;
grant select on public.household_members to authenticated;
grant update (display_name, sex, age_group) on public.household_members to authenticated;

-- cart
grant select, delete on public.cart_items to authenticated;
grant insert (household_id, store_product_id, qty, added_by) on public.cart_items to authenticated;
grant update (qty) on public.cart_items to authenticated;

-- orders: read only for clients
grant select on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant update (expiry_date) on public.order_items to authenticated;

-- pantry
grant select, delete on public.pantry_items to authenticated;
grant insert (household_id, product_id, quantity, initial_quantity, base_unit, expiry_date, source)
  on public.pantry_items to authenticated;
grant select on public.consumption_events to authenticated;

-- norms
grant select, insert, update, delete on public.consumption_norms to authenticated;

-- store_products_baseline: no client grants at all

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.stores                  enable row level security;
alter table public.products                enable row level security;
alter table public.store_products          enable row level security;
alter table public.store_products_baseline enable row level security;
alter table public.profiles                enable row level security;
alter table public.households              enable row level security;
alter table public.household_members       enable row level security;
alter table public.cart_items              enable row level security;
alter table public.orders                  enable row level security;
alter table public.order_items             enable row level security;
alter table public.pantry_items            enable row level security;
alter table public.consumption_events      enable row level security;
alter table public.consumption_norms       enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- stores, products: everyone signed in reads; admin writes
-- ---------------------------------------------------------------------------
create policy stores_select on public.stores
  for select to authenticated using (true);
create policy stores_admin_insert on public.stores
  for insert to authenticated with check ((select private.is_admin()));
create policy stores_admin_update on public.stores
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy stores_admin_delete on public.stores
  for delete to authenticated using ((select private.is_admin()));

create policy products_select on public.products
  for select to authenticated using (true);
create policy products_admin_insert on public.products
  for insert to authenticated with check ((select private.is_admin()));
create policy products_admin_update on public.products
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy products_admin_delete on public.products
  for delete to authenticated using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- store_products: customers + admin read all; a store reads only its own
-- ---------------------------------------------------------------------------
create policy store_products_select on public.store_products
  for select to authenticated
  using (
    (select private.my_role()) in ('customer', 'admin')
    or store_id = (select private.my_store_id())
  );

create policy store_products_update on public.store_products
  for update to authenticated
  using (store_id = (select private.my_store_id()) or (select private.is_admin()))
  with check (store_id = (select private.my_store_id()) or (select private.is_admin()));

create policy store_products_admin_insert on public.store_products
  for insert to authenticated with check ((select private.is_admin()));
create policy store_products_admin_delete on public.store_products
  for delete to authenticated using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- households, household_members
-- ---------------------------------------------------------------------------
create policy households_select on public.households
  for select to authenticated
  using (id = (select private.my_household_id()) or (select private.is_admin()));

create policy household_members_select on public.household_members
  for select to authenticated
  using (household_id = (select private.my_household_id()) or (select private.is_admin()));

create policy household_members_update on public.household_members
  for update to authenticated
  using (household_id = (select private.my_household_id()))
  with check (household_id = (select private.my_household_id()));

-- ---------------------------------------------------------------------------
-- cart_items: own household only
-- ---------------------------------------------------------------------------
create policy cart_items_select on public.cart_items
  for select to authenticated
  using (household_id = (select private.my_household_id()));

create policy cart_items_insert on public.cart_items
  for insert to authenticated
  with check (
    household_id = (select private.my_household_id())
    and added_by = (select auth.uid())
    and exists (
      select 1
      from public.store_products sp
      join public.stores s on s.id = sp.store_id
      where sp.id = store_product_id
        and sp.is_available
        and sp.stock_qty > 0
        and s.is_active
    )
  );

create policy cart_items_update on public.cart_items
  for update to authenticated
  using (household_id = (select private.my_household_id()))
  with check (household_id = (select private.my_household_id()));

create policy cart_items_delete on public.cart_items
  for delete to authenticated
  using (household_id = (select private.my_household_id()));

-- ---------------------------------------------------------------------------
-- orders: own household, or the store's own orders; admin all. No client writes.
-- ---------------------------------------------------------------------------
create policy orders_select on public.orders
  for select to authenticated
  using (
    household_id = (select private.my_household_id())
    or store_id = (select private.my_store_id())
    or (select private.is_admin())
  );

-- order_items: visible through the parent order (orders RLS applies inside)
create policy order_items_select on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- stores fill expiry_date on their own orders while placed / preparing
create policy order_items_store_update_expiry on public.order_items
  for update to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.store_id = (select private.my_store_id())
        and o.status in ('placed', 'preparing')
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.store_id = (select private.my_store_id())
        and o.status in ('placed', 'preparing')
    )
  );

-- ---------------------------------------------------------------------------
-- pantry_items
-- ---------------------------------------------------------------------------
create policy pantry_items_select on public.pantry_items
  for select to authenticated
  using (household_id = (select private.my_household_id()));

create policy pantry_items_insert on public.pantry_items
  for insert to authenticated
  with check (
    household_id = (select private.my_household_id())
    and source in ('manual', 'scan')
    and initial_quantity = quantity
    and order_item_id is null
    and finished_at is null
    and exists (
      select 1 from public.products p
      where p.id = product_id and p.base_unit = pantry_items.base_unit
    )
  );

create policy pantry_items_delete_manual on public.pantry_items
  for delete to authenticated
  using (household_id = (select private.my_household_id()) and source = 'manual');

-- ---------------------------------------------------------------------------
-- consumption_events: read own household; writes only via functions
-- ---------------------------------------------------------------------------
create policy consumption_events_select on public.consumption_events
  for select to authenticated
  using (household_id = (select private.my_household_id()));

-- ---------------------------------------------------------------------------
-- consumption_norms: everyone signed in reads; admin writes
-- ---------------------------------------------------------------------------
create policy consumption_norms_select on public.consumption_norms
  for select to authenticated using (true);
create policy consumption_norms_admin_insert on public.consumption_norms
  for insert to authenticated with check ((select private.is_admin()));
create policy consumption_norms_admin_update on public.consumption_norms
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy consumption_norms_admin_delete on public.consumption_norms
  for delete to authenticated using ((select private.is_admin()));

-- store_products_baseline: RLS on, no policies, no grants => unreachable by clients.
