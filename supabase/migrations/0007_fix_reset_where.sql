-- 0007: Supabase's safe-update guard rejects DELETE without WHERE; reset_demo() now uses 'where true'.
-- (0006 in this folder already has the fix; this file records the change applied to the live database.)
create or replace function public.reset_demo()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare demo uuid; n int;
begin
  if not private.is_admin() then raise exception 'admins_only'; end if;
  select id into demo from auth.users where email = 'demo@mouna.app';
  delete from public.households where true;            -- cascades members, cart, orders, order items, pantry, events
  with gone as (delete from auth.users u using public.profiles p
                where p.id = u.id and p.role = 'customer' and u.id is distinct from demo returning 1)
  select count(*) into n from gone;
  update public.store_products sp set price_egp = s.price_egp, stock_qty = s.stock_qty, is_available = s.is_available,
         pack_size = s.pack_size, pack_label_en = s.pack_label_en, pack_label_ar = s.pack_label_ar, updated_at = now()
  from private.seed_store_products s where s.id = sp.id;
  if demo is not null then perform private.seed_demo(demo); end if;
  return jsonb_build_object('customers_removed', n, 'demo_reseeded', demo is not null);
end $$;
