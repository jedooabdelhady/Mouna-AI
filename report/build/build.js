// Builds Mouna-AI-Project-I-Report.docx from report/chapters/*.md. Then run export.py (Word) for page numbers and the PDF.
const fs = require('fs'), path = require('path');
const D = require('docx');
const R = path.join(__dirname, '..');
const rd = (f) => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r/g, '');
const FONT = 'Calibri', INK = '2B1B4D', M = 1304, PW = 11906, PH = 16838, CW = PW - 2 * M, LW = PH - 2 * M;

// ---- one text, with includes and the MAE rows taken from the results file
const chap = fs.readdirSync(path.join(R, 'chapters')).sort().map((f) => rd('chapters/' + f));
const names = { global: 'Global average', baseline: 'Baseline (model 2)', last_pack: 'Same as last pack', observed: 'Observed rate only', blend: 'Blend (model 1)' };
const res = rd('../engine/eval/results.csv').trim().split('\n').slice(1).map((l) => l.split(','));
const rows = (s) => Object.keys(names).map((k) => '| ' + (k === 'blend' ? `**${names[k]}**` : names[k]) + ' | ' + res.filter((r) => r[0] === s && r[1] === 'all' && r[3] === k).map((r) => r[4]).join(' | ') + ' |').join('\n');
let text = chap.join('\n\n').replace(/^@include (.+)$/gm, (_, f) => rd(f).replace(/^# .*\n/, '')).replace(/^@rows (\w)$/gm, (_, s) => rows(s));

// ---- numbering of citations, figures, tables
const refs = Object.fromEntries([...rd('references.md').matchAll(/^- \[@(\w+)\] (.*)$/gm)].map((m) => [m[1], m[2]]));
const cites = []; for (const m of text.matchAll(/\[@(\w+)\]/g)) if (!cites.includes(m[1])) { if (!refs[m[1]]) throw Error('no reference ' + m[1]); cites.push(m[1]); }
const nums = {}; let nf = 0, nt = 0;
for (const m of text.matchAll(/\{#(fig|tab):(\w+)/g)) nums[m[1] + ':' + m[2]] = m[1] === 'fig' ? `Figure ${++nf}` : `Table ${++nt}`;
const used = new Set([...text.matchAll(/@((?:fig|tab):\w+)/g)].map((m) => m[1]));
for (const k in nums) if (!used.has(k)) console.log('NOT CITED IN TEXT:', nums[k], k);
text = text.replace(/\[@(\w+)\]/g, (_, k) => `[${cites.indexOf(k) + 1}]`).replace(/@((?:fig|tab):\w+)/g, (_, k) => { if (!nums[k]) throw Error('no target ' + k); return nums[k]; });

// ---- inline text: **bold**, `code`, [TODO...], Arabic
function runs(t, base = {}) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`|\[TODO[^\]]*\]|[\u0600-\u06FF]+)/).filter(Boolean).map((s) => {
    if (s.startsWith('**')) return new D.TextRun({ ...base, text: s.slice(2, -2), bold: true });
    if (s.startsWith('`')) return new D.TextRun({ ...base, text: s.slice(1, -1), font: 'Consolas', size: (base.size || 22) - 2 });
    if (s.startsWith('[TODO')) return new D.TextRun({ ...base, text: s, highlight: 'yellow' });
    if (/^[\u0600-\u06FF]/.test(s)) return new D.TextRun({ ...base, text: s, rightToLeft: true });
    return new D.TextRun({ ...base, text: s });
  });
}
const para = (t, o = {}) => new D.Paragraph({ children: runs(t, o.run), spacing: { after: 140, line: 288 }, ...o.p });
const caption = (kind, id, t) => new D.Paragraph({ style: 'Caption', keepNext: kind === 'Table', alignment: kind === 'Figure' ? D.AlignmentType.CENTER : D.AlignmentType.LEFT,
  children: [new D.TextRun(kind + ' '), new D.SequentialIdentifier(kind), new D.TextRun('. ' + t)] });
const line = { style: D.BorderStyle.SINGLE, size: 4, color: 'BBBBBB' }, B4 = { top: line, bottom: line, left: line, right: line };
function table(rs, widths, width) {
  const sum = widths.reduce((a, b) => a + b, 0), w = widths.map((x) => Math.floor(x / sum * width)); w[w.length - 1] += width - w.reduce((a, b) => a + b, 0);
  return [new D.Table({ width: { size: width, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED, rows: rs.map((r, i) => new D.TableRow({ tableHeader: i === 0, cantSplit: true,
    children: r.map((c, j) => new D.TableCell({ borders: B4, width: { size: w[j], type: D.WidthType.DXA }, margins: { top: 50, bottom: 50, left: 90, right: 90 }, shading: i === 0 ? { type: D.ShadingType.CLEAR, fill: INK, color: 'auto' } : undefined,
      children: [new D.Paragraph({ keepNext: i < 2, children: runs(c, i === 0 ? { size: 19, bold: true, color: 'FFFFFF' } : { size: 19 }) })] })) })) }), new D.Paragraph({ children: [], spacing: { after: 120 } })];
}
function image(f, maxW, maxH, alt) {
  const b = fs.readFileSync(path.join(R, f)), w = b.readUInt32BE(16), h = b.readUInt32BE(20), k = Math.min(maxW / w, maxH / h);
  return new D.ImageRun({ type: 'png', data: b, transformation: { width: Math.round(w * k), height: Math.round(h * k) }, altText: { title: alt, description: alt, name: path.basename(f) } });
}

// ---- blocks
const sections = []; let cur = [];
const footer = () => new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ size: 18, color: '666666', children: [D.PageNumber.CURRENT] })] })] });
const flush = (land, title) => { if (cur.length) sections.push({ properties: { titlePage: !!title, page: { size: { width: PW, height: PH, orientation: land ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT }, margin: { top: M, bottom: M, left: M, right: M } } }, footers: title ? {} : { default: footer() }, children: cur }); cur = []; };
const caps = ['# Figures: captions and explanations', '', 'Generated from the chapters by `report/build/build.js`.', '']; let numbered = 0, wantCap = null, breakNext = false;
function render(t) {
  const L = t.split('\n');
  for (let i = 0; i < L.length; i++) {
    const s = L[i]; let m;
    if (!s.trim()) continue;
    if ((m = s.match(/^(#{1,3}) (.*?)( \{.*\})?$/))) { cur.push(new D.Paragraph({ heading: ['', 'Heading1', 'Heading2', 'Heading3'][m[1].length], pageBreakBefore: m[1].length === 1 && cur.length > 0, keepNext: true, children: runs(m[2]) })); }
    else if ((m = s.match(/^Table: (.*) \{#tab:(\w+) widths=([\d.,]+)\}$/))) { cur.push(caption('Table', m[2], m[1])); wantCap = m[3].split(',').map(Number); }
    else if (s.startsWith('|')) { const rs = []; for (; i < L.length && L[i].startsWith('|'); i++) if (!/^\|[-|]+\|$/.test(L[i])) rs.push(L[i].slice(1, -1).split(' | ').map((x) => x.replace(/^\||\|$/g, '').trim())); i--; const n = rs[0].length; rs.forEach((r) => { if (r.length > n) throw Error('cells ' + r); while (r.length < n) r.push(''); }); cur.push(...table(rs, wantCap || [1.2, 6], CW)); wantCap = null; }
    else if ((m = s.match(/^!\[(.*)\]\((.*)\)\{#fig:(\w+)(?: h=([\d.]+))?( landscape)?\}$/))) {
      const fs_ = m[2].split('|'), land = !!m[5], W = (land ? LW : CW) / 15; if (land) flush();
      const each = (W - 12 * (fs_.length - 1)) / fs_.length, H = land ? 455 : (m[4] || 20) * 37.8;
      cur.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 80 }, children: fs_.flatMap((f, k) => [...(k ? [new D.TextRun('   ')] : []), image(f, each, H, m[1])]) }));
      cur.push(caption('Figure', m[3], m[1]));       const next = L.slice(i + 1).find((x) => x.trim()); caps.push(`## ${nums['fig:' + m[3]]}. ${m[1]}`, '', 'File: `' + m[2].split('|').join('`, `') + '`', '', next.replace(/\*\*/g, ''), '');
      if (land) { cur.push(para(next)); i = L.indexOf(next, i); flush(true); } // the explanation shares the landscape page
    } else if ((m = s.match(/^- (.*)$/))) cur.push(new D.Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 70, line: 276 }, children: runs(m[1]) }));
    else if ((m = s.match(/^(\d+)\. (.*)$/))) { if (m[1] === '1') numbered++; cur.push(new D.Paragraph({ numbering: { reference: 'num', level: 0, instance: numbered }, spacing: { after: 70, line: 276 }, children: runs(m[2]) })); }
    else cur.push(para(s));
  }
}
const C = (t, o = {}) => new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: o.after ?? 100 }, children: runs(t, { size: o.size || 24, bold: o.bold, color: o.color }) });
const logo = 'figures/logo.png';
const team = ['Jedoo', 'Ahmed', 'Mahmoud Salah Ibrahim', 'Marwan', 'Haitham', 'Amin', 'Mustafa'];
cur.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 200 }, children: [image(logo, 220, 150, 'Alexandria University logo')] }),
  C('Alexandria University', { size: 32, bold: true }), C('Faculty of Computers and Data Science [TODO: confirm the exact name]'), C('Programme: Data Science', { after: 700 }),
  C('Graduation Project I Report', { size: 26 }), C('Mouna AI', { size: 60, bold: true, color: INK }), C('Predicting household grocery consumption with a shared pantry', { size: 26, after: 600 }),
  C('Academic year 2026–2027, Semester 1'), C('Supervisor: [TODO: name]', { after: 400 }));
{ const [t] = table([['Team member', 'Student ID'], ...team.map((n) => [n === 'Mahmoud Salah Ibrahim' ? n : `${n} [TODO: full name]`, '[TODO]'])], [3, 1.4], 6600); 
  cur.push(new D.Table({ ...{ alignment: D.AlignmentType.CENTER }, width: { size: 6600, type: D.WidthType.DXA }, columnWidths: [4500, 2100], rows: [['Team member', 'Student ID'], ...team.map((n) => [n === 'Mahmoud Salah Ibrahim' ? n : `${n} [TODO: full name]`, '[TODO]'])].map((r, i) => new D.TableRow({ children: r.map((c, j) => new D.TableCell({ borders: B4, width: { size: [4500, 2100][j], type: D.WidthType.DXA }, margins: { top: 50, bottom: 50, left: 100, right: 100 }, children: [new D.Paragraph({ children: runs(c, { size: 22, bold: i === 0 }) })] })) })) })); }
