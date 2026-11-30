// scripts/upload-images.mjs
// Uploads assets/products/*.(jpg|jpeg|png|webp) to the public "product-images"
// bucket as products/<file name> (upsert). Exits cleanly when there are no images.
//
// Usage: node --env-file=.env.local scripts/upload-images.mjs
// Env:   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { requireEnv, call, baseUrl } from './lib/supa.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'assets', 'products');
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const files = existsSync(dir) ? readdirSync(dir).filter((f) => TYPES[extname(f).toLowerCase()]) : [];
if (!files.length) {
  console.log('No images in assets/products/. Nothing to upload.');
  process.exit(0);
}

const env = requireEnv(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']);
const URL_ = baseUrl(env.SUPABASE_URL);
const rows = [];
let failed = false;
for (const f of files.sort()) {
  const body = new Uint8Array(readFileSync(join(dir, f)));
  const r = await call(`${URL_}/storage/v1/object/product-images/products/${encodeURIComponent(f)}`, env.SUPABASE_SERVICE_ROLE_KEY, {
    method: 'POST',
    body,
    headers: { 'Content-Type': TYPES[extname(f).toLowerCase()], 'x-upsert': 'true', 'Cache-Control': 'max-age=3600' },
  });
  if (!r.ok) failed = true;
  rows.push({ file: f, path: `products/${f}`, kb: Math.round(body.length / 1024), result: r.ok ? 'ok' : `HTTP ${r.status}` });
}
console.table(rows);
console.log(`Public URL: ${URL_}/storage/v1/object/public/product-images/products/<file>`);
process.exit(failed ? 1 : 0);
