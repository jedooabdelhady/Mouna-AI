// Tiny helpers for calling Supabase with the service-role key (no dependencies).
// The key is read from the environment (.env.local) and never printed.

export function requireEnv(names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) {
    console.error(`Missing env: ${missing.join(', ')}`);
    console.error('Run with: node --env-file=.env.local scripts/<name>.mjs  (see .env.example)');
    process.exit(1);
  }
  return Object.fromEntries(names.map((n) => [n, process.env[n]]));
}

export function serviceHeaders(key, extra = {}) {
  // Legacy keys are JWTs (eyJ...) and go in both headers. New sb_secret_ keys go in apikey only.
  const h = { apikey: key, ...extra };
  if (!key.startsWith('sb_')) h.Authorization = `Bearer ${key}`;
  return h;
}

export async function call(url, key, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(url, {
    method,
    headers: serviceHeaders(key, body !== undefined && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json', ...headers } : headers),
    body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body),
  });
  const textBody = await res.text();
  let json = null;
  try { json = textBody ? JSON.parse(textBody) : null; } catch { /* not json */ }
  return { ok: res.ok, status: res.status, json, text: textBody };
}

export function baseUrl(u) {
  return u.replace(/\/+$/, '');
}
