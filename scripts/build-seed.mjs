// scripts/build-seed.mjs
// Reads supabase/seed/*.csv, validates them and writes supabase/seed.sql.
// Usage: node scripts/build-seed.mjs
// Zero dependencies, Node 20+.
//
// Columns that may contain real store names or private data are NEVER written:
// price_source, price_date, shelf_life_source, login_email.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readCsv } from './lib/csv.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const seedDir = process.env.SEED_DIR || join(root, 'supabase', 'seed'); // SEED_DIR: for testing only
const outFile = join(root, 'supabase', 'seed.sql');

const errors = [];
const err = (file, row, msg) => errors.push(`${file} row ${row}: ${msg}`);

const BASE_UNITS = ['kg', 'L', 'piece'];
const AGE_GROUPS = ['child', 'teen', 'adult', 'older_adult'];
const SEXES = ['male', 'female'];

function requireColumns(file, csv, cols) {
  const missing = cols.filter((c) => !csv.header.includes(c));
  if (missing.length) {
    console.error(`${file}: missing columns: ${missing.join(', ')}`);
    process.exit(1);
  }
}
function num(file, rec, col, { min = null, gt = null, int = false, optional = false } = {}) {
  const raw = rec[col];
  if (raw === '' || raw == null) {
    if (!optional) err(file, rec.__row, `${col} is required`);
    return null;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) { err(file, rec.__row, `${col} is not a number: "${raw}"`); return null; }
  if (int && !Number.isInteger(n)) err(file, rec.__row, `${col} must be an integer: "${raw}"`);
  if (gt !== null && !(n > gt)) err(file, rec.__row, `${col} must be > ${gt}: "${raw}"`);
  if (min !== null && !(n >= min)) err(file, rec.__row, `${col} must be >= ${min}: "${raw}"`);
  return raw;
}
function text(file, rec, col, { optional = false } = {}) {
  const v = rec[col];
  if (!v && !optional) err(file, rec.__row, `${col} is required`);
  return v || null;
}
function bool(file, rec, col) {
  const v = (rec[col] || '').toLowerCase();
  if (['true', '1', 'yes', 'y', 't'].includes(v)) return true;
  if (['false', '0', 'no', 'n', 'f'].includes(v)) return false;
  err(file, rec.__row, `${col} must be true/false: "${rec[col]}"`);
  return false;
}
function time(file, rec, col) {
  const v = rec[col];
  if (!v) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v)) err(file, rec.__row, `${col} must be HH:MM: "${v}"`);
  return v;
}
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const b = (v) => (v ? 'true' : 'false');

// ---------------------------------------------------------------- stores
const storesCsv = readCsv(join(seedDir, 'stores.csv'));
requireColumns('stores.csv', storesCsv, ['slug', 'name_en', 'name_ar', 'area', 'delivery_fee', 'delivery_min', 'delivery_max', 'opens_at', 'closes_at']);
const stores = [];
const storeSlugs = new Set();
for (const r of storesCsv.records) {
  const f = 'stores.csv';
  if (!/^[a-z0-9_-]+$/.test(r.slug)) err(f, r.__row, `slug must be lowercase [a-z0-9_-]: "${r.slug}"`);
  if (storeSlugs.has(r.slug)) err(f, r.__row, `duplicate slug "${r.slug}"`);
  storeSlugs.add(r.slug);
  const s = {
    slug: r.slug,
    name_en: text(f, r, 'name_en'),
    name_ar: text(f, r, 'name_ar'),
    area: text(f, r, 'area'),
    delivery_fee: num(f, r, 'delivery_fee', { min: 0 }),
    delivery_min: num(f, r, 'delivery_min', { min: 0, int: true }),
    delivery_max: num(f, r, 'delivery_max', { min: 0, int: true }),
    opens_at: time(f, r, 'opens_at'),
    closes_at: time(f, r, 'closes_at'),
  };
  if (s.delivery_min !== null && s.delivery_max !== null && Number(s.delivery_max) < Number(s.delivery_min)) {
    err(f, r.__row, 'delivery_max must be >= delivery_min');
  }
  stores.push(s);
}

