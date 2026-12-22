// Draws the atlas in the running OpenPencil app and writes previews and the frame index.
//   node build.mjs <file.fig> [--batches=1,2] [--only=A01,S05] [--previews=dir] [--checks]
// The target must be a new path. An existing document is never overwritten.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { call } from './mcp.mjs';
import { G, PRE, REG, libraryJsx, tx, fr, c, cmp, ic, TOK, row, col, logo } from './ui.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2); const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const target = path.resolve(args.find((a) => !a.startsWith('--')) || '');
const batches = opt('batches', '1').split(',').filter(Boolean).map(Number); const only = opt('only', '')?.split(',').filter(Boolean);
const previews = opt('previews', ''); const checks = args.includes('--checks');
const reuse = opt('reuse', '');
if (!reuse && (!target.endsWith('.fig') || fs.existsSync(target))) throw new Error(`Give a new .fig path (exists: ${fs.existsSync(target)})`);
export const ST = { fundador: ['Decidido pelo Renzo', 'success', 'successSurface'], aprovado: ['Referência aprovada', 'success', 'successSurface'], proposta: ['Proposta', 'link', 'tint'], pendente: ['Decisão pendente', 'bestInk', 'bestSurface'], 'pós-MVP': ['Depois do MVP', 'secondary', 'raised'], conceito: ['Conceito, fora do MVP', 'secondary', 'raised'] };
// Batches 5 (concept) and 6 (deferred) get their own pages, so nobody reads them as part of the MVP.
const BATCH = (b) => (b === 6 ? { page: 'Depois do MVP', dir: 'later', sub: 'Depois do MVP, fora da navegação principal' } : b === 5 ? { page: 'Conceito infantil', dir: 'concept', sub: 'Conceito, fora do MVP' } : { page: `Lote ${b}`, dir: `batch-${b}`, sub: `Lote ${b}` });
const KIND = { screen: 'Tela', state: 'Estado', sheet: 'Folha', dialog: 'Diálogo' };
const mods = []; for (const b of batches) mods.push(await import(`./batch${b}.mjs`));
const T0 = Date.now(); const log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1), ...a);
async function create() {
  // The app can answer late on the first save, so look for the tab before giving up.
  try { return (await call('create_document', { path: target })).json.target; } catch (e) {
    for (let i = 0; i < 10; i++) { const d = (await call('list_documents')).json.documents.find((q) => q.path && path.resolve(q.path) === target); if (d) return { documentId: d.id, pageId: d.current_page_id }; await new Promise((r) => setTimeout(r, 1000)); }
    throw e;
  }
}
const doc = reuse ? { documentId: reuse } : await create(); const D = doc.documentId; log('doc', D);
const page = async (name) => {
  if (reuse) { const p = (await call('list_pages', { document_id: D })).json; const hit = (p.pages || p).find((q) => q.name === name); if (hit) { const kids = (await call('get_page_tree', { document_id: D, page_id: hit.id, depth: 1 })).json.children || []; if (kids.length) await call('delete_nodes', { document_id: D, page_id: hit.id, ids: kids.map((k) => k.id) }); return hit.id; } } const r = await call('create_page', { document_id: D, name }); return r.json.id || r.json.pageId; };
const warnings = [];
async function render(pg, jsx, x, y, label) {
  try {
    const r = await call('render', { document_id: D, page_id: pg, jsx: `${PRE}return ${jsx}`, x, y });
    if (r.json.warnings) warnings.push([label, r.json.warnings]);
    return r.json.id;
  } catch (e) { fs.writeFileSync(path.join(process.env.TEMP, 'atlas-last-error.jsx'), jsx); throw new Error(`${label}: ${e.message}`); }
}
const bounds = async (pg, id) => (await call('get_bounds', { document_id: D, page_id: pg, ids: [id] }).catch(() => call('get_node', { document_id: D, page_id: pg, id, depth: 0 }))).json;
async function png(pg, ids, file, scale = 1) { const e = await call('export_image', { document_id: D, page_id: pg, ids, scale, maxEdge: 4096, format: /webp$/.test(file) ? 'WEBP' : 'PNG' }); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(e.images[0], 'base64')); }

// 1. Draw every screen once in memory. This also collects the icon components in use.
const themes = [['Claro', false], ['Escuro', true]]; const drawn = opt('theme', ''); // --theme=Escuro redraws one theme
 const list = [];
