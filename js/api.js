/* Mouna AI · data layer on Supabase (window.API)
   One client for the whole site. Every call goes through call(), which shows a toast in
   Arabic or English when something fails. Row Level Security in the database decides what
   each signed-in user may read or change; this file never holds a secret. */
(function () {
  'use strict';
  const CFG = window.MOUNA_CONFIG;
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: (/^(login|store|admin)$/.test(document.body && document.body.dataset.page) ? 'mouna.dash.auth' : 'mouna.auth') }
  });
  const isAr = () => document.documentElement.lang === 'ar';

  /* server error codes -> friendly text */
  const ERR = {
    not_signed_in: ['Please log in again.', 'سجّل دخول تاني من فضلك.'],
    already_in_household: ['You are already in a household.', 'إنت بالفعل في بيت.'],
    code_not_found: ['We couldn’t find a home with that code.', 'ملقيناش بيت بالكود ده.'],
    member_taken: ['Someone already linked that person.', 'حد تاني اتربط بالشخص ده.'],
    out_of_stock: ['An item just ran out at the store. Check your cart.', 'صنف خلص عند المتجر. راجع سلتك.'],
    cart_empty: ['Your cart is empty.', 'السلة فاضية.'],
    store_closed: ['That store is not taking orders right now.', 'المتجر ده مش بياخد طلبات دلوقتي.'],
    expiry_missing: ['Fill in an expiry date for every item first.', 'اكتب تاريخ الصلاحية لكل صنف الأول.'],
    too_late_to_cancel: ['This order is already ready, so it can’t be cancelled.', 'الطلب جاهز خلاص، مينفعش يتلغي.'],
    not_your_order: ['This order belongs to another store.', 'الطلب ده تبع متجر تاني.'],
    not_available_at_target: ['One item isn’t available at that store.', 'فيه صنف مش متاح في المتجر ده.'],
    admins_only: ['Admins only.', 'للأدمن بس.'],
    network: ['No connection. Check your internet and try again.', 'مفيش اتصال. اتأكد من النت وجرّب تاني.'],
    generic: ['Something went wrong. Please try again.', 'حصلت مشكلة. جرّب تاني.']
  };
  function codeOf(error) {
    const msg = (error && (error.message || error.error_description || String(error))) || '';
    if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'network';
    const m = msg.match(/^([a-z_]+)/);
    return m && ERR[m[1]] ? m[1] : 'generic';
  }
  function errText(error) { const e = ERR[codeOf(error)]; return isAr() ? e[1] : e[0]; }
  function toastErr(error) {
    console.warn('[mouna]', error);
    if (window.K && K.toast) K.toast(errText(error), { icon: 'x', tone: 'red', host: document.querySelector('#screen') || document.body });
  }
  /* run a supabase query/rpc; returns data or throws after showing a toast (unless quiet) */
  async function call(promise, quiet) {
    let res;
    try { res = await promise; } catch (e) { if (!quiet) toastErr(e); throw e; }
    if (res && res.error) { if (!quiet) toastErr(res.error); throw res.error; }
    return res ? res.data : null;
  }
  const rpc = (fn, args, quiet) => call(sb.rpc(fn, args || {}), quiet);

  /* ---------- auth ---------- */
  async function session() { const { data } = await sb.auth.getSession(); return data.session; }
  async function profile() {
    const s = await session(); if (!s) return null;
    const p = await call(sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle(), true).catch(() => null);
    return p ? Object.assign({ email: s.user.email }, p) : { id: s.user.id, email: s.user.email, name: '', role: 'customer' };
  }
  async function signUp(name, email, pass, lang) {
    const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { name, lang } } });
    if (error) return { error: /registered|exists/i.test(error.message) ? 'exists' : /password/i.test(error.message) ? 'pass' : /email/i.test(error.message) ? 'email' : 'generic', raw: error };
    if (!data.session) return { error: 'confirm' };
    return { ok: true };
  }
  async function logIn(email, pass) {
    const { error } = await sb.auth.signInWithPassword({ email, password: pass });
    if (error) return { error: /invalid/i.test(error.message) ? 'badlogin' : /fetch|network/i.test(error.message) ? 'network' : 'generic', raw: error };
    return { ok: true };
  }
  const logOut = () => sb.auth.signOut({ scope: 'local' });

  /* ---------- catalogue ---------- */
  let catalog = null;
  async function loadCatalog(force) {
    if (catalog && !force) return catalog;
    const [stores, products, sp, families] = await Promise.all([
      call(sb.from('stores').select('*').order('id')),
      call(sb.from('products').select('*').order('sort')),
      call(sb.from('store_products').select('*')),
      call(sb.from('product_families').select('*').order('sort'))
    ]);
    /* a variant's display name carries its size when the family comes in more than one size,
       so "Full cream milk · 1.5 L" never reads the same as "Full cream milk · 200 ml" */
    families.forEach((f) => { f.members = products.filter((p) => p.family_key === f.key); });
    products.forEach((p) => {
      const f = families.find((x) => x.key === p.family_key);
      p.family = f || null;
      p.base_en = p.name_en; p.base_ar = p.name_ar;
      const n = (field) => (f ? new Set(f.members.map((m) => m[field] || '')).size : 1);
      const has = (name, part) => String(name).toLowerCase().includes(String(part).toLowerCase());
      ['variant', 'size'].forEach((k) => {
        if (n(k + '_en') < 2 || !p[k + '_en']) return;
        if (!has(p.name_en, p[k + '_en'])) p.name_en += ' · ' + p[k + '_en'];
        if (!has(p.name_ar, p[k + '_ar'])) p.name_ar += ' · ' + p[k + '_ar'];
      });
    });
    catalog = { stores, products, sp, families,
      family: (k) => families.find((f) => f.key === k),
      storeBySlug: (sl) => stores.find((s) => s.slug === sl),
      store: (id) => stores.find((s) => s.id === id),
      product: (id) => products.find((p) => p.id === id),
      productByKey: (k) => products.find((p) => p.key === k),
      offers: (pid) => sp.filter((r) => r.product_id === pid),
      offer: (spid) => sp.find((r) => r.id === spid) };
    return catalog;
  }

  /* ---------- household ---------- */
  async function household() {
    const me = await session(); if (!me) return null;
    const m = await call(sb.from('household_members').select('household_id').eq('user_id', me.user.id).maybeSingle());
    if (!m) return null;
    const [home, members] = await Promise.all([
      call(sb.from('households').select('*').eq('id', m.household_id).single()),
      call(sb.from('household_members').select('*').eq('household_id', m.household_id).order('position'))
    ]);
    return { home, members };
  }
  const createHousehold = (type, nameEn, nameAr, members) => rpc('create_household', { p_type: type, p_name_en: nameEn, p_name_ar: nameAr, p_members: members });
  const findHousehold = (code) => rpc('find_household', { p_code: code });
  const joinHousehold = (code, memberId, extra) => rpc('join_household', { p_code: code, p_member_id: memberId || null, p_new: extra || null });

  /* ---------- pantry ---------- */
  const pantry = (hid) => call(sb.from('pantry_items').select('*').eq('household_id', hid).is('finished_at', null).order('added_at'));
  const predictions = () => rpc('pantry_predictions', {}, true).catch(() => []);
  const addPantry = (pid, qty, exp, source) => rpc('add_pantry_item', { p_product_id: pid, p_quantity: qty, p_expiry: exp || null, p_source: source || 'manual' });
  const usePantry = (id, amount) => rpc('use_pantry_item', { p_item: id, p_amount: amount });
  const finishPantry = (id, thrown) => rpc('finish_pantry_item', { p_item: id, p_thrown: !!thrown });

  /* ---------- cart + orders ---------- */
  const compare = (pid) => rpc('compare_product', { p_product_id: pid });
  const cartSummary = () => rpc('cart_summary');
  async function cartAdd(hid, spid, delta) {
    const me = await session();
    const row = await call(sb.from('cart_items').select('id,qty').eq('household_id', hid).eq('store_product_id', spid).maybeSingle());
    const q = (row ? row.qty : 0) + delta;
    if (q <= 0) { if (row) await call(sb.from('cart_items').delete().eq('id', row.id)); return 0; }
    if (row) await call(sb.from('cart_items').update({ qty: Math.min(q, 99) }).eq('id', row.id));
    else await call(sb.from('cart_items').insert({ household_id: hid, store_product_id: spid, qty: Math.min(q, 99), added_by: me.user.id }));
    return Math.min(q, 99);
  }
  const moveSection = (from, to) => rpc('move_cart_section', { p_from_store: from, p_to_store: to });
  const dismissHint = (hid, sig) => call(sb.from('households').update({ dismissed_hint: sig }).eq('id', hid));
  const placeOrders = (storeIds, address) => rpc('place_orders', { p_store_ids: storeIds, p_address: address || null });
  const orders = (hid) => call(sb.from('orders').select('*, order_items(*)').eq('household_id', hid).order('placed_at', { ascending: false }).limit(50));
  const cancelOrder = (id) => rpc('cancel_order', { p_order_id: id });

  /* ---------- store dashboard ---------- */
  const storeOrders = (sid) => call(sb.from('orders').select('*, order_items(*)').eq('store_id', sid).order('placed_at', { ascending: false }).limit(200));
  const setStatus = (id, status) => rpc('set_order_status', { p_order_id: id, p_status: status });
  const setExpiry = (itemId, date) => call(sb.from('order_items').update({ expiry_date: date || null }).eq('id', itemId));
  const updateOffer = (spid, patch) => call(sb.from('store_products').update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq('id', spid).select().single());

  /* ---------- admin ---------- */
  const adminStats = () => rpc('admin_stats');
  const resetDemo = () => rpc('reset_demo');
  const resetMyDemo = () => rpc('reset_my_demo');

  /* ---------- realtime ---------- */
  function watch(name, table, filter, cb) {
    const ch = sb.channel(name).on('postgres_changes', Object.assign({ event: '*', schema: 'public', table }, filter ? { filter } : {}), cb).subscribe();
    return () => sb.removeChannel(ch);
  }

  /* product image + names */
  const img = (p) => (p && p.image_path ? p.image_path + '?v=2' : 'assets/products/placeholder.svg');

  window.API = { sb, call, rpc, errText, toastErr, session, profile, signUp, logIn, logOut, onAuth: (cb) => sb.auth.onAuthStateChange(cb),
    loadCatalog, household, createHousehold, findHousehold, joinHousehold,
    pantry, predictions, addPantry, usePantry, finishPantry,
    compare, cartSummary, cartAdd, moveSection, dismissHint, placeOrders, orders, cancelOrder,
    storeOrders, setStatus, setExpiry, updateOffer, adminStats, resetDemo, resetMyDemo, watch, img, demo: { email: CFG.demoEmail, pass: CFG.demoPassword } };
})();