// ---------------------------------------------------------------- products
const productsCsv = readCsv(join(seedDir, 'products.csv'));
requireColumns('products.csv', productsCsv, ['key', 'name_en', 'name_ar', 'category', 'base_unit', 'shelf_life_days', 'image_file', 'image_source', 'image_license']);
const products = [];
const productUnit = new Map();
for (const r of productsCsv.records) {
  const f = 'products.csv';
  if (!/^[a-z0-9_]+$/.test(r.key)) err(f, r.__row, `key must be snake_case: "${r.key}"`);
  if (productUnit.has(r.key)) err(f, r.__row, `duplicate key "${r.key}"`);
  if (!BASE_UNITS.includes(r.base_unit)) err(f, r.__row, `base_unit must be one of ${BASE_UNITS.join(', ')}: "${r.base_unit}"`);
  productUnit.set(r.key, r.base_unit);
  const imageFile = r.image_file || null;
  if (imageFile && /[\\/]|\.\./.test(imageFile)) err(f, r.__row, `image_file must be a bare file name: "${imageFile}"`);
  products.push({
    key: r.key,
    name_en: text(f, r, 'name_en'),
    name_ar: text(f, r, 'name_ar'),
    category: text(f, r, 'category'),
    base_unit: r.base_unit,
    shelf_life_days: num(f, r, 'shelf_life_days', { gt: 0, int: true, optional: true }),
    image_path: imageFile ? `products/${imageFile}` : null,
    image_source: r.image_source || null,
    image_license: r.image_license || null,
  });
}

// ---------------------------------------------------------------- store_products
const spCsv = readCsv(join(seedDir, 'store_products.csv'));
requireColumns('store_products.csv', spCsv, ['store_slug', 'product_key', 'pack_size', 'pack_label_en', 'pack_label_ar', 'price_egp', 'stock_qty', 'is_available']);
const storeProducts = [];
const pairs = new Set();
for (const r of spCsv.records) {
  const f = 'store_products.csv';
  if (!storeSlugs.has(r.store_slug)) err(f, r.__row, `unknown store_slug "${r.store_slug}"`);
  if (!productUnit.has(r.product_key)) err(f, r.__row, `unknown product_key "${r.product_key}"`);
  const pair = `${r.store_slug}/${r.product_key}`;
  if (pairs.has(pair)) err(f, r.__row, `duplicate store/product "${pair}"`);
  pairs.add(pair);
  storeProducts.push({
    store_slug: r.store_slug,
    product_key: r.product_key,
    pack_size: num(f, r, 'pack_size', { gt: 0 }),
    pack_label_en: text(f, r, 'pack_label_en'),
    pack_label_ar: text(f, r, 'pack_label_ar'),
    price_egp: num(f, r, 'price_egp', { gt: 0 }),
    stock_qty: num(f, r, 'stock_qty', { min: 0, int: true }),
    is_available: bool(f, r, 'is_available'),
  });
}

// ---------------------------------------------------------------- consumption_norms (optional)
const normsCsv = readCsv(join(seedDir, 'consumption_norms.csv'), { required: false });
const norms = [];
if (normsCsv) {
  requireColumns('consumption_norms.csv', normsCsv, ['product_key', 'age_group', 'sex', 'daily_amount', 'base_unit']);
  const keys = new Set();
  for (const r of normsCsv.records) {
    const f = 'consumption_norms.csv';
    if (!productUnit.has(r.product_key)) err(f, r.__row, `unknown product_key "${r.product_key}"`);
    if (!AGE_GROUPS.includes(r.age_group)) err(f, r.__row, `age_group must be one of ${AGE_GROUPS.join(', ')}`);
    if (!SEXES.includes(r.sex)) err(f, r.__row, `sex must be male or female`);
    if (!BASE_UNITS.includes(r.base_unit)) err(f, r.__row, `invalid base_unit "${r.base_unit}"`);
    else if (productUnit.has(r.product_key) && productUnit.get(r.product_key) !== r.base_unit) {
      err(f, r.__row, `base_unit "${r.base_unit}" does not match product's "${productUnit.get(r.product_key)}"`);
    }
    const version = r.version || '1';
    const k = `${r.product_key}/${r.age_group}/${r.sex}/${version}`;
    if (keys.has(k)) err(f, r.__row, `duplicate norm "${k}"`);
    keys.add(k);
    norms.push({
      product_key: r.product_key, age_group: r.age_group, sex: r.sex,
      daily_amount: num(f, r, 'daily_amount', { min: 0 }),
      base_unit: r.base_unit, source: r.source || null, version,
    });
  }
}