const names = new Map(); for (const m of mods) for (const s of m.screens) { if (names.has(s.id)) throw new Error(`duplicate ${s.id}`); names.set(s.id, s); if (!only.length || only.includes(s.id)) list.push(s); }
const { screen } = await import('./ui.mjs');
export const frameName = (s, th) => `${s.id} · ${s.title} · ${th}`;
for (const s of list) { const o = s.draw(); s.jsx = Object.fromEntries(themes.map(([th, dark]) => [th, screen(frameName(s, th), { ...o, dark })])); }
const extra = checks ? await import('./checks.mjs') : null; const checkBoards = extra ? extra.boards(names) : [];
for (const n of Object.keys(REG)) libraryJsx(n);

// 2. Components page.
await call('batch_update', { document_id: D, page_id: doc.pageId, operations: '[]' }).catch(() => {});
const PG = {};
if (!reuse) {
PG.lib = await page('01 · Componentes');
const icons = [...G.swaps.entries()];
await render(PG.lib, fr('Ícones em uso', `w={1600} flex="row" wrap gap={16} rowGap={16} p={32} bg=${c('board')} rounded={24}`, icons.map(([k, [n, col_, size]]) => `<Component name="${k}" flex="row">${ic(n, size, col_)}</Component>`).join('')), 0, 0, 'icons');
let y = 520; let x = 0; let rowH = 0;
for (const n of Object.keys(REG)) {
  const label = n.split('/')[1]; const single = !Object.keys(REG[n].axes).length;
  const id = await render(PG.lib, fr(`Componente · ${label}`, `flex="col" gap={14} p={28} rounded={24} bg=${c('surface')} stroke=${c('divider')} strokeWidth={1}`, `${tx(label, { size: 20, w: 700 })}${libraryJsx(n)}`), x, y, `component ${n}`);
  const b = await call('get_node', { document_id: D, page_id: PG.lib, id, depth: 0 }); const w = b.json.width ?? b.json.w ?? 460, h = b.json.height ?? b.json.h ?? 400;
  rowH = Math.max(rowH, h); x += w + 40; if (x > 2600) { x = 0; y += rowH + 40; rowH = 0; } void single;
}
const imgs = { turn: fs.readFileSync(path.join(here, '../../studio/turn.png')).toString('base64'), sune: fs.readFileSync(path.join(here, '../../studio/sune.png')).toString('base64') };
const tree = (await call('find_nodes', { document_id: D, page_id: PG.lib, name: 'IMG:' })).json; const nodes = tree.nodes || tree.results || tree;
for (const n of nodes) if (n.name.startsWith('IMG:')) await call('set_image_fill', { document_id: D, page_id: PG.lib, id: n.id, image_data: imgs[n.name.slice(4)], scale_mode: 'FIT' });
log('components', Object.keys(REG).length, 'icons', icons.length, 'images', nodes.length);
}

// A draft over an open document only needs the icons it lacks: ATLAS_ICONS=Draft3 node build.mjs --reuse=tab-7 --batches=3
if (reuse && process.env.ATLAS_ICONS) { const pg = await page(`Ícones ${process.env.ATLAS_ICONS}`); await render(pg, fr('Ícones em uso', `w={1600} flex="row" wrap gap={16} rowGap={16} p={32} bg=${c('board')}`, [...G.swaps.entries()].map(([k, [n, col_, size]]) => `<Component name="${k}" flex="row">${ic(n, size, col_)}</Component>`).join('')), 0, 0, 'icons'); log('draft icons', G.swaps.size); }

