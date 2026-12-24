"""Use case diagram, hand-placed SVG. Dashed cases are planned for Project II."""
W, H = 1500, 1150
BW, OH, GAP = 390, 46, 14
MOD = [('Account and household', 330, 70, ['Sign up / log in', 'Create a household', 'Join with an invite code']),
       ('Shopping', 330, 340, ['Browse stores and aisles', 'Compare price per unit', 'Manage the shared cart', 'Accept a bundling suggestion', 'Place orders (cash on delivery)', 'Track an order live']),
       ('Pantry', 780, 70, ['View pantry and expiry dates', 'Log used / finished / thrown', 'See run-out days', 'Add an item by hand']),
       ('Store and admin', 780, 400, ['Write expiry dates, move orders on', 'Edit prices and stock', "View today's report", 'View totals per store', 'Reset the site (admin only)'])]
PLAN = ['Get a suggested basket', 'Follow a grocery budget', 'Get recipes from the pantry', 'Pay online', 'Scan a real barcode or QR code', 'See demand forecasts (store)']
T = lambda x, y, t, s=16, w=400, a='middle', f='#111': f'<text x="{x}" y="{y}" font-size="{s}" font-weight="{w}" text-anchor="{a}" fill="{f}">{t}</text>'
def case(cx, cy, t, dash=False):
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{BW/2-20}" ry="{OH/2}" fill="#fff" stroke="#333" stroke-width="1.6"{" stroke-dasharray=\"7 5\"" if dash else ""}/>' + T(cx, cy + 6, t)
p = [f'<rect x="300" y="20" width="900" height="{H-40}" fill="none" stroke="#111" stroke-width="2"/>', T(750, 52, 'Mouna AI', 20, 700)]
for t, x, y, cs in MOD:
    p.append(f'<rect x="{x}" y="{y}" width="{BW}" height="{50+len(cs)*(OH+GAP)}" fill="#f5f5f5" stroke="#aaa"/>' + T(x + 16, y + 30, t, 17, 700, 'start'))
    p += [case(x + BW/2, y + 50 + i*(OH+GAP) + OH/2, c) for i, c in enumerate(cs)]
p.append('<rect x="330" y="860" width="840" height="240" fill="#fff" stroke="#aaa" stroke-dasharray="7 5"/>' + T(346, 890, 'Planned for Project II', 17, 700, 'start'))
p += [case(330 + BW/2 + (i % 2)*450, 910 + (i//2)*60 + OH/2, c, True) for i, c in enumerate(PLAN)]
def actor(x, y, l):
    return (f'<g stroke="#111" stroke-width="2.2" fill="none"><circle cx="{x}" cy="{y}" r="16"/><path d="M{x} {y+16}V{y+62}M{x-28} {y+32}H{x+28}M{x} {y+62}L{x-22} {y+96}M{x} {y+62}L{x+22} {y+96}"/></g>' + ''.join(T(x, y+122+i*20, t, 16, 700) for i, t in enumerate(l)))
LN = lambda d, dash='': f'<path d="{d}" fill="none" stroke="#555" stroke-width="1.6" {dash}/>'
p += [LN('M150 475 L330 185'), LN('M150 475 H330'), LN('M150 475 L300 322 H750 V215 H780'), LN('M150 475 L330 980', 'stroke-dasharray="7 5"'),
      LN('M1350 475 H1170'), LN('M1350 475 L1170 980', 'stroke-dasharray="7 5"'), LN('M1350 745 L1170 640'), LN('M1320 200 H1170')]
p += [actor(110, 440, ['Household', 'member']), actor(1390, 440, ['Store staff']), actor(1390, 710, ['Admin']),
      '<rect x="1320" y="160" width="140" height="80" fill="#fff" stroke="#111" stroke-width="2"/>' + T(1390, 190, '«system»', 13) + T(1390, 215, 'Run-out engine', 16, 700)]
SVG = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial">{"".join(p)}</svg>'
