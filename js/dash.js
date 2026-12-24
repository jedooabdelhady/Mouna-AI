/* Mouna AI · store login, store dashboard and admin panel (all on Supabase)
   Arabic first (RTL) with an English toggle. What each account sees is decided by
   Row Level Security in the database: a store account only gets its own rows. */
(function () {
  'use strict';
  const K = window.K, A = K.A, OK = K.OK, ic = K.icon, API = window.API;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const spring = (b, d) => (A && A.spring ? A.spring({ bounce: b, duration: d }) : 'out(4)');
  const page = document.body.dataset.page;
  const root = document.documentElement;
  let lang = root.lang === 'en' ? 'en' : 'ar';
  const AR = () => lang === 'ar';
  const t = (en, ar) => (AR() ? ar : en);
  const pick = (o, f) => (AR() ? o[f + '_ar'] : o[f + '_en']);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const money = (n) => { n = Math.round(Number(n || 0) * 100) / 100; return AR() ? n.toLocaleString('en-US') + ' ج.م' : 'EGP ' + n.toLocaleString('en-US'); };
  const LOC = () => (AR() ? 'ar-EG-u-nu-latn' : 'en-GB');
  const timeTxt = (ts) => new Date(ts).toLocaleTimeString(AR() ? 'ar-EG-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  const dayTxt = (ts) => new Date(ts).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
  const isoDay = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  function setLang(l) {
    lang = l; root.lang = l; root.dir = l === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('khz-lang', l); } catch (e) {}
  }
  setLang(lang);

  const STATUS = {
    placed: ['New', 'جديد'], preparing: ['Preparing', 'بيتجهز'], ready: ['Ready', 'جاهز'],
    out_for_delivery: ['On the way', 'في الطريق'], delivered: ['Delivered', 'اتسلّم'], cancelled: ['Cancelled', 'اتلغى']
  };
  const FLOW = ['placed', 'preparing', 'ready', 'out_for_delivery', 'delivered'];
  const NEXT_BTN = { placed: ['Accept and prepare', 'اقبل وابدأ التجهيز'], preparing: ['Mark ready', 'جاهز'], ready: ['Send out', 'اطلع للتوصيل'], out_for_delivery: ['Mark delivered', 'اتسلّم'] };
  const CATS = [['all', 'All', 'الكل'], ['dairy', 'Dairy', 'ألبان'], ['staples', 'Staples', 'أساسيات'], ['oils', 'Oils', 'زيوت'], ['canned', 'Canned & spreads', 'معلبات وحلاوة'], ['drinks', 'Drinks', 'مشروبات'], ['snacks', 'Snacks', 'سناكس']];
  const st = (s) => t(STATUS[s][0], STATUS[s][1]);

  /* ---------- overlay ---------- */
  let closeCurrent = null;
  function overlay(inner, kind) {
    const o = document.createElement('div'); o.className = 'overlay';
    o.innerHTML = '<div class="ov-bg"></div>' + inner;
    document.body.appendChild(o);
    K.hydrateIcons(o);
    const panel = o.lastElementChild, bg = o.firstElementChild, prev = document.activeElement;
    const off = root.dir === 'rtl' ? '-100%' : '100%';
    if (OK) {
      A.animate(bg, { opacity: [0, 1], duration: 300 });
      if (kind === 'drawer') A.animate(panel, { x: [off, '0%'], duration: 600, ease: spring(.12, 520) });
      else A.animate(panel, { opacity: [0, 1], scale: [.95, 1], duration: 420, ease: spring(.25, 420) });
    }
    function close() {
      closeCurrent = null;
      const done = () => { o.remove(); prev && prev.focus && prev.focus(); };
      if (!OK) return done();
      A.animate(bg, { opacity: 0, duration: 240 });
      if (kind === 'drawer') A.animate(panel, { x: off, duration: 300, ease: 'in(2)', onComplete: done });
      else A.animate(panel, { opacity: 0, scale: .97, duration: 200, ease: 'in(2)', onComplete: done });
    }
    bg.addEventListener('click', close);
    $$('[data-close]', o).forEach((b) => b.addEventListener('click', close));
    closeCurrent = close;
    setTimeout(() => { const f = $('input, button:not([data-close]), a', panel) || $('button', panel); f && f.focus(); }, 60);
    return { el: panel, close };
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && closeCurrent) closeCurrent(); });
  const toast = (msg, o) => K.toast(msg, Object.assign({ host: document.body }, o || {}));

  /* ======================= LOGIN ======================= */
  if (page === 'login') {
    const next = new URLSearchParams(location.search).get('to');
    function paint() {
      $('#langBtn').textContent = t('العربية', 'English');
      $('#lStoryH').textContent = t('Your store. Ready for every order.', 'متجرك جاهز لكل طلب.');
      $('#lStoryP').textContent = t('Manage your products, prepare orders and keep your customers up to date.', 'تابع منتجاتك، جهّز الطلبات، وخلّي عميلك عارف طلبه وصل لفين.');
      $('#lEyebrow').textContent = t('MOUNA FOR STORES', 'مُونة للمتاجر');
      $('#lTitle').textContent = t('Dashboard login', 'دخول لوحة التحكم');
      $('#lLead').textContent = t('Use the email your store was given. Stores don’t sign up by themselves: the Mouna admin creates each store account.', 'استخدم الإيميل اللي اتعمل لمتجرك. المتاجر مش بتسجّل بنفسها: أدمن مونة هو اللي بيعمل حساب كل متجر.');
      $('#lEmailL').textContent = t('Email', 'الإيميل');
      $('#lPassL').textContent = t('Password', 'كلمة السر');
      $('#lGo').textContent = t('Log in', 'دخول');
      $('#lFoot').innerHTML = t('Shopping for your home? ', 'بتتسوق لبيتك؟ ') + '<a href="app.html">' + t('Open the household app', 'افتح تطبيق البيت') + '</a>';
    }
    paint();
    $('#langBtn').addEventListener('click', () => { setLang(AR() ? 'en' : 'ar'); paint(); });
    const err = (msg, html) => { const e = $('#lErr'); if (html) e.innerHTML = html; else e.textContent = msg; e.hidden = !(msg || html); };
    async function route() {
      const p = await API.profile();
      if (!p) return false;
      if (p.role === 'store') { location.replace('store.html#orders'); return true; }
      if (p.role === 'admin') { location.replace(next === 'store' ? 'store.html' : 'admin.html'); return true; }
      await API.logOut();
      /* a customer gets no new rights here: we sign them out of the dashboard session and point them back to the app */
      err('', '<b>' + t('This is a customer account.', 'هذا الحساب حساب عميل.') + '</b> ' + t('The dashboard is for stores and admins only.', 'لوحة التحكم للمتاجر والإدارة فقط.') + '<a class="btn btn-secondary btn-sm l-back" href="app.html">' + t('Back to the app', 'رجوع للتطبيق') + '</a>');
      return false;
    }
    route();
    $('#lForm').addEventListener('submit', async (e) => {
      e.preventDefault(); err('');
      const email = $('#lEmail').value.trim(), pass = $('#lPass').value;
      if (!email || !pass) { err(t('Enter your email and password.', 'اكتب الإيميل وكلمة السر.')); return; }
      const b = $('#lGo'); b.disabled = true;
      const r = await API.logIn(email, pass);
      b.disabled = false;
      if (r.error) { err(r.error === 'badlogin' ? t('The email or password is not right.', 'الإيميل أو كلمة السر مش صح.') : r.error === 'network' ? t('No connection. Try again.', 'مفيش اتصال. جرّب تاني.') : t('Something went wrong. Try again.', 'حصلت مشكلة. جرّب تاني.')); return; }
      await route();
    });
    return;
  }

  /* ---------- shared shell (store + admin) ---------- */
  const shell = $('.shell');
  function placeInd() {
    const ind = $('.sb-ind'), cur = $('.sb-nav [aria-current="page"]'); if (!cur || !ind) return;
    const p = { y: cur.offsetTop, height: cur.offsetHeight };
    if (OK) A.utils.set(ind, p); else ind.style.transform = 'translateY(' + p.y + 'px)';
  }
  addEventListener('resize', placeInd);
  $$('[data-sb-open]').forEach((b) => b.addEventListener('click', () => shell.classList.add('sb-open')));
  $$('[data-sb-close]').forEach((b) => b.addEventListener('click', () => shell.classList.remove('sb-open')));
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-soon]')) toast(t('Coming soon', 'قريبًا'), { icon: 'lock', tone: 'violet' });
  });
  async function guard(role) {
    $('#bootTxt').textContent = t('Loading…', 'بيحمّل…');
    const p = await API.profile();
    if (!p || (p.role !== role && p.role !== 'admin')) { location.replace('store-login.html' + (role === 'admin' ? '?to=admin' : '')); return null; }
    return p;
  }
  function ready() { $('#boot').hidden = true; shell.hidden = false; K.hydrateIcons(); placeInd(); }
  async function logOut() { await API.logOut(); location.replace('store-login.html'); }

  /* ======================= STORE ======================= */
  if (page === 'store') {
    const S = { view: 'overview', tab: 'placed', q: '', pcat: 'dairy', pq: '', me: null, store: null, stores: [], orders: [], cat: null, seen: new Set() };

    function nav() {
      const n = S.orders.filter((o) => o.status === 'placed').length;
      const item = (v, icn, label, extra) => '<button type="button" data-view="' + v + '"' + (S.view === v ? ' aria-current="page"' : '') + '>' + ic(icn) + label + (extra || '') + '</button>';
      $('#sbNav').innerHTML = '<span class="sb-ind" aria-hidden="true"></span>' +
        item('overview', 'chart', t('Today’s report', 'تقرير اليوم')) +
        item('orders', 'orders', t('Orders', 'الطلبات'), n ? '<span class="count num">' + n + '</span>' : '') +
        item('products', 'box', t('Products & stock', 'المنتجات والمخزون')) +
        item('qr', 'qr', t('QR labels', 'ملصقات QR')) +
        '<p class="sb-sec">' + ic('spark') + ' ' + t('AI · coming soon', 'الذكاء الاصطناعي · قريبًا') + '</p>' +
        '<button type="button" data-soon>' + ic('chart') + t('Demand forecasts', 'توقع الطلب') + '</button>' +
        '<button type="button" data-soon>' + ic('users') + t('Customer insights', 'تحليل العملاء') + '</button>';
      $('#sbFoot').innerHTML = (S.me.role === 'admin' ? '<label class="sb-pick"><span>' + t('Viewing store', 'بتشوف متجر') + '</span><select class="input" id="storePick">' + S.stores.map((s) => '<option value="' + s.id + '"' + (s.id === S.store.id ? ' selected' : '') + '>' + esc(pick(s, 'name')) + '</option>').join('') + '</select></label><a href="admin.html">' + ic('brain') + t('Admin panel', 'لوحة الإدارة') + '</a>' : '') +
        '<a href="index.html">' + ic('left') + t('Mouna website', 'موقع مونة') + '</a>' +
        '<button type="button" id="logoutBtn" class="danger">' + ic('x') + t('Log out', 'خروج') + '</button>';
      $('#sbName').textContent = pick(S.store, 'name');
      $('#sbArea').textContent = pick(S.store, 'area') + ' · ' + S.store.opens_at.slice(0, 5) + '–' + S.store.closes_at.slice(0, 5);
      $('#langBtn').textContent = t('العربية', 'English');
      $('#searchL').textContent = t('Search orders', 'ابحث في الطلبات');
      $('#oSearch').placeholder = t('Order number or product', 'رقم الطلب أو المنتج');
      $('#sbOpen').setAttribute('aria-label', t('Open navigation', 'افتح القايمة'));
      $('#bellBtn').setAttribute('aria-label', t('New orders', 'الطلبات الجديدة') + (n ? ' · ' + n : ''));
      $('#bellDot').hidden = !n;
      $('#meIni').textContent = (S.me.name || S.me.email || '?').slice(0, 2).toUpperCase();
      $('#meName').textContent = S.me.name || S.me.email;
      K.hydrateIcons($('.sb')); placeInd();
      const sp = $('#storePick'); if (sp) sp.addEventListener('change', () => { S.store = S.stores.find((s) => s.id === +sp.value); load(true); });
      $('#logoutBtn').addEventListener('click', logOut);
    }

    async function load(full) {
      try {
        if (full || !S.cat) S.cat = await API.loadCatalog(true);
        S.orders = await API.storeOrders(S.store.id);
        S.orders.forEach((o) => S.seen.add(o.id));
      } catch (e) { return; }
      draw();
    }
    const myOffers = () => S.cat.sp.filter((r) => r.store_id === S.store.id);
    const prod = (id) => S.cat.product(id);
    const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

    /* each dashboard view has its own link: #report, #orders, #products/<aisle>, #qr; Back steps between them */
    const VIEW_OF = { report: 'overview', overview: 'overview', orders: 'orders', products: 'products', qr: 'qr' };
    const PCATS = CATS.filter((c) => c[0] !== 'all');
    const hashOf = () => (S.view === 'overview' ? 'report' : S.view === 'products' ? 'products/' + S.pcat : S.view);
    function fromHash() {
      const parts = location.hash.slice(1).split('/');
      S.view = VIEW_OF[parts[0]] || 'overview';
      if (S.view === 'products' && PCATS.some((x) => x[0] === parts[1])) S.pcat = parts[1];
    }
    function go(view, cat) {
      S.view = view; if (cat) S.pcat = cat;
      if (location.hash.slice(1) !== hashOf()) history.pushState(null, '', '#' + hashOf());
      draw();
    }
    addEventListener('popstate', () => { if (!S.store) return; fromHash(); draw(); });
    function draw() {
      if (location.hash.slice(1) !== hashOf()) history.replaceState(null, '', '#' + hashOf());
      nav();
      const main = $('#main');
      main.innerHTML = { overview: vOverview, orders: vOrders, products: vProducts, qr: vQR }[S.view]();
      K.hydrateIcons(main);
      if (OK) A.animate($$('[data-st]', main), { opacity: [0, 1], y: [12, 0], duration: 500, delay: A.stagger(50), ease: 'out(4)' });
      if (S.view === 'products') bindProducts();
      if (S.view === 'orders') K.segmented && $('.otabs', main) && K.segmented($('.otabs', main), (v) => { S.tab = v; draw(); });
    }

    function vOverview() {
      const t0 = startOfToday();
      const today = S.orders.filter((o) => new Date(o.placed_at).getTime() >= t0);
      const live = today.filter((o) => o.status !== 'cancelled');
      const sales = live.reduce((a, o) => a + +o.total, 0);
      const by = (s) => S.orders.filter((o) => o.status === s && (s !== 'delivered' && s !== 'cancelled' || new Date(o.placed_at).getTime() >= t0)).length;
      const low = myOffers().filter((r) => r.stock_qty < 10).sort((a, b) => a.stock_qty - b.stock_qty);
      const hours = []; for (let h = 8; h <= 23; h++) hours.push([h, live.filter((o) => new Date(o.placed_at).getHours() === h).length]);
      const mx = Math.max(1, ...hours.map((x) => x[1]));
      return '<div class="pg-head" data-st><div><h1>' + t('Today at ', 'النهارده في ') + esc(pick(S.store, 'name')) + '</h1><p>' + new Date().toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long' }) + '</p></div>' +
        '<button class="btn btn-primary" type="button" data-view="orders">' + ic('orders') + t('Open the queue', 'افتح الطابور') + '</button></div>' +
        (!S.orders.length ? '<div class="notice" data-st>' + ic('store') + '<div><b>' + t('No orders yet', 'مفيش طلبات لسه') + '</b><p>' + t('When a household orders from your store, it appears here right away, without refreshing.', 'لما بيت يطلب من متجرك، الطلب هيظهر هنا على طول من غير ما تعمل تحديث.') + '</p></div></div>' : '') +
        '<section class="stats" data-st><div class="stat"><small>' + t('Orders today', 'طلبات النهارده') + '</small><b class="num">' + today.length + '</b><p class="foot">' + t('Since midnight', 'من نص الليل') + '</p></div>' +
        '<div class="stat"><small>' + t('Sales today', 'مبيعات النهارده') + '</small><b class="num">' + money(sales) + '</b><p class="foot">' + t('Cash on delivery', 'الدفع عند الاستلام') + '</p></div>' +
        '<div class="stat"><small>' + t('Average rating', 'متوسط التقييم') + '</small><b class="num">—</b><p class="foot">' + t('No ratings yet', 'مفيش تقييمات لسه') + '</p></div>' +
        '<div class="stat warn"><small>' + t('Low stock', 'مخزون قليل') + '</small><b class="num">' + low.length + '</b><p class="foot">' + t('products under 10', 'منتج أقل من 10') + '</p></div></section>' +
        '<div class="grid2"><section class="box" data-st><div class="card-h"><h2>' + t('Orders by status', 'الطلبات حسب الحالة') + '</h2></div><div class="tiles">' +
        ['placed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => '<button class="tile-s' + (s === 'placed' ? ' t-new' : s === 'delivered' ? ' t-done' : '') + '" type="button" data-tab="' + s + '"><b class="num">' + by(s) + '</b><span>' + st(s) + (s === 'delivered' || s === 'cancelled' ? t(' today', ' النهارده') : '') + '</span></button>').join('') + '</div>' +
        '<div class="chart"><div class="bars">' + hours.map(([h, n]) => '<span class="bar" style="--h:' + Math.max(.03, n / mx).toFixed(3) + '" title="' + h + ':00 · ' + n + '"><i></i></span>').join('') + '</div><div class="xlab" aria-hidden="true"><span>8</span><span>12</span><span>16</span><span>20</span><span>23</span></div><p class="cap">' + t('Orders per hour today', 'الطلبات في الساعة النهارده') + '</p></div></section>' +
        '<section class="box" data-st><div class="card-h"><h2>' + t('Low stock', 'مخزون قليل') + '</h2><button class="link" type="button" data-view="products">' + t('Update stock', 'حدّث المخزون') + '</button></div><ul class="low-list">' +
        (low.length ? low.slice(0, 8).map((r) => { const p = prod(r.product_id); return '<li><img src="' + API.img(p) + '" alt="" width="36" height="36" loading="lazy"><span><b>' + esc(pick(p, 'name')) + '</b><small>' + esc(pick(r, 'pack_label')) + '</small></span><span class="lv ' + (r.stock_qty === 0 ? 'zero' : '') + ' num">' + (r.stock_qty === 0 || !r.is_available ? t('Out', 'خلصان') : r.stock_qty + t(' left', ' متبقي')) + '</span></li>'; }).join('') : '<li class="empty">' + t('Everything is well stocked.', 'كل حاجة متوفرة.') + '</li>') + '</ul></section></div>' +
        '<div class="card-h" style="margin-top:28px" data-st><h2>' + t('AI panels', 'لوحات الذكاء الاصطناعي') + ' <span class="ai-badge">' + ic('spark') + 'AI</span></h2></div>' +
        '<div class="ai-row" data-st>' + [[t('Demand this week', 'الطلب الأسبوع ده'), t('Expected orders per product, from pantry signals.', 'الطلب المتوقع لكل منتج من إشارات المخازن.')], [t('Stock-out risk', 'خطر نفاد المخزون'), t('Products likely to run out first.', 'المنتجات اللي ممكن تخلص الأول.')], [t('Orders at risk', 'طلبات في خطر'), t('Orders that may arrive late.', 'طلبات ممكن تتأخر.')]].map((c) => '<div class="locked"><div class="ghost"><i style="left:6%;top:20%;width:70%;height:10px"></i><i style="left:6%;top:40%;width:50%;height:10px"></i></div><div class="lock-copy"><strong>' + ic('lock') + c[0] + '</strong><span>' + c[1] + '</span><span class="chip chip-soon">' + t('Coming soon', 'قريبًا') + '</span></div></div>').join('') + '</div>';
    }

    function filtered() {
      const q = S.q.trim().toLowerCase();
      return S.orders.filter((o) => o.status === S.tab).filter((o) => !q || String(o.id).includes(q) || o.order_items.some((l) => { const p = prod(l.product_id); return p && (p.name_en.toLowerCase().includes(q) || p.name_ar.includes(q) || p.brand_en.toLowerCase().includes(q)); }));
    }
    function vOrders() {
      const list = filtered();
      return '<div class="pg-head" data-st><div><h1>' + t('Order queue', 'طابور الطلبات') + '</h1><p>' + t('New orders appear here by themselves.', 'الطلبات الجديدة بتظهر هنا لوحدها.') + '</p></div></div>' +
        '<div class="seg otabs" role="group" data-st aria-label="' + t('Status', 'الحالة') + '">' + Object.keys(STATUS).map((s) => { const n = S.orders.filter((o) => o.status === s).length; return '<button class="fchip" type="button" data-value="' + s + '" aria-pressed="' + (S.tab === s) + '">' + st(s) + ' <span class="num">&nbsp;' + n + '</span></button>'; }).join('') + '</div>' +
        '<div class="olist" data-st>' + (list.length ? list.map(orderRow).join('') : '<div class="notice">' + ic('orders') + '<div><b>' + t('No orders here', 'مفيش طلبات هنا') + '</b><p>' + (S.q ? t('Nothing matches your search.', 'مفيش نتايج للبحث.') : t('Orders with this status will show up here.', 'الطلبات اللي في الحالة دي هتظهر هنا.')) + '</p></div></div>') + '</div>';
    }
    function orderRow(o) {
      const n = o.order_items.reduce((a, l) => a + l.qty, 0);
      const imgs = o.order_items.slice(0, 4).map((l) => '<img src="' + API.img(prod(l.product_id)) + '" alt="" width="32" height="32" loading="lazy">').join('');
      return '<button type="button" class="orow" data-order="' + o.id + '"><span class="o-id num">#' + o.id + '</span><span class="o-imgs">' + imgs + '</span><span class="o-meta"><b>' + n + t(' items', ' صنف') + ' · ' + money(o.total) + '</b><small>' + dayTxt(o.placed_at) + ' · ' + timeTxt(o.placed_at) + (o.address ? ' · ' + esc(o.address) : '') + '</small></span><span class="chip ' + (o.status === 'placed' ? 'chip-new' : o.status === 'delivered' ? 'chip-fresh' : o.status === 'cancelled' ? 'chip-expired' : '') + '">' + st(o.status) + '</span></button>';
    }
    function openOrder(id) {
      const o = S.orders.find((x) => x.id === id); if (!o) return;
      const canEdit = o.status === 'placed' || o.status === 'preparing';
      const stepIdx = FLOW.indexOf(o.status);
      const html = '<aside class="drawer" role="dialog" aria-modal="true" aria-label="' + t('Order ', 'طلب ') + o.id + '"><div class="dr-head"><div><h2>' + t('Order', 'طلب') + ' <span class="num">#' + o.id + '</span></h2><p>' + st(o.status) + ' · ' + dayTxt(o.placed_at) + ' ' + timeTxt(o.placed_at) + '</p></div><button class="icon-btn" type="button" data-close aria-label="' + t('Close', 'إغلاق') + '">' + ic('x') + '</button></div><div class="dr-body">' +
        (o.status !== 'cancelled' ? '<ol class="steps">' + FLOW.map((s, i) => '<li class="' + (i < stepIdx ? 'done' : i === stepIdx ? 'now' : '') + '">' + st(s) + '</li>').join('') + '</ol>' : '') +
        (canEdit ? '<p class="dr-note">' + ic('calendar') + t('Write the expiry date printed on each item. It is required before the order is ready, and it goes to the household’s pantry.', 'اكتب تاريخ الصلاحية المطبوع على كل صنف. لازم قبل ما الطلب يبقى جاهز، وبيروح لمخزن البيت.') + '</p><button class="btn btn-secondary btn-sm" type="button" id="fillExp">' + ic('spark') + t('Fill typical dates', 'املا التواريخ المعتادة') + '</button>' : '') +
        '<ul class="oitems">' + o.order_items.map((l) => { const p = prod(l.product_id), sp = S.cat.offer(l.store_product_id); return '<li><img src="' + API.img(p) + '" alt="" width="44" height="44"><span class="oi-meta"><b>' + esc(pick(p, 'name')) + '</b><small>' + esc(AR() ? p.brand_ar : p.brand_en) + ' · ' + (sp ? esc(pick(sp, 'pack_label')) : '') + ' · ' + l.qty + ' × ' + money(l.unit_price) + '</small></span>' +
          '<label class="oi-exp"><span>' + t('Expiry', 'الصلاحية') + '</span><input class="input num" type="date" data-exp="' + l.id + '" data-life="' + p.shelf_life_days + '" value="' + (l.expiry_date || '') + '" min="' + isoDay(Date.now()) + '"' + (canEdit ? '' : ' disabled') + '></label></li>'; }).join('') + '</ul>' +
        '<dl class="kv"><dt>' + t('Subtotal', 'المجموع') + '</dt><dd class="num">' + money(o.subtotal) + '</dd><dt>' + t('Delivery', 'التوصيل') + '</dt><dd class="num">' + money(o.delivery_fee) + '</dd><dt>' + t('Total · cash on delivery', 'الإجمالي · الدفع عند الاستلام') + '</dt><dd class="num"><b>' + money(o.total) + '</b></dd>' + (o.address ? '<dt>' + t('Address', 'العنوان') + '</dt><dd>' + esc(o.address) + '</dd>' : '') + '</dl>' +
        '<div class="dr-acts">' + (NEXT_BTN[o.status] ? '<button class="btn btn-primary" type="button" id="nextBtn">' + t(NEXT_BTN[o.status][0], NEXT_BTN[o.status][1]) + '</button>' : '') +
        (canEdit ? '<button class="btn btn-secondary danger" type="button" id="cancelBtn">' + t('Cancel order', 'إلغاء الطلب') + '</button>' : '') + '</div>' +
        '<p class="dr-err" id="drErr" role="alert" hidden></p></div></aside>';
      const d = overlay(html, 'drawer');
      const err = (m) => { const e = $('#drErr', d.el); e.textContent = m || ''; e.hidden = !m; };
      $$('[data-exp]', d.el).forEach((inp) => inp.addEventListener('change', async () => {
        try { await API.setExpiry(+inp.dataset.exp, inp.value); const l = o.order_items.find((x) => x.id === +inp.dataset.exp); if (l) l.expiry_date = inp.value || null; inp.classList.add('saved'); } catch (e) { inp.value = ''; }
      }));
      const fill = $('#fillExp', d.el);
      if (fill) fill.addEventListener('click', async () => {
        for (const inp of $$('[data-exp]', d.el)) {
          if (inp.value) continue;
          inp.value = isoDay(Date.now() + +inp.dataset.life * 864e5);
          inp.dispatchEvent(new Event('change'));
        }
      });
      const nb = $('#nextBtn', d.el);
      if (nb) nb.addEventListener('click', async () => {
        err('');
        const to = FLOW[FLOW.indexOf(o.status) + 1];
        if (to === 'ready' && $$('[data-exp]', d.el).some((i) => !i.value)) { err(t('Write an expiry date for every item first.', 'اكتب تاريخ الصلاحية لكل صنف الأول.')); return; }
        nb.disabled = true;
        try { await API.setStatus(o.id, to); d.close(); toast(t('Order #' + o.id + ': ', 'الطلب #' + o.id + ': ') + st(to), { icon: 'check' }); S.tab = to; await load(); } catch (e) { nb.disabled = false; }
      });
      const cb = $('#cancelBtn', d.el);
      if (cb) cb.addEventListener('click', async () => {
        if (!confirm(t('Cancel order #' + o.id + '? Its items go back to your stock.', 'تلغي الطلب #' + o.id + '؟ أصنافه هترجع للمخزون.'))) return;
        try { await API.cancelOrder(o.id); d.close(); toast(t('Order cancelled', 'الطلب اتلغى'), { icon: 'x', tone: 'red' }); await load(true); } catch (e) {}
      });
    }

    function vProducts() {
      return '<div class="pg-head" data-st><div><h1>' + t('Products & stock', 'المنتجات والمخزون') + '</h1><p>' + t('Change a price or stock and it saves by itself. Customers see the new price right away.', 'غيّر السعر أو المخزون وهيتحفظ لوحده. العملاء بيشوفوا السعر الجديد على طول.') + '</p></div></div>' +
        '<div class="p-tools" data-st><label class="search"><span class="sr-only">' + t('Search products', 'ابحث في المنتجات') + '</span>' + ic('search') + '<input class="input" type="search" id="pSearch" value="' + esc(S.pq) + '" placeholder="' + t('Search products', 'ابحث في المنتجات') + '"></label>' +
        '<div class="seg pcats" role="group" aria-label="' + t('Aisle', 'القسم') + '">' + PCATS.map((c) => { const n = myOffers().filter((r) => prod(r.product_id).category === c[0]).length; return '<button class="fchip" type="button" data-value="' + c[0] + '" aria-pressed="' + (!S.pq && S.pcat === c[0]) + '">' + t(c[1], c[2]) + ' <span class="num">&nbsp;' + n + '</span></button>'; }).join('') + '</div></div>' +
        '<div class="tbl-wrap" data-st><table class="tbl ptbl"><thead><tr><th scope="col">' + t('Product', 'المنتج') + '</th><th scope="col">' + t('Pack', 'العبوة') + '</th><th scope="col">' + t('Price (EGP)', 'السعر (ج.م)') + '</th><th scope="col">' + t('Stock', 'المخزون') + '</th><th scope="col">' + t('Available', 'متاح') + '</th></tr></thead><tbody id="pRows">' + prodRows() + '</tbody></table></div>';
    }
    function prodRows() {
      const q = S.pq.trim().toLowerCase();
      const rows = myOffers().map((r) => [r, prod(r.product_id)]).filter(([r, p]) => (q ? true : p.category === S.pcat) && (!q || p.name_en.toLowerCase().includes(q) || p.name_ar.includes(q) || p.brand_en.toLowerCase().includes(q) || p.brand_ar.includes(q))).sort((a, b) => a[1].sort - b[1].sort);
      if (!rows.length) return '<tr class="empty-row"><td colspan="5">' + t('No products match.', 'مفيش منتجات مطابقة.') + '</td></tr>';
      return rows.map(([r, p]) => '<tr data-sp="' + r.id + '"><td class="pcell"><img src="' + API.img(p) + '" alt="" width="40" height="40" loading="lazy"><span><b>' + esc(pick(p, 'name')) + '</b><small>' + esc(AR() ? p.brand_ar : p.brand_en) + '</small></span></td><td>' + esc(pick(r, 'pack_label')) + '</td>' +
        '<td><input class="input num pin" type="number" min="0.5" step="0.25" data-f="price_egp" value="' + r.price_egp + '" aria-label="' + t('Price of ', 'سعر ') + esc(pick(p, 'name')) + '"></td>' +
        '<td><input class="input num pin" type="number" min="0" step="1" data-f="stock_qty" value="' + r.stock_qty + '" aria-label="' + t('Stock of ', 'مخزون ') + esc(pick(p, 'name')) + '"></td>' +
        '<td><button type="button" class="tog" role="switch" aria-checked="' + r.is_available + '" data-f="is_available" aria-label="' + t('Available: ', 'متاح: ') + esc(pick(p, 'name')) + '"><i></i></button></td></tr>').join('');
    }
    function bindProducts() {
      const main = $('#main');
      K.segmented($('.pcats', main), (v) => { S.pq = ''; go('products', v); });
      $('#pSearch').addEventListener('input', (e) => { S.pq = e.target.value; $('#pRows').innerHTML = prodRows(); K.hydrateIcons($('#pRows')); $$('.pcats .fchip', main).forEach((c) => c.setAttribute('aria-pressed', String(!S.pq && c.dataset.value === S.pcat))); });
      $('#pRows').addEventListener('change', async (e) => {
        const inp = e.target.closest('input[data-f]'); if (!inp) return;
        const tr = inp.closest('tr'), spid = +tr.dataset.sp, f = inp.dataset.f;
        let v = f === 'price_egp' ? Math.round(+inp.value * 100) / 100 : Math.round(+inp.value);
        if (!(v >= 0) || (f === 'price_egp' && v <= 0)) { toast(f === 'price_egp' ? t('Price must be more than zero.', 'السعر لازم يكون أكبر من صفر.') : t('Stock must be a whole number, zero or more.', 'المخزون لازم يكون رقم صحيح من صفر وطالع.'), { icon: 'x', tone: 'red' }); inp.value = S.cat.offer(spid)[f]; return; }
        try { const row = await API.updateOffer(spid, { [f]: v }); Object.assign(S.cat.offer(spid), row); inp.classList.add('saved'); setTimeout(() => inp.classList.remove('saved'), 1200); } catch (er) { inp.value = S.cat.offer(spid)[f]; }
      });
      $('#pRows').addEventListener('click', async (e) => {
        const b = e.target.closest('.tog'); if (!b) return;
        const spid = +b.closest('tr').dataset.sp, v = b.getAttribute('aria-checked') !== 'true';
        b.setAttribute('aria-checked', String(v));
        try { const row = await API.updateOffer(spid, { is_available: v }); Object.assign(S.cat.offer(spid), row); } catch (er) { b.setAttribute('aria-checked', String(!v)); }
      });
    }

    /* QR labels: deterministic code pattern per product (a real QR library is not part of this build) */
    function qrSvg(seed) {
      let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
      const N = 21, cells = [];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const inF = (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
        let on;
        if (inF) { const fx = x >= N - 7 ? x - (N - 7) : x, fy = y >= N - 7 ? y - (N - 7) : y; on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4); }
        else { h = Math.imul(h ^ (x * 31 + y), 2246822519) >>> 0; on = (h & 7) < 3; }
        if (on) cells.push('<rect x="' + x + '" y="' + y + '" width="1" height="1"/>');
      }
      return '<svg viewBox="-1 -1 23 23" class="qr" aria-hidden="true"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/>' + cells.join('') + '</svg>';
    }
    function vQR() {
      const rows = myOffers().map((r) => [r, prod(r.product_id)]).sort((a, b) => a[1].sort - b[1].sort);
      return '<div class="pg-head" data-st><div><h1>' + t('QR labels', 'ملصقات QR') + '</h1><p>' + t('One label per product with its typical expiry. A scannable QR code library comes in a later build.', 'ملصق لكل منتج بتاريخ الصلاحية المعتاد. مكتبة QR قابلة للمسح هتيجي في نسخة جاية.') + '</p></div><button class="btn btn-primary" type="button" id="printBtn">' + ic('printer') + t('Print labels', 'اطبع الملصقات') + '</button></div>' +
        '<div class="qr-grid" data-st>' + rows.map(([r, p]) => '<div class="qr-card">' + qrSvg(p.key + S.store.slug) + '<b>' + esc(pick(p, 'name')) + '</b><small>' + esc(pick(r, 'pack_label')) + '</small><small class="num">' + t('Exp. ', 'ينتهي ') + new Date(Date.now() + p.shelf_life_days * 864e5).toLocaleDateString(LOC(), { day: 'numeric', month: 'short', year: 'numeric' }) + '</small></div>').join('') + '</div>';
    }

    /* clicks */
    document.addEventListener('click', (e) => {
      const v = e.target.closest('[data-view]'); if (v) { shell.classList.remove('sb-open'); go(v.dataset.view); $('#main').focus({ preventScroll: true }); return; }
      const tb = e.target.closest('[data-tab]'); if (tb) { S.tab = tb.dataset.tab; go('orders'); return; }
      const or = e.target.closest('[data-order]'); if (or) { openOrder(+or.dataset.order); return; }
      if (e.target.closest('#printBtn')) { document.body.classList.add('printing-labels'); window.print(); setTimeout(() => document.body.classList.remove('printing-labels'), 500); }
    });
    $('#langBtn').addEventListener('click', () => { setLang(AR() ? 'en' : 'ar'); draw(); });
    $('#oSearch').addEventListener('input', (e) => { S.q = e.target.value; if (S.view !== 'orders') { S.view = 'orders'; } draw(); const i = $('#oSearch'); i.focus(); });

    (async function boot() {
      const me = await guard('store'); if (!me) return;
      S.me = me; fromHash();
      try { S.cat = await API.loadCatalog(true); } catch (e) { $('#bootTxt').textContent = API.errText(e); return; }
      S.stores = S.cat.stores;
      S.store = S.cat.store(me.store_id) || S.stores[0];
      try { S.orders = await API.storeOrders(S.store.id); S.orders.forEach((o) => S.seen.add(o.id)); } catch (e) { return; }
      ready(); draw();
      /* realtime: RLS only delivers this store's orders */
      API.watch('store-orders', 'orders', null, async (ev) => {
        const row = ev.new || {};
        if (row.store_id && row.store_id !== S.store.id) return;
        const fresh = ev.eventType === 'INSERT' && !S.seen.has(row.id);
        S.cat = await API.loadCatalog(true).catch(() => S.cat);
        await load();
        if (fresh) {
          toast(t('New order #' + row.id + ' · ' + money(row.total), 'طلب جديد #' + row.id + ' · ' + money(row.total)), { icon: 'bell', tone: 'violet', action: t('Open', 'افتح'), onAction: () => openOrder(row.id) });
          const bell = $('#bellBtn svg'); if (OK && bell) A.animate(bell, { rotate: [0, 16, -14, 10, -6, 0], duration: 800 });
        }
      });
    })();
  }

  /* ======================= ADMIN ======================= */
  if (page === 'admin') {
    const M = [
      ['Run-out prediction', 'توقع النفاد', 'live', 'Days until each pantry item runs out: remaining amount ÷ daily use.', 'عدد الأيام لحد ما كل صنف يخلص: الكمية الباقية ÷ الاستهلاك اليومي.'],
      ['Typical consumption baseline', 'الاستهلاك المعتاد', 'live', 'Daily use for a home like yours from its members’ age groups and sex, blended with what the home actually used.', 'الاستهلاك اليومي لبيت زيك حسب سن ونوع أفراده، ممزوج باللي البيت استهلكه فعلًا.'],
      ['Waste risk', 'خطر الهدر', 'soon'], ['Next basket', 'السلة الجاية', 'soon'], ['Budget forecast', 'توقع الميزانية', 'soon'], ['Overspending risk', 'خطر الصرف الزيادة', 'soon'],
      ['Payday timing', 'ميعاد القبض', 'soon'], ['Price forecast', 'توقع الأسعار', 'soon'], ['Smart basket within budget', 'سلة ذكية في حدود الميزانية', 'soon'], ['Recipe recommender', 'اقتراح وصفات', 'soon'],
      ['Substitutes', 'البدائل', 'soon'], ['Offer response', 'الاستجابة للعروض', 'soon'], ['Store demand with pantry signals', 'طلب المتجر من إشارات المخازن', 'soon'], ['Seasonal demand', 'الطلب الموسمي', 'soon'],
      ['Churn and second order', 'التسرب والطلب التاني', 'soon'], ['Customer segments and value', 'شرائح العملاء', 'soon'], ['Item availability', 'إتاحة الأصناف', 'soon'], ['Delivery time', 'وقت التوصيل', 'soon'],
      ['Preferred delivery window', 'ميعاد التوصيل المفضل', 'soon'], ['Cart abandonment', 'ترك السلة', 'soon'], ['Bad rating risk', 'خطر التقييم الوحش', 'soon']
    ];
    let stats = null, me = null;
    function draw() {
      $('#sbNav').innerHTML = '<span class="sb-ind" aria-hidden="true"></span><button type="button" aria-current="page">' + ic('chart') + t('Overview', 'نظرة عامة') + '</button><a href="store.html">' + ic('store') + t('Store dashboards', 'لوحات المتاجر') + '</a>';
      $('#sbFoot').innerHTML = '<a href="index.html">' + ic('left') + t('Mouna website', 'موقع مونة') + '</a><button type="button" id="logoutBtn" class="danger">' + ic('x') + t('Log out', 'خروج') + '</button>';
      $('#langBtn').textContent = t('العربية', 'English');
      $('#meIni').textContent = 'AD'; $('#meName').textContent = me.name || me.email;
      $('#sbOpen').setAttribute('aria-label', t('Open navigation', 'افتح القايمة'));
      const s = stats || {};
      $('#main').innerHTML = '<div class="pg-head" data-st><div><h1>' + t('Admin', 'الإدارة') + '</h1><p>' + t('Live numbers from the database.', 'أرقام حية من قاعدة البيانات.') + '</p></div><button class="btn btn-secondary danger" type="button" id="resetBtn">' + ic('undo') + t('Reset the site', 'صفّر الموقع') + '</button></div>' +
        '<section class="kpis" data-st>' + [[t('Customer accounts', 'حسابات العملاء'), s.customers], [t('Households', 'البيوت'), s.households], [t('Pantry items tracked', 'أصناف في المخازن'), s.pantry_items], [t('Orders', 'الطلبات'), s.orders], [t('Orders today', 'طلبات النهارده'), s.orders_today], [t('Sales', 'المبيعات'), money(s.sales)]].map((k) => '<div class="kpi"><small>' + k[0] + '</small><b class="num">' + (k[1] == null ? '—' : k[1]) + '</b></div>').join('') + '</section>' +
        '<div class="tbl-wrap" data-st><table class="tbl"><thead><tr><th scope="col">' + t('Store', 'المتجر') + '</th><th scope="col">' + t('Orders', 'الطلبات') + '</th><th scope="col">' + t('Sales', 'المبيعات') + '</th><th scope="col">' + t('Products', 'المنتجات') + '</th><th scope="col">' + t('Low stock', 'مخزون قليل') + '</th></tr></thead><tbody>' +
        (s.stores || []).map((x) => '<tr><td class="m">' + esc(pick(x, 'name')) + '</td><td class="num">' + x.orders + '</td><td class="num">' + money(x.sales) + '</td><td class="num">' + x.products + '</td><td class="num">' + x.low + '</td></tr>').join('') + '</tbody></table></div>' +
        '<div class="card-h" style="margin-top:28px" data-st><h2>' + t('AI models', 'نماذج الذكاء الاصطناعي') + '</h2><p>' + t('2 live · 19 waiting for data', '2 شغالين · 19 مستنيين داتا') + '</p></div>' +
        '<div class="tbl-wrap" data-st><table class="tbl"><thead><tr><th scope="col">#</th><th scope="col">' + t('Model', 'النموذج') + '</th><th scope="col">' + t('Status', 'الحالة') + '</th><th scope="col">' + t('What it does', 'بيعمل إيه') + '</th></tr></thead><tbody>' +
        M.map((m, i) => '<tr><td class="n num">' + (i + 1) + '</td><td class="m">' + t(m[0], m[1]) + '</td><td>' + (m[2] === 'live' ? '<span class="chip chip-live"><span class="dot"></span>' + t('Live', 'شغال') + '</span>' : '<span class="chip chip-soon">' + ic('lock') + t('Coming soon', 'قريبًا') + '</span>') + '</td><td>' + (m[3] ? t(m[3], m[4]) : '—') + '</td></tr>').join('') + '</tbody></table></div>';
      K.hydrateIcons(); placeInd();
      $('#logoutBtn').addEventListener('click', logOut);
      $('#resetBtn').addEventListener('click', async () => {
        if (!confirm(t('Reset the site? This deletes every customer account, household, cart, order and pantry, and puts stores, prices and stock back to the start. The demo account comes back with its sample data. This cannot be undone.', 'تصفّر الموقع؟ ده هيمسح كل حسابات العملاء والبيوت والسلات والطلبات والمخازن، ويرجّع المتاجر والأسعار والمخزون لأولها. حساب التجربة هيرجع ببياناته التجريبية. مينفعش ترجع فيها.'))) return;
        try { const r = await API.resetDemo(); toast(t('Site reset. ', 'الموقع اتصفّر. ') + (r && r.customers_removed != null ? t(r.customers_removed + ' customer accounts removed.', 'اتمسح ' + r.customers_removed + ' حساب عميل.') : ''), { icon: 'check' }); await refresh(); } catch (e) {}
      });
    }
    async function refresh() { try { stats = await API.adminStats(); } catch (e) { stats = null; } draw(); }
    $('#langBtn').addEventListener('click', () => { setLang(AR() ? 'en' : 'ar'); draw(); });
    (async function boot() {
      me = await guard('admin'); if (!me) return;
      if (me.role !== 'admin') { location.replace('store.html'); return; }
      ready(); await refresh();
      API.watch('admin-orders', 'orders', null, () => refresh());
    })();
  }

  K.logoIntro && K.logoIntro();
})();
