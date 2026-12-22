// Area map: one card per area with its main screens, joined by connectors. Screen-level links are in navigation.md.
import { tx, fr, row, col, c, ic, icTile } from './ui.mjs';
const POS = { N: [0, 1, 'home'], A: [0, 0, 'lock'], O: [0, 2, 'sparkle'], H: [1, 0, 'comment'], C: [1, 1, 'edit'], P: [1, 2, 'profile'], S: [1, 3, 'settings'], E: [2, 0, 'explore'], K: [2, 1, 'people'], I: [2, 2, 'inbox'], T: [2, 3, 'timer'], L: [3, 0, 'learn'], W: [3, 1, 'globe'], G: [3, 2, 'chart'], Q: [3, 3, 'history'], R: [4, 0, 'flag'], M: [4, 1, 'shield'], D: [4, 2, 'upload'], Y: [4, 3, 'cloud'], GOL: [5, 1, 'target'], BAD: [5, 2, 'cup'], U: [5, 0, 'question'], F: [0, 3, 'people'] };
const grp = (s) => s.grp || s.id.replace(/\d+$/, '');
export function cards(mods) {
  const out = [];
  for (const m of mods) for (const [g, title] of m.groups) { const [cx, cy, icon] = POS[g]; const ss = m.screens.filter((s) => grp(s) === g); const main = ss.filter((s) => s.kind === 'screen'); const l = (main.length ? main : ss).slice(0, 7);
    out.push({ g, x: cx * 560, y: cy * 460 + 220, jsx: fr(`Área ${g} · ${title}`, `w={330} flex="col" gap={12} p={20} rounded={22} bg=${c('surface')} stroke=${c('divider')} strokeWidth={1}`, `${row(`${icTile(icon, { size: 44 })}${col(`${tx(title, { size: 18, w: 700, fill: true })}${tx(`${ss.length} telas e estados`, { size: 13, color: 'secondary' })}`, { w: 'grow', gap: 2 })}`, { gap: 12 })}${col(l.map((s) => row(`${tx(s.id, { size: 13, w: 700, color: 'link', extra: 'w={48}' })}${tx(s.title, { size: 14, fill: true })}`, { gap: 6 })).join(''), { gap: 6, name: 'Telas principais' })}`) }); }
  return out;
}
export function edges(mods, min = 3) {
  const n = new Map(); const ids = new Map(mods.flatMap((m) => m.screens.map((s) => [s.id, grp(s)]))); const area = (id) => ids.get(id); const seen = new Set();
  for (const m of mods) for (const s of m.screens) { for (const k of s.to || []) seen.add(`${s.id}>${k}`); for (const k of s.from || []) seen.add(`${k}>${s.id}`); }
  for (const e of seen) { const [a, b] = e.split('>'); if (!ids.has(a) || !ids.has(b) || area(a) === area(b)) continue; const k = `${area(a)}>${area(b)}`; n.set(k, (n.get(k) || 0) + 1); }
  return [...n].filter(([, v]) => v >= min).map(([k, v]) => [...k.split('>'), v]);
}
void ic;
