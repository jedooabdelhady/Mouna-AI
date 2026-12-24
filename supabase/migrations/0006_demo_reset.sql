-- 0006: realtime, demo household seed, reset_demo (admin) and reset_my_demo (demo account)

-- live updates for the customer app and the store dashboard (RLS still applies to what each user receives)
alter publication supabase_realtime add table public.orders, public.cart_items, public.pantry_items;

-- the owner can switch individual <-> shared from "Edit household setup"
grant update (type) on public.households to authenticated;

-- create an auth user with a confirmed email (used once from the SQL editor for store/admin/demo accounts)
create or replace function private.make_user(p_email text, p_pass text, p_name text, p_lang text default 'ar')
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid();
begin
  select id into uid from auth.users where email = lower(p_email);
  if found then
    update auth.users set encrypted_password = extensions.crypt(p_pass, extensions.gen_salt('bf')), email_confirmed_at = coalesce(email_confirmed_at, now()) where id = uid;
    return uid;
  end if;
  uid := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', lower(p_email),
          extensions.crypt(p_pass, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('name', p_name, 'lang', p_lang), now(), now(),
          '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true), 'email', now(), now(), now());
  return uid;
end $$;
revoke all on function private.make_user(text, text, text, text) from public, anon, authenticated;

-- the demo household: 4 members, a pantry with history, a split cart with a bundling case, and orders in every state
create or replace function private.seed_demo(p_uid uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare hid uuid; me uuid; oid bigint; chk uuid; r record; pid int;
begin

  insert into public.households (name_en, name_ar, type, invite_code, owner_id, area)
  values ('The demo family', 'عيلة التجربة', 'shared', private.new_invite_code(), p_uid, 'Nasr City') returning id into hid;
  insert into public.household_members (household_id, user_id, display_name, sex, age_group, position) values
    (hid, p_uid, 'Demo', 'male', 'adult', 0) returning id into me;
  insert into public.household_members (household_id, display_name, sex, age_group, position) values
    (hid, 'Mona', 'female', 'adult', 1), (hid, 'Youssef', 'male', 'teen', 2), (hid, 'Salma', 'female', 'child', 3);

  -- finished packs (history the engine learns from): key, pack, days it lasted, finished N days ago
  for r in select * from (values
      ('juhayna-milk', 1.0, 3, 20), ('juhayna-milk', 1.0, 3, 14), ('juhayna-milk', 1.0, 2, 8), ('juhayna-milk', 1.0, 3, 3),
      ('el-doha-rice', 1.0, 9, 25), ('el-doha-rice', 1.0, 8, 12),
      ('afia-corn-oil', 0.8, 14, 16),
      ('el-arosa-tea', 100.0, 13, 10)) v(k, q, lasted, ago) loop
    select id into pid from public.products where key = r.k;
    insert into public.pantry_items (household_id, product_id, quantity, initial_qty, base_unit, expiry_date, source, added_at, finished_at)
    select hid, pid, 0, r.q, p.base_unit, current_date + p.shelf_life_days, 'order',
           now() - make_interval(days => r.ago + r.lasted), now() - make_interval(days => r.ago)
    from public.products p where p.id = pid;
  end loop;

  -- what is in the pantry now: key, quantity left, pack, added N days ago, expiry in N days
  for r in select * from (values
      ('juhayna-milk', 0.4, 1.0, 2, 60), ('el-doha-rice', 0.35, 1.0, 9, 300), ('afia-corn-oil', 0.5, 0.8, 4, 330),
      ('el-arosa-tea', 70.0, 100.0, 3, 500), ('juhayna-zabado', 2.0, 3.0, 4, 3), ('domty-feta', 0.3, 0.5, 10, -1),
      ('regina-spaghetti', 0.8, 0.8, 6, 400), ('heinz-ketchup', 0.2, 0.285, 20, 200), ('rashidi-halawa', 0.45, 0.5, 5, 250),
      ('dolphin-tuna', 2.0, 2.0, 7, 900), ('chipsy-salt-vinegar', 1.0, 4.0, 2, 2), ('nestle-pure-life', 3.0, 6.0, 1, 300)) v(k, left_q, q, ago, exp) loop
    insert into public.pantry_items (household_id, product_id, quantity, initial_qty, base_unit, expiry_date, source, added_at)
    select hid, p.id, r.left_q, r.q, p.base_unit, current_date + r.exp, 'order', now() - make_interval(days => r.ago)
    from public.products p where p.key = r.k;
  end loop;
  insert into public.consumption_events (pantry_item_id, household_id, member_id, user_id, amount, kind, created_at)
  select id, hid, me, p_uid, initial_qty - quantity, 'used', now() - interval '1 day'
  from public.pantry_items where household_id = hid and finished_at is null and quantity < initial_qty;

  -- a cart split across Store A (main) and Store C, where everything from C is also at A -> bundling suggestion
  insert into public.cart_items (household_id, store_product_id, qty, added_by)
  select hid, sp.id, v.qty, p_uid from (values ('store-a', 'juhayna-milk', 2), ('store-a', 'el-doha-rice', 1), ('store-a', 'afia-corn-oil', 1),
                                               ('store-c', 'chipsy-salt-vinegar', 2)) v(slug, k, qty)
  join public.stores s on s.slug = v.slug join public.products p on p.key = v.k
  join public.store_products sp on sp.store_id = s.id and sp.product_id = p.id;

  -- orders: one per status, all on the demo household (the store dashboards see them in their queues)
  for r in select * from (values
      ('store-a', 'out_for_delivery', 50, 'juhayna-zabado:2,heinz-mayonnaise:1'),
      ('store-b', 'placed', 6, 'indomie-noodles:1,el-arosa-tea:1,americana-hummus:2'),
      ('store-c', 'preparing', 18, 'molto-magnum:4,juhayna-rayeb:1'),
      ('store-a', 'ready', 35, 'almarai-milk:2,bisco-datto:6'),
      ('store-c', 'delivered', 60 * 24 * 3, 'el-doha-rice:1,afia-corn-oil:1,juhayna-milk:2')) v(slug, st, mins, items) loop
    chk := gen_random_uuid();
    insert into public.orders (household_id, store_id, checkout_id, status, subtotal, delivery_fee, total, address, placed_by, placed_at,
                               preparing_at, ready_at, out_at, delivered_at)
    select hid, s.id, chk, r.st, 0, s.delivery_fee, 0, '12 Abbas El Akkad St, Nasr City', p_uid, now() - make_interval(mins => r.mins),
           case when r.st <> 'placed' then now() - make_interval(mins => r.mins - 4) end,
           case when r.st in ('ready','out_for_delivery','delivered') then now() - make_interval(mins => r.mins - 15) end,
           case when r.st in ('out_for_delivery','delivered') then now() - make_interval(mins => r.mins - 20) end,
           case when r.st = 'delivered' then now() - make_interval(mins => r.mins - 50) end
    from public.stores s where s.slug = r.slug returning id into oid;
    insert into public.order_items (order_id, store_product_id, product_id, qty, pack_size, unit_price, expiry_date)
    select oid, sp.id, p.id, split_part(x, ':', 2)::int, sp.pack_size, sp.price_egp,
           case when r.st in ('ready','out_for_delivery','delivered') then current_date + p.shelf_life_days end
    from unnest(string_to_array(r.items, ',')) x
    join public.products p on p.key = split_part(x, ':', 1)
    join public.stores s on s.slug = r.slug
    join public.store_products sp on sp.store_id = s.id and sp.product_id = p.id;
    update public.orders o set subtotal = t.sub, total = t.sub + o.delivery_fee
    from (select sum(qty * unit_price) sub from public.order_items where order_id = oid) t where o.id = oid;
  end loop;
  return hid;
end $$;
revoke all on function private.seed_demo(uuid) from public, anon, authenticated;

-- admin: wipe every customer account and all customer data, restore store prices/stock, rebuild the demo household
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

-- demo account: put its own household back to the starting point
create or replace function public.reset_my_demo()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or (select email from auth.users where id = uid) <> 'demo@mouna.app' then raise exception 'not_demo'; end if;
  delete from public.households h using public.household_members m where m.household_id = h.id and m.user_id = uid;
  perform private.seed_demo(uid);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.reset_demo(), public.reset_my_demo() from public, anon;
grant execute on function public.reset_demo(), public.reset_my_demo() to authenticated;