flush(false, true);
const plainHead = (t, brk) => new D.Paragraph({ pageBreakBefore: brk, spacing: { before: 200, after: 200 }, keepNext: true, children: [new D.TextRun({ text: t, bold: true, size: 32, color: INK })] });
cur.push(plainHead('Table of Contents'), new D.TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }),
  plainHead('List of Figures', true), new D.TableOfContents('Figures', { hyperlink: true, captionLabelIncludingNumbers: 'Figure' }), plainHead('List of Tables'), new D.TableOfContents('Tables', { hyperlink: true, captionLabelIncludingNumbers: 'Table' }));
const fm = text.split('# Abbreviations {.abbr}'), rest = fm[1].indexOf('# Chapter 1');
render('# Abbreviations' + fm[1].slice(0, rest)); render(fm[0]); render(fm[1].slice(rest));
cur.push(new D.Paragraph({ heading: 'Heading1', pageBreakBefore: true, children: [new D.TextRun('References')] }),
  ...cites.map((k, i) => new D.Paragraph({ spacing: { after: 70 }, indent: { left: 560, hanging: 560 }, tabStops: [{ type: D.TabStopType.LEFT, position: 560 }], children: runs(`[${i + 1}]\t` + refs[k], { size: 20 }) })));
flush();
const H = (size, before) => ({ run: { font: FONT, size, bold: true, color: INK }, paragraph: { spacing: { before, after: 140 } } });
const doc = new D.Document({ title: 'Mouna AI: Graduation Project I Report', creator: 'Mouna AI team', features: { updateFields: false },
  styles: { default: { document: { run: { font: FONT, size: 22 } }, heading1: H(34, 0), heading2: H(27, 280), heading3: H(23, 200) },
    paragraphStyles: [{ id: 'Caption', name: 'caption', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 20, bold: true, color: '333333' }, paragraph: { spacing: { before: 100, after: 120 } } }] },
  numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '•', style: { paragraph: { indent: { left: 460, hanging: 260 } } } }] }, { reference: 'num', levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: '%1.', style: { paragraph: { indent: { left: 520, hanging: 360 } } } }] }] }, sections });
fs.writeFileSync(path.join(R, 'figures/CAPTIONS.md'), caps.join('\n'));
D.Packer.toBuffer(doc).then((b) => { fs.writeFileSync(path.join(__dirname, 'Mouna-AI-Project-I-Report.docx'), b); console.log('figures', nf, 'tables', nt, 'references', cites.length); });
