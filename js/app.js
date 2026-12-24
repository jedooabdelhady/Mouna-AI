/* Mouna AI · household app on Supabase
   Accounts, households, the shared cart, orders and the pantry all live in the database
   (js/api.js). Nothing about products, prices or orders is written in this file. */
(function () {
  'use strict';
  const K = window.K, A = K.A, OK = K.OK, ic = K.icon, API = window.API;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const spring = (b, d) => (A && A.spring ? A.spring({ bounce: b, duration: d }) : 'out(4)');

  let lang = K.getLang();
  K.setLangAttr(lang);
  const AR = () => lang === 'ar';
  const t = (en, ar) => (AR() ? ar : en);
  const pick = (pair) => (Array.isArray(pair) ? (AR() ? pair[1] : pair[0]) : pair);
  const pf = (o, f) => (o ? (AR() ? o[f + '_ar'] : o[f + '_en']) : '');
  const LOC = () => (AR() ? 'ar-EG-u-nu-latn' : 'en-GB');

  const UI_AR = {
    'skip': 'اتخطى للمحتوى', 'side.lang': 'اللغة', 'side.site': 'رجوع للموقع',
    'tab.home': 'الرئيسية', 'tab.pantry': 'مخزني', 'tab.shop': 'المتاجر', 'tab.orders': 'الطلبات', 'tab.more': 'المزيد', 'tab.dash': 'لوحة التحكم',
    'tab.cart': 'سلتي', 'tab.shop.m': 'المتاجر', 'tab.cart.m': 'السلة', 'side.space': 'مساحتك', 'side.work': 'مساحتك', 'side.nav': 'التنقّل الرئيسي',
    'side.hh': 'إعدادات البيت', 'side.crumb': 'راحة بال أكتر، كل يوم.', 'tip.t': 'هدر أقل، كل يوم.', 'tip.d': 'سجّل اللي بتستخدمه، ومُونة تتعلم إمتى تجدّد.', 'tip.l': 'شوف مخزني', 'side.alerts': 'التنبيهات'
  };

  /* ---------------- fixed vocab (no products or prices here) ---------------- */
  const CATS = [['all', 'All', 'الكل'], ['dairy', 'Dairy', 'ألبان'], ['staples', 'Staples', 'أساسيات'], ['oils', 'Oils', 'زيوت'], ['canned', 'Canned & spreads', 'معلبات وحلاوة'], ['drinks', 'Drinks', 'مشروبات'], ['snacks', 'Snacks', 'سناكس']];
  const FLOW = ['placed', 'preparing', 'ready', 'out_for_delivery', 'delivered'];
  const STATUS = { placed: ['Placed', 'اتطلب'], preparing: ['Preparing', 'بيتجهز'], ready: ['Ready', 'جاهز'], out_for_delivery: ['On the way', 'في الطريق'], delivered: ['Delivered', 'اتسلّم'], cancelled: ['Cancelled', 'اتلغى'] };
  const HOMES = {
    individual: { ic: 'user', n: ['Just me', 'أنا بس'], d: ['One person, one pantry to keep track of', 'شخص واحد، مخزن واحد أتابعه'] },
    shared: { ic: 'house', n: ['Shared home', 'سكن مشترك'], d: ['A family, friends or students under one roof', 'عيلة أو أصحاب أو طلبة في بيت واحد'] }
  };
  const SEXES = [['male', 'Male', 'ذكر'], ['female', 'Female', 'أنثى']];
  const AGES = [['child', 'Child', 'طفل', 'children', 'أطفال'], ['teen', 'Teen', 'مراهق', 'teens', 'مراهقين'], ['adult', 'Adult', 'بالغ', 'adults', 'بالغين'], ['older_adult', 'Older adult', 'كبير في السن', 'older adults', 'كبار سن']];
  const ADULT_AGES = AGES.filter((a) => a[0] === 'adult' || a[0] === 'older_adult');
  const isAdult = (m) => m.age === 'adult' || m.age === 'older_adult';
  const UNIT = { kg: ['kg', 'كيلو'], L: ['L', 'لتر'], piece: ['pcs', 'قطعة'] };
  const MIN_P = 2, MAX_P = 15;
  const blank = () => ({ sex: '', age: '', name: '' });
  const freshJoin = () => ({ code: '', err: false, found: null, pick: null, extra: blank() });

  /* ---------------- state ---------------- */
  const S = {
    screen: 'auth', auth: { mode: 'signup', err: '', busy: false, name: '', email: '' },
    onbChoice: null, onbStep: 'type', onbFrom: null, count: 3, draft: [], draftIds: null, join: freshJoin(),
    pcat: 'all', q: '', grid: false, r: { screen: 'home' }, cq: '', cmp: {}, justPlaced: '',
    user: null, home: null, members: [], items: [], preds: {}, cart: { sections: [], suggestions: [], total: 0 }, orders: [], cat: null,
    household: 'shared'
  };
  let unwatch = [];

  /* ---------------- formatting ---------------- */
  const num = (n) => String(Math.round(n * 100) / 100);
  const money = (n) => { n = Math.round(Number(n || 0) * 100) / 100; return AR() ? n.toLocaleString('en-US') + ' ج.م' : 'EGP ' + n.toLocaleString('en-US'); };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const labelOf = (list, v) => { const o = list.find((x) => x[0] === v); return o ? t(o[1], o[2]) : ''; };
  const nameOf = (m) => (m && m.name ? m.name : '');
  const rowOk = (m) => !!(m && m.sex && m.age);
  const rowsN = () => (S.onbChoice === 'individual' ? 1 : S.count);
  const peopleTxt = (n) => n + t(n === 1 ? ' person' : ' people', n === 1 ? ' فرد' : ' أفراد');
  const itemsTxt = (n) => n + t(n === 1 ? ' item' : ' items', n === 1 ? ' صنف' : (n <= 10 ? ' أصناف' : ' صنف'));
  const daysTxtEn = (n) => n + (n === 1 ? ' day' : ' days');
  const daysTxtAr = (n) => (n === 1 ? 'يوم' : n === 2 ? 'يومين' : n + (n <= 10 ? ' أيام' : ' يوم'));
  const daysTxt = (n) => (AR() ? daysTxtAr(n) : daysTxtEn(n));
  const runsIn = (n) => (n === 0 ? t('today', 'النهارده') : t('in ', 'خلال ') + daysTxt(n));
  const timeTxt = (ts) => new Date(ts).toLocaleTimeString(AR() ? 'ar-EG-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  const dayTxt = (ts) => new Date(ts).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const isoIn = (n) => { const d = today0(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const daysUntil = (iso) => { if (!iso) return null; const p = iso.split('-').map(Number); return Math.round((new Date(p[0], p[1] - 1, p[2]) - today0()) / 864e5); };
  const unitTxt = (u) => (UNIT[u] ? t(UNIT[u][0], UNIT[u][1]) : u);
  function amountTxt(q, u) {
    q = Math.round(q * 1000) / 1000;
    if (u === 'kg' && q < 1) return num(q * 1000) + t(' g', ' جرام');
    if (u === 'L' && q < 1) return num(q * 1000) + t(' ml', ' مل');
    return num(q) + ' ' + unitTxt(u);
  }
  const firstName = () => (!S.user ? '' : String(S.user.name || S.user.email || '').split(/[\s@]+/)[0]);
  const isDemo = () => S.user && S.user.email === API.demo.email;
  const prodOf = (id) => S.cat && S.cat.product(id);
  const storeOf = (id) => S.cat && S.cat.store(id);
  const imgTag = (p, cls) => '<img class="' + (cls || 'pimg') + '" src="' + API.img(p) + '" alt="" loading="lazy" decoding="async">';
  function homeTitle() {
    if (!S.home) return '';
    if (S.home.type === 'individual') return t('Your pantry', 'مخزنك');
    return AR() ? S.home.name_ar : S.home.name_en;
  }
  function ageSummary(list) {
    return ['adult', 'older_adult', 'teen', 'child'].map((k) => AGES.find((a) => a[0] === k)).map((a) => [a, list.filter((m) => m.age === a[0]).length]).filter((x) => x[1])
      .map(([a, n]) => n + ' ' + (AR() ? (n === 1 ? a[2] : a[4]) : (n === 1 ? a[1].toLowerCase() : a[3]))).join(AR() ? '، ' : ', ');
  }
  function storeOpen(s) {
    const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
    const o = s.opens_at.split(':').map(Number), c = s.closes_at.split(':').map(Number);
    const om = o[0] * 60 + o[1], cm = c[0] * 60 + c[1];
    return cm > om ? m >= om && m < cm : m >= om || m < cm;
  }
  const hhmm = (x) => { const [h, m] = x.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return timeTxt(d); };
  const etaRange = (s) => s.delivery_min + '–' + s.delivery_max + t(' min', ' دقيقة');

  /* ---------------- loading from the server ---------------- */
  async function loadAll() {
    const prof = await API.profile();
    if (!prof) { S.user = null; return; }
    S.user = prof;
    if (prof.role !== 'customer') return;
    if (!S.cat) S.cat = await API.loadCatalog();
    const hh = await API.household();
    if (!hh) { S.home = null; S.members = []; S.items = []; S.orders = []; S.cart = { sections: [], suggestions: [], total: 0 }; return; }
    setHome(hh);
    await Promise.all([loadPantry(), loadCart(), loadOrders()]);
  }
  function setHome(hh) {
    S.home = hh.home; S.household = hh.home.type;
    S.members = hh.members.map((m) => ({ id: m.id, name: m.display_name, sex: m.sex, age: m.age_group, uid: m.user_id, you: m.user_id === S.user.id, owner: !!m.user_id && m.user_id === hh.home.owner_id, linked: !!m.user_id }));
  }
  async function loadPantry() {
    const [rows, preds] = await Promise.all([API.pantry(S.home.id), API.predictions()]);
    S.preds = {}; (preds || []).forEach((p) => { S.preds[p.product_id] = p; });
    S.items = rows.map((r) => derive(Object.assign({}, r, { p: prodOf(r.product_id) })));
  }
  async function loadCart() { S.cart = await API.cartSummary(); }
  async function loadOrders() { S.orders = await API.orders(S.home.id); }
  async function refreshCatalog() { S.cat = await API.loadCatalog(true); S.cmp = {}; }

  function cartQty(spid) {
    for (const s of S.cart.sections || []) for (const it of s.items) if (it.store_product_id === spid) return it.qty;
    return 0;
  }
  const cartCount = () => (S.cart.sections || []).reduce((a, s) => a + s.items.reduce((b, i) => b + i.qty, 0), 0);
  const cartTotal = () => +S.cart.total || 0;

  /* ---------------- pantry maths ---------------- */
  function derive(it) {
    const d = daysUntil(it.expiry_date);
    it.expDays = d == null ? 9999 : d;
    const pr = S.preds[it.product_id];
    it.days = pr && pr.days_left != null ? Math.max(0, Math.floor(+pr.days_left)) : null;
    it.basis = pr ? pr.basis : 'no_data';
    it.nPacks = pr ? pr.n_packs : 0;
    return it;
  }
  function status(it) {
    if (it.expDays < 0) return 'expired';
    if (it.days != null && it.days <= 5) return 'low';
    if (it.expDays <= 4) return 'expiring';
    return 'fresh';
  }
  const urgency = (it) => (it.expDays < 0 ? -1 : Math.min(it.days == null ? 999 : it.days, it.expDays));
  const STAT = { expired: ['Expired', 'منتهي', 'chip-expired'], low: ['Running low', 'قرب يخلص', 'chip-low'], expiring: ['Expiring soon', 'صلاحيته قربت', 'chip-expiring'], fresh: ['Fresh', 'طازة', 'chip-fresh'] };
  function expTxt(it) {
    const d = it.expDays;
    if (d === 9999) return t('no expiry date', 'مالوش تاريخ صلاحية');
    if (d < -1) return t('expired ' + -d + ' days ago', 'صلاحيته انتهت من ' + daysTxtAr(-d));
    if (d === -1) return t('expired yesterday', 'صلاحيته انتهت امبارح');
    if (d === 0) return t('expires today', 'صلاحيته بتنتهي النهارده');
    const p = it.expiry_date.split('-').map(Number), dt = new Date(p[0], p[1] - 1, p[2]);
    return t('exp. ', 'ينتهي ') + dt.toLocaleDateString(LOC(), { day: 'numeric', month: 'short', year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  }
  function basisTxt(it) {
    if (it.basis === 'learning') return t('learning from ' + it.nPacks + (it.nPacks === 1 ? ' pack' : ' packs') + ' you finished', 'بيتعلم من ' + it.nPacks + ' عبوة خلصتوها');
    if (it.basis === 'similar_homes') return t('based on homes like yours', 'مبني على بيوت زيكم');
    return t('not enough data yet', 'لسه مافيش بيانات كفاية');
  }
  function alerts() {
    const out = [];
    S.items.forEach((i) => {
      const s = status(i), n = pf(i.p, 'name');
      if (s === 'expired') out.push([i.p, 'is-red', t(n + ' ' + expTxt(i), n + ': ' + expTxt(i)), t('Throw it away or log it', 'ارميه أو سجّله'), -1]);
      else if (s === 'low') out.push([i.p, '', t(n + ' runs out ' + runsIn(i.days), n + ' هيخلص ' + runsIn(i.days)), t('Add it to your next order', 'ضيفه لطلبك الجاي'), i.days]);
      else if (s === 'expiring') out.push([i.p, 'is-amber', t(n + ' ' + expTxt(i), n + ': ' + expTxt(i)), t('Use it first this week', 'استخدمه الأول الأسبوع ده'), i.expDays]);
    });
    return out.sort((a, b) => a[4] - b[4]);
  }

  /* cheapest available offer for a product (by price per base unit) */
  function bestOffer(pid, storeId) {
    const list = S.cat.offers(pid).filter((o) => (!storeId || o.store_id === storeId));
    const ok = list.filter((o) => o.is_available && o.stock_qty > 0).sort((a, b) => a.price_egp / a.pack_size - b.price_egp / b.pack_size || storeOf(a.store_id).delivery_fee - storeOf(b.store_id).delivery_fee);
    return ok[0] || null;
  }

  /* ---------------- shell ---------------- */
  const screenEl = $('#screen'), view = $('#view'), navs = $$('.nav-list, .mobile-nav'), host = $('#sheetHost');
  const wide = matchMedia('(min-width: 900px)');
  const TABS = ['auth', 'onboarding', 'home', 'pantry', 'shop', 'store', 'catalog', 'product', 'cart', 'checkout', 'orders', 'order', 'more'];
  /* every app screen has a #link; Back in the browser and the on-screen back arrow step one screen at a time */
  const ROUTES = ['home', 'pantry', 'shop', 'store', 'catalog', 'product', 'cart', 'checkout', 'orders', 'order', 'more'];
  const TAB_OF = { store: 'shop', catalog: 'shop', product: 'shop', checkout: 'cart', order: 'orders' };
  const AISLES = ['dairy', 'staples', 'oils', 'canned', 'drinks', 'snacks'];
  let depth = 0;
  function parseHash(h) {
    const parts = String(h || '').replace(/^#/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    const r = { screen: parts[0] };
    if (!ROUTES.includes(r.screen)) return null;
    if (r.screen === 'store') { r.slug = parts[1] || ''; r.cat = AISLES.includes(parts[2]) ? parts[2] : 'dairy'; }
    if (r.screen === 'catalog') r.cat = AISLES.includes(parts[1]) ? parts[1] : 'dairy';
    if (r.screen === 'product') { r.fam = parts[1] || ''; r.key = parts[2] || ''; }
    if (r.screen === 'checkout' || r.screen === 'order') r.ids = String(parts[1] || '').split(',').map(Number).filter(Boolean);
    return r;
  }
  function hashOf(r) {
    const e = encodeURIComponent;
    switch (r.screen) {
      case 'store': return 'store/' + e(r.slug) + '/' + r.cat;
      case 'catalog': return 'catalog/' + r.cat;
      case 'product': return 'product/' + e(r.fam) + '/' + e(r.key);
      case 'checkout': case 'order': return r.screen + '/' + (r.ids || []).join(',');
      default: return r.screen;
    }
  }
  /* open a screen by its link; push a history entry unless replace is set */
  function nav(h, opts) {
    const r = parseHash(h); if (!r || !S.home) return;
    if (sheetClose) sheetClose();
    S.r = r;
    go(r.screen, Object.assign({ push: !(opts && opts.replace) }, opts || {}));
  }
  function goBack(parent) { if (depth > 0) history.back(); else nav(parent || 'home', { replace: true, dir: -1 }); }
  const FULL = (s) => s === 'onboarding' || s === 'auth';
  const toast = (msg, o) => K.toast(msg, Object.assign({ host: screenEl }, o || {}));
  function updateBadge(bump) {
    const n = cartCount();
    $$('.nav-counter').forEach((b) => {
      b.hidden = n === 0; b.textContent = n;
      b.parentElement.setAttribute('aria-label', t('My basket', 'سلتي') + (n ? ' · ' + n + t(' items', ' منتجات') : ''));
      if (bump && OK && n && b.offsetParent) A.animate(b, { scale: [1.5, 1], duration: 500, ease: spring(.5, 450) });
    });
  }
  /* sidebar + top bar details: household, person, today's date, language button */
  function fillShell() {
    const nm = (S.user && (S.user.name || firstName())) || '', ini = nm.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';
    const hh = $('#hhName'); if (hh) hh.textContent = homeTitle() || t('Your home', 'بيتك');
    const mn = $('#meName'); if (mn) mn.textContent = nm;
    ['#meInit', '#meInit2'].forEach((s) => { const e = $(s); if (e) e.textContent = ini; });
    const d = $('#hdrDate'); if (d) d.textContent = new Intl.DateTimeFormat(AR() ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'Africa/Cairo' }).format(new Date());
    const bd = $('.notification-btn .bdot'); if (bd) bd.hidden = !(S.home && alerts().length);
    const lb = $('#langBtn'); if (lb) { lb.textContent = AR() ? 'English' : 'العربية'; lb.lang = AR() ? 'en' : 'ar'; }
  }
  const applyUI = () => K.applyDict(AR() ? UI_AR : null);

  function go(screen, opts) {
    opts = opts || {};
    const prev = S.screen;
    S.screen = screen;
    if (!FULL(screen) && (!S.r || S.r.screen !== screen)) S.r = { screen: screen };
    const h = FULL(screen) ? (screen === 'auth' ? S.auth.mode : screen) : hashOf(S.r);
    try {
      if (opts.push && location.hash.slice(1) !== h) { depth++; history.pushState({ d: depth }, '', '#' + h); }
      else if (!opts.fromPop) history.replaceState({ d: depth }, '', '#' + h);
    } catch (e) {}
    const dir = opts.dir || (TABS.indexOf(screen) >= TABS.indexOf(prev) ? 1 : -1);
    document.body.classList.toggle('onb-full', FULL(screen));
    screenEl.classList.toggle('no-tabs', FULL(screen));
    screenEl.classList.toggle('on-deep', screen === 'store');
    const cur = TAB_OF[screen] || screen;
    navs.forEach((n) => $$('[data-go]', n).forEach((b) => { const on = b.dataset.go === cur; b.classList.toggle('active', on); b.toggleAttribute('aria-current', false); if (on) b.setAttribute('aria-current', 'page'); }));
    fillShell();
    render(screen);
    if (!opts.keepScroll) view.scrollTop = 0;
    if (OK && !opts.instant) {
      const pane = view.firstElementChild, rtl = AR() ? -1 : 1;
      A.animate(pane, { opacity: [0, 1], x: [dir * rtl * 26, 0], duration: 520, ease: 'out(4)' });
      A.animate($$('[data-st]', pane), { opacity: [0, 1], y: [14, 0], duration: 600, delay: A.stagger(45, { start: 80 }), ease: 'out(4)' });
    }
    if (opts.focus !== false) { const h1 = FULL(screen) && $('h1[tabindex]', view); (h1 || view).focus({ preventScroll: true }); }
  }
  function render(screen) {
    S.items.forEach(derive);
    const fn = { auth: vAuth, onboarding: vOnb, home: vHome, pantry: vPantry, shop: vShop, store: vStore, catalog: vCatalog, product: vProduct, cart: vCart, checkout: vCheckout, orders: vOrders, order: vOrder, more: vMore }[screen] || vHome;
    const cls = screen === 'onboarding' ? 'onb onb-' + S.onbStep : screen === 'auth' ? 'onb onb-auth' : 'pane';
    const inner = '<div class="' + cls + '" data-screen="' + screen + '">' + fn() + '</div>';
    /* sign up / log in: Mahmoud's split layout, a story panel next to the form */
    view.innerHTML = screen !== 'auth' ? inner : '<div class="auth-split"><section class="ls-story" aria-hidden="true"><h2>' + t('A little less waste.<br>A lot more peace of mind.', 'هدر أقل،<br>وراحة بال أكتر.') + '</h2><p>' + t('One place for your groceries, your household and what needs restocking next.', 'كل مقاضي بيتك في مكان واحد. تابع الموجود، واعرف المحتاج يتجدّد.') + '</p></section>' + inner + '</div>';
    K.hydrateIcons(view);
    const after = { pantry: afterPantry, shop: afterShop, store: afterShop, catalog: afterShop, product: afterProduct, home: afterHome, orders: afterOrders, order: afterOrders, onboarding: afterOnb }[screen];
    if (after) after();
  }
  /* re-render the current screen in place (after data changed) */
  function rerender() { if (S.screen && !FULL(S.screen)) go(S.screen, { instant: true, focus: false, keepScroll: true }); updateBadge(); }

  function lockedCard(title, desc, cls, ghost) {
    return '<div class="locked ' + (cls || '') + '" data-st><div class="ghost">' + (ghost || '<i style="left:12%;top:18%;width:58%;height:12px"></i><i style="left:12%;top:40%;width:22%;height:46px"></i><i style="left:40%;top:40%;width:22%;height:46px"></i><i style="left:68%;top:40%;width:22%;height:46px"></i>') +
      '</div><div class="lock-copy"><strong>' + ic('lock') + title + '</strong><span>' + desc + '</span><span class="chip chip-soon">' + t('Coming soon', 'قريبًا') + '</span></div></div>';
  }

  /* ---------------- sign up / log in ---------------- */
  const AUTH_ERR = {
    name: ['Please enter your name.', 'اكتب اسمك من فضلك.'],
    email: ['Please enter a valid email address.', 'اكتب إيميل صحيح من فضلك.'],
    pass: ['Your password needs at least 6 characters.', 'كلمة السر لازم تكون 6 حروف على الأقل.'],
    exists: ['There is already an account with this email. Log in instead.', 'فيه حساب بالإيميل ده. سجّل دخول بدل كده.'],
    badlogin: ['The email or password is not right.', 'الإيميل أو كلمة السر مش صح.'],
    store: ['This is a store account. Use the store login.', 'ده حساب متجر. ادخل من صفحة دخول المتاجر.'],
    confirm: ['Check your inbox to confirm your email, then log in.', 'افتح الإيميل بتاعك وأكّد الحساب، وبعدين سجّل دخول.'],
    network: ['No connection. Check your internet and try again.', 'مفيش اتصال. اتأكد من النت وجرّب تاني.'],
    generic: ['Something went wrong. Please try again.', 'حصلت مشكلة. جرّب تاني.']
  };
  function vAuth() {
    const A0 = S.auth, up = A0.mode === 'signup';
    const err = A0.err ? '<p class="field-err" id="aErr" role="alert">' + pick(AUTH_ERR[A0.err] || AUTH_ERR.generic) + '</p>' : '';
    return '<div class="auth-brand" data-st><a href="index.html" class="brand" aria-label="' + t('Mouna AI website', 'موقع مونة') + '"><img class="approved-logo" src="design/assets/mouna-logo-480.webp" alt="Mouna" width="132" height="44"></a>' +
      '<button class="auth-lang" type="button" data-act="lang">' + ic('globe') + t('العربية', 'English') + '</button></div>' +
      '<h1 tabindex="-1" data-st>' + (up ? t('Create your account', 'اعمل حسابك') : t('Welcome back', 'أهلًا بيك تاني')) + '</h1>' +
      '<p class="lead" data-st>' + (up ? t('Your pantry starts empty. Compare prices across three stores, order, and Mouna learns what runs out.', 'مخزنك بيبدأ فاضي. قارن الأسعار في 3 متاجر، اطلب، ومونة هتتعلم إيه اللي بيخلص.') : t('Log in to see your household’s pantry, cart and orders on any device.', 'سجّل دخول عشان تشوف مخزن بيتك وسلتك وطلباتك من أي جهاز.')) + '</p>' +
      '<form class="form auth-form" data-form="auth" novalidate data-st>' +
      (up ? '<div class="field"><label for="aName">' + t('Your name', 'اسمك') + '</label><input class="input" id="aName" autocomplete="name" maxlength="40" value="' + esc(A0.name) + '"' + (A0.err === 'name' ? ' aria-invalid="true" aria-describedby="aErr"' : '') + '></div>' : '') +
      '<div class="field"><label for="aEmail">' + t('Email', 'الإيميل') + '</label><input class="input" id="aEmail" type="email" autocomplete="email" dir="ltr" value="' + esc(A0.email) + '"' + (/email|exists|badlogin/.test(A0.err) ? ' aria-invalid="true" aria-describedby="aErr"' : '') + '></div>' +
      '<div class="field"><label for="aPass">' + t('Password', 'كلمة السر') + '</label><input class="input" id="aPass" type="password" dir="ltr" autocomplete="' + (up ? 'new-password' : 'current-password') + '"' + (/pass|badlogin/.test(A0.err) ? ' aria-invalid="true" aria-describedby="aErr"' : '') + '>' + (up ? '<small class="hint">' + t('At least 6 characters', '6 حروف على الأقل') + '</small>' : '') + '</div>' +
      err +
      '<button class="btn btn-primary btn-block btn-lg" type="submit"' + (A0.busy ? ' disabled aria-busy="true"' : '') + '>' + (A0.busy ? t('One moment…', 'لحظة…') : up ? t('Create account', 'اعمل الحساب') : t('Log in', 'سجّل دخول')) + '</button></form>' +
      '<button class="onb-alt" type="button" data-act="authMode" data-st>' + (up ? t('Already have an account? Log in', 'عندك حساب؟ سجّل دخول') : t('New to Mouna? Create an account', 'جديد على مونة؟ اعمل حساب')) + '</button>' +
      '<div class="auth-demo" data-st><div><b>' + t('Just looking around?', 'بتتفرج بس؟') + '</b><small>' + t('Open the demo household: a pantry, a split cart across stores and orders, ready to try.', 'افتح البيت التجريبي: مخزن، وسلة مقسومة على المتاجر، وطلبات جاهزة تجربها.') + '</small>' +
      '<small class="num" dir="ltr">' + API.demo.email + ' · ' + API.demo.pass + '</small></div><button class="btn btn-secondary" type="button" data-act="demo"' + (A0.busy ? ' disabled' : '') + '>' + t('Open the demo', 'افتح التجربة') + '</button></div>' +
      '<div class="onb-foot" data-st><p class="priv">' + ic('lock') + t('Your account is saved on Mouna’s server, so it works on any device. ', 'حسابك متحفظ على سيرفر مونة، فبيشتغل من أي جهاز. ') + '<a href="store-login.html">' + t('Dashboard login', 'دخول لوحة التحكم') + '</a></p></div>';
  }
  async function authSubmit() {
    const A0 = S.auth; if (A0.busy) return;
    const name = (($('#aName', view) || {}).value || '').trim(), email = $('#aEmail', view).value.trim(), pass = $('#aPass', view).value;
    A0.name = name; A0.email = email;
    let err = '';
    if (A0.mode === 'signup' && !name) err = 'name';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) err = 'email';
    else if (pass.length < 6) err = 'pass';
    if (err) return authErr(err);
    A0.busy = true; go('auth', { instant: true, focus: false });
    const res = A0.mode === 'signup' ? await API.signUp(name, email, pass, lang) : await API.logIn(email, pass);
    A0.busy = false;
    if (res.error) return authErr(res.error);
    await afterLogin();
  }
  function authErr(code) {
    S.auth.err = code; S.auth.busy = false; go('auth', { instant: true, focus: false });
    const f = { name: '#aName', email: '#aEmail', exists: '#aEmail', badlogin: '#aEmail', pass: '#aPass' }[code];
    const el = f && $(f, view); if (el) el.focus();
  }
  async function demoLogin() {
    S.auth.busy = true; S.auth.mode = 'login'; go('auth', { instant: true, focus: false });
    const r = await API.logIn(API.demo.email, API.demo.pass);
    S.auth.busy = false;
    if (r.error) return authErr(r.error);
    await afterLogin();
  }
  async function afterLogin() {
    try { await loadAll(); } catch (e) { return authErr('network'); }
    if (S.user && S.user.role !== 'customer') { await API.logOut(); S.user = null; return authErr('store'); }
    S.auth = { mode: 'login', err: '', busy: false, name: '', email: '' };
    updateBadge(); watchLive();
    if (!S.home) { startOnb(null); return; }
    go('home');
    toast(t('Welcome, ', 'أهلًا يا ') + firstName(), { icon: 'user', tone: 'violet' });
  }
  async function logOut() {
    if (sheetClose) sheetClose();
    unwatch.forEach((f) => f()); unwatch = [];
    await API.logOut();
    Object.assign(S, { user: null, home: null, members: [], items: [], orders: [], cart: { sections: [], suggestions: [], total: 0 } });
    updateBadge();
    S.auth = { mode: 'login', err: '', busy: false, name: '', email: '' };
    go('auth', { dir: -1 });
  }

  /* ---------------- onboarding ---------------- */
  const HELPER = () => t('Used only to estimate how fast your home uses staples. Never shared with stores.', 'بنستخدمها بس عشان نقدّر بيتك بيخلّص الأساسيات بسرعة قد إيه. عمرها ما بتتشارك مع المتاجر.');
  const LEAD = () => t('This sets how fast we expect your staples to run out. You can change it later.', 'ده بيحدد الأساسيات بتاعتك هتخلص بسرعة قد إيه. تقدر تغيّره بعدين.');
  const ONB_STEPS = 2;
  function onbTop(n, back) {
    return '<div class="onb-top"><button class="icon-btn" type="button" data-act="' + back + '" aria-label="' + t('Back', 'رجوع') + '">' + ic('left') + '</button><p>' + t('Step ' + n + ' of ' + ONB_STEPS, 'الخطوة ' + n + ' من ' + ONB_STEPS) + '</p><span></span></div>' +
      '<div class="progress" aria-hidden="true"><i data-p="' + (n / ONB_STEPS) + '"></i></div>';
  }
  function optCard(act, k, on, first, anyOn, icon, title, sub) {
    return '<button type="button" class="opt" role="radio" aria-checked="' + on + '" tabindex="' + (on || (!anyOn && first) ? 0 : -1) + '" data-act="' + act + '" data-k="' + k + '" data-st><span class="o-ic">' + ic(icon) + '</span><span><b>' + title + '</b><small>' + sub + '</small></span><span class="o-check">' + ic('check') + '</span></button>';
  }
  function radios(g, list, val, label, cls, ro) {
    const anyOn = list.some((o) => o[0] === val);
    return '<div class="seg-r' + (cls ? ' ' + cls : '') + '" role="radiogroup" aria-label="' + esc(label) + '">' + list.map((o, i) => {
      const on = o[0] === val;
      return '<button type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on || (!anyOn && i === 0) ? 0 : -1) + '" data-act="mset" data-g="' + g + '" data-v="' + o[0] + '"' + (ro ? ' disabled' : '') + '>' + t(o[1], o[2]) + '</button>';
    }).join('') + '</div>';
  }
  function memberRow(src, i, m, o) {
    const g = src + ':' + i, lab = o.label;
    return '<fieldset class="mrow' + (o.you ? ' is-you' : '') + (rowOk(m) ? ' is-ok' : '') + '"' + (o.st === false ? '' : ' data-st') + '><legend><span class="m-av" aria-hidden="true">' + (o.you ? ic('user') : i + 1) + '</span><span>' + lab + '</span><span class="m-ok" aria-hidden="true">' + ic('check') + '</span></legend>' +
      '<div class="m-f"><span class="m-l" aria-hidden="true">' + t('Sex', 'النوع') + '</span>' + radios(g + ':sex', SEXES, m.sex, lab + ', ' + t('sex', 'النوع'), '', o.ro) + '</div>' +
      '<div class="m-f"><span class="m-l" aria-hidden="true">' + t('Age group', 'الفئة العمرية') + '</span>' + radios(g + ':age', o.you ? ADULT_AGES : AGES, m.age, lab + ', ' + t('age group', 'الفئة العمرية'), o.you ? 'ages two' : 'ages', o.ro) + '</div>' +
      (o.name ? '<div class="m-f"><label class="m-l" for="nm-' + src + i + '">' + t('Name (optional)', 'الاسم (اختياري)') + '</label><input class="input" id="nm-' + src + i + '" data-g="' + g + ':name" autocomplete="off" maxlength="40" value="' + esc(nameOf(m)) + '"' + (o.ro ? ' disabled' : '') + '></div>' : '') +
      '</fieldset>';
  }
  const draftRow = (i) => memberRow('d', i, S.draft[i], { label: i === 0 ? t('You', 'إنت') : t('Person ', 'الشخص ') + (i + 1), you: i === 0, name: S.onbChoice !== 'individual' });
  function onbFoot(act, hint) {
    const ok = onbValid();
    return '<div class="onb-foot" data-st><p class="priv">' + ic('lock') + HELPER() + '</p>' +
      '<p class="onb-hint" id="onbHint"' + (ok ? ' hidden' : '') + '>' + hint + '</p>' +
      '<button class="btn btn-primary btn-block" type="button" id="onbGo" data-act="' + act + '"' + (ok ? '' : ' disabled') + '>' + t('Continue', 'كمّل') + '</button></div>';
  }
  function onbValid() {
    if (S.onbStep === 'members') return S.draft.slice(0, rowsN()).every(rowOk);
    if (S.onbStep === 'join') return S.join.pick != null && (S.join.pick !== 'new' || rowOk(S.join.extra));
    return true;
  }
  function refreshValid() { const ok = onbValid(), b = $('#onbGo', view), h = $('#onbHint', view); if (b) b.disabled = !ok; if (h) h.hidden = ok; }
  function vOnb() {
    if (S.onbStep === 'members') return vOnbMembers();
    if (S.onbStep === 'join') return vOnbJoin();
    const anyOn = !!HOMES[S.onbChoice];
    const opt = (k, i) => { const h = HOMES[k]; return optCard('pick', k, S.onbChoice === k, i === 0, anyOn, h.ic, pick(h.n), pick(h.d)); };
    const hi = S.onbFrom ? '' : '<p class="onb-hi" data-st>' + t('Hi ', 'أهلًا يا ') + esc(firstName()) + t(', let’s set up your home.', '، يلا نجهّز بيتك.') + '</p>';
    return onbTop(1, 'onbExit') + hi +
      '<h1 tabindex="-1" data-st>' + t('Who are you?', 'إنت مين؟') + '</h1>' +
      '<p class="lead" data-st>' + t('Pick the one that fits your home. You can change it later.', 'اختار اللي يناسب بيتك. تقدر تغيّره بعدين.') + '</p>' +
      '<div class="opts" role="radiogroup" aria-label="' + t('Who are you?', 'إنت مين؟') + '">' + ['individual', 'shared'].map(opt).join('') + '</div>' +
      (S.onbFrom ? '' : '<button class="onb-alt" type="button" data-act="toJoin" data-st>' + t('Joining someone’s home? Use an invite code', 'هتنضم لبيت حد؟ استخدم كود الدعوة') + '</button>') +
      '<div class="onb-foot" data-st><p class="priv">' + ic('lock') + t('Your answers stay private to your household.', 'إجاباتك بتفضل خاصة ببيتك.') + '</p></div>';
  }
  function vOnbMembers() {
    const solo = S.onbChoice === 'individual', n = rowsN();
    while (S.draft.length < n) S.draft.push(blank());
    const rows = []; for (let i = 0; i < n; i++) rows.push(draftRow(i));
    return onbTop(2, 'onbBack') +
      '<h1 tabindex="-1" data-st>' + (solo ? t('About you', 'عنك') : t('Who lives in your home?', 'مين عايش في بيتك؟')) + '</h1>' +
      '<p class="lead" data-st>' + LEAD() + '</p>' +
      (solo ? '' : '<div class="count" data-st><p id="cntL">' + t('How many people live in your home, including you?', 'كام واحد عايش في بيتك، وإنت منهم؟') + '</p>' +
        '<div class="count-c" role="group" aria-labelledby="cntL"><button type="button" data-act="cnt" data-d="-1" aria-label="' + t('One person fewer', 'فرد أقل') + '"' + (n <= MIN_P ? ' disabled' : '') + '>' + ic('minus') + '</button>' +
        '<output class="num" id="cntV" aria-live="polite">' + n + '</output>' +
        '<button type="button" data-act="cnt" data-d="1" aria-label="' + t('One person more', 'فرد زيادة') + '"' + (n >= MAX_P ? ' disabled' : '') + '>' + ic('plus') + '</button></div></div>') +
      '<div class="mrows' + (solo ? ' single' : '') + '" id="mrows">' + rows.join('') + '</div>' +
      onbFoot('onbNext', solo ? t('Choose your sex and age group to continue.', 'اختار النوع والفئة العمرية عشان تكمّل.') : t('Choose a sex and an age group for everyone to continue.', 'اختار النوع والفئة العمرية لكل واحد عشان تكمّل.'));
  }
  function vOnbJoin() {
    const J = S.join;
    if (!J.found) {
      return onbTop(1, 'onbBack') +
        '<h1 tabindex="-1" data-st>' + t('Join a household', 'انضم لبيت') + '</h1>' +
        '<p class="lead" data-st>' + t('Enter the invite code someone in the home shared with you. They can find it under More.', 'اكتب كود الدعوة اللي حد من البيت بعتهولك. هيلاقيه في المزيد.') + '</p>' +
        '<form class="form join-form" data-form="join" novalidate data-st><div class="field"><label for="jCode">' + t('Invite code', 'كود الدعوة') + '</label>' +
        '<input class="input num" id="jCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="MNA-0000" dir="ltr" value="' + esc(J.code) + '"' + (J.err ? ' aria-invalid="true" aria-describedby="jErr"' : '') + '></div>' +
        (J.err ? '<p class="field-err" id="jErr" role="alert">' + t('We couldn’t find a home with that code. Check it with the person who shared it.', 'ملقيناش بيت بالكود ده. اتأكد منه مع اللي بعتهولك.') + '</p>' : '') +
        '<button class="btn btn-primary btn-block" type="submit">' + t('Find the household', 'دوّر على البيت') + '</button></form>';
    }
    const h = J.found, hn = AR() ? h.name_ar : h.name_en;
    const free = h.members.map((m, i) => [m, i]).filter((x) => !x[0].claimed && (x[0].age_group === 'adult' || x[0].age_group === 'older_adult'));
    const anyOn = J.pick != null;
    return onbTop(2, 'onbBack') +
      '<h1 tabindex="-1" data-st>' + t('Which one is you?', 'مين فيهم إنت؟') + '</h1>' +
      '<p class="lead" data-st>' + (free.length ? esc(hn) + t(' already added these adults. Pick yourself so nobody is counted twice.', ' ضافوا الكبار دول. اختار نفسك عشان محدش يتحسب مرتين.') : t('Add yourself as a new member of ', 'ضيف نفسك كفرد جديد في ') + esc(hn) + '.') + '</p>' +
      '<div class="opts" role="radiogroup" aria-label="' + t('Which one is you?', 'مين فيهم إنت؟') + '">' +
      free.map(([m, i], j) => optCard('jpick', m.id, J.pick === m.id, j === 0, anyOn, 'user', esc(m.display_name) || t('Person ', 'الشخص ') + (i + 1), labelOf(AGES, m.age_group) + ' · ' + labelOf(SEXES, m.sex))).join('') +
      optCard('jpick', 'new', J.pick === 'new', !free.length, anyOn, 'plus', t('I’m not listed', 'أنا مش في القايمة'), t('Add me as a new member', 'ضيفني كفرد جديد')) + '</div>' +
      '<div id="jextra">' + (J.pick === 'new' ? memberRow('j', 0, J.extra, { label: t('You', 'إنت'), you: true, name: true, st: false }) : '') + '</div>' +
      onbFoot('joinGo', J.pick === 'new' ? t('Choose your sex and age group to continue.', 'اختار النوع والفئة العمرية عشان تكمّل.') : t('Pick yourself to continue.', 'اختار نفسك عشان تكمّل.'));
  }
  function afterOnb() {
    const i = $('.progress i', view); if (!i) return;
    const p = +i.dataset.p; i.style.transform = 'scaleX(' + p + ')';
    if (OK) A.animate(i, { scaleX: [Math.max(0, p - 1 / ONB_STEPS), p], duration: 900, delay: 200, ease: 'out(4)' });
  }
  function checkIn(b) { $$('[role="radio"]', b.closest('[role="radiogroup"]')).forEach((o) => { o.setAttribute('aria-checked', String(o === b)); o.tabIndex = o === b ? 0 : -1; }); }
  function rowRef(g) { const p = g.split(':'), arr = p[0] === 'd' ? S.draft : p[0] === 'm' ? S.members : [S.join.extra]; return { m: arr[+p[1]], f: p[2], src: p[0] }; }
  function setField(b) {
    const r = rowRef(b.dataset.g); if (!r.m) return;
    r.m[r.f] = b.dataset.v; checkIn(b);
    if (OK) A.animate(b, { scale: [.94, 1], duration: 350, ease: spring(.5, 350) });
    const row = b.closest('.mrow'); if (row) row.classList.toggle('is-ok', rowOk(r.m));
    if (r.src === 'm') saveMember(r.m);
    refreshValid();
  }
  function setCount(n) {
    n = Math.max(MIN_P, Math.min(MAX_P, n)); if (n === S.count) return;
    const prev = S.count; S.count = n; while (S.draft.length < n) S.draft.push(blank());
    const box = $('#mrows', view); if (!box) return;
    if (n > prev) {
      const tmp = document.createElement('div'); let html = '';
      for (let i = prev; i < n; i++) html += draftRow(i);
      tmp.innerHTML = html; K.hydrateIcons(tmp);
      const added = Array.from(tmp.children); added.forEach((r) => box.appendChild(r));
      if (OK) A.animate(added, { opacity: [0, 1], y: [12, 0], duration: 450, ease: 'out(4)' });
    } else Array.from(box.children).slice(n).forEach((r) => r.remove());
    $('#cntV', view).textContent = n;
    const [dec, inc] = $$('.count-c button', view); dec.disabled = n <= MIN_P; inc.disabled = n >= MAX_P;
    refreshValid();
  }
  function pickType(b) {
    const box = b.closest('.opts'); if (box.dataset.busy) return; box.dataset.busy = '1';
    S.onbChoice = b.dataset.k; checkIn(b);
    if (OK) { A.animate($('.o-check', b), { scale: [.4, 1], duration: 500, ease: spring(.55, 450) }); A.animate(b, { scale: [.98, 1], duration: 400, ease: 'out(3)' }); }
    setTimeout(() => { S.onbStep = 'members'; go('onboarding'); }, OK ? 320 : 0);
  }
  function jpick(b) {
    S.join.pick = b.dataset.k; checkIn(b);
    const box = $('#jextra', view);
    box.innerHTML = S.join.pick === 'new' ? memberRow('j', 0, S.join.extra, { label: t('You', 'إنت'), you: true, name: true, st: false }) : '';
    K.hydrateIcons(box);
    if (OK && box.firstChild) A.animate(box.firstChild, { opacity: [0, 1], y: [10, 0], duration: 420, ease: 'out(4)' });
    refreshValid();
  }
  async function joinFind() {
    const J = S.join, code = J.code.trim().toUpperCase();
    let h = null;
    try { h = code ? await API.findHousehold(code) : null; } catch (e) { return; }
    if (h) { J.found = h; J.code = code; J.err = false; J.pick = null; J.extra = { sex: '', age: '', name: firstName() }; go('onboarding'); return; }
    J.err = true; go('onboarding', { instant: true, focus: false });
    const inp = $('#jCode', view); if (inp) inp.focus();
  }
  async function joinGo() {
    if (!onbValid()) return;
    const J = S.join;
    const btn = $('#onbGo', view); if (btn) btn.disabled = true;
    try {
      await API.joinHousehold(J.code, J.pick === 'new' ? null : J.pick, J.pick === 'new' ? { display_name: J.extra.name || firstName(), sex: J.extra.sex, age_group: J.extra.age } : null);
      await loadAll();
    } catch (e) { if (btn) btn.disabled = false; return; }
    const linked = J.pick === 'new' ? t('Added you as a new member', 'اتضفت كفرد جديد') : t('Linked you to your place in the home', 'اتربطت بمكانك في البيت');
    watchLive();
    runSetup([t('Joined ', 'انضميت لـ ') + homeTitle(), linked, t('Shared pantry: ', 'المخزن المشترك: ') + itemsTxt(S.items.length)]);
  }
  async function finishMembers() {
    const list = S.draft.slice(0, rowsN()).map((m) => ({ name: (m.name || '').trim(), sex: m.sex, age: m.age }));
    const type = S.onbChoice;
    const btn = $('#onbGo', view); if (btn) btn.disabled = true;
    try {
      if (S.home && S.onbFrom) {
        /* editing from More: update existing rows, add new ones, remove people who were taken out */
        const ids = S.draftIds || [];
        for (let i = 0; i < list.length; i++) {
          const row = { display_name: list[i].name, sex: list[i].sex, age_group: list[i].age, position: i };
          if (ids[i]) await API.call(API.sb.from('household_members').update(row).eq('id', ids[i]));
          else await API.call(API.sb.from('household_members').insert(Object.assign({ household_id: S.home.id }, row)));
        }
        const keep = ids.slice(0, list.length).filter(Boolean);
        const gone = S.members.filter((m) => !m.uid && !keep.includes(m.id)).map((m) => m.id);
        if (gone.length) await API.call(API.sb.from('household_members').delete().in('id', gone));
        if (type !== S.home.type) await API.call(API.sb.from('households').update({ type }).eq('id', S.home.id));
      } else {
        const f = firstName() || t('My', 'بيتي');
        await API.createHousehold(type, f + '’s home', 'بيت ' + f, list.map((m, i) => ({ display_name: i === 0 && !m.name ? S.user.name : m.name, sex: m.sex, age_group: m.age })));
      }
      await loadAll();
    } catch (e) { if (btn) btn.disabled = false; return; }
    watchLive();
    runSetup([t('Household: ', 'نوع البيت: ') + pick(HOMES[type].n) + ' · ' + peopleTxt(list.length), t('Typical use for ', 'الاستهلاك المعتاد لـ ') + ageSummary(list),
      S.onbFrom ? t('Run-out days updated', 'أيام النفاد اتحدّثت') : t('Empty pantry, ready for your first items', 'مخزن فاضي جاهز لأول أصنافك'),
      S.onbFrom ? '' : t('3 partner stores to compare', '3 متاجر شريكة تقارن بينهم')].filter(Boolean));
  }
  let memTm = {};
  function saveMember(m) {
    clearTimeout(memTm[m.id]);
    memTm[m.id] = setTimeout(() => { API.call(API.sb.from('household_members').update({ display_name: m.name || '', sex: m.sex, age_group: m.age }).eq('id', m.id)).then(() => loadPantry()).catch(() => {}); }, 400);
  }

  /* ---------------- home ---------------- */
  /* design helpers (Mahmoud's design system, design/design.js): page head, store mark, product card */
  const MARK_CLS = { a: '', b: 'green', c: 'amber' };
  const letterOf = (s) => String(s.slug || '').slice(-1).toLowerCase();
  const sMark = (s) => '<span class="store-mark ' + (MARK_CLS[letterOf(s)] || '') + '" aria-hidden="true">' + esc(letterOf(s).toUpperCase()) + '</span>';
  function pageHead(title, sub, eyebrow, action) {
    return '<div class="page-head" data-st><div>' + (eyebrow ? '<p class="eyebrow">' + eyebrow + '</p>' : '') + '<h1>' + title + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div>' + (action || '') + '</div>';
  }
  function secHead(kicker, title, action) {
    return '<div class="section-heading" data-st><div>' + (kicker ? '<p class="section-kicker">' + kicker + '</p>' : '') + '<h2>' + title + '</h2></div>' + (action || '') + '</div>';
  }
  const textLink = (label, to) => '<button class="text-link" type="button" data-act="go" data-to="' + to + '">' + label + '</button>';
  function essCard(i) {
    const low = status(i) === 'low', d = i.days == null ? null : Math.max(0, Math.round(i.days));
    return '<article class="essential-card ' + (low ? 'is-low' : '') + '"><div class="essential-image is-photo">' + imgTag(i.p) +
      '<span class="shelf-badge ' + (low ? 'low' : '') + '">' + (low ? t('Restock soon', 'قرب يخلص') : t('Looking good', 'متوفر')) + '</span></div>' +
      '<div class="essential-info"><div class="spread"><h3>' + esc(pf(i.p, 'name')) + '</h3>' + (d == null ? '' : '<span class="pantry-days">' + d + '<small>' + t(d === 1 ? 'day' : 'days', 'يوم') + '</small></span>') + '</div>' +
      '<p>' + t('', 'فاضل ') + amountTxt(i.quantity, i.base_unit) + t(' left', '') + '</p>' +
      '<div class="supply-bar" aria-hidden="true"><i style="width:' + (d == null ? 50 : Math.max(4, Math.min(100, d / 20 * 100))) + '%"></i></div>' +
      '<div class="essential-actions"><button class="btn btn-secondary" type="button" data-act="addBest" data-p="' + i.product_id + '">' + ic('plus') + t('Restock', 'جدّد') + '</button><button class="icon-btn" type="button" data-act="compare" data-p="' + i.product_id + '" aria-label="' + t('Compare prices for ', 'قارن سعر ') + esc(pf(i.p, 'name')) + '">' + ic('store') + '</button></div></div></article>';
  }

  function vHome() {
    const low = S.items.filter((i) => status(i) === 'low').sort((a, b) => a.days - b.days).slice(0, 3);
    const exp = S.items.filter((i) => status(i) === 'expired' || status(i) === 'expiring').sort((a, b) => a.expDays - b.expDays).slice(0, 3);
    const o = S.orders.filter((x) => x.status !== 'delivered' && x.status !== 'cancelled').sort((a, b) => FLOW.indexOf(b.status) - FLOW.indexOf(a.status))[0];
    const hr = new Date().getHours();
    const greet = hr < 12 ? t('Good morning', 'صباح الخير') : hr < 17 ? t('Good afternoon', 'نهارك سعيد') : t('Good evening', 'مساء الخير');
    const nAl = alerts().length;
    const bought = [];
    S.orders.forEach((x) => x.order_items.forEach((l) => { if (!bought.includes(l.product_id)) bought.push(l.product_id); }));
    const quick = (bought.length ? bought : S.cat.products.map((p) => p.id)).filter((id) => bestOffer(id)).slice(0, 4);
    const deals = cheapestPicks();
    const nLow = S.items.filter((i) => status(i) === 'low').length, nOpen = S.cat.stores.filter(storeOpen).length;
    const bell = nAl ? '<button class="btn btn-secondary" type="button" data-act="alerts">' + ic('bell') + nAl + t(nAl === 1 ? ' alert' : ' alerts', ' تنبيهات') + '</button>' : '';
    return pageHead(esc(homeTitle()), t('A little overview of what your household needs today.', 'نظرة صغيرة على احتياجات بيتك النهارده.'), esc((greet + t(', ', '، ') + firstName()).toUpperCase()), bell) +
      (o ? '<button class="deliv" type="button" data-act="order" data-id="' + o.id + '" data-st><span class="d-ic">' + ic('truck', 'truck-ic') + '</span><span><b>' + pick(STATUS[o.status]) + ' · ' + esc(pf(storeOf(o.store_id), 'name')) + '</b><small>' + etaTxt(o) + '</small></span>' + ic('right', 'chev') + '<span class="d-track"><i data-p="' + ((FLOW.indexOf(o.status) + 1) / 5) + '"></i></span></button>' : '') +
      '<section class="pantry-hero" data-st><div class="hero-editorial"><span class="hero-kicker"><i></i>' + t('A HOME THAT THINKS AHEAD', 'بيت بيفكّر لقدّام') + '</span><h2>' + t('Less guesswork.<br><em>More good food.</em>', 'حيرة أقل.<br><em>مقاضي على قدّك.</em>') + '</h2><p>' + t('Know what’s running low. Find a better price in A, B or C. Let the everyday feel a little easier.', 'اعرف الناقص قبل ما يخلص. قارن الأسعار في A وB وC، وخلّي تفاصيل يومك أسهل.') + '</p>' +
      '<div class="hero-actions"><button class="btn btn-primary" type="button" data-act="go" data-to="pantry">' + t('Open my pantry', 'افتح مخزني') + '</button><button class="btn hero-secondary" type="button" data-act="go" data-to="shop">' + t('Explore stores', 'شوف المتاجر') + '</button></div></div>' +
      '<div class="hero-still-life" role="img" aria-label="' + t('Glass pantry jars, fresh milk and eggs', 'برطمانات للمقاضي ولبن وبيض') + '"></div><div class="hero-float"><span class="mini-check">' + ic('check') + '</span><span><b>' + t('One home. All in sync.', 'بيت واحد، وكل حاجة واضحة.') + '</b><small>' + S.members.length + t(S.members.length === 1 ? ' person · one shared pantry' : ' people · one shared pantry', ' أفراد · مخزن واحد') + '</small></span></div></section>' +
      '<div class="home-stat-strip" data-st><div><span class="stat-symbol violet">' + ic('pantry') + '</span><span><b>' + S.items.length + '</b><small>' + t('items in your pantry', 'صنف في مخزنك') + '</small></span></div><div><span class="stat-symbol amber">' + ic('clock') + '</span><span><b>' + nLow + '</b><small>' + t('worth a little restock', 'قربت تخلص') + '</small></span></div><div><span class="stat-symbol green">' + ic('store') + '</span><span><b>' + nOpen + '/' + S.cat.stores.length + '</b><small>' + t('stores open now', 'متاجر مفتوحة دلوقتي') + '</small></span></div></div>' +
      (!S.items.length ? '<div class="panel start-card" data-st><span class="thumb">' + ic('pantry') + '</span><div><b>' + t('Your pantry is empty', 'مخزنك فاضي') + '</b><p>' + t('Add what you already have at home, or order from A, B or C. Delivered orders land in your pantry by themselves.', 'ضيف اللي عندك في البيت، أو اطلب من A أو B أو C. الطلبات اللي بتوصل بتتضاف للمخزن لوحدها.') + '</p><div class="start-acts"><button class="btn btn-primary btn-sm" type="button" data-act="addItem">' + ic('plus') + t('Add an item', 'إضافة صنف') + '</button><button class="btn btn-secondary btn-sm" type="button" data-act="go" data-to="shop">' + ic('cart') + t('Shop', 'تسوّق') + '</button></div></div></div>' :
        '<div class="dashboard-grid" data-st><section>' + secHead(t('A LITTLE HEADS-UP', 'خد بالك من') + ' <span class="ai-badge">' + ic('spark') + 'AI</span>', t('Running low, staying ahead.', 'قبل ما يخلص، خلّيك جاهز.'), textLink(t('View pantry', 'شوف المخزن'), 'pantry')) +
        (low.length ? '<div class="essential-grid compact">' + low.map(essCard).join('') + '</div>' : '<div class="note good">' + ic('check') + '<div>' + t('Nothing is running low.', 'مفيش حاجة قربت تخلص.') + '</div></div>') + '</section>' +
        '<aside class="insight-panel"><span class="insight-eyebrow">' + ic('spark') + t('YOUR PANTRY, A LITTLE SMARTER', 'مخزنك، بذكاء أكتر') + '</span><h2>' + t('Every home<br>has a rhythm.', 'كل بيت،<br>وله طريقته.') + '</h2><p>' + t('Log what you use. Run-out estimates get more personal with every finished pack.', 'سجّل استهلاكك، وتقديرات الخلصان بتبقى أقرب لبيتك مع كل عبوة تخلص.') + '</p><div class="learning-steps"><i class="done"></i><i class="done"></i><i></i><i></i><i></i></div><div class="insight-bottom"><span>' + t('Built around your household', 'على مقاس بيتك') + '</span><button class="insight-link" type="button" data-act="go" data-to="more" aria-label="' + t('Household settings', 'إعدادات البيت') + '">' + ic('users') + '</button></div></aside></div>' +
        secHead('', t('Expiring soon', 'صلاحيته قربت')) +
        '<div class="panel" data-st>' + (exp.length ? exp.map((i) => '<div class="line-item" style="grid-template-columns:44px 1fr auto"><span class="thumb img ' + (i.expDays < 0 ? 'is-red' : 'is-amber') + '">' + imgTag(i.p) + '</span><span class="li-meta"><b>' + esc(pf(i.p, 'name')) + '</b><small>' + amountTxt(i.quantity, i.base_unit) + '</small></span><span class="exp-chip ' + (i.expDays < 0 ? 'red' : 'amber') + '">' + expTxt(i) + '</span></div>').join('') : '<p class="empty">' + t('Nothing is about to expire.', 'مفيش حاجة صلاحيتها قربت.') + '</p>') + '</div>') +
      secHead(t('A BETTER PRICE FOR YOUR EVERYDAY', 'سعر أحسن لأساسياتك'), t('Cheapest today', 'الأرخص النهارده'), textLink(t('Compare all', 'قارن الكل'), 'shop')) +
      '<div class="deals" data-st>' + deals.map((d) => '<button class="deal" type="button" data-act="compare" data-p="' + d.p.id + '">' + imgTag(d.p) + '<span><b>' + esc(pf(d.p, 'name')) + '</b><small>' + t('Save ', 'أوفر ') + money(d.save) + t(' at ', ' في ') + esc(pf(storeOf(d.o.store_id), 'name')) + '</small></span>' + ic('right', 'chev') + '</button>').join('') + '</div>' +
      '<section class="neighbourhood" data-st>' + secHead(t('GOOD THINGS, CLOSE BY', 'حاجات حلوة، قريبة منك'), t('Around your corner.', 'من حواليك.'), textLink(t('Explore all stores', 'شوف كل المتاجر'), 'shop')) +
      '<div class="neighbour-grid">' + S.cat.stores.map((s) => '<button type="button" class="neighbour-store" data-act="nav" data-h="store/' + esc(s.slug) + '/dairy">' + sMark(s) + '<span><b>' + esc(pf(s, 'name')) + '</b><small>' + esc(pf(s, 'area')) + ' · ' + etaRange(s) + '</small></span><span class="store-open ' + (storeOpen(s) ? '' : 'closed') + '">' + (storeOpen(s) ? t('Open', 'مفتوح') : t('Closed', 'مقفول')) + '</span></button>').join('') + '</div></section>' +
      secHead('', t('For you', 'ليك') + ' <span class="ai-badge">' + ic('spark') + 'AI</span>') +
      '<div class="foryou">' + lockedCard(t('Your next basket', 'سلتك الجاية'), t('A ready-made list of what to buy next.', 'قائمة جاهزة باللي محتاج تشتريه بعد كده.'), 'wide') +
      lockedCard(t('Recipes', 'وصفات'), t('Meals from what expires first.', 'أكلات من اللي صلاحيته هتخلص الأول.'), '', '<i style="left:12%;top:16%;width:60%;height:10px"></i><i style="left:12%;top:30%;width:40%;height:10px"></i>') +
      lockedCard(t('Offers', 'العروض'), t('Store offers picked for your home.', 'عروض المتاجر المناسبة لبيتك.'), '', '<i style="left:45%;top:10%;width:46px;height:46px;border-radius:50%"></i>') + '</div>' +
      secHead('', bought.length ? t('Quick reorder', 'اطلب تاني بسرعة') : t('Popular staples', 'أساسيات مطلوبة')) +
      '<div class="quick" data-st>' + quick.map((id) => { const p = prodOf(id), b = bestOffer(id); return '<button class="qcard" type="button" data-act="addBest" data-p="' + id + '" aria-label="' + t('Add ', 'أضف ') + esc(pf(p, 'name')) + t(' to cart', ' للسلة') + '"><span class="q-img">' + imgTag(p) + '</span><b>' + esc(pf(p, 'name')) + '</b><small>' + money(b.price_egp) + ' · ' + esc(pf(storeOf(b.store_id), 'name')) + '</small></button>'; }).join('') + '</div>';
  }
  /* products with the biggest gap between stores, per pack */
  function cheapestPicks() {
    return S.cat.products.map((p) => {
      const ok = S.cat.offers(p.id).filter((o) => o.is_available && o.stock_qty > 0);
      if (ok.length < 2) return null;
      const u = ok.map((o) => [o, o.price_egp / o.pack_size]).sort((a, b) => a[1] - b[1]);
      return { p, o: u[0][0], save: Math.round((u[u.length - 1][1] - u[0][1]) * u[0][0].pack_size * 100) / 100 };
    }).filter((x) => x && x.save >= 1).sort((a, b) => b.save - a.save).slice(0, 3);
  }
  function etaTxt(o) {
    const n = o.order_items.reduce((a, l) => a + l.qty, 0), base = itemsTxt(n) + ' · ', s = storeOf(o.store_id);
    if (o.status === 'placed') return base + t('placed ' + timeTxt(o.placed_at) + ' · waiting for the store', 'اتطلب ' + timeTxt(o.placed_at) + ' · مستني المتجر');
    if (o.status === 'preparing') return base + t('being packed', 'بيتجهز');
    if (o.status === 'ready') return base + t('packed, leaving soon', 'جاهز وهيطلع قريب');
    if (o.status === 'out_for_delivery') return base + t('arriving around ', 'هيوصل حوالي ') + timeTxt(new Date(o.out_at || Date.now()).getTime() + (s ? s.delivery_max : 30) * 6e4);
    if (o.status === 'cancelled') return base + t('cancelled', 'اتلغى');
    return base + t('delivered ', 'اتسلّم ') + dayTxt(o.delivered_at || o.placed_at);
  }
  function afterHome() {
    if (!OK) { $$('.d-track i', view).forEach((b) => { b.style.transform = 'scaleX(' + b.dataset.p + ')'; }); return; }
    A.animate('.truck-ic', { x: [-2, 2], duration: 700, loop: true, alternate: true, ease: 'inOut(2)' });
    $$('.d-track i', view).forEach((b) => A.animate(b, { scaleX: [0, +b.dataset.p], duration: 1600, ease: 'out(3)' }));
  }

  /* ---------------- pantry ---------------- */
  function itemCard(it) {
    const st = status(it), s = STAT[st], nm = esc(pf(it.p, 'name'));
    const run = st === 'expired' ? '' : '<p class="it-run">' + ic('spark') + '<span>' + (it.days == null ? t('Run-out: ', 'النفاد: ') + basisTxt(it) : t('Runs out ', 'هيخلص ') + runsIn(it.days) + ' · ' + basisTxt(it)) + '</span></p>';
    const pct = Math.max(0, Math.min(1, it.quantity / it.initial_qty));
    const acts = st === 'expired'
      ? '<button class="btn btn-secondary" type="button" data-act="toss" data-id="' + it.id + '">' + t('Throw away', 'اترمى') + '</button><button class="btn btn-secondary" type="button" data-act="finish" data-id="' + it.id + '">' + t('Finished', 'خلص') + '</button>'
      : '<button class="btn btn-secondary" type="button" data-act="use" data-id="' + it.id + '" aria-label="' + t('Used some ', 'استخدمت جزء من ') + nm + '">' + t('Used some', 'استخدمت جزء') + '</button><button class="btn btn-secondary" type="button" data-act="finish" data-id="' + it.id + '" aria-label="' + nm + t(' finished', ' خلص') + '">' + t('Finished', 'خلص') + '</button>' +
        (st === 'low' ? '<button class="add-btn is-solid" type="button" data-act="addBest" data-p="' + it.product_id + '" aria-label="' + t('Add ', 'أضف ') + nm + t(' to cart', ' للسلة') + '">' + ic('cart') + '</button>' : '');
    return '<article class="item' + (st === 'expired' ? ' is-expired' : '') + '" data-id="' + it.id + '"><div class="it-top"><span class="thumb img' + (st === 'expired' ? ' is-red' : st === 'expiring' ? ' is-amber' : '') + '">' + imgTag(it.p) + '</span><div><p class="it-name">' + nm + '</p><p class="it-qty">' + t('', 'فاضل ') + amountTxt(it.quantity, it.base_unit) + t(' left', '') + ' · ' + expTxt(it) + '</p><span class="it-bar" aria-hidden="true"><i style="transform:scaleX(' + pct.toFixed(3) + ')"></i></span></div><span class="chip ' + s[2] + '">' + t(s[0], s[1]) + '</span></div>' + run + '<div class="it-acts">' + acts + '</div></article>';
  }
  function visibleItems() {
    const q = S.q.trim().toLowerCase();
    return S.items.filter((i) => (S.pcat === 'all' || i.p.category === S.pcat) && (!q || i.p.name_en.toLowerCase().includes(q) || i.p.name_ar.includes(q) || i.p.brand_en.toLowerCase().includes(q) || i.p.brand_ar.includes(q))).sort((a, b) => urgency(a) - urgency(b));
  }
  function sumChips() {
    const c = { expired: 0, low: 0, expiring: 0 };
    S.items.forEach((i) => { const s = status(i); if (s in c) c[s]++; });
    return (c.expired ? '<span class="chip chip-expired">' + c.expired + t(' expired', ' منتهي') + '</span>' : '') +
      (c.low ? '<span class="chip chip-low">' + c.low + t(' running low', ' قربوا يخلصوا') + '</span>' : '') +
      (c.expiring ? '<span class="chip chip-expiring">' + c.expiring + t(' expiring', ' صلاحيتهم قربت') + '</span>' : '');
  }
  const countLine = () => itemsTxt(S.items.length) + (S.household === 'individual' ? '' : t(' · shared by ', ' · مشترك بين ') + S.members.length + t(S.members.length === 1 ? ' member' : ' members', ' أفراد'));
  function vPantry() {
    return '<div class="top" data-st><div><h1>' + t('Pantry', 'المخزن') + '</h1><p class="sub p-count">' + countLine() + '</p></div><button class="btn btn-primary fab-add" type="button" data-act="addItem">' + ic('plus') + t('Add item', 'إضافة صنف') + '</button></div>' +
      '<div class="p-tools" data-st><label class="search"><span class="sr-only">' + t('Search your pantry', 'ابحث في المخزن') + '</span>' + ic('search') + '<input class="input" type="search" data-act="search" value="' + esc(S.q) + '" placeholder="' + t('Search your pantry', 'ابحث في المخزن') + '"></label>' +
      '<div class="viewtog" role="group" aria-label="' + t('Layout', 'العرض') + '"><button type="button" data-act="grid" data-v="0" aria-pressed="' + !S.grid + '" aria-label="' + t('List', 'قائمة') + '">' + ic('list') + '</button><button type="button" data-act="grid" data-v="1" aria-pressed="' + S.grid + '" aria-label="' + t('Grid', 'شبكة') + '">' + ic('grid') + '</button></div></div>' +
      '<div class="seg cats" data-st role="group" aria-label="' + t('Categories', 'الأقسام') + '">' + CATS.map((c) => '<button class="fchip" type="button" data-value="' + c[0] + '" aria-pressed="' + (S.pcat === c[0]) + '">' + t(c[1], c[2]) + '</button>').join('') + '</div>' +
      '<div class="sumchips" data-st>' + sumChips() + '</div>' +
      '<div class="items' + (S.grid ? ' is-grid' : '') + '" id="items">' + listHTML() + '</div>';
  }
  function listHTML() {
    if (!S.items.length) return '<div class="empty" data-id="empty"><span class="thumb">' + ic('pantry') + '</span><b>' + t('Your pantry is empty', 'مخزنك فاضي') + '</b>' + t('Add what you have at home. Orders you receive from the stores are added here too.', 'ضيف اللي عندك في البيت. الطلبات اللي بتوصلك من المتاجر بتتضاف هنا كمان.') + '<button class="btn btn-primary btn-sm" type="button" data-act="addItem">' + ic('plus') + t('Add your first item', 'ضيف أول صنف') + '</button></div>';
    const v = visibleItems();
    return v.length ? v.map(itemCard).join('') : '<div class="empty" data-id="empty"><span class="thumb">' + ic('search') + '</span>' + t('No items match.', 'مفيش أصناف مطابقة.') + '</div>';
  }
  function afterPantry() {
    K.segmented($('.cats', view), (v) => { S.pcat = v; relist(); });
    if (OK) A.animate($$('.item', view), { opacity: [0, 1], y: [16, 0], duration: 600, delay: A.stagger(50, { start: 200 }), ease: 'out(4)' });
  }
  function flip(container, mutate) {
    const first = new Map($$('[data-id]', container).filter((e) => e.parentNode === container).map((k) => [k.dataset.id, k.getBoundingClientRect()]));
    mutate(); K.hydrateIcons(container);
    if (!OK) return;
    $$(':scope > [data-id]', container).forEach((k) => {
      const f = first.get(k.dataset.id), l = k.getBoundingClientRect();
      if (f) { const dx = f.left - l.left, dy = f.top - l.top; if (Math.abs(dx) + Math.abs(dy) > .5) A.animate(k, { x: [dx, 0], y: [dy, 0], duration: 560, ease: 'out(4)' }); }
      else A.animate(k, { opacity: [0, 1], scale: [.95, 1], duration: 480, ease: 'out(3)' });
    });
  }
  function relist() { const box = $('#items'); if (box) flip(box, () => { box.innerHTML = listHTML(); }); }

  /* ---------------- shop: one screen per step, each with its own #link ----------------
     #shop -> #store/<slug>/<aisle> or #catalog/<aisle> -> #product/<family>/<key> -> #cart -> #checkout/<store ids> -> #order/<ids>
     Aisles are tabs: one aisle shows at a time and the open one stays in the link, so Back steps through them. */
  const SCATS = CATS.filter((c) => c[0] !== 'all');
  const okOffer = (o) => o.is_available && o.stock_qty > 0;
  const unitP = (o) => o.price_egp / o.pack_size;
  const famTitle = (f) => esc(AR() ? f.name_ar : f.name_en);
  const famBrand = (f) => esc(AR() ? f.brand_ar : f.brand_en);
  const prodLink = (p) => 'product/' + encodeURIComponent(p.family_key || p.key) + '/' + encodeURIComponent(p.key);
  const storeLogo = (s) => '<span class="logo mk-' + esc(s.slug.slice(-1).toLowerCase()) + '">' + esc(s.slug.slice(-1).toUpperCase()) + '</span>';
  const openTxt = (s) => (storeOpen(s) ? t('Open until ', 'مفتوح لحد ') + hhmm(s.closes_at) : t('Closed · opens ', 'مقفول · بيفتح ') + hhmm(s.opens_at));
  function scrTop(title, parent, sub) {
    return '<div class="scr-top" data-st><button class="icon-btn back" type="button" data-act="back" data-parent="' + parent + '" aria-label="' + t('Back', 'رجوع') + '">' + ic('left') + '</button><div><h1>' + title + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div></div>';
  }
  function catTabs(cur, counts) {
    return '<div class="seg shop-cats" data-st role="group" aria-label="' + t('Aisles', 'الأقسام') + '">' + SCATS.map((c) => '<button class="fchip" type="button" data-value="' + c[0] + '" aria-pressed="' + (cur === c[0]) + '"' + (counts && !counts[c[0]] ? ' disabled' : '') + '>' + t(c[1], c[2]) + (counts ? ' <span class="cnt num">' + (counts[c[0]] || 0) + '</span>' : '') + '</button>').join('') + '</div>';
  }

  /* 1 · the stores, each on its own card */
  function vShop() {
    const nFam = S.cat.families.length, nOff = S.cat.sp.filter(okOffer).length;
    return pageHead(t('Good food. Close to home.', 'مقاضي بيتك، من حواليك.'), t('Pick a store, or compare all three. One basket, a section per store.', 'اختار متجر، أو قارن التلاتة. سلة واحدة، وقسم لكل متجر.'), ic('store') + t('SHOP YOUR NEIGHBOURHOOD', 'تسوّق من حواليك')) +
      '<div class="stores-grid" data-st>' + S.cat.stores.map((s) => {
        const open = storeOpen(s), n = S.cat.sp.filter((o) => o.store_id === s.id && okOffer(o)).length;
        return '<article class="panel store-card sf-' + letterOf(s) + '"><div class="store-top">' + sMark(s) + '<span class="badge ' + (open ? 'green' : 'gray') + '">' + (open ? t('Open now', 'مفتوح دلوقتي') : t('Closed', 'مقفول')) + '</span></div>' +
          '<div><h2>' + esc(pf(s, 'name')) + '</h2><p class="sub">' + esc(pf(s, 'area')) + ' · ' + openTxt(s) + '</p></div>' +
          '<div class="store-facts"><span>' + ic('clock') + etaRange(s) + '</span><span>' + ic('truck') + money(s.delivery_fee) + '</span><span>' + ic('box') + n + t(' in stock', ' متوفر') + '</span></div>' +
          '<button class="btn btn-secondary" type="button" data-act="nav" data-h="store/' + esc(s.slug) + '/dairy">' + t('View products', 'شوف المنتجات') + '</button></article>';
      }).join('') + '</div>' +
      '<button class="cmp-card mt" type="button" data-act="nav" data-h="catalog/dairy" data-st><span class="logo">' + ic('split') + '</span><span class="sc-meta"><b>' + t('All stores: compare prices', 'كل المتاجر: قارن الأسعار') + '</b><small>' + nFam + t(' products · ', ' منتج · ') + nOff + t(' offers in A, B and C', ' عرض في A وB وC') + '</small><span class="sc-tags"><span>' + t('Lowest price per kilo, litre or piece', 'أقل سعر لكل كيلو أو لتر أو قطعة') + '</span></span></span>' + ic('right', 'chev') + '</button>' +
      '<div class="mt" data-st><div class="note">' + ic('info') + '<div>' + t('Compare by unit price. Delivery is shown separately, so you can choose what works for your whole basket.', 'قارن بسعر الوحدة. التوصيل ظاهر لوحده عشان تختار الأنسب لسلتك كلها.') + '</div></div></div>' + cartBar();
  }

  /* 2 · one store, one aisle at a time */
  function vStore() {
    const s = S.cat.storeBySlug(S.r.slug); if (!s) return scrTop(t('Store not found', 'المتجر مش موجود'), 'shop');
    const mine = S.cat.sp.filter((o) => o.store_id === s.id).map((o) => [o, prodOf(o.product_id)]).filter((x) => x[1]);
    const counts = {}; mine.forEach(([o, p]) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const list = mine.filter(([o, p]) => p.category === S.r.cat).sort((a, b) => a[1].sort - b[1].sort);
    return '<div class="shop-hero"><div class="sh-nav"><button class="icon-btn back" type="button" data-act="back" data-parent="shop" aria-label="' + t('All stores', 'كل المتاجر') + '">' + ic('left') + '</button></div>' +
      '<div class="sh-store" data-st>' + storeLogo(s) + '<div><h1>' + esc(pf(s, 'name')) + '</h1><small>' + esc(pf(s, 'area')) + ' · ' + openTxt(s) + '</small></div></div>' +
      '<div class="sh-tags" data-st><span>' + etaRange(s) + '</span><span>' + t('Delivery ', 'توصيل ') + money(s.delivery_fee) + '</span><span>' + t('Cash on delivery', 'الدفع عند الاستلام') + '</span></div></div>' +
      catTabs(S.r.cat, counts) +
      '<div class="prods" id="prods">' + (list.length ? list.map(([o, p]) => offerCard(o, p)).join('') : '<div class="empty">' + t('Nothing in this aisle.', 'مفيش حاجة في القسم ده.') + '</div>') + '</div>' + cartBar();
  }
  function offerCard(o, p) {
    const ok = okOffer(o), q = cartQty(o.id);
    const ctl = !ok ? '<button class="add-btn is-solid" type="button" disabled aria-label="' + t('Not available', 'غير متاح') + '">' + ic('plus') + '</button>' : q ? stepper(o.id, q) : '<button class="add-btn is-solid" type="button" data-act="addOffer" data-sp="' + o.id + '" aria-label="' + t('Add ', 'أضف ') + esc(pf(p, 'name')) + '">' + ic('plus') + '</button>';
    const b = bestOffer(p.id);
    let hint = '';
    if (b && b.store_id !== o.store_id && unitP(b) < unitP(o) - 1e-9) {
      const save = Math.round((unitP(o) - unitP(b)) * o.pack_size * 100) / 100;
      if (save >= 0.5) hint = '<button class="p-hint" type="button" data-act="nav" data-h="' + prodLink(p) + '">' + ic('tag') + t('Cheaper at ' + pf(storeOf(b.store_id), 'name') + ' by ', 'أرخص في ' + pf(storeOf(b.store_id), 'name') + ' بـ ') + money(save) + '</button>';
    }
    return '<article class="prod' + (ok ? '' : ' is-out') + '" data-id="' + o.id + '"><button class="p-img" type="button" data-act="nav" data-h="' + prodLink(p) + '" aria-label="' + t('Details for ', 'تفاصيل ') + esc(pf(p, 'name')) + '">' + imgTag(p) + '</button><small class="p-brand">' + esc(AR() ? p.brand_ar : p.brand_en) + '</small><b>' + esc(pf(p, 'name')) + '</b>' +
      '<p class="p-sz">' + esc(pf(o, 'pack_label')) + ' · ' + (!ok ? '<span class="p-out">' + t('Not available', 'غير متاح') + '</span>' : o.stock_qty < 10 ? t('Few left', 'فاضل قليل') : t('In stock', 'متوفر')) + '</p>' +
      '<p class="p-unit num">' + money(unitP(o)) + ' / ' + unitTxt(p.base_unit) + '</p>' + hint +
      '<div class="p-foot"><span class="price num">' + money(o.price_egp) + '</span><span class="ctl" data-ctl="' + o.id + '">' + ctl + '</span></div></article>';
  }

  /* 3 · everything from all three stores, one row per product family, one aisle at a time */
  function famStats(f) {
    const offs = [].concat.apply([], f.members.map((m) => S.cat.offers(m.id))).filter(okOffer);
    const low = offs.slice().sort((a, b) => a.price_egp - b.price_egp)[0] || null;
    return { low, nStores: new Set(offs.map((o) => o.store_id)).size, nVar: f.members.length };
  }
  function famMatches(f, q) {
    return [f.brand_en, f.brand_ar, f.name_en, f.name_ar].concat([].concat.apply([], f.members.map((m) => [m.name_en, m.name_ar, m.variant_en, m.variant_ar])))
      .some((x) => String(x || '').toLowerCase().includes(q));
  }
  const famDefault = (f) => f.members.find((m) => f.image_path && f.image_path.indexOf('/' + m.key + '.') > -1) || f.members[0];
  function catalogRows() {
    const q = (S.cq || '').trim().toLowerCase();
    const fams = S.cat.families.filter((f) => f.members.length && (q ? famMatches(f, q) : f.category === S.r.cat));
    if (!fams.length) return '<div class="empty" data-id="empty"><span class="thumb">' + ic('search') + '</span>' + t('No products match.', 'مفيش منتجات مطابقة.') + '</div>';
    return fams.map((f) => {
      const st = famStats(f), dp = famDefault(f), cat = SCATS.find((c) => c[0] === f.category) || ['', '', ''];
      return '<button class="fam-row" type="button" data-id="' + esc(f.key) + '" data-act="nav" data-h="' + prodLink(dp) + '"><span class="thumb img">' + imgTag(dp) + '</span><span class="fr-meta"><small>' + famBrand(f) + (q ? ' · ' + t(cat[1], cat[2]) : '') + '</small><b>' + famTitle(f) + '</b>' +
        '<span class="fr-tags">' + (st.nVar > 1 ? '<span class="chip chip-soft">' + st.nVar + t(' options', ' اختيارات') + '</span>' : '') + '<span>' + st.nStores + t(st.nStores === 1 ? ' store' : ' stores', st.nStores === 1 ? ' متجر' : ' متاجر') + '</span></span></span>' +
        '<span class="fr-price">' + (st.low ? '<small>' + t('from', 'من') + '</small><b class="num">' + money(st.low.price_egp) + '</b><small>' + t('at ', 'في ') + esc(pf(storeOf(st.low.store_id), 'name')) + '</small>' : '<small class="p-out">' + t('Not available', 'غير متاح') + '</small>') + '</span>' + ic('right', 'chev') + '</button>';
    }).join('');
  }
  function vCatalog() {
    const counts = {}; S.cat.families.forEach((f) => { if (f.members.length) counts[f.category] = (counts[f.category] || 0) + 1; });
    return scrTop(t('All stores', 'كل المتاجر'), 'shop', t('Every product in A, B and C. Tap one to compare prices.', 'كل منتجات A وB وC. اضغط على منتج عشان تقارن أسعاره.')) +
      '<div class="p-tools" data-st><label class="search"><span class="sr-only">' + t('Search all aisles', 'ابحث في كل الأقسام') + '</span>' + ic('search') + '<input class="input" type="search" data-act="catSearch" value="' + esc(S.cq || '') + '" placeholder="' + t('Search all aisles: Indomie, milk, rice…', 'ابحث في كل الأقسام: إندومي، لبن، رز…') + '"></label></div>' +
      catTabs(S.cq ? '' : S.r.cat, counts) + '<div class="fam-list" id="prods">' + catalogRows() + '</div>' + cartBar();
  }

  /* 4 · one product: type and size chips, then a price table per store (compare_product) */
  function curProduct() {
    const f = S.cat.family(S.r.fam);
    if (!f || !f.members.length) return null;
    return { f: f, p: f.members.find((m) => m.key === S.r.key) || famDefault(f) };
  }
  function chipRow(label, field, p, f) {
    const vals = [];
    f.members.forEach((m) => { const v = m[field + '_en']; if (v && !vals.some((x) => x[0] === v)) vals.push([v, m[field + '_ar']]); });
    if (vals.length < 2) return '';
    const amt = (v) => { const m = /([\d.]+)\s*(ml|l|g|kg)/i.exec(v); return m ? +m[1] * (/^(ml|g)$/i.test(m[2]) ? 1 : 1000) : NaN; };
    if (field === 'size' && vals.every((v) => !isNaN(amt(v[0])))) vals.sort((a, b) => amt(a[0]) - amt(b[0]));
    const other = field === 'variant' ? 'size' : 'variant';
    return '<div class="vrow" role="group" aria-label="' + label + '"><span class="vlab">' + label + '</span><div class="vchips">' + vals.map(([en, ar]) => {
      const exact = f.members.find((m) => m[field + '_en'] === en && m[other + '_en'] === p[other + '_en']);
      const any = exact || f.members.find((m) => m[field + '_en'] === en);
      return '<button class="vchip' + (exact ? '' : ' is-alt') + '" type="button" data-act="nav" data-replace="1" data-h="' + prodLink(any) + '" aria-pressed="' + (p[field + '_en'] === en) + '">' + esc(AR() ? ar : en) + '</button>';
    }).join('') + '</div></div>';
  }
  const addHere = (spid, primary) => '<button class="btn btn-' + (primary ? 'primary' : 'secondary') + ' btn-sm" type="button" data-act="addOffer" data-sp="' + spid + '">' + ic('plus') + t('Add from this store', 'أضف من المتجر ده') + '</button>';
  function priceTable(p) {
    const rows = S.cmp[p.id];
    if (!rows) return '<div class="ptable-wait" aria-busy="true">' + t('Loading prices…', 'بنجيب الأسعار…') + '</div>';
    const sorted = rows.slice().sort((a, b) => (b.available - a.available) || (+a.unit_price - +b.unit_price));
    const best = sorted.find((r) => r.available);
    const u = unitTxt(p.base_unit), L = (en, ar) => ' data-l="' + t(en, ar) + '"';
    return '<table class="ptable"><thead><tr><th>' + t('Store', 'المتجر') + '</th><th>' + t('Pack', 'العبوة') + '</th><th>' + t('Pack price', 'سعر العبوة') + '</th><th>' + t('Per ', 'لكل ') + u + '</th><th>' + t('vs cheapest', 'الفرق عن الأرخص') + '</th><th>' + t('Delivery', 'التوصيل') + '</th><th>' + t('Stock', 'المخزون') + '</th><th><span class="sr-only">' + t('Add', 'إضافة') + '</span></th></tr></thead><tbody>' +
      sorted.map((r) => {
        const isBest = !!best && r.store_product_id === best.store_product_id, q = cartQty(r.store_product_id);
        const diff = best && r.available && !isBest ? (+r.unit_price - +best.unit_price) : 0;
        return '<tr class="' + (r.available ? '' : 'is-off') + (isBest ? ' is-best' : '') + '"><td class="pt-store"><b>' + esc(AR() ? r.store_name_ar : r.store_name_en) + '</b>' + (isBest ? '<span class="chip chip-best">' + ic('tag') + t('Cheapest', 'الأرخص') + '</span>' : '') + '</td>' +
          '<td' + L('Pack', 'العبوة') + '>' + esc(AR() ? r.pack_label_ar : r.pack_label_en) + '</td>' +
          '<td' + L('Pack price', 'سعر العبوة') + ' class="num"><b>' + money(r.price_egp) + '</b></td>' +
          '<td' + L('Per ' + u, 'لكل ' + u) + ' class="num">' + money(r.unit_price) + '</td>' +
          '<td' + L('vs cheapest', 'الفرق عن الأرخص') + ' class="num">' + (!r.available ? '—' : isBest ? t('Lowest', 'الأقل') : '<span class="up">+' + money(diff) + ' / ' + u + '</span>') + '</td>' +
          '<td' + L('Delivery', 'التوصيل') + '><span class="num">' + money(r.delivery_fee) + '</span> · ' + r.delivery_min + '–' + r.delivery_max + t(' min', ' د') + '</td>' +
          '<td' + L('Stock', 'المخزون') + '>' + (!r.available ? '<span class="p-out">' + t('Not available', 'غير متاح') + '</span>' : r.stock_qty < 10 ? t('Few left', 'فاضل قليل') + ' (' + r.stock_qty + ')' : t('In stock', 'متوفر')) + '</td>' +
          '<td class="pt-act"><span class="ctl" data-ctl="' + r.store_product_id + '" data-label="1">' + (!r.available ? '<button class="btn btn-secondary btn-sm" type="button" disabled>' + t('Unavailable', 'غير متاح') + '</button>' : q ? stepper(r.store_product_id, q) : addHere(r.store_product_id, isBest)) + '</span></td></tr>';
      }).join('') + '</tbody></table>';
  }
  function vProduct() {
    const cp = curProduct(); if (!cp) return scrTop(t('Product not found', 'المنتج مش موجود'), 'catalog/dairy');
    const f = cp.f, p = cp.p;
    const pit = S.items.filter((i) => i.product_id === p.id).reduce((a, i) => a + +i.quantity, 0);
    return scrTop(famTitle(f), 'catalog/' + f.category) +
      '<div class="pd-head" data-st>' + imgTag(p, 'pd-img') + '<div><small class="p-brand">' + famBrand(f) + '</small><h2>' + esc(pf(p, 'name')) + '</h2>' +
      '<p class="sub">' + t('Prices compared per ', 'الأسعار متقارنة لكل ') + unitTxt(p.base_unit) + t(', because pack sizes differ between stores.', '، عشان أحجام العبوات بتختلف من متجر للتاني.') + '</p>' +
      (pit ? '<p class="p-pan">' + t('In your pantry: ', 'في مخزنك: ') + amountTxt(pit, p.base_unit) + '</p>' : '') + '</div></div>' +
      (f.members.length > 1 ? '<div class="vbox" data-st>' + chipRow(t('Type', 'النوع'), 'variant', p, f) + chipRow(t('Size', 'الحجم'), 'size', p, f) + '</div>' : '') +
      '<div class="row-head" data-st><h2>' + t('Prices in each store', 'الأسعار في كل متجر') + '</h2></div>' +
      '<div class="ptable-wrap" id="ptable" data-st>' + priceTable(p) + '</div>' +
      '<p class="sh-note">' + ic('lock') + t('Pick any store: the cart keeps a section per store, each with its own delivery.', 'اختار أي متجر: السلة بتعمل قسم لكل متجر، بتوصيلته.') + '</p>' + cartBar();
  }
  async function afterProduct() {
    const cp = curProduct(); if (!cp || S.cmp[cp.p.id]) return;
    const pid = cp.p.id;
    try { S.cmp[pid] = await API.compare(pid); } catch (e) { return; }
    const box = $('#ptable'), now = curProduct();
    if (box && now && now.p.id === pid && S.screen === 'product') {
      box.innerHTML = priceTable(now.p); K.hydrateIcons(box);
      if (OK) A.animate($$('tbody tr', box), { opacity: [0, 1], y: [8, 0], duration: 420, delay: A.stagger(60), ease: 'out(4)' });
    }
  }

  const stepper = (spid, q) => '<span class="stepper"><button type="button" data-act="dec" data-sp="' + spid + '" aria-label="' + t('Remove one', 'شيل واحد') + '">' + ic('minus') + '</button><span class="q num">' + q + '</span><button type="button" data-act="inc" data-sp="' + spid + '" aria-label="' + t('Add one', 'زوّد واحد') + '">' + ic('plus') + '</button></span>';
  const cartBar = () => '<button class="cartbar" type="button" data-act="cart" aria-label="' + t('View cart', 'عرض السلة') + ' · ' + cartCount() + ' · ' + money(cartTotal()) + '"' + (cartCount() ? '' : ' hidden') + '><span class="cb-n num" aria-hidden="true">' + cartCount() + '</span><span aria-hidden="true">' + t('View cart', 'عرض السلة') + ((S.cart.sections || []).length > 1 ? t(' · ' + S.cart.sections.length + ' stores', ' · ' + S.cart.sections.length + ' متاجر') : '') + '</span><span class="cb-t num" aria-hidden="true">' + money(cartTotal()) + '</span></button>';
  function afterShop() {
    const cats = $('.shop-cats', view);
    if (cats) K.segmented(cats, (v) => {
      if (S.screen === 'store') nav('store/' + S.r.slug + '/' + v, { instant: true, focus: false, keepScroll: true });
      else if (S.screen === 'catalog') { S.cq = ''; nav('catalog/' + v, { instant: true, focus: false, keepScroll: true }); }
    });
    if (OK) A.animate($$('.prod, .store-card, .cmp-card, .fam-row', view), { opacity: [0, 1], y: [16, 0], duration: 600, delay: A.stagger(35, { start: 150 }), ease: 'out(4)' });
  }
  function refreshCartUI() {
    updateBadge(true);
    if (S.screen === 'cart' || S.screen === 'checkout') { rerender(); return; }
    const bar = $('.cartbar', view);
    if (bar) { const tmp = document.createElement('div'); tmp.innerHTML = cartBar(); bar.replaceWith(tmp.firstChild); }
    $$('[data-ctl]', view).forEach((c) => {
      const spid = +c.dataset.ctl, q = cartQty(spid); if (c.querySelector('[disabled]')) return;
      c.innerHTML = q ? stepper(spid, q) : c.dataset.label ? addHere(spid, !!c.closest('.is-best')) : '<button class="add-btn is-solid" type="button" data-act="addOffer" data-sp="' + spid + '" aria-label="' + t('Add', 'أضف') + '">' + ic('plus') + '</button>';
      K.hydrateIcons(c);
    });
  }

  async function addOffer(spid, el, delta) {
    if (!S.home) return;
    const o = S.cat.offer(spid), p = o && prodOf(o.product_id);
    try { await API.cartAdd(S.home.id, spid, delta || 1); await loadCart(); } catch (e) { return; }
    if ((delta || 1) > 0 && S.screen !== 'cart') fly(el);
    refreshCartUI();
    if (!delta && p) toast(t(pf(p, 'name') + ' added from ' + pf(storeOf(o.store_id), 'name'), 'اتضاف ' + pf(p, 'name') + ' من ' + pf(storeOf(o.store_id), 'name')), { icon: 'cart', tone: 'violet', action: t('Cart', 'السلة'), onAction: () => nav('cart') });
  }
  function addBest(pid, el) {
    const b = bestOffer(pid);
    if (!b) { toast(t('Not available in any store right now', 'مش متاح في أي متجر دلوقتي'), { icon: 'x', tone: 'red' }); return; }
    addOffer(b.id, el);
  }

  /* ---------------- 5 · cart (split by store) -> checkout -> order sent ---------------- */
  const lineName = (i) => { const p = prodOf(i.product_id); return p ? pf(p, 'name') : (AR() ? i.name_ar : i.name_en); };
  function cartBody() {
    const C = S.cart, secs = C.sections || [];
    if (!secs.length) return '<div class="panel" data-st><div class="empty"><span class="thumb">' + ic('cart') + '</span>' + t('Your cart is empty. Everyone in your home sees the same cart.', 'السلة فاضية. كل أفراد البيت بيشوفوا نفس السلة.') + '<button class="btn btn-primary btn-sm" type="button" data-act="nav" data-h="shop">' + ic('cart') + t('Start shopping', 'ابدأ تسوّق') + '</button></div></div>';
    const sugg = (C.suggestions || []).map((g) => {
      const from = storeOf(g.from_store), to = storeOf(g.to_store), sec = secs.find((s) => s.store_id === g.from_store);
      const names = sec.items.map(lineName).join(AR() ? '، ' : ', ');
      const up = +g.price_diff, save = +g.delivery_saved, net = +g.net;
      return '<div class="suggest" role="note" data-st><span class="chip chip-soft">' + ic('spark') + t('Suggestion', 'اقتراح') + '</span>' +
        '<p>' + t('Get ' + names + ' from ' + pf(to, 'name') + ' instead of ' + pf(from, 'name') + ' and your whole order comes in one delivery.', 'لو جبت ' + names + ' من ' + pf(to, 'name') + ' بدل ' + pf(from, 'name') + '، طلبك كله هيوصل مع بعض في توصيلة واحدة.') + '</p>' +
        '<ul class="sg-nums"><li><span>' + t('Price', 'السعر') + '</span><b class="num">' + (up >= 0 ? '+' : '−') + money(Math.abs(up)) + '</b></li><li><span>' + t('Delivery saved', 'توفير التوصيل') + '</span><b class="num">−' + money(save) + '</b></li><li class="' + (net <= 0 ? 'good' : 'bad') + '"><span>' + (net <= 0 ? t('You save', 'هتوفر') : t('You pay more', 'هتدفع زيادة')) + '</span><b class="num">' + money(Math.abs(net)) + '</b></li></ul>' +
        '<div class="sg-acts"><button class="btn btn-primary btn-sm" type="button" data-act="moveSec" data-from="' + g.from_store + '" data-to="' + g.to_store + '">' + t('Move them', 'انقلهم') + '</button><button class="btn btn-secondary btn-sm" type="button" data-act="keepSec" data-sig="' + esc(g.signature) + '">' + t('No, keep them', 'لأ، خليهم') + '</button></div></div>';
    }).join('');
    return '<p class="cart-who" data-st>' + ic('users') + (S.household === 'shared' ? t('Shared with everyone in ', 'مشتركة مع كل اللي في ') + esc(homeTitle()) : t('Your cart', 'سلتك')) + '</p>' + sugg +
      secs.map((s) => '<section class="csec" data-st><div class="csec-h"><span class="logo sm">' + esc(s.slug.slice(-1).toUpperCase()) + '</span><div><b>' + esc(AR() ? s.name_ar : s.name_en) + '</b><small>' + s.delivery_min + '–' + s.delivery_max + t(' min', ' دقيقة') + '</small></div></div>' +
        s.items.map((i) => '<div class="line-item cl"><span class="thumb img"><img class="pimg" src="' + (i.image ? i.image + '?v=2' : 'assets/products/placeholder.svg') + '" alt="" loading="lazy"></span><span class="li-meta"><b>' + esc(lineName(i)) + '</b><small>' + esc(AR() ? i.pack_label_ar : i.pack_label_en) + ' · <span class="num">' + money(i.line_total) + '</span>' + (i.ok ? '' : ' · <span class="p-out">' + t('Only ' + i.stock + ' left', 'فاضل ' + i.stock + ' بس') + '</span>') + '</small></span>' + stepper(i.store_product_id, i.qty) + '</div>').join('') +
        '<div class="sum"><div><span>' + t('Items', 'الأصناف') + '</span><span class="num">' + money(s.subtotal) + '</span></div><div><span>' + t('Delivery', 'التوصيل') + '</span><span class="num">' + money(s.delivery_fee) + '</span></div><div class="tot"><span>' + t('Total', 'الإجمالي') + '</span><span class="num">' + money(s.total) + '</span></div></div>' +
        (secs.length > 1 ? '<button class="btn btn-secondary btn-block" type="button" data-act="nav" data-h="checkout/' + s.store_id + '">' + t('Order from this store · ', 'اطلب من المتجر ده · ') + money(s.total) + '</button>' : '') + '</section>').join('') +
      '<button class="btn btn-primary btn-block btn-lg" type="button" data-act="nav" data-h="checkout/' + secs.map((s) => s.store_id).join(',') + '" data-st>' + (secs.length > 1 ? t('Order all · ', 'اطلب الكل · ') : t('Checkout · ', 'إتمام الطلب · ')) + money(C.total) + '</button>' +
      '<p class="sh-note">' + ic('lock') + t('Each store gets its own order. You pay each store in cash on delivery.', 'كل متجر بيوصله طلب لوحده. بتدفع لكل متجر كاش عند الاستلام.') + '</p>';
  }
  function vCart() { return scrTop(t('Your cart', 'سلتك'), 'shop', cartCount() ? itemsTxt(cartCount()) + ' · ' + money(cartTotal()) : '') + '<div class="cart-scr">' + cartBody() + '</div>'; }
  function vCheckout() {
    const ids = S.r.ids || [], secs = (S.cart.sections || []).filter((s) => ids.includes(s.store_id));
    if (!secs.length) return scrTop(t('Checkout', 'إتمام الطلب'), 'cart') + '<div class="panel" data-st><div class="empty"><span class="thumb">' + ic('cart') + '</span>' + t('Nothing to check out. Your cart may have changed.', 'مفيش حاجة تتطلب. ممكن السلة اتغيرت.') + '<button class="btn btn-primary btn-sm" type="button" data-act="nav" data-h="cart">' + t('Back to cart', 'رجوع للسلة') + '</button></div></div>';
    const total = secs.reduce((a, s) => a + +s.total, 0);
    return scrTop(t('Checkout', 'إتمام الطلب'), 'cart') +
      '<form class="form panel co-form" data-form="checkout" novalidate data-st><div class="field"><label for="cAddr">' + t('Delivery address', 'عنوان التوصيل') + '</label><input class="input" id="cAddr" maxlength="200" required autocomplete="street-address" value="' + esc(localStorage.getItem('mouna.addr') || '') + '" placeholder="' + t('Street, building, floor, flat', 'الشارع، العمارة، الدور، الشقة') + '"></div>' +
      '<p class="field-err" id="cErr" role="alert" hidden>' + t('Please write your address.', 'اكتب العنوان من فضلك.') + '</p>' +
      '<div class="pay"><span class="pay-ic">' + ic('check') + '</span><div><b>' + t('Cash on delivery', 'الدفع عند الاستلام') + '</b><small>' + t('Online payment is coming soon.', 'الدفع الإلكتروني قريبًا.') + '</small></div></div>' +
      secs.map((s) => '<div class="co-sec"><b>' + esc(AR() ? s.name_ar : s.name_en) + '</b><span>' + itemsTxt(s.items.reduce((a, i) => a + i.qty, 0)) + ' · ' + money(s.subtotal) + ' + ' + money(s.delivery_fee) + t(' delivery', ' توصيل') + '</span><b class="num">' + money(s.total) + '</b></div>').join('') +
      '<div class="sum"><div class="tot"><span>' + t('You pay on delivery', 'هتدفع عند الاستلام') + '</span><span class="num">' + money(total) + '</span></div></div>' +
      '<button class="btn btn-primary btn-block btn-lg" type="submit" data-stores="' + ids.join(',') + '">' + (secs.length > 1 ? t('Place ' + secs.length + ' orders', 'اعمل ' + secs.length + ' طلبات') : t('Place order', 'اطلب')) + '</button></form>';
  }
  async function placeOrders(storeIds, btn) {
    const addr = $('#cAddr', view).value.trim();
    if (!addr) { $('#cErr', view).hidden = false; $('#cAddr', view).setAttribute('aria-invalid', 'true'); $('#cAddr', view).focus(); return; }
    try { localStorage.setItem('mouna.addr', addr); } catch (e) {}
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    let res;
    try { res = await API.placeOrders(storeIds, addr); } catch (e) { btn.disabled = false; await loadCart(); refreshCartUI(); return; }
    await Promise.all([loadCart(), loadOrders(), refreshCatalog()]);
    updateBadge();
    const ids = res.orders || [];
    S.justPlaced = ids.join(',');
    nav('order/' + ids.join(','), { replace: true });
  }

  /* ---------------- orders ---------------- */
  function timeline(o) {
    const i = FLOW.indexOf(o.status);
    return '<div class="tl tl5" aria-label="' + t('Order status: ', 'حالة الطلب: ') + pick(STATUS[o.status]) + '"><span class="tl-line"><i data-p="' + (i / 4) + '"></i></span>' +
      FLOW.map((s, k) => '<div class="tl-step ' + (k < i ? 'done' : k === i ? 'now' : '') + '"><span class="dot"></span>' + pick(STATUS[s]) + '</div>').join('') + '</div>';
  }
  function orderCard(o) {
    const s = storeOf(o.store_id);
    const imgs = o.order_items.slice(0, 6).map((l) => '<span>' + imgTag(prodOf(l.product_id)) + '</span>').join('') + (o.order_items.length > 6 ? '<em>+' + (o.order_items.length - 6) + '</em>' : '');
    return '<article class="panel order" data-st><button class="ord-head" type="button" data-act="order" data-id="' + o.id + '"><div><b>#' + o.id + ' · ' + esc(pf(s, 'name')) + '</b><small>' + etaTxt(o) + '</small></div><span class="chip">' + pick(STATUS[o.status]) + '</span></button>' + timeline(o) + '<div class="ord-items">' + imgs + '<span class="ord-tot num">' + money(o.total) + '</span></div>' +
      (o.status === 'placed' || o.status === 'preparing' ? '<div class="ord-acts"><button class="btn btn-secondary btn-sm" type="button" data-act="order" data-id="' + o.id + '">' + t('Details', 'التفاصيل') + '</button><button class="btn btn-secondary btn-sm danger" type="button" data-act="cancelOrder" data-id="' + o.id + '">' + t('Cancel', 'إلغاء') + '</button></div>' : '') + '</article>';
  }
  function vOrders() {
    const act = S.orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled'), done = S.orders.filter((o) => o.status === 'delivered' || o.status === 'cancelled');
    return '<div class="top" data-st><div><h1>' + t('Orders', 'الطلبات') + '</h1><p class="sub">' + t('Every store section is its own order. Updates arrive live.', 'كل قسم في السلة بيبقى طلب لوحده. التحديثات بتوصل لوحدها.') + '</p></div></div>' +
      (!S.orders.length ? '<div class="panel" data-st><div class="empty"><span class="thumb">' + ic('orders') + '</span><b>' + t('No orders yet', 'مفيش طلبات لسه') + '</b>' + t('Fill your cart from A, B or C and your orders will show up here.', 'املا سلتك من A أو B أو C وطلباتك هتظهر هنا.') + '<button class="btn btn-primary btn-sm" type="button" data-act="go" data-to="shop">' + ic('cart') + t('Start shopping', 'ابدأ تسوّق') + '</button></div></div>' :
        '<div class="row-head" data-st><h2>' + t('Active', 'الحالية') + '</h2></div>' + (act.length ? act.map(orderCard).join('') : '<div class="panel" data-st><p class="empty">' + t('No active orders.', 'مفيش طلبات حالية.') + '</p></div>') +
        (done.length ? '<div class="row-head" data-st><h2>' + t('Earlier', 'قبل كده') + '</h2></div><div class="panel" data-st>' + done.map((o) => '<button class="line-item past" type="button" data-act="order" data-id="' + o.id + '"><span class="thumb">' + ic('store') + '</span><span class="li-meta"><b>#' + o.id + ' · ' + esc(pf(storeOf(o.store_id), 'name')) + '</b><small>' + dayTxt(o.delivered_at || o.cancelled_at || o.placed_at) + ' · ' + money(o.total) + '</small></span><span class="chip ' + (o.status === 'delivered' ? 'chip-fresh' : 'chip-expired') + '">' + pick(STATUS[o.status]) + '</span></button>').join('') + '</div>' : ''));
  }
  function afterOrders() {
    $$('.tl-line i', view).forEach((b, i) => { const p = +b.dataset.p; if (OK) A.animate(b, { scaleX: [0, p], duration: 1200, delay: 300 + i * 100, ease: 'out(4)' }); else b.style.transform = 'scaleX(' + p + ')'; });
    if (OK) A.animate($$('.tl-step.now .dot', view), { scale: [1, 1.18, 1], duration: 1400, loop: true, ease: 'inOut(2)' });
  }
  /* #order/<id[,id]>: one screen for an order's details, and the confirmation right after checkout */
  function orderDetail(o) {
    const s = storeOf(o.store_id);
    return '<article class="panel order od" data-st><div class="ord-head"><div><b>#' + o.id + ' · ' + esc(pf(s, 'name')) + '</b><small>' + dayTxt(o.placed_at) + ' ' + timeTxt(o.placed_at) + (o.address ? ' · ' + esc(o.address) : '') + '</small></div><span class="chip' + (o.status === 'cancelled' ? ' chip-expired' : o.status === 'delivered' ? ' chip-fresh' : '') + '">' + pick(STATUS[o.status]) + '</span></div>' +
      (o.status !== 'cancelled' ? timeline(o) : '') +
      (o.status === 'delivered' ? '<p class="ok-note">' + ic('check') + t('These items were added to your pantry, with the expiry dates the store wrote.', 'الأصناف دي اتضافت لمخزنك، بتواريخ الصلاحية اللي المتجر كتبها.') + '</p>' : '') +
      o.order_items.map((l) => { const p = prodOf(l.product_id), sp = S.cat.offer(l.store_product_id); return '<div class="line-item" style="grid-template-columns:44px 1fr auto"><span class="thumb img">' + imgTag(p) + '</span><span class="li-meta"><b>' + esc(pf(p, 'name')) + '</b><small>' + (sp ? esc(pf(sp, 'pack_label')) + ' · ' : '') + l.qty + ' × ' + money(l.unit_price) + (l.expiry_date ? ' · ' + t('exp. ', 'ينتهي ') + l.expiry_date : '') + '</small></span><span class="num">' + money(l.qty * l.unit_price) + '</span></div>'; }).join('') +
      '<div class="sum"><div><span>' + t('Items', 'الأصناف') + '</span><span class="num">' + money(o.subtotal) + '</span></div><div><span>' + t('Delivery', 'التوصيل') + '</span><span class="num">' + money(o.delivery_fee) + '</span></div><div class="tot"><span>' + t('Total · cash on delivery', 'الإجمالي · كاش عند الاستلام') + '</span><span class="num">' + money(o.total) + '</span></div></div>' +
      (o.status === 'placed' || o.status === 'preparing' ? '<button class="btn btn-secondary btn-block danger" type="button" data-act="cancelOrder" data-id="' + o.id + '" style="margin-top:14px">' + t('Cancel this order', 'ألغِ الطلب ده') + '</button>' : '') + '</article>';
  }
  function vOrder() {
    const ids = S.r.ids || [], list = ids.map((id) => S.orders.find((o) => o.id === id)).filter(Boolean);
    if (!list.length) return scrTop(t('Order', 'الطلب'), 'orders') + '<div class="panel" data-st><p class="empty">' + t('We couldn’t find this order.', 'ملقيناش الطلب ده.') + '</p></div>';
    const fresh = S.justPlaced === ids.join(',');
    const head = fresh ? '<div class="placed" data-st><span class="pl-ic">' + ic('check') + '</span><div><h2>' + (list.length > 1 ? t(list.length + ' orders sent', 'اتبعت ' + list.length + ' طلبات') : t('Order sent', 'الطلب اتبعت')) + '</h2><p>' + t('Each store prepares its own part. Status updates arrive here live.', 'كل متجر بيجهز الجزء بتاعه. تحديثات الحالة بتوصل هنا لوحدها.') + '</p></div></div>' : '';
    return scrTop(list.length > 1 ? t('Your orders', 'طلباتك') : t('Order #', 'طلب #') + list[0].id, 'orders') + head + list.map(orderDetail).join('') +
      (fresh ? '<div class="two-btn" data-st><button class="btn btn-secondary" type="button" data-act="nav" data-h="orders">' + t('All orders', 'كل الطلبات') + '</button><button class="btn btn-primary" type="button" data-act="nav" data-h="shop">' + t('Keep shopping', 'كمّل تسوّق') + '</button></div>' : '');
  }
  async function cancelOrder(id) {
    if (!confirm(t('Cancel order #' + id + '?', 'تلغي الطلب #' + id + '؟'))) return;
    try { await API.cancelOrder(id); } catch (e) { return; }
    await Promise.all([loadOrders(), refreshCatalog()]);
    rerender();
    toast(t('Order #' + id + ' cancelled', 'الطلب #' + id + ' اتلغى'), { icon: 'x', tone: 'red' });
  }

  /* ---------------- more ---------------- */
  function vMore() {
    const n = S.members.length, me = S.members.find((m) => m.you) || {};
    const avs = S.members.slice(0, 4).map((m, i) => '<span class="av">' + (esc(nameOf(m).charAt(0)) || i + 1) + '</span>').join('');
    return '<div class="top" data-st><div><h1>' + t('More', 'المزيد') + '</h1></div></div>' +
      '<div class="panel hh" data-st style="margin-top:16px"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><b style="font:700 17px/1.2 var(--font-ui);color:var(--deep)">' + esc(homeTitle()) + '</b><p class="sub" style="font-size:13px;color:var(--ink-2)">' + pick(HOMES[S.household].n) + ' · ' + n + t(n === 1 ? ' member' : ' members', ' أفراد') + '</p></div><span class="avs" aria-hidden="true">' + avs + '</span></div>' +
      (S.household === 'shared' ? '<div class="invite"><div><small>' + t('Invite code', 'كود الدعوة') + '</small><b class="num" dir="ltr">' + esc(S.home.invite_code) + '</b></div><button class="btn btn-secondary btn-sm" type="button" data-act="copy">' + ic('copy') + t('Copy', 'انسخ') + '</button></div>' : '') + '</div>' +
      '<div class="menu-list" data-st><button type="button" data-act="members">' + ic('users') + t('Household members', 'أفراد البيت') + '<span class="val num">' + n + '</span></button><button type="button" data-act="lang">' + ic('globe') + t('Language', 'اللغة') + '<span class="val">' + t('English', 'العربية') + '</span></button><button type="button" data-act="alerts">' + ic('bell') + t('Alerts', 'التنبيهات') + '<span class="val num">' + alerts().length + '</span></button>' +
      (me.owner ? '<button type="button" data-act="restart">' + ic('undo') + t('Edit household setup', 'عدّل إعداد البيت') + '</button>' : '') + '</div>' +
      '<div class="menu-list" data-st><div class="acct">' + ic('user') + '<span><b>' + esc(S.user.name) + '</b><small dir="ltr">' + esc(S.user.email) + '</small></span></div>' +
      (isDemo() ? '<button type="button" data-act="resetDemo">' + ic('undo') + t('Reset demo data', 'رجّع بيانات التجربة') + '</button>' : '') +
      '<button type="button" data-act="logout" class="danger">' + ic('left') + t('Log out', 'تسجيل خروج') + '</button></div>' +
      '<div class="menu-list" data-st><a href="store-login.html">' + ic('store') + t('Dashboard (stores & admin)', 'لوحة التحكم (المتاجر والإدارة)') + ic('right', 'end') + '</a><a href="index.html">' + ic('home') + t('Mouna website', 'موقع مونة') + ic('right', 'end') + '</a><a href="privacy.html">' + ic('lock') + t('Privacy', 'الخصوصية') + ic('right', 'end') + '</a></div>';
  }

  /* ---------------- sheets ---------------- */
  let sheetClose = null;
  function openSheet(title, body, onMount) {
    if (sheetClose) { host.innerHTML = ''; sheetClose = null; }
    host.hidden = false;
    host.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="grab" aria-hidden="true"></div><div class="sh-head"><h2>' + esc(title) + '</h2><button class="icon-btn" type="button" data-act="closeSheet" aria-label="' + t('Close', 'إغلاق') + '">' + ic('x') + '</button></div><div class="sh-body">' + body + '</div></div>';
    K.hydrateIcons(host);
    const sheet = $('.sheet', host), bg = $('.sheet-bg', host);
    if (OK) { A.animate(bg, { opacity: [0, 1], duration: 300 }); A.animate(sheet, { y: ['100%', '0%'], duration: 650, ease: spring(.18, 560) }); }
    const prevFocus = document.activeElement;
    setTimeout(() => { const f = $('.sh-body input, .sh-body button:not([disabled])', host) || $('.icon-btn', sheet); f && f.focus(); }, 60);
    let startY = null, dy = 0;
    const grab = $('.grab', sheet);
    grab.addEventListener('pointerdown', (e) => { startY = e.clientY; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointermove', (e) => { if (startY == null) return; dy = Math.max(0, e.clientY - startY); sheet.style.transform = 'translateY(' + dy + 'px)'; });
    grab.addEventListener('pointerup', () => { if (startY == null) return; startY = null; if (dy > 90) close(); else if (OK) A.animate(sheet, { y: [dy, 0], duration: 400, ease: spring(.3, 400) }); else sheet.style.transform = ''; dy = 0; });
    function close() {
      sheetClose = null;
      const done = () => { host.hidden = true; host.innerHTML = ''; prevFocus && prevFocus.focus && prevFocus.focus({ preventScroll: true }); if (pendingRefresh) { pendingRefresh = false; rerender(); } };
      if (OK) { A.animate(bg, { opacity: 0, duration: 260 }); A.animate(sheet, { y: '100%', duration: 320, ease: 'in(2)', onComplete: done }); } else done();
    }
    sheetClose = close;
    if (onMount) onMount(sheet, close);
    return close;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetClose) sheetClose(); });
  function reCart() { const sh = $('.sheet', host); if (sh && sh._re) sh._re(); }

  function alertsSheet() {
    const rows = alerts();
    openSheet(t('Alerts', 'التنبيهات'), rows.length ? rows.map((r) => '<div class="alert-row"><span class="thumb img ' + r[1] + '">' + imgTag(r[0]) + '</span><span><b>' + esc(r[2]) + '</b><small>' + r[3] + '</small></span></div>').join('') : '<div class="empty"><span class="thumb">' + ic('bell') + '</span>' + t('No alerts. We’ll tell you when something runs low or is about to expire.', 'مفيش تنبيهات. هنقولك لما حاجة تقرب تخلص أو صلاحيتها تقرب.') + '</div>');
  }
  function membersSheet() {
    const me = S.members.find((m) => m.you) || {}, ro = !me.owner;
    const label = (m, i) => (m.you ? t('You', 'إنت') + (nameOf(m) ? ' · ' + esc(nameOf(m)) : '') : esc(nameOf(m)) || t('Person ', 'الشخص ') + (i + 1));
    const body = '<p class="sh-note">' + ic('lock') + (ro ? t('Only the person who set up this home can change these.', 'اللي عمل البيت بس يقدر يغيّر دول.') : HELPER()) + '</p>' +
      '<div class="mrows">' + S.members.map((m, i) => memberRow('m', i, m, { label: label(m, i), you: m.you && isAdult(m), ro: ro, st: false })).join('') + '</div>' +
      '<button class="btn btn-primary btn-block" type="button" data-act="closeSheet" style="margin-top:16px">' + t('Done', 'تم') + '</button>';
    openSheet(t('Household members', 'أفراد البيت'), body);
  }
  /* "used some": a quarter, half or the whole pack, or any amount */
  function useSheet(id) {
    const it = S.items.find((i) => i.id === id); if (!it) return;
    const pack = +it.initial_qty, u = it.base_unit;
    const opts = [[.25, t('A quarter', 'ربع')], [.5, t('Half', 'نص')], [1, t('A whole pack', 'عبوة كاملة')]].filter((o) => o[0] * pack <= +it.quantity + 1e-9 || o[0] === .25);
    const body = '<div class="cmp-head">' + imgTag(it.p, 'cmp-img') + '<div><b>' + esc(pf(it.p, 'name')) + '</b><p>' + t('', 'فاضل ') + amountTxt(it.quantity, u) + t(' left', '') + '</p></div></div>' +
      '<div class="use-opts">' + opts.map((o) => '<button class="btn btn-secondary" type="button" data-act="useAmt" data-id="' + id + '" data-amt="' + Math.min(o[0] * pack, it.quantity) + '">' + o[1] + '<small class="num">' + amountTxt(Math.min(o[0] * pack, it.quantity), u) + '</small></button>').join('') + '</div>' +
      '<form class="form" data-form="useAmt" data-id="' + id + '" novalidate><div class="field"><label for="uAmt">' + t('Or type the amount (', 'أو اكتب الكمية (') + unitTxt(u) + ')</label><input class="input num" id="uAmt" type="number" min="0.001" step="0.01" max="' + it.quantity + '"></div><button class="btn btn-primary btn-block" type="submit">' + t('Log it', 'سجّل') + '</button></form>';
    openSheet(t('How much did you use?', 'استخدمت قد إيه؟'), body);
  }
  async function logUse(id, amount) {
    if (!(amount > 0)) return;
    try { await API.usePantry(id, amount); } catch (e) { return; }
    if (sheetClose) sheetClose();
    await loadPantry(); rerender();
    toast(t('Logged. Run-out days updated.', 'اتسجّل. أيام النفاد اتحدّثت.'), { icon: 'check' });
  }
  async function finishItem(id, thrown) {
    const it = S.items.find((i) => i.id === id); if (!it) return;
    const card = $('.item[data-id="' + id + '"]', view);
    try { await API.finishPantry(id, thrown); } catch (e) { return; }
    const after = async () => { await loadPantry(); rerender(); };
    if (OK && card) A.animate(card, { opacity: 0, scale: .94, duration: 300, ease: 'in(2)', onComplete: after }); else after();
    toast(thrown ? t(pf(it.p, 'name') + ' thrown away', 'اترمى ' + pf(it.p, 'name')) : t(pf(it.p, 'name') + ' finished. Mouna learns from it.', pf(it.p, 'name') + ' خلص. مونة هتتعلم منه.'), { icon: thrown ? 'trash' : 'check', tone: thrown ? 'red' : '' });
  }
  function addItemSheet() {
    const opts = S.cat.products.map((p) => '<option value="' + p.id + '">' + esc(pf(p, 'name')) + ' · ' + esc(AR() ? p.brand_ar : p.brand_en) + '</option>').join('');
    const demo = S.cat.products.filter((p) => p.barcode)[Math.floor(Math.random() * Math.max(1, S.cat.products.filter((p) => p.barcode).length))] || S.cat.products[0];
    const body = '<div class="scanbox" aria-hidden="true"><div class="frame"></div><span class="laser"></span></div>' +
      '<button class="btn btn-primary btn-block" type="button" data-act="scan" style="margin-top:12px">' + ic('scan') + t('Scan a barcode (demo)', 'امسح باركود (تجريبي)') + '</button>' +
      '<div class="scan-res">' + imgTag(demo, 'thumb-img') + '<span style="flex:1"><b>' + esc(pf(demo, 'name')) + '</b><small class="num" dir="ltr">' + esc(demo.barcode || '') + '</small></span><button class="btn btn-primary btn-sm" type="button" data-act="addScanned" data-p="' + demo.id + '">' + t('Add', 'أضف') + '</button></div>' +
      '<p class="or">' + t('or add it by hand', 'أو ضيفه بإيدك') + '</p>' +
      '<form class="form" data-form="manual" novalidate><div class="field"><label for="fProd">' + t('Product', 'المنتج') + '</label><select class="input" id="fProd">' + opts + '</select></div>' +
      '<div class="two"><div class="field"><label for="fQty" id="fQtyL">' + t('Amount', 'الكمية') + '</label><input class="input num" id="fQty" type="number" min="0.01" step="0.01" value="1" required></div><div class="field"><label for="fExp">' + t('Expiry date', 'تاريخ الصلاحية') + '</label><input class="input" id="fExp" type="date" min="' + isoIn(-30) + '"></div></div>' +
      '<p class="field-err" id="fErr" role="alert" hidden>' + t('Enter an amount more than zero.', 'اكتب كمية أكبر من صفر.') + '</p>' +
      '<button class="btn btn-secondary btn-block" type="submit">' + t('Add to pantry', 'أضف للمخزن') + '</button></form>';
    openSheet(t('Add an item', 'إضافة صنف'), body, (sheet) => {
      if (OK) A.animate($('.laser', sheet), { y: [-34, 34], duration: 1300, loop: true, alternate: true, ease: 'inOut(2)' });
      const sel = $('#fProd', sheet), lab = $('#fQtyL', sheet), exp = $('#fExp', sheet);
      const sync = () => { const p = prodOf(+sel.value); lab.textContent = t('Amount (', 'الكمية (') + unitTxt(p.base_unit) + ')'; exp.value = isoIn(p.shelf_life_days); const b = bestOffer(p.id); if (b) $('#fQty', sheet).value = +b.pack_size; };
      sel.addEventListener('change', sync); sync();
    });
  }
  async function addPantry(pid, qty, exp, source) {
    try { await API.addPantry(pid, qty, exp, source); } catch (e) { return; }
    if (sheetClose) sheetClose();
    S.pcat = 'all'; S.q = '';
    await loadPantry(); rerender();
    const p = prodOf(pid);
    toast(t(pf(p, 'name') + ' added to your pantry', 'اتضاف ' + pf(p, 'name') + ' للمخزن'), { action: S.screen === 'pantry' ? null : t('View', 'اعرض'), onAction: () => go('pantry') });
  }

  /* ---------------- fly-to-cart ---------------- */
  function fly(fromEl) {
    if (!OK || !fromEl || !fromEl.isConnected) return;
    const target = $$('.nav-counter').map((b) => b.parentElement).find((x) => x.offsetParent);
    const bar = $('.cartbar', view);
    const sr = screenEl.getBoundingClientRect(), fr = fromEl.getBoundingClientRect(), tr = (bar && !bar.hidden ? bar : target).getBoundingClientRect();
    const dot = document.createElement('span');
    dot.innerHTML = ic('cart');
    Object.assign(dot.style, { position: 'absolute', zIndex: 40, left: fr.left - sr.left + fr.width / 2 - 16 + 'px', top: fr.top - sr.top + fr.height / 2 - 16 + 'px', width: '32px', height: '32px', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'var(--violet)', color: '#fff', pointerEvents: 'none' });
    dot.firstChild.style.width = '16px'; dot.firstChild.style.height = '16px';
    screenEl.appendChild(dot);
    const dx = tr.left + tr.width / 2 - fr.left - fr.width / 2, dy = tr.top + tr.height / 2 - fr.top - fr.height / 2;
    A.animate(dot, { x: [0, dx], y: [{ to: dy * .2 - 60, ease: 'out(2)', duration: 300 }, { to: dy, ease: 'in(2)', duration: 420 }], scale: [1, .5], duration: 720, onComplete: () => dot.remove() });
  }

  /* ---------------- events ---------------- */
  function setLang(l) {
    lang = l; K.setLangAttr(l); applyUI();
    $$('.lang-seg [data-value]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === l)));
    fillShell();
    if (sheetClose) sheetClose();
    go(S.screen, { focus: false });
    updateBadge();
  }
  screenEl.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const act = b.dataset.act;
    switch (act) {
      case 'go': nav(b.dataset.to); break;
      case 'nav': nav(b.dataset.h, b.dataset.replace ? { replace: true, instant: true, focus: false, keepScroll: true } : null); break;
      case 'back': goBack(b.dataset.parent); break;
      case 'pick': pickType(b); break;
      case 'onbNext': if (onbValid()) finishMembers(); break;
      case 'onbExit': if (S.onbFrom) go(S.onbFrom, { dir: -1 }); else logOut(); break;
      case 'onbBack': if (S.onbStep === 'join' && S.join.found) S.join.found = null; else S.onbStep = 'type'; go('onboarding', { dir: -1 }); break;
      case 'toJoin': S.onbStep = 'join'; S.join.err = false; go('onboarding'); break;
      case 'cnt': setCount(S.count + +b.dataset.d); break;
      case 'mset': setField(b); break;
      case 'jpick': jpick(b); break;
      case 'joinGo': joinGo(); break;
      case 'authMode': S.auth.mode = S.auth.mode === 'signup' ? 'login' : 'signup'; S.auth.err = ''; go('auth'); break;
      case 'demo': demoLogin(); break;
      case 'logout': logOut(); break;
      case 'resetDemo':
        b.disabled = true;
        try { await API.resetMyDemo(); await loadAll(); } catch (er) { b.disabled = false; break; }
        go('home'); toast(t('Demo data is back to the start', 'بيانات التجربة رجعت زي الأول'), { icon: 'undo', tone: 'violet' }); break;
      case 'members': membersSheet(); break;
      case 'alerts':
        if (OK) A.animate($('.bell svg', view) || b, { rotate: [0, 16, -14, 10, -6, 3, 0], duration: 800, ease: 'out(2)' });
        setTimeout(alertsSheet, OK ? 250 : 0); break;
      case 'addBest': addBest(+b.dataset.p, b); break;
      case 'addOffer': addOffer(+b.dataset.sp, b); break;
      case 'inc': addOffer(+b.dataset.sp, b, 1); break;
      case 'dec': addOffer(+b.dataset.sp, b, -1); break;
      case 'compare': { const p = prodOf(+b.dataset.p); if (p) nav(prodLink(p)); break; }
      case 'use': useSheet(b.dataset.id); break;
      case 'useAmt': logUse(b.dataset.id, +b.dataset.amt); break;
      case 'finish': finishItem(b.dataset.id, false); break;
      case 'toss': finishItem(b.dataset.id, true); break;
      case 'grid': {
        const g = b.dataset.v === '1'; if (g === S.grid) break; S.grid = g;
        $$('.viewtog button', view).forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.v === '1') === g)));
        const box = $('#items'); flip(box, () => box.classList.toggle('is-grid', g)); break;
      }
      case 'addItem': addItemSheet(); break;
      case 'scan': {
        const res = $('.scan-res', host);
        b.disabled = true; b.textContent = t('Scanning…', 'بيمسح…');
        setTimeout(() => { res.classList.add('on'); if (OK) A.animate(res, { opacity: [0, 1], y: [10, 0], duration: 500, ease: 'out(4)' }); b.disabled = false; b.innerHTML = ic('scan') + t('Scan another', 'امسح تاني'); }, 1100);
        break;
      }
      case 'addScanned': { const p = prodOf(+b.dataset.p), o = bestOffer(p.id); addPantry(p.id, o ? +o.pack_size : 1, isoIn(p.shelf_life_days), 'scan'); break; }
      case 'cart': nav('cart'); break;
      case 'moveSec':
        b.disabled = true;
        try { await API.moveSection(+b.dataset.from, +b.dataset.to); await loadCart(); } catch (er) { b.disabled = false; break; }
        refreshCartUI(); toast(t('Moved. Your order now comes in one delivery.', 'اتنقلوا. طلبك هييجي في توصيلة واحدة.'), { icon: 'check' }); break;
      case 'keepSec':
        try { await API.dismissHint(S.home.id, b.dataset.sig); await loadCart(); } catch (er) { break; }
        refreshCartUI(); break;
      case 'order': nav('order/' + b.dataset.id); break;
      case 'cancelOrder': cancelOrder(+b.dataset.id); break;
      case 'closeSheet': if (sheetClose) sheetClose(); break;
      case 'copy':
        try { navigator.clipboard && navigator.clipboard.writeText(S.home.invite_code); } catch (err) {}
        toast(t('Invite code copied', 'اتنسخ كود الدعوة'), { icon: 'copy', tone: 'violet' }); break;
      case 'lang': setLang(AR() ? 'en' : 'ar'); break;
      case 'restart': startOnb('more'); break;
    }
  });
  let sqTm;
  screenEl.addEventListener('input', (e) => {
    if (e.target.matches('[data-act="search"]')) { S.q = e.target.value; relist(); }
    else if (e.target.matches('[data-act="catSearch"]')) {
      S.cq = e.target.value; clearTimeout(sqTm);
      sqTm = setTimeout(() => {
        const box = $('#prods'); if (box) { box.innerHTML = catalogRows(); K.hydrateIcons(box); }
        $$('.shop-cats .fchip', view).forEach((c) => c.setAttribute('aria-pressed', String(!S.cq && c.dataset.value === S.r.cat)));
      }, 120);
    }
    else if (e.target.id === 'jCode') S.join.code = e.target.value;
    else if (e.target.matches('input[data-g]')) { const r = rowRef(e.target.dataset.g); if (r.m) { r.m.name = e.target.value; if (r.src === 'm') saveMember(r.m); } }
    else if (e.target.id === 'cAddr' && e.target.value.trim()) { const er = $('#cErr', view); if (er) er.hidden = true; e.target.removeAttribute('aria-invalid'); }
  });
  screenEl.addEventListener('submit', (e) => {
    const f = e.target.dataset.form; if (!f) return;
    e.preventDefault();
    if (f === 'join') joinFind();
    else if (f === 'auth') authSubmit();
    else if (f === 'checkout') placeOrders(e.submitter ? e.submitter.dataset.stores.split(',').map(Number) : $('[type="submit"]', e.target).dataset.stores.split(',').map(Number), $('[type="submit"]', e.target));
    else if (f === 'useAmt') logUse(e.target.dataset.id, +$('#uAmt', e.target).value);
    else if (f === 'manual') {
      const q = +$('#fQty', e.target).value;
      if (!(q > 0)) { $('#fErr', e.target).hidden = false; $('#fQty', e.target).focus(); return; }
      addPantry(+$('#fProd', e.target).value, q, $('#fExp', e.target).value || null, 'manual');
    }
  });
  screenEl.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('[role="radio"]'); if (!b) return;
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 'first', End: 'last' };
    if (!(e.key in keys)) return;
    const all = $$('[role="radio"]:not([disabled])', b.closest('[role="radiogroup"]')); if (!all.length) return;
    let k = keys[e.key], i = all.indexOf(b);
    if (AR() && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) k = -k;
    i = k === 'first' ? 0 : k === 'last' ? all.length - 1 : (i + k + all.length) % all.length;
    e.preventDefault();
    const nb = all[i]; nb.focus();
    if (nb.dataset.act === 'pick') { S.onbChoice = nb.dataset.k; checkIn(nb); } else nb.click();
  });
  /* sidebar, mobile tabs, household switch, bell: anything outside the screen content with data-go */
  screenEl.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b || view.contains(b) || host.contains(b)) return; if (S.home && b.dataset.go !== S.screen) nav(b.dataset.go); });
  addEventListener('popstate', (e) => {
    if (!S.home || FULL(S.screen)) return;
    depth = (e.state && e.state.d) || 0;
    if (sheetClose) sheetClose();
    const r = parseHash(location.hash) || { screen: 'home' }, same = r.screen === S.screen;
    S.r = r;
    go(r.screen, { fromPop: true, dir: -1, instant: same, focus: !same, keepScroll: same });
  });

  function startOnb(from) {
    S.onbStep = 'type'; S.onbFrom = from; S.join = freshJoin();
    if (from && S.home) {
      S.onbChoice = S.household;
      const ordered = S.members.filter((m) => m.you).concat(S.members.filter((m) => !m.you));
      S.draft = ordered.map((m) => ({ sex: m.sex, age: m.age, name: nameOf(m) }));
      S.draftIds = ordered.map((m) => m.id);
      if (S.draft[0] && !isAdult(S.draft[0])) S.draft[0].age = '';
      S.count = S.household === 'individual' ? 3 : Math.max(MIN_P, Math.min(MAX_P, S.members.length));
    } else {
      S.onbChoice = null; S.draftIds = null;
      S.draft = [{ sex: '', age: '', name: S.user ? S.user.name : '' }]; S.count = 3;
    }
    go('onboarding');
  }
  function runSetup(steps) {
    const el = document.createElement('div'); el.className = 'setup'; el.setAttribute('role', 'status');
    el.innerHTML = '<div class="setup-in"><div class="setup-orb"><i></i><i></i><span>' + ic('spark') + '</span></div><h2>' + t('Setting up your pantry', 'بنجهز مخزنك') + '</h2><ul class="steps-list">' + steps.map((s) => '<li><span class="st-ic">' + ic('check') + '</span>' + esc(s) + '</li>').join('') + '</ul></div>';
    screenEl.appendChild(el);
    const lis = $$('li', el);
    if (OK) {
      A.animate(el, { opacity: [0, 1], duration: 350 });
      A.animate($$('.setup-orb i', el), { scale: [1, 2], opacity: [.7, 0], duration: 1600, delay: A.stagger(800), loop: true, ease: 'out(2)' });
      A.animate(lis, { opacity: [0, 1], y: [10, 0], duration: 450, delay: A.stagger(70, { start: 150 }), ease: 'out(3)' });
    }
    let i = 0;
    (function step() {
      if (i > 0) { lis[i - 1].classList.remove('is-run'); lis[i - 1].classList.add('is-done'); }
      if (i < lis.length) { lis[i].classList.add('is-run'); i++; setTimeout(step, OK ? 560 : 100); }
      else setTimeout(() => { el.remove(); S.onbStep = 'type'; S.onbFrom = null; S.join = freshJoin(); updateBadge(); go('home'); }, OK ? 900 : 80);
    })();
  }

  /* ---------------- live updates (Supabase Realtime) ---------------- */
  let pendingRefresh = false, liveTm = null;
  function watchLive() {
    unwatch.forEach((f) => f()); unwatch = [];
    if (!S.home) return;
    const f = 'household_id=eq.' + S.home.id;
    const kick = (what) => {
      clearTimeout(liveTm);
      liveTm = setTimeout(async () => {
        try {
          if (what.orders) { const before = new Map(S.orders.map((o) => [o.id, o.status])); await Promise.all([loadOrders(), loadPantry()]); S.orders.forEach((o) => { const was = before.get(o.id); if (was && was !== o.status) toast(t('Order #' + o.id + ': ', 'الطلب #' + o.id + ': ') + pick(STATUS[o.status]), { icon: o.status === 'delivered' ? 'check' : 'truck' }); }); }
          if (what.cart) await loadCart();
          if (what.pantry) await loadPantry();
        } catch (e) { return; }
        if (sheetClose) pendingRefresh = true;
        else rerender();
      }, 250);
    };
    unwatch.push(API.watch('hh-orders', 'orders', f, () => kick({ orders: 1 })));
    unwatch.push(API.watch('hh-cart', 'cart_items', f, () => kick({ cart: 1 })));
    unwatch.push(API.watch('hh-pantry', 'pantry_items', f, () => kick({ pantry: 1 })));
  }

  /* ---------------- boot ---------------- */
  K.hydrateIcons();
  applyUI();
  fillShell();
  /* links from the website (?view=stores, compare, cart, order, auth…) open the matching screen */
  const VIEW_TO_HASH = { home: 'home', overview: 'home', pantry: 'pantry', stores: 'shop', compare: 'catalog/dairy', cart: 'cart', suggestion: 'cart', checkout: 'cart', order: 'orders', orders: 'orders', household: 'more', smart: 'more', auth: 'signup' };
  const qs = new URLSearchParams(location.search), qv = qs.get('view');
  if (qv && VIEW_TO_HASH[qv]) { try { history.replaceState(null, '', location.pathname + '#' + (qv === 'auth' && qs.get('mode') === 'login' ? 'login' : VIEW_TO_HASH[qv])); } catch (e) {} }
  const startHash = (location.hash || '').slice(1);
  (async function boot() {
    try { await loadAll(); }
    catch (e) { S.user = null; S.auth.err = 'network'; }
    if (S.user && S.user.role !== 'customer') { await API.logOut(); S.user = null; S.auth.err = 'store'; }
    updateBadge();
    if (!S.user) {
      S.auth.mode = startHash === 'login' ? 'login' : 'signup';
      if (startHash === 'demo') demoLogin(); else go('auth', { instant: true, focus: false });
    } else if (!S.home) startOnb(null);
    else { watchLive(); S.r = parseHash(startHash) || { screen: 'home' }; go(S.r.screen, { instant: true, focus: false }); }
    if (OK) A.animate($$('[data-st]', view), { opacity: [0, 1], y: [14, 0], duration: 600, delay: A.stagger(50, { start: 150 }), ease: 'out(4)' });
    K.logoIntro();
  })();
})();
