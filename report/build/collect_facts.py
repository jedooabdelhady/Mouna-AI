"""Reads the live catalogue through the site's public API (publishable key + the public demo account)
and compares it with supabase/seed/*.csv. Aggregates only: no emails, names or household rows are read."""
import csv, json, pathlib, re, statistics as st, urllib.request, collections, datetime, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
cfg = (ROOT / 'js/config.js').read_text(encoding='utf-8')
g = lambda k: re.search(k + r": '([^']+)'", cfg).group(1)
URL, KEY = g('supabaseUrl'), g('supabaseKey')

def call(path, token=None, body=None):
    h = {'apikey': KEY, 'Content-Type': 'application/json'}
    if token: h['Authorization'] = 'Bearer ' + token
    r = urllib.request.Request(URL + path, headers=h, data=json.dumps(body).encode() if body is not None else None)
    return json.load(urllib.request.urlopen(r, timeout=60))

tok = call('/auth/v1/token?grant_type=password', body={'email': g('demoEmail'), 'password': g('demoPassword')})['access_token']
T = lambda t, sel='*': call(f'/rest/v1/{t}?select={sel}&limit=1000', tok)
stores = T('stores', 'id,slug,name_en,area_en,delivery_fee,delivery_min,delivery_max')
fam = T('product_families', 'key'); prod = T('products', 'id,key,category,base_unit,family_key')
off = T('store_products', 'store_id,product_id,pack_size,price_egp,stock_qty,is_available,price_source,price_date')
norms = T('consumption_norms', 'product_id,daily_amount,version')
P = {p['id']: p for p in prod}; S = {s['id']: s for s in stores}
out = ['# Data summary (live database)', '', f'Read on {datetime.date.today()} through the public API with the demo account. Prices are **simulated estimates**.', '',
       '| Item | Count |', '|---|---|', f'| Stores | {len(stores)} |', f'| Product families | {len(fam)} |', f'| Products | {len(prod)} |',
       f'| Store offers | {len(off)} |', f"| Consumption norms ({', '.join(sorted({n['version'] for n in norms}))}) | {len(norms)} |", '', '## Products per category', '', '| Category | Products | Families |', '|---|---|---|']
for c, n in collections.Counter(p['category'] for p in prod).most_common():
    out.append(f"| {c} | {n} | {len({p['family_key'] for p in prod if p['category'] == c})} |")
out += ['', '## Stores', '', '| Store | Area | Delivery fee (EGP) | Minutes | Offers | Not sold | Out of stock | Switched off |', '|---|---|---|---|---|---|---|---|']
for s in sorted(stores, key=lambda s: s['slug']):
    o = [x for x in off if x['store_id'] == s['id']]
    out.append(f"| {s['name_en']} | {s['area_en']} | {s['delivery_fee']} | {s['delivery_min']}–{s['delivery_max']} | {len(o)} | {len(prod)-len({x['product_id'] for x in o})} | {sum(x['stock_qty']==0 for x in o)} | {sum(not x['is_available'] for x in o)} |")
out += ['', '## Price per base unit (EGP)', '', '| Category | Unit | Offers | Min | Median | Max |', '|---|---|---|---|---|---|']
G = collections.defaultdict(list)
for x in off: p = P[x['product_id']]; G[p['category'], p['base_unit']].append(float(x['price_egp']) / float(x['pack_size']))
for (c, u), v in sorted(G.items()): out.append(f'| {c} | {u} | {len(v)} | {min(v):.2f} | {st.median(v):.2f} | {max(v):.2f} |')
out += ['', f"Price source in every row: {sorted({x['price_source'] for x in off})}; price date: {sorted({x['price_date'] for x in off})}."]
seed = list(csv.DictReader(open(ROOT / 'supabase/seed/store_products.csv', encoding='utf-8')))
sd = {(r['store_slug'], r['product_key']): (float(r['pack_size']), float(r['price_egp'])) for r in seed}
lv = {(S[x['store_id']]['slug'], P[x['product_id']]['key']): (float(x['pack_size']), float(x['price_egp'])) for x in off}
diff = [k for k in sd if lv.get(k) != sd[k]]
out.append(f'Offers whose pack size or price differs from `supabase/seed/store_products.csv`: {len(diff)}. {diff}')
(ROOT / 'report/tables/data-summary.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
print('\n'.join(out))