// 3. Boards of up to five screens.
const unresolved = new Set(); const index = []; const boardsOut = [];
const caption = (s) => { const [l, fg, bg] = ST[s.st]; return col(`${row(`${tx(s.id, { size: 20, w: 700 })}${fr('Situação', `px={9} py={4} rounded={8} bg=${c(bg)} flex="row"`, tx(l, { size: 12, w: 650, color: fg }))}${tx(KIND[s.kind], { size: 13, color: 'secondary' })}`, { gap: 10 })}${tx(s.title, { size: 17, w: 600, fill: true })}`, { gap: 4, name: 'Legenda', w: 390 }); };
const board = (name, title, sub, cells, dark) => fr(name, `${dark ? 'mode={dk} ' : ''}flex="col" gap={28} p={48} bg=${c('board')}`, `${row(`${logo(34)}${col(`${tx(title, { size: 26, w: 700 })}${tx(sub, { size: 15, color: 'secondary' })}`, { w: 'hug', gap: 2 })}`, { w: 'hug', gap: 14, name: 'Título do painel' })}${row(cells, { w: 'hug', gap: 40, items: 'start', name: 'Telas' })}`);
// Screens shorter than the viewport become fixed, so bars and centred states reach the bottom edge.
async function settle(pg, id) {
  const t = (await call('get_node', { document_id: D, page_id: pg, id, depth: 4 })).json; const ops = [];
  (function walk(n) { if (/^[A-Z]+\d+[a-z]? · /.test(n.name || '')) { const h = n.height ?? n.h; if (h <= 844.5) ops.push({ id: n.id, props: { sizing_vertical: 'FIXED' } }); return; } (n.children || []).forEach(walk); })(t);
  if (ops.length) await call('batch_update', { document_id: D, page_id: pg, operations: JSON.stringify(ops) });
}
// Inspection layer: reads the real rectangle of each named control and draws it, with its size, over the screen.
const touchSizes = [];
async function inspect(pg, id, wanted) {
  const t = (await call('get_node', { document_id: D, page_id: pg, id, depth: 4 })).json; const screens_ = [];
  (function walk(n) { if (/^[A-Z]+\d+ · /.test(n.name || '')) { screens_.push(n); return; } (n.children || []).forEach(walk); })(t);
  for (const s of screens_) {
    const full = (await call('get_node', { document_id: D, page_id: pg, id: s.id })).json; const hits = [];
    (function walk(n, x, y) { for (const k of n.children || []) { if (k.visible === false) continue; const kx = x + (k.x || 0), ky = y + (k.y || 0); if (k.type !== 'TEXT' && wanted.includes(k.name)) hits.push([k.name, kx, ky, k.width ?? k.w, k.height ?? k.h]); walk(k, kx, ky); } })(full, 0, 0);
    for (const [n, x, y, w, h] of hits) touchSizes.push({ frame: s.name, control: n, x: +x.toFixed(1), y: +y.toFixed(1), w: +w.toFixed(1), h: +h.toFixed(1) });
    if (hits.length) await call('render', { document_id: D, page_id: pg, parent_id: s.id, x: 0, y: 0, jsx: `${PRE}return <Frame name="Inspeção · área de toque" position="absolute" x={0} y={0} w={${s.width ?? s.w}} h={${s.height ?? s.h}}>${hits.map(([n, x, y, w, h]) => `<Frame name="${n} · ${Math.round(w)} × ${Math.round(h)}" position="absolute" x={${x}} y={${y}} w={${w}} h={${h}} bg="#E0007A2E" stroke="#E0007A" strokeWidth={1.5} flex="row"></Frame><Frame name="Medida" position="absolute" x={${h > 70 ? x + w / 2 - 25 : x + w + 70 < (s.width ?? s.w) && n !== 'Responder' ? x + w + 4 : n === 'Responder' ? x + w + 58 : Math.max(2, Math.min(x, (s.width ?? s.w) - 64))}} y={${h <= 70 && x + w + 70 < (s.width ?? s.w) ? y + h / 2 - 8.5 : y - 21}} h={17} px={5} rounded={4} bg="#E0007A" flex="row" items="center"><Text font="Inter" size={11} weight={700} color="#FFFFFF">${Math.round(w)} × ${Math.round(h)}</Text></Frame>`).join('')}</Frame>` });
  }
}
async function putBoards(pg, defs) {
  let by = 0;
  for (const b of defs) {
    const id = await render(pg, b.jsx, 0, by, b.name); await settle(pg, id); const n = (await call('get_node', { document_id: D, page_id: pg, id, depth: 2 })).json;
    by += (n.height ?? n.h ?? 1100) + 120; b.id = id; b.page = pg; boardsOut.push(b);
    if (b.touch) await inspect(pg, id, b.touch);
    if (previews) await png(pg, [id], path.join(previews, b.file));
  }
}
for (const [i, m] of mods.entries()) for (const [th, dark] of themes) {
  if (drawn && drawn !== th) continue;
  const defs = [];
  for (const [g, title] of m.groups) {
    const ss = list.filter((s) => s.batch === batches[i] && (s.grp || s.id.replace(/\d+$/, '')) === g); const n = Math.ceil(ss.length / 5);
    for (let k = 0; k < n; k++) { const part = ss.slice(k * 5, k * 5 + 5); const nm = `${batches[i] === 6 ? 'PM-' : ''}${g}-${k + 1}`;
      defs.push({ key: nm, batch: batches[i], theme: th, title, screens: part, name: `Painel ${nm} · ${title} · ${th}`, file: `${BATCH(batches[i]).dir}/${dark ? 'dark' : 'light'}/${nm}.webp`,
        jsx: board(`Painel ${nm} · ${title} · ${th}`, title, `${BATCH(batches[i]).sub} · Painel ${nm} · ${th}`, part.map((s) => col(caption(s) + s.jsx[th], { gap: 14, w: 'hug', name: `Coluna ${s.id}` })).join(''), dark) }); }
  }
  if (!defs.length) continue;
  const pg = await page(`${BATCH(batches[i]).page} · ${th}`); PG[`${batches[i]}${th}`] = pg; await putBoards(pg, defs); log('batch', batches[i], th, defs.length, 'boards');
}
if (checkBoards.length) { const pg = await page('Verificações'); await putBoards(pg, checkBoards.map((b) => ({ ...b, name: `Painel ${b.key} · ${b.title}`, file: `checks/${b.key}.webp`, jsx: board(`Painel ${b.key} · ${b.title}`, b.title, b.sub, b.cells.join(''), b.dark) }))); log('checks', checkBoards.length); }

