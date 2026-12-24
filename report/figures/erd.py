"""ERD of the 13 public tables. Rows and foreign keys come from schema_summary.py (parsed from the migrations); only the layout is by hand."""
W, RH, HH = 262, 24, 32
X = [40, 390, 740, 1090]
POS = {'product_families': (0, 40), 'products': (0, 170), 'consumption_norms': (0, 440),
       'stores': (1, 40), 'profiles': (1, 200), 'store_products': (1, 400),
       'cart_items': (2, 40), 'orders': (2, 235), 'order_items': (2, 480),
       'households': (3, 40), 'household_members': (3, 200), 'pantry_items': (3, 385), 'consumption_events': (3, 650)}
def build(tables, fks, keep):
    box, out, lines = {}, [], []
    fkt = {(a, c): b for a, c, b, *_ in fks}
    for t, cs in tables.items():
        c, y = POS[t]; x = X[c]
        rows = [r for r in cs if r[2] or r[3] or r[0] in keep[t].split()]
        h = HH + RH * len(rows); box[t] = (x, y, {r[0]: y + HH + RH * i + RH / 2 for i, r in enumerate(rows)}, h)
        out.append(f'<rect x="{x}" y="{y}" width="{W}" height="{h}" fill="#fff" stroke="#333" stroke-width="1.5"/><rect x="{x}" y="{y}" width="{W}" height="{HH}" fill="#4B2A82"/><text x="{x+10}" y="{y+22}" font-size="17" font-weight="700" fill="#fff">{t}</text>')
        for r in rows:
            yy = box[t][2][r[0]]; b = fkt.get((t, r[0]))
            tag = 'PK' if r[2] and not b else (('PK, ' if r[2] else '') + 'FK auth.users' if b == 'auth.users' else 'FK' if b else '')
            out.append(f'<text x="{x+10}" y="{yy+5}" font-size="15"{" font-weight=\"700\"" if r[2] else ""}>{r[0]}</text><text x="{x+W-8}" y="{yy+5}" font-size="13" text-anchor="end" fill="#555">{tag}</text>')
    # route of each relation: list of x (vertical lanes) and y (horizontal lanes), alternating, between the FK row and the target key
    R = {('products', 'family_key'): 'L18', ('consumption_norms', 'product_id'): 'L30',
         ('store_products', 'product_id'): 'c0+30', ('store_products', 'store_id'): 'R1+18', ('profiles', 'store_id'): 'c0+62',
         ('cart_items', 'store_product_id'): 'c1+42', ('orders', 'store_id'): 'c1+66', ('order_items', 'store_product_id'): 'c1+30',
         ('order_items', 'order_id'): 'R2+18', ('cart_items', 'household_id'): 'c2+66', ('orders', 'household_id'): 'c2+52',
         ('pantry_items', 'order_item_id'): 'c2+38', ('household_members', 'household_id'): 'R3+16', ('pantry_items', 'household_id'): 'R3+30',
         ('consumption_events', 'household_id'): 'R3+44', ('consumption_events', 'member_id'): 'R3+58', ('consumption_events', 'pantry_item_id'): 'R3+72',
         ('order_items', 'product_id'): 'B1+14,800,c0+46', ('pantry_items', 'product_id'): 'c2+24,820,c0+14'}
    done = 0
    for a, c, b, *_ in fks:
        if b == 'auth.users': continue
        r = R[a, c]; done += 1
        ax, _, ar, _ = box[a]; bx, _, br, _ = box[b]
        ay = ar[c]; by = br['key' if b == 'product_families' else 'id']
        lane = lambda s: (X[0] - int(s[1:])) if s[0] == 'L' else X[int(s[1])] + W + int(s[3:])
        if ',' in r:
            p, y, q = r.split(','); x1, x2 = lane('c' + p[1:]), lane(q)
            sx = ax if x1 < ax else ax + W; ex = bx + W
            d = f'M{sx} {ay}H{x1}V{y}H{x2}V{by}H{ex}'
        else:
            v = lane(r); sx = ax if v < ax else ax + W; ex = bx if v < bx else bx + W
            d = f'M{sx} {ay}H{v}V{by}H{ex}'
        s = -1 if d.split('H')[0] == f'M{ax} {ay}' else 1
        lines.append(f'<path d="{d}" fill="none" stroke="#777" stroke-width="1.5"/><path d="M{sx} {ay-6}L{sx+s*12} {ay}L{sx} {ay+6}" fill="none" stroke="#333" stroke-width="1.5"/>')
        e = -1 if ex == bx else 1
        lines.append(f'<path d="M{ex+e*7} {by-6}V{by+6}" stroke="#333" stroke-width="1.8"/>')
    assert done == len(R), (done, len(R))
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="880" viewBox="0 0 1440 880" font-family="Arial">{"".join(lines)}{"".join(out)}</svg>'
