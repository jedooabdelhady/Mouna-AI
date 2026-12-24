"""Schema summary and ERD generated from supabase/migrations/*.sql (the live project's admin access was not available)."""
import pathlib, re, collections
ROOT = pathlib.Path(__file__).resolve().parents[2]
sql = {f.name: re.sub(r'--[^\n]*', '', f.read_text(encoding='utf-8')) for f in sorted((ROOT / 'supabase/migrations').glob('*.sql'))}
allsql = '\n'.join(sql.values())
tables, fks = {}, []
def col(t, line):
    m = re.match(r'\s*(\w+)\s+([a-z]+)', line)
    if not m or m[1] in ('check', 'unique', 'primary', 'constraint'): return
    r = re.search(r'references\s+([\w.]+)\((\w+)\)', line)
    tables[t].append([m[1], m[2], 'PK' if 'primary key' in line else '', 'FK' if r else ''])
    if r: fks.append((t, m[1], r[1].replace('public.', ''), 'not null' in line, 'unique' in line))
for m in re.finditer(r'create table public\.(\w+) \((.*?)\n\);', allsql, re.S):
    tables[m[1]] = []
    for l in m[2].split('\n'): col(m[1], l)
for m in re.finditer(r'alter table public\.(\w+)\s+(add column.*?);', allsql, re.S):
    for l in re.split(r',\s*\n', m[2]): col(m[1], re.sub(r'^\s*add column\s+', '', l))
assert len(tables) == 13, len(tables)
rls = set(re.findall(r'alter table public\.(\w+)\s+enable row level security', allsql))
pol = collections.defaultdict(list)
for n, t, c in re.findall(r'create policy (\w+) on public\.(\w+) for (\w+)', allsql): pol[t].append((n, c))
fn = {}
for m in re.finditer(r'create or replace function (public|private)\.(\w+)\s*\((.*?)\)\s*returns(.*?)\$\$', allsql, re.S):
    fn[m[1] + '.' + m[2]] = 'definer' if 'security definer' in m[4] else 'invoker'
out = ['# Schema summary', '', 'Generated from `supabase/migrations/0001`–`0009` by `report/build/schema_summary.py`. The live project could not be read as an administrator on 24 Dec 2026, '
       'so this is what the migrations define; the table names and row counts of the public catalogue were confirmed through the site\'s API (`data-summary.md`).', '',
       f'{len(tables)} public tables, {sum(map(len, pol.values()))} policies, {len(fks)} foreign keys.', '',
       '| Table | Columns | Row-level security | Policies |', '|---|---|---|---|']
for t in sorted(tables): out.append(f"| `{t}` | {len(tables[t])} | {'on' if t in rls else 'OFF'} | {', '.join(f'{n} ({c})' for n, c in pol[t])} |")
out += ['', '## Foreign keys', '', '| From | To |', '|---|---|'] + [f'| `{a}.{c}` | `{b}` |' for a, c, b, *_ in fks]
out += ['', '## Functions', '', '| Function | Runs as |', '|---|---|'] + [f"| `{k}` | {'its owner (security definer)' if v == 'definer' else 'the caller'} |" for k, v in sorted(fn.items(), reverse=True)]
(ROOT / 'report/tables/schema-summary.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
KEEP = {'stores': 'slug delivery_fee', 'products': 'key category base_unit shelf_life_days', 'product_families': 'name_en', 'store_products': 'pack_size price_egp stock_qty', 'profiles': 'role',
        'households': 'type invite_code', 'household_members': 'sex age_group', 'cart_items': 'qty', 'orders': 'checkout_id status total', 'order_items': 'qty unit_price expiry_date',
        'pantry_items': 'quantity initial_qty expiry_date finished_at', 'consumption_events': 'amount kind', 'consumption_norms': 'age_group sex daily_amount'}
import sys; sys.path.insert(0, str(ROOT / 'report/figures'))
import erd
SVG = erd.build(tables, fks, KEEP)
if __name__ == '__main__': print(len(tables), 'tables', sum(map(len, pol.values())), 'policies', len(fks), 'fks', len(fn), 'functions', 'no rls:', set(tables) - rls)
