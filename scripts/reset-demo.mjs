// scripts/reset-demo.mjs
// Runs public.reset_demo() as the admin, and, if the database could not delete
// customer users from auth.users (auth_users_deleted = false, possible on hosted
// projects), deletes them through the Auth Admin API instead.
//
// Usage: node --env-file=.env.local scripts/reset-demo.mjs
// Env:   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSWORD
import { requireEnv, call, baseUrl } from './lib/supa.mjs';

const env = requireEnv(['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_PASSWORD']);
const URL_ = baseUrl(env.SUPABASE_URL);
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;

// Customer ids are read BEFORE the reset (afterwards their profiles may be gone).
const before = await call(`${URL_}/rest/v1/profiles?role=eq.customer&select=id`, SERVICE);
if (!before.ok) { console.error(`Could not list customers: HTTP ${before.status}`); process.exit(1); }
const customerIds = before.json.map((r) => r.id);

// Sign in as admin (password grant) and call the RPC with the admin's JWT.
const login = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: env.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'admin@mouna.test', password: env.ADMIN_PASSWORD }),
});
if (!login.ok) { console.error(`Admin sign-in failed: HTTP ${login.status} (run create-accounts.mjs first?)`); process.exit(1); }
const { access_token } = await login.json();

const rpc = await fetch(`${URL_}/rest/v1/rpc/reset_demo`, {
  method: 'POST',
  headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
  body: '{}',
});
const result = await rpc.json().catch(() => null);
if (!rpc.ok) { console.error('reset_demo failed:', result); process.exit(1); }
console.log('reset_demo():');
console.table(result);

if (result.auth_users_deleted === false) {
  let deleted = 0;
  for (const id of customerIds) {
    const r = await call(`${URL_}/auth/v1/admin/users/${id}`, SERVICE, { method: 'DELETE' });
    if (r.ok || r.status === 404) deleted++;
    else console.error(`  could not delete user ${id}: HTTP ${r.status}`);
  }
  console.log(`Deleted ${deleted}/${customerIds.length} customer users via the Auth Admin API.`);
}
