// Measures text and controls over video covers on the V-CP check panels.
//   node contrast.mjs <document id> [frames.json]
// Use a scratch copy of the atlas. The script hides the text and icons, exports what is behind them, and compares
// each foreground color with the worst pixel of that background. Never save the copy over the atlas.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { call } from './mcp.mjs';
export function png(buf) {
  let o = 8, w, h, ct; const d = []; while (o < buf.length) { const n = buf.readUInt32BE(o), t = buf.toString('latin1', o + 4, o + 8), b = buf.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { w = b.readUInt32BE(0); h = b.readUInt32BE(4); ct = b[9]; } if (t === 'IDAT') d.push(b); o += n + 12; }
  const c = ct === 6 ? 4 : 3, s = w * c, raw = zlib.inflateSync(Buffer.concat(d)), px = Buffer.alloc(s * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (s + 1)]; for (let x = 0; x < s; x++) { const v = raw[y * (s + 1) + 1 + x], a = x >= c ? px[y * s + x - c] : 0, u = y ? px[(y - 1) * s + x] : 0, q = x >= c && y ? px[(y - 1) * s + x - c] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const e = a + u - q, A = Math.abs(e - a), B = Math.abs(e - u), C = Math.abs(e - q); p = A <= B && A <= C ? a : B <= C ? u : q; } px[y * s + x] = (v + p) & 255; } }
  return { w, h, at: (x, y) => { const i = y * s + x * c; return [px[i], px[i + 1], px[i + 2]]; } };
}
const lum = (p) => { const [r, g, b] = p.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };


const [D, index = new URL('../frames.json', import.meta.url), out] = process.argv.slice(2);
if (D) {
  const idx = JSON.parse(fs.readFileSync(index, 'utf8')); const rows = []; const hex = (p) => (p?.color ? [p.color.r, p.color.g, p.color.b].map((v) => Math.round(v * 255)) : null);
  for (const b of idx.boards.filter((x) => x.key.startsWith('V-CP'))) {
    const get = async (id, depth) => (await call('get_node', { document_id: D, page_id: b.page, id, ...(depth ? { depth } : {}) })).json;
    const cols = []; (function f(n) { if (/^Coluna/.test(n.name)) cols.push(n); else (n.children || []).forEach(f); })(await get(b.id, 3));
    for (const col of cols) {
      const n = await get(col.id); const fg = [];
      (function f(k, x, y, path) { for (const m of k.children || []) { const X = x + (m.x || 0), Y = y + (m.y || 0); if (m.name === 'Legenda' || m.name === 'Fundo' || m.name === 'Proteção de contraste' || /^Avatar/.test(m.name)) continue; const paint = hex([...(m.fills || []), ...(m.strokes || [])].find((q) => q.type === 'SOLID' && q.visible !== false)); if (m.type === 'TEXT' || /^Icon\//.test(m.name) || ['Progresso', 'Marcador', 'Posição'].includes(m.name)) fg.push({ id: m.id, name: m.name, type: m.type, where: path, x: X, y: Y, w: m.width ?? m.w, h: m.height ?? m.h, color: paint || [255, 255, 255] }); else f(m, X, Y, /^(Capa|Miniatura|Vídeo)/.test(m.name) ? m.name.split(' ')[0] : path); } })(n, 0, 0, '');
      await call('batch_update', { document_id: D, page_id: b.page, operations: JSON.stringify(fg.map((k) => ({ id: k.id, props: { opacity: 0 } }))) });
      const img = png(Buffer.from((await call('export_image', { document_id: D, page_id: b.page, ids: [col.id], format: 'PNG', scale: 2 })).images[0], 'base64'));
      if (out) fs.writeFileSync(`${out}/${b.key}-${col.name.split(' ')[1]}.png`, Buffer.from((await call('export_image', { document_id: D, page_id: b.page, ids: [col.id], format: 'PNG', scale: 1 })).images[0], 'base64'));
      const s = img.w / (n.width ?? n.w);
      // The rounded corner of the cover shows the page behind the first pixels of the progress bar, so they are skipped.
      for (const k of fg) { if (k.name === 'Progresso') { k.x += 20; k.w -= 20; } let worst = 99; for (let y = Math.ceil(k.y * s) + 1; y < (k.y + k.h) * s - 1; y++) for (let x = Math.ceil(k.x * s) + 1; x < (k.x + k.w) * s - 1; x++) if (x < img.w && y < img.h) worst = Math.min(worst, ratio(k.color, img.at(x, y))); rows.push({ theme: b.theme || b.key, cover: col.name.split(' ')[1], where: k.where, kind: k.type === 'TEXT' ? 'text' : 'control', name: k.name, color: k.color, min: +worst.toFixed(2) }); }
    }
  }
  const g = {}; for (const r of rows) { const k = `${r.where} · ${r.kind} · ${r.name}`; ((g[k] ||= {})[r.cover] = Math.min(g[k][r.cover] ?? 99, r.min)); }
  console.table(g); console.log('text', Math.min(...rows.filter((r) => r.kind === 'text').map((r) => r.min)), 'control', Math.min(...rows.filter((r) => r.kind === 'control').map((r) => r.min)), rows.length);
}
