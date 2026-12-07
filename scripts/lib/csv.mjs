// Minimal RFC 4180 CSV parser (no dependencies).
// Handles: UTF-8 BOM, quoted fields, commas / newlines / "" inside quotes, CRLF.
import { readFileSync, existsSync } from 'node:fs';

export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  if (inQuotes) throw new Error('CSV: unterminated quoted field');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''));
}

// Returns { header, records } where each record is { __row: <line number>, col: value }.
export function readCsv(path, { required = true } = {}) {
  if (!existsSync(path)) {
    if (required) throw new Error(`Missing file: ${path}`);
    return null;
  }
  const rows = parseCsv(readFileSync(path, 'utf8'));
  if (!rows.length) throw new Error(`${path}: empty file`);
  const header = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((r, idx) => {
    const rec = { __row: idx + 2 };
    header.forEach((h, j) => { rec[h] = (r[j] ?? '').trim(); });
    return rec;
  });
  return { header, records };
}
