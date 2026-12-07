// scripts/create-accounts.mjs
// Creates (or finds) the admin account and the 3 store accounts, then sets
// profiles.role / profiles.store_id with the service role. Idempotent.
// Needed after every local `supabase db reset` (it wipes auth users).
//
// Usage: node --env-file=.env.local scripts/create-accounts.mjs
// Env:   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSWORD,
//        STORE_PASSWORD_ELNOUR, STORE_PASSWORD_BAHARY, STORE_PASSWORD_GREENBASKET
// Store logins come from supabase/seed/stores.csv (login_email column).
// Passwords are never printed.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readCsv } from './lib/csv.mjs';
import { requireEnv, call, baseUrl } from './lib/supa.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = requireEnv(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_PASSWORD']);
const URL_ = baseUrl(env.SUPABASE_URL);
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;

const ADMIN_EMAIL = 'admin@mouna.test';

const stores = readCsv(join(root, 'supabase', 'seed', 'stores.csv')).records;
const accounts = [{ email: ADMIN_EMAIL, password: env.ADMIN_PASSWORD, role: 'admin', slug: null, name: 'Mouna Admin' }];
for (const s of stores) {
  if (!s.login_email) { console.error(`stores.csv row ${s.__row}: login_email is empty`); process.exit(1); }
  const pwVar = `STORE_PASSWORD_${s.slug.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
  const password = process.env[pwVar];
  if (!password) { console.error(`Missing env: ${pwVar}`); process.exit(1); }
  accounts.push({ email: s.login_email.toLowerCase(), password, role: 'store', slug: s.slug, name: s.name_en });
}

async function findUserByEmail(email) {
  for (let page = 1; page <= 50; page++) {
    const r = await call(`${URL_}/auth/v1/admin/users?page=${page}&per_page=200`, KEY);
    if (!r.ok) throw new Error(`list users failed: HTTP ${r.status} ${r.text.slice(0, 200)}`);
    const users = r.json?.users ?? [];
    const hit = users.find((u) => (u.email || '').toLowerCase() === email);
    if (hit) return hit;
    if (users.length < 200) return null;
  }
  return null;
}

async function ensureUser(acc) {
  const created = await call(`${URL_}/auth/v1/admin/users`, KEY, {
    method: 'POST',
    body: { email: acc.email, password: acc.password, email_confirm: true, user_metadata: { name: acc.name, lang: 'ar' } },
  });
  if (created.ok) return { id: created.json.id, action: 'created' };
  if (created.status === 422 || created.status === 409 || /already/i.test(created.text)) {
    const u = await findUserByEmail(acc.email);
    if (!u) throw new Error(`${acc.email}: exists but could not be found`);
    // keep the password in sync with .env.local so logins always work
    const upd = await call(`${URL_}/auth/v1/admin/users/${u.id}`, KEY, {
      method: 'PUT', body: { password: acc.password, email_confirm: true },
    });
    if (!upd.ok) throw new Error(`${acc.email}: update failed: HTTP ${upd.status}`);
    return { id: u.id, action: 'existing' };
  }
  throw new Error(`${acc.email}: create failed: HTTP ${created.status} ${created.text.slice(0, 200)}`);
}

async function storeIdBySlug(slug) {
  const r = await call(`${URL_}/rest/v1/stores?slug=eq.${encodeURIComponent(slug)}&select=id`, KEY);
  if (!r.ok || !r.json?.length) throw new Error(`store "${slug}" not found (did the seed run?)`);
  return r.json[0].id;
}

async function setProfile(userId, role, storeId) {
  const r = await call(`${URL_}/rest/v1/profiles?id=eq.${userId}`, KEY, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { role, store_id: storeId },
  });
  if (!r.ok) throw new Error(`profile update failed: HTTP ${r.status} ${r.text.slice(0, 200)}`);
  if (!r.json?.length) throw new Error(`profile row missing for ${userId} (auth trigger not installed?)`);
}

const rows = [];
let failed = false;
for (const acc of accounts) {
  try {
    const { id, action } = await ensureUser(acc);
    const storeId = acc.slug ? await storeIdBySlug(acc.slug) : null;
    await setProfile(id, acc.role, storeId);
    rows.push({ email: acc.email, role: acc.role, store: acc.slug ?? '-', user: action, profile: 'ok' });
  } catch (e) {
    failed = true;
    rows.push({ email: acc.email, role: acc.role, store: acc.slug ?? '-', user: 'ERROR', profile: e.message });
  }
}
console.table(rows);
process.exit(failed ? 1 : 0);