if (args.includes('--map')) {
  const M = await import('./map.mjs'); const mvp = mods.filter((_, i) => batches[i] < 5); const pg = await page('Mapa de navegação'); const at = {}; const cs = M.cards(mvp);
  await render(pg, col(`${tx('Mapa de navegação', { size: 40, w: 700 })}${tx('Cada seta junta três ou mais caminhos entre áreas. Os caminhos tela a tela estão em navigation.md. O que ficou para depois do MVP não aparece aqui.', { size: 18, color: 'secondary' })}`, { w: 'hug', gap: 8 }), 0, 0, 'map title');
  for (const k of cs) at[k.g] = { id: await render(pg, k.jsx, k.x, k.y, `area ${k.g}`), x: k.x };
  const es = M.edges(mvp); for (const [a, b] of es) await call('create_connector', { document_id: D, page_id: pg, start: { id: at[a].id, magnet: at[b].x >= at[a].x ? 'RIGHT' : 'LEFT' }, end: { id: at[b].id, magnet: at[b].x > at[a].x ? 'LEFT' : 'RIGHT' }, line_type: 'ELBOWED' });
  log('map', cs.length, 'areas', es.length, 'connectors');
}

// 4. Index: ids and measured geometry straight from the document.
const pages = [...new Set(boardsOut.map((b) => b.page))]; const issues = [];
for (const b of boardsOut) {
  const t = (await call('get_node', { document_id: D, page_id: b.page, id: b.id, depth: 4 })).json;
  const walk = (n, f, up = []) => { f(n, up); for (const k of n.children || []) walk(k, f, [n, ...up]); };
  walk(t, (n) => { const m = /^([A-Z]+\d+[a-z]?) · .+ · (Claro|Escuro|.+)$/.exec(n.name || ''); if (n.type === 'FRAME' && m && !/^Painel|^Coluna/.test(n.name)) index.push({ id: m[1], frame: n.name, node: n.id, w: n.width ?? n.w, h: n.height ?? n.h, board: b.key, page: b.page, preview: b.file }); });
}
log('frames', index.length); void pages; void issues;
for (const s of names.values()) for (const k of [...(s.from || []), ...(s.to || [])]) if (k !== 'EXT' && !names.has(k)) unresolved.add(`${s.id}>${k}`);
if (unresolved.size) console.log('unresolved links', [...unresolved].join(' '));
const outside = [...names.values()].filter((s) => s.batch < 5).flatMap((s) => [...(s.from || []), ...(s.to || [])].filter((k) => names.get(k)?.batch >= 5).map((k) => `${s.id}>${k}`)); console.log('MVP links to deferred or concept frames', outside.join(' ') || 'none');
if (!reuse) { await call('save_document', { document_id: D }); log('saved', fs.statSync(target).size); }
if (touchSizes.length) console.log('touch', JSON.stringify(touchSizes));
fs.writeFileSync(opt('index', path.join(process.env.TEMP, 'atlas-index.json')), JSON.stringify({ document: D, pages: PG, boards: boardsOut.map(({ jsx, screens, cells, ...b }) => b), frames: index, touch: touchSizes }, null, 1));
for (const [l, w] of warnings.slice(0, 20)) console.log('WARN', l, JSON.stringify(w).slice(0, 300)); console.log('warnings', warnings.length);
void TOK; void cmp; void bounds;