if (errors.length) {
  console.error(`Seed validation failed (${errors.length} problem${errors.length > 1 ? 's' : ''}):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

// ---------------------------------------------------------------- SQL
const out = [];
out.push('-- supabase/seed.sql');
out.push('-- GENERATED by scripts/build-seed.mjs from supabase/seed/*.csv. DO NOT EDIT BY HAND.');
out.push('-- Re-run: node scripts/build-seed.mjs');
out.push('-- Idempotent: every insert uses on conflict do update.');
out.push('');
out.push('begin;');
out.push('');

out.push('-- stores');
out.push('insert into public.stores (slug, name_en, name_ar, area, delivery_fee, delivery_min, delivery_max, opens_at, closes_at) values');
out.push(stores.map((s) => `  (${q(s.slug)}, ${q(s.name_en)}, ${q(s.name_ar)}, ${q(s.area)}, ${s.delivery_fee}, ${s.delivery_min}, ${s.delivery_max}, ${q(s.opens_at)}, ${q(s.closes_at)})`).join(',\n'));
out.push('on conflict (slug) do update set name_en = excluded.name_en, name_ar = excluded.name_ar, area = excluded.area,');
out.push('  delivery_fee = excluded.delivery_fee, delivery_min = excluded.delivery_min, delivery_max = excluded.delivery_max,');
out.push('  opens_at = excluded.opens_at, closes_at = excluded.closes_at;');
out.push('');

out.push('-- products');
out.push('insert into public.products (key, name_en, name_ar, category, base_unit, shelf_life_days, image_path, image_source, image_license) values');
out.push(products.map((p) => `  (${q(p.key)}, ${q(p.name_en)}, ${q(p.name_ar)}, ${q(p.category)}, ${q(p.base_unit)}, ${p.shelf_life_days ?? 'null'}, ${q(p.image_path)}, ${q(p.image_source)}, ${q(p.image_license)})`).join(',\n'));
out.push('on conflict (key) do update set name_en = excluded.name_en, name_ar = excluded.name_ar, category = excluded.category,');
out.push('  base_unit = excluded.base_unit, shelf_life_days = excluded.shelf_life_days, image_path = excluded.image_path,');
out.push('  image_source = excluded.image_source, image_license = excluded.image_license;');
out.push('');

const spValues = storeProducts.map((sp) => `  (${q(sp.store_slug)}, ${q(sp.product_key)}, ${sp.pack_size}, ${q(sp.pack_label_en)}, ${q(sp.pack_label_ar)}, ${sp.price_egp}, ${sp.stock_qty}, ${b(sp.is_available)})`).join(',\n');

out.push('-- store_products');
out.push('insert into public.store_products (store_id, product_id, pack_size, pack_label_en, pack_label_ar, price_egp, stock_qty, is_available)');
out.push('select s.id, p.id, v.pack_size, v.pack_label_en, v.pack_label_ar, v.price_egp, v.stock_qty, v.is_available');
out.push('from (values');
out.push(spValues);
out.push(') as v (store_slug, product_key, pack_size, pack_label_en, pack_label_ar, price_egp, stock_qty, is_available)');
out.push('join public.stores s on s.slug = v.store_slug');
out.push('join public.products p on p.key = v.product_key');
out.push('on conflict (store_id, product_id) do update set pack_size = excluded.pack_size, pack_label_en = excluded.pack_label_en,');
out.push('  pack_label_ar = excluded.pack_label_ar, price_egp = excluded.price_egp, stock_qty = excluded.stock_qty,');
out.push('  is_available = excluded.is_available;');
out.push('');

out.push('-- store_products_baseline (identical snapshot, used by reset_demo)');
out.push('insert into public.store_products_baseline (store_id, product_id, price_egp, stock_qty, is_available)');
out.push('select sp.store_id, sp.product_id, sp.price_egp, sp.stock_qty, sp.is_available');
out.push('from public.store_products sp');
out.push('join public.stores s on s.id = sp.store_id');
out.push('join public.products p on p.id = sp.product_id');
out.push('where (s.slug, p.key) in (values');
out.push(storeProducts.map((sp) => `  (${q(sp.store_slug)}, ${q(sp.product_key)})`).join(',\n'));
out.push(')');
out.push('on conflict (store_id, product_id) do update set price_egp = excluded.price_egp, stock_qty = excluded.stock_qty,');
out.push('  is_available = excluded.is_available;');
out.push('');

if (norms.length) {
  out.push('-- consumption_norms');
  out.push('insert into public.consumption_norms (product_id, age_group, sex, daily_amount, base_unit, source, version)');
  out.push('select p.id, v.age_group, v.sex, v.daily_amount, v.base_unit, v.source, v.version');
  out.push('from (values');
  out.push(norms.map((n) => `  (${q(n.product_key)}, ${q(n.age_group)}, ${q(n.sex)}, ${n.daily_amount}, ${q(n.base_unit)}, ${q(n.source)}, ${q(n.version)})`).join(',\n'));
  out.push(') as v (product_key, age_group, sex, daily_amount, base_unit, source, version)');
  out.push('join public.products p on p.key = v.product_key');
  out.push('on conflict (product_id, age_group, sex, version) do update set daily_amount = excluded.daily_amount,');
  out.push('  base_unit = excluded.base_unit, source = excluded.source;');
  out.push('');
} else {
  out.push('-- consumption_norms: supabase/seed/consumption_norms.csv not present, skipped');
  out.push('');
}

out.push('commit;');
out.push('');

writeFileSync(outFile, out.join('\n'), 'utf8');
console.log(`Wrote supabase/seed.sql: ${stores.length} stores, ${products.length} products, ${storeProducts.length} store_products (+ baseline), ${norms.length} consumption_norms.`);
