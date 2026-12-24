"""Re-runs the customer-side checks of docs/test-checklist.md on https://mouna-ai.vercel.app and takes
the report's screenshots, using only the public demo account ("Open the demo").
It resets the demo home first and last, places test orders and cancels them, and confirms stock is unchanged."""
import json, pathlib, re, sys, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'report/figures/screens'; OUT.mkdir(parents=True, exist_ok=True)
B = 'https://mouna-ai.vercel.app/'
res = []
def check(no, name, ok, note=''):
    res.append(dict(no=no, name=name, ok=bool(ok), note=str(note))); print('PASS' if ok else 'FAIL', no, name, '|', note)
STOCK = "async()=>Object.fromEntries((await API.call(API.sb.from('store_products').select('id,stock_qty'))).map(x=>[x.id,x.stock_qty]))"
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1366, 'height': 820}, device_scale_factor=1.5)
    ctx.add_init_script("try{localStorage.setItem('khz-lang','en')}catch(e){}")
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    J = pg.evaluate
    def settle(q, extra=900):
        try: q.wait_for_load_state('networkidle', timeout=6000)
        except Exception: pass
        q.wait_for_function("()=>[...document.images].every(i=>i.complete)", timeout=6000)
        q.wait_for_timeout(extra)  # entrance animations
    def go(h): pg.goto(B + 'app.html#' + h); settle(pg)
    def shot(n): pg.screenshot(path=str(OUT / (n + '.png')))
    pg.goto(B); settle(pg); shot('landing')
    pg.goto(B + 'models.html'); settle(pg); shot('models')
    pg.goto(B + 'app.html#demo'); pg.wait_for_url('**/app.html#home', timeout=20000); settle(pg)
    J('()=>API.resetMyDemo()'); pg.reload(); settle(pg)
    before = J(STOCK)
    try:
        h = J('async()=>{const h=await API.household();window.HID=h.home.id;return {m:h.members.length,p:(await API.pantry(HID)).length,o:(await API.orders(HID)).length}}')
        m = h['m']
        go('home'); shot('app-home')
        check(1, 'Demo login opens the demo home', m == 4 and h['p'] > 0 and h['o'] > 0, f"{m} members, {h['p']} pantry items, {h['o']} orders")
        go('pantry'); shot('app-pantry')
        go('shop'); shot('app-stores')
        go('catalog/dairy'); shot('app-catalogue')
        cat = J('async()=>{const c=await API.loadCatalog();return [c.families.length,c.products.length]}')
        imgs = J("()=>{const i=[...document.querySelectorAll('#screen img')];return [i.length,i.filter(x=>x.complete&&!x.naturalWidth).length]}")
        check(2, 'Catalogue lists families with photos, cheapest offer and store', cat == [30, 53] and imgs[1] == 0, f'{cat[0]} families, {cat[1]} products, {imgs[1]} broken images in the dairy aisle')
        pid = J("async()=>(await API.loadCatalog()).products.find(p=>p.key==='juhayna-milk').id")
        c = J('id=>API.compare(id)', pid); up = [float(x['unit_price']) for x in c]
        check(3, 'Compare ranks stores by price per base unit', up == sorted(up) and c[0]['is_cheapest'], 'Juhayna milk 1 L: ' + ', '.join(f'{x:g}' for x in up) + ' EGP/L')
        go('product/juhayna-milk/juhayna-milk'); shot('app-product'); print('product url', pg.url)
        go('cart'); shot('app-cart')
        cs = J('()=>API.cartSummary()')
        sug = cs['suggestions']
        check(4, 'Cart is split per store with a delivery fee each, and a bundling suggestion', len(cs['sections']) == 2 and len(sug) >= 1, f"{len(cs['sections'])} sections; suggestion {json.dumps({k: v for k, v in sug[0].items() if not isinstance(v, (list, dict))}, ensure_ascii=False) if sug else 'none'}")
        go('orders'); shot('app-orders')
        go('cart'); pg.locator('[data-act=moveSec]').first.click(); pg.wait_for_timeout(1800)
        cs2 = J('()=>API.cartSummary()')
        check(5, '"Move them" merges the cart into one store', len(cs2['sections']) == 1, f"total {cs['total']} -> {cs2['total']} EGP")
        ids = [o['id'] for o in J('async()=>API.orders(window.HID||(await API.household()).home.id)')]
        sid = cs2['sections'][0]['store_id']
        go(f'checkout/{sid}'); pg.fill('#cAddr', 'Report test order, please ignore'); shot('app-checkout')
        pg.locator('form[data-form=checkout] button[type=submit]').click(); pg.wait_for_url('**/app.html#order/*', timeout=15000)
        new = [o['id'] for o in J('async()=>API.orders(window.HID||(await API.household()).home.id)') if o['id'] not in ids]
        mid = J(STOCK); ch = {k: (before[k], mid[k]) for k in before if before[k] != mid[k]}
        check(6, 'Checkout creates one order per store and lowers stock', len(new) == 1 and ch, f'{len(new)} order; stock changes {list(ch.values())}')
        for o in new: J('id=>API.cancelOrder(id)', o)
        pg.wait_for_timeout(1500); aft = J(STOCK)
        check('6b', 'Cancelling the order restores stock', aft == before, f'{sum(aft[k]!=before[k] for k in before)} offers differ')
        pred = J('()=>API.predictions()'); L = pred if isinstance(pred, list) else list(pred.values())
        bs = {}
        for x in L: bs.setdefault(x['basis'], []).append(x['n_packs'])
        check(11, 'Basis is "learning" with finished packs and "similar homes" without', all(n > 0 for n in bs.get('learning', [])) and all(n == 0 for n in bs.get('similar_homes', [])) and len(bs) >= 2, {k: len(v) for k, v in bs.items()})
        go('pantry'); btn = pg.locator('[data-act=use]').first; iid = btn.get_attribute('data-id')
        q0 = {i['id']: i for i in J('async()=>API.pantry(window.HID||(await API.household()).home.id)')}[iid]
        btn.click(); pg.wait_for_timeout(1500); shot('app-used-some'); pg.locator('[data-act=useAmt]').first.click(); pg.wait_for_timeout(1800)
        q1 = {i['id']: i for i in J('async()=>API.pantry(window.HID||(await API.household()).home.id)')}.get(iid)
        d = lambda PP: next((x['days_left'] for x in (PP if isinstance(PP, list) else PP.values()) if x['product_id'] == q0['product_id']), None)
        check(10, '"Used some" lowers the amount and the run-out days', q1 and float(q1['quantity']) < float(q0['quantity']) and float(d(J('()=>API.predictions()'))) < float(d(pred)), f"{q0['quantity']} -> {q1 and q1['quantity']} {q0['base_unit']}; days {d(pred)} -> {d(J('()=>API.predictions()'))}")
        try:
            J("()=>API.call(API.sb.from('store_products').update({price_egp:1}).eq('id',1).select(),true)"); r = J("()=>API.call(API.sb.from('store_products').select('price_egp').eq('id',1))")[0]['price_egp']
            check('x1', 'A customer cannot change a price', float(r) != 1, f'price still {r}')
        except Exception as e: check('x1', 'A customer cannot change a price', True, 'refused')
        J('()=>API.resetMyDemo()'); pg.goto(B + 'app.html#home'); pg.reload(); settle(pg)
        mc = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, storage_state=ctx.storage_state())
        mp = mc.new_page()
        for h in ('home', 'pantry'):
            mp.goto(B + 'app.html#' + h); settle(mp); mp.screenshot(path=str(OUT / f'phone-{h}.png'))
        mp.evaluate("()=>localStorage.setItem('khz-lang','ar')"); mp.goto(B + 'app.html#pantry'); mp.reload(); settle(mp); mp.screenshot(path=str(OUT / 'phone-pantry-ar.png'))
        check('x2', 'Arabic, right to left, no sideways scroll at 390 px', mp.evaluate('()=>document.documentElement.dir==="rtl"&&document.documentElement.scrollWidth<=innerWidth'))
    finally:
        J('()=>API.resetMyDemo()'); end = J(STOCK)
        check('end', 'Demo home reset, stock the same as before the run', end == before, f'{sum(end[k]!=before[k] for k in before)} offers differ')
    check('x3', 'No page errors during the run', not errs, errs[:2])
    b.close()
cfg = (ROOT / 'js/config.js').read_text(encoding='utf-8'); g = lambda k: re.search(k + r": '([^']+)'", cfg).group(1)
def anon(path, body=None):
    r = urllib.request.Request(g('supabaseUrl') + path, headers={'apikey': g('supabaseKey'), 'Content-Type': 'application/json'}, data=json.dumps(body).encode() if body is not None else None)
    try: return 200, json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return e.code, None
a, c = anon('/rest/v1/rpc/cart_summary', {}), anon('/rest/v1/households?select=id')
check(13, 'Anonymous RPC calls refused; anonymous household reads return nothing', a[0] in (401, 403) and not c[1], f'RPC {a[0]}; households {c[0]} with {len(c[1] or [])} rows')
s = anon('/auth/v1/settings')[1]
check(16, 'Sign-up without a confirmation email', s['mailer_autoconfirm'], f"mailer_autoconfirm = {s['mailer_autoconfirm']}")
json.dump(res, open(ROOT / 'report/build/live-checks.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
