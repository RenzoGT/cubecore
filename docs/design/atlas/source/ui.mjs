// Atlas atoms. Every control is a component instance on the canvas. In "raw" mode the same
// definition is drawn as plain frames, which lets the large-text checks scale every label.
import * as S from '../../social/source/ui.mjs';
import { scalePath } from '../../social/source/pathscale.mjs';
import { avatarSvg, bannerSvg } from '../../social/source/art.mjs';
import { EN } from './en.mjs';
export const P = S.P;
// The approved yellow has 1.7:1 on white, so the light theme draws the active-tab line in a darker amber.
export const TOK = { ...S.TOK, tabMark: ['#A86B00', '#FFBE17'], focus: ['#00699D', '#82D1FD'], keyboard: ['#D3DAE0', '#1B2834'], key: ['#FFFFFF', '#3A4A58'], keyAlt: ['#B4BEC7', '#283642'] };
export const PRE = `const t = defineVars('Three faces', {${Object.entries(TOK).map(([k, v]) => `'Color/${k}':'${v[0]}'`).join(',')}}, { mode: 'Light' })
const dk = defineMode(t, 'Dark', {${Object.entries(TOK).map(([k, v]) => `'Color/${k}':'${v[1]}'`).join(',')}})
`;
export const G = { scale: 1, lang: 'pt', w: 390, raw: false, missing: new Set(), swaps: new Map() };
export const c = S.c;
const ICONS = { ...S.ICONS, menu: 'M4 7h16M4 12h16M4 17h16', left: 'M15 5l-7 7 7 7',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z', globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM11 18.5h2', laptop: 'M5 5h14v10H5ZM2 19h20',
  key: 'M14 9a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12.5 12.5 20 20m-3-3 2-2', logout: 'M10 4H5v16h5M9 12h12m-4-4 4 4-4 4',
  filter: 'M3 6h18M6 12h12M10 18h4', target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16.5 12a4.500 4.500 0 1 1-9 0 4.500 4.500 0 1 1 9 0Z',
  calendar: 'M4 5h16v16H4ZM4 10h16M8 2v5M16 2v5', pin: 'M12 22C6 15 5 12 5 9a7 7 0 0 1 14 0c0 3-1 6-7 13ZM14.5 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  file: 'M6 2h8l5 5v15H6ZM14 2v6h5', upload: 'M12 21V9m-5 5 5-5 5 5M4 3h16', database: 'M20 6c0 2-3.5 3-8 3S4 8 4 6s3.500-3 8-3 8 1 8 3ZM4 6v12c0 2 3.5 3 8 3s8-1 8-3V6M4 12c0 2 3.5 3 8 3s8-1 8-3',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', moon: 'M20 14A8.500 8.500 0 0 1 10 4a8.500 8.500 0 1 0 10 10Z',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9Z', hand: 'M8 12V5a1.500 1.500 0 0 1 3 0v6V3.500a1.500 1.500 0 0 1 3 0V11V5a1.500 1.500 0 0 1 3 0v9a7 7 0 0 1-7 7c-3 0-4-1-6-4l-2-4a1.500 1.500 0 0 1 2.500-1.500Z',
  stepBack: 'M18 5 8 12l10 7ZM5 5v14', stepNext: 'M6 5l10 7-10 7ZM19 5v14', swap: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4', reply: 'M9 6 4 11l5 5M4 11h9q7 0 7 8', at: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 8v5.500a2.500 2.500 0 0 0 5 0V12a9 9 0 1 0-4 7.500', note: 'M5 3h14v12l-6 6H5ZM19 15h-6v6M9 8h6M9 12h3' };
const FILLED = new Set(['play', 'pause', 'stepNext', 'stepBack']);
// The app fills nested contours that are closed with Z, so each one is closed by a line back to its start.
const openPath = (d) => { let at = ''; return d.replace(/M(-?[\d.]+)[ ,]?(-?[\d.]+)|Z/g, (m, x, y) => (m === 'Z' ? `L${at}` : ((at = `${x} ${y}`), m))); };
export function ic(name, size = 24, color = 'ink', sw, extra = '') {
  if (!ICONS[name]) throw new Error(`icon ${name}`);
  const d = scalePath(openPath(ICONS[name]), size / 24); const w = Math.min(sw ?? (name === 'more' ? 3.5 : 1.85), size < 20 && name !== 'more' ? 0.7 + size * 0.055 : 9);
  if (FILLED.has(name) && !name.startsWith('step')) return `<Vector name="Icon/${name}" w={${size}} h={${size}} d="${d}" bg=${c(color)} ${extra}/>`;
  return `<Vector name="Icon/${name}" w={${size}} h={${size}} d="${d}" stroke=${c(color)} strokeWidth={${w}} strokeCap="round" strokeJoin="round" ${extra}/>`;
}
export const L = (s) => { s = String(s); if (G.lang !== 'en' || !/[A-Za-zÀ-ú]{2}/.test(s)) return s; if (EN[s] === undefined) { G.missing.add(s); return s; } return EN[s]; };
const esc = (s) => String(s).replace(/[{}<>]/g, (m) => ({ '{': '&#123;', '}': '&#125;', '<': '&lt;', '>': '&gt;' }[m]));
const textAttrs = ({ size = 15, w = 400, color = 'ink', ls, lh, align, name, fill, tnum, maxLines, strike, extra = '' } = {}) => {
  const k = Math.round(size * G.scale * 10) / 10; const lsv = ls ?? (size >= 28 ? '-4.5%' : size >= 18 ? '-3%' : '-1.5%');
  return `${name ? ` name="${name}"` : ''} font="Inter" size={${k}} weight={${w}} color=${c(color)} letterSpacing="${lsv}"${lh ? ` lineHeight="${lh}"` : ''}${align ? ` textAlign="${align}"` : ''}${fill ? ' w="fill"' : ''}${tnum ? ' fontFeatures={{tnum:true}}' : ''}${maxLines ? ` maxLines={${maxLines}} truncate` : ''}${strike ? ' textDecoration="line-through"' : ''} ${extra}`;
};
export const tx = (s, o = {}) => `<Text${textAttrs(o)}>${esc(L(s))}</Text>`;
// An empty auto-layout frame would default to 100 px, so it always gets an explicit size.
export const fr = (name, attrs, inner = '') => `<Frame name="${name}" ${attrs}${!inner && !/\b(h|minH)=/.test(attrs) ? ' h={1}' : ''}${/flex=|\bh=/.test(attrs) ? '' : ' flex="row"'}>${inner}</Frame>`;
// At 200% text, rows marked `wrap` break into lines instead of running off the screen.
export const big = () => G.scale > 1.5;
export const row = (inner, { gap = 8, items = 'center', justify = 'start', name = 'Linha', w = 'fill', extra = '', wrap } = {}) => fr(name, `w="${w}"${wrap && big() ? ` wrap rowGap={6}` : ''} flex="row" items="${items}" justify="${justify}" gap={${gap}} ${extra}`, inner);
export const col = (inner, { gap = 0, name = 'Grupo', w = 'fill', items, extra = '' } = {}) => fr(name, `${w === 'grow' ? 'grow={1}' : `w="${w}"`} flex="col" gap={${gap}} ${items ? `items="${items}"` : ''} ${extra}`, inner);
export const sp = (h) => `<Frame name="Espaço" w={1} h={${h}} />`;
export const spacer = '<Frame name="Espaçador" grow={1} h={1} />';
export const vspacer = '<Frame name="Espaçador" w={1} grow={1} />';
export const div = () => `<Rectangle name="Divisória" w="fill" h={1} bg=${c('divider')} />`;
const H = (n) => (G.scale > 1 ? `minH={${n}}` : `h={${n}}`);

// ---------- component registry
export const REG = {};
const def = (name, o) => { REG[name] = { axes: {}, texts: {}, bools: {}, swaps: {}, ...o }; };
const swapKey = ([n, col_, size]) => { const k = `${process.env.ATLAS_ICONS || 'Icon'}/${n}/${col_}/${size}`; G.swaps.set(k, [n, col_, size]); return k; };
const tools = (d, mode, texts, bools, swaps) => ({
  T: (p, o = {}) => (mode === 'lib' ? `<Text name="${p}"${textAttrs(o)} text={property('${p}', ${JSON.stringify(d.texts[p])})} />` : `<Text name="${p}"${textAttrs(o)}>${esc(L(texts[p] ?? d.texts[p]))}</Text>`),
  show: (p, name, attrs, inner) => (mode === 'lib' ? `<Frame name="${name}" ${attrs} visible={property('${p}', ${d.bools[p]})}>${inner}</Frame>` : (bools[p] ?? d.bools[p]) ? fr(name, attrs, inner) : ''),
  I: (p) => (mode === 'lib' ? `<Instance name="${p}" of={property('${p}', '${swapKey(d.swaps[p])}')} />` : ic(...((s) => [s[0], s[2], s[1]])(swaps[p] ?? d.swaps[p]))),
});
export function cmp(name, variant = {}, { texts = {}, bools = {}, swaps = {}, w, h, extra = '', layer } = {}) {
  const d = REG[name]; if (!d) throw new Error(`component ${name}`);
  const v = {}; for (const [a, opts] of Object.entries(d.axes)) { v[a] = variant[a] ?? opts[0]; if (!opts.includes(v[a])) throw new Error(`${name} ${a}=${v[a]}`); }
  const size = `${w ? (typeof w === 'number' ? ` w={${w}}` : w === 'grow' ? ' grow={1}' : ` w="${w}"`) : ''}${h ? ` h={${h}}` : ''}`;
  const label = layer || Object.values(texts)[0]; const nm = `${name.split('/')[1]}${label ? ` · ${String(label).slice(0, 40).replace(/"/g, '')}` : ''}`;
  if (G.raw || G.scale > 1) return `<Frame name="${nm}" ${d.attrs(v)}${size.replace(/ h=/, ' minH=')} ${extra}>${d.inner(v, tools(d, 'raw', texts, bools, swaps))}</Frame>`;
  const props = {};
  for (const [k, s] of Object.entries(texts)) { if (d.texts[k] === undefined) throw new Error(`${name}: text ${k}`); props[k] = L(s ?? ''); }
  for (const [k, b] of Object.entries(bools)) { if (d.bools[k] === undefined) throw new Error(`${name}: bool ${k}`); props[k] = !!b; }
  for (const [k, s] of Object.entries(swaps)) props[k] = swapKey(s);
  return `<Instance name="${nm}" of="Atlas/${name.split('/')[1]}"${Object.entries(v).map(([a, x]) => ` ${a}="${x}"`).join('')} properties={${JSON.stringify(props)}}${size} ${extra}/>`;
}
export function libraryJsx(name, i) {
  const d = REG[name]; let combos = [{}];
  for (const [a, opts] of Object.entries(d.axes)) combos = combos.flatMap((x) => opts.map((o) => ({ ...x, [a]: o })));
  const body = (v) => d.inner(v, tools(d, 'lib'));
  const wrap = d.wrap ? ` w={${d.wrap}} wrap rowGap={16}` : '';
  const only = Object.keys(d.axes).length === 0;
  const inner = combos.map((v) => `<Component name="${only ? `Atlas/${name.split('/')[1]}` : Object.entries(v).map((e) => e.join('=')).join(', ')}" ${d.attrs(v)}${d.w ? ` w={${d.w}}` : ''}>${body(v)}</Component>`).join('');
  return only ? inner : `<ComponentSet name="Atlas/${name.split('/')[1]}" flex="${d.wrap ? 'row' : 'col'}"${wrap} gap={16} p={20} items="start">${inner}</ComponentSet>`;
}

// ---------- definitions
const KIND = { Primário: ['primary', 'onPrimary'], Secundário: ['raised', 'ink'], Suave: ['tint', 'link'], Perigo: ['dangerSurface', 'danger'], Texto: ['#00000000', 'link'], Desativado: ['disabled', 'onDisabled'] };
def('C/Botão', { axes: { Tipo: Object.keys(KIND) }, texts: { Rótulo: 'Continuar' }, bools: { 'Mostrar ícone': false }, swaps: { Ícone: ['check', 'onPrimary', 20] }, w: 350,
  attrs: (v) => `${H(52)} rounded={15} bg=${c(KIND[v.Tipo][0])}${v.Tipo === 'Secundário' ? ` stroke=${c('divider')} strokeWidth={1}` : ''} flex="row" justify="center" items="center" gap={9} px={14}${big() ? ' py={8}' : ''}`,
  inner: (v, { T, show, I }) => `${show('Mostrar ícone', 'Espaço do ícone', 'flex="row"', I('Ícone'))}${T('Rótulo', { size: 16, w: 650, color: KIND[v.Tipo][1], ls: '-2%', ...(big() ? { fill: true, align: 'center' } : {}) })}` });
def('C/Botão compacto', { axes: { Tipo: ['Primário', 'Secundário', 'Suave', 'Perigo'] }, texts: { Rótulo: 'Seguir' },
  attrs: (v) => `${H(44)} flex="row" items="center" justify="center"`,
  inner: (v, { T }) => fr('Fundo', `${H(big() ? 44 : 34)} px={14} rounded={11} bg=${c(KIND[v.Tipo][0])} flex="row" items="center" justify="center"`, T('Rótulo', { size: 14, w: 650, color: KIND[v.Tipo][1] })) });
export const provider = (v) => (v === 'Google' ? `<svg name="Google" w={20} h={20} viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>`
  : `<Vector name="Apple" w={20} h={20} d="${scalePath('M17.05 20.28c-.98.95-2.05.8-3.08.35-1.090-.46-2.090-.48-3.240 0-1.440.62-2.200.44-3.060-.35C2.790 15.250 3.510 7.590 9.050 7.310c1.350.07 2.290.74 3.080.8 1.180-.24 2.310-.93 3.570-.84 1.510.12 2.650.72 3.400 1.800-3.120 1.870-2.380 5.980.48 7.130-.57 1.500-1.310 2.990-2.540 4.090zM12.030 7.250c-.15-2.230 1.660-4.070 3.740-4.250.29 2.580-2.340 4.500-3.740 4.250z', 20 / 24)}" bg=${c('ink')} />`);
def('C/Entrar com provedor', { axes: { Provedor: ['Google', 'Apple'] }, texts: { Rótulo: 'Continuar com Google' }, w: 350,
  attrs: () => `${H(52)} rounded={15} bg=${c('surface')} stroke=${c('stroke')} strokeWidth={1} flex="row" justify="center" items="center" gap={10} px={14}${big() ? ' py={8}' : ''}`,
  inner: (v, { T }) => provider(v.Provedor) + T('Rótulo', { size: 16, w: 650, ls: '-2%', ...(big() ? { fill: true, align: 'center' } : {}) }) });
const CHIP = { Suave: ['tint', 'link'], Recorde: ['bestSurface', 'bestInk'], Neutro: ['raised', 'ink'], Sucesso: ['successSurface', 'success'], Perigo: ['dangerSurface', 'danger'], Contorno: ['surface', 'ink'] };
def('C/Marcador', { axes: { Tipo: Object.keys(CHIP) }, texts: { Rótulo: 'Timer' }, bools: { 'Mostrar ícone': false }, swaps: { Ícone: ['check', 'ink', 13] },
  attrs: (v) => `flex="row" items="center" gap={5} px={9} py={4} rounded={8} bg=${c(CHIP[v.Tipo][0])}${v.Tipo === 'Contorno' ? ` stroke=${c('divider')} strokeWidth={1}` : ''}`,
  inner: (v, { T, show, I }) => `${show('Mostrar ícone', 'Espaço do ícone', 'flex="row"', I('Ícone'))}${T('Rótulo', { size: 12, w: 650, color: CHIP[v.Tipo][1], ls: '-1%' })}` });
def('C/Filtro', { axes: { Estado: ['Inativo', 'Ativo'] }, texts: { Rótulo: '3×3' },
  attrs: () => `${H(44)} flex="row" items="center"`,
  inner: (v, { T }) => fr('Fundo', `${H(36)} px={14} rounded={18} ${v.Estado === 'Ativo' ? '' : `strokeWidth={1} stroke=${c('divider')}`} bg=${c(v.Estado === 'Ativo' ? 'primary' : 'raised')} flex="row" items="center"`, T('Rótulo', { size: 14, w: 600, color: v.Estado === 'Ativo' ? 'onPrimary' : 'ink' })) });
const NOT = { Neutro: ['raised', 'ink'], Informação: ['tint', 'link'], Sucesso: ['successSurface', 'success'], Erro: ['dangerSurface', 'danger'], Atenção: ['bestSurface', 'bestInk'] };
def('C/Aviso', { axes: { Tipo: Object.keys(NOT) }, texts: { Texto: 'Seus treinos continuam privados.', Ação: 'Ver' }, bools: { 'Mostrar ação': false }, swaps: { Ícone: ['info', 'secondary', 20] }, w: 350,
  attrs: (v) => `flex="row" items="center" gap={10} px={14} py={4} rounded={14} bg=${c(NOT[v.Tipo][0])}`,
  inner: (v, { T, show, I }) => `${I('Ícone')}${fr('Mensagem', 'grow={1} flex="col" py={8}', T('Texto', { size: 13, w: 500, color: NOT[v.Tipo][1], fill: true, lh: '145%' }))}${show('Mostrar ação', 'Ação', 'minW={44} h={44} flex="row" items="center" justify="center"', T('Ação', { size: 13, w: 700, color: 'link' }))}` });
def('C/Linha', { axes: { Tipo: ['Padrão', 'Perigo'] }, texts: { Título: 'Conta e segurança', Detalhe: 'Detalhe', Valor: 'Valor' }, bools: { 'Mostrar ícone': true, 'Mostrar detalhe': false, 'Mostrar valor': false, 'Mostrar ponto': false, 'Mostrar seta': true }, swaps: { Ícone: ['settings', 'ink', 20] }, w: 350,
  attrs: () => 'flex="row" items="center" gap={12} py={8} minH={56}',
  inner: (v, { T, show, I }) => `${show('Mostrar ícone', 'Ícone da linha', `w={40} h={40} rounded={12} bg=${c(v.Tipo === 'Perigo' ? 'dangerSurface' : 'raised')} flex="row" justify="center" items="center"`, I('Ícone'))}${fr('Textos', 'flex="col" grow={1} gap={2}', `${T('Título', { size: 15, w: 550, color: v.Tipo === 'Perigo' ? 'danger' : 'ink', fill: true })}${show('Mostrar detalhe', 'Detalhe', 'w="fill" flex="col"', T('Detalhe', { size: 13, color: 'secondary', fill: true, lh: '140%' }))}`)}${show('Mostrar valor', 'Valor', 'flex="row"', T('Valor', { size: 14, w: 500, color: 'secondary' }))}${show('Mostrar ponto', 'Ponto', 'flex="row"', '<Ellipse w={8} h={8} bg="#FA5B1C" />')}${show('Mostrar seta', 'Seta', 'flex="row"', ic('right', 20, 'secondary'))}` });
const sw = (on) => fr('Chave', `w={48} h={28} rounded={14} bg=${c(on ? 'link' : 'stroke')} px={3} flex="row" items="center" justify="${on ? 'end' : 'start'}"`, `<Ellipse w={22} h={22} bg=${c(on ? 'surface' : '#FFFFFF')} />`);
def('C/Interruptor', { axes: { Estado: ['Ligado', 'Desligado', 'Bloqueado'] }, texts: { Título: 'Usar inspeção', Detalhe: 'Detalhe' }, bools: { 'Mostrar detalhe': true }, w: 350,
  attrs: () => 'flex="row" items="center" gap={14} py={10} minH={56}',
  inner: (v, { T, show }) => `${fr('Textos', 'flex="col" grow={1} gap={2}', `${T('Título', { size: 15, w: 550, fill: true, color: v.Estado === 'Bloqueado' ? 'secondary' : 'ink' })}${show('Mostrar detalhe', 'Detalhe', 'w="fill" flex="col"', T('Detalhe', { size: 13, color: 'secondary', fill: true, lh: '140%' }))}`)}${v.Estado === 'Bloqueado' ? ic('lock', 20, 'secondary') : sw(v.Estado === 'Ligado')}` });
const dot = (on) => (on ? fr('Marcado', `w={22} h={22} rounded={11} bg=${c('link')} flex="row" justify="center" items="center"`, `<Ellipse w={8} h={8} bg=${c('surface')} />`) : `<Ellipse name="Desmarcado" w={22} h={22} stroke=${c('stroke')} strokeWidth={1.75} />`);
def('C/Escolha', { axes: { Estado: ['Inativa', 'Selecionada'] }, texts: { Título: 'Seguidores aprovados', Detalhe: 'Só quem você aprovou.' }, bools: { 'Mostrar detalhe': true, 'Mostrar ícone': false }, swaps: { Ícone: ['people', 'ink', 22] }, w: 350,
  attrs: (v) => `flex="row" items="center" gap={12} px={14} py={12} minH={52} rounded={15} bg=${c(v.Estado === 'Selecionada' ? 'tint' : '#00000000')} stroke=${c(v.Estado === 'Selecionada' ? 'link' : 'divider')} strokeWidth={1}`,
  inner: (v, { T, show, I }) => `${show('Mostrar ícone', 'Espaço do ícone', 'flex="row"', I('Ícone'))}${fr('Textos', 'flex="col" grow={1} gap={2}', `${T('Título', { size: 15, w: v.Estado === 'Selecionada' ? 650 : 550, color: v.Estado === 'Selecionada' ? 'link' : 'ink', fill: true })}${show('Mostrar detalhe', 'Detalhe', 'w="fill" flex="col"', T('Detalhe', { size: 13, color: 'secondary', fill: true, lh: '140%' }))}`)}${dot(v.Estado === 'Selecionada')}` });
def('C/Caixa de seleção', { axes: { Estado: ['Desmarcada', 'Marcada', 'Fixa'] }, texts: { Título: 'Método', Detalhe: 'Detalhe', Valor: 'CFOP' }, bools: { 'Mostrar detalhe': false, 'Mostrar valor': false }, w: 350,
  attrs: () => 'flex="row" items="center" gap={14} py={10} minH={52}',
  inner: (v, { T, show }) => `${fr('Textos', 'flex="col" grow={1} gap={2}', `${T('Título', { size: 15, w: 550, fill: true, lh: '140%' })}${show('Mostrar detalhe', 'Detalhe', 'w="fill" flex="col"', T('Detalhe', { size: 13, color: 'secondary', fill: true, lh: '140%' }))}`)}${show('Mostrar valor', 'Valor', 'flex="row"', T('Valor', { size: 15, w: 600, color: 'secondary', tnum: true }))}${v.Estado === 'Fixa' ? ic('lock', 20, 'secondary', 2) : v.Estado === 'Marcada' ? fr('Marca', `w={24} h={24} rounded={7} bg=${c('link')} flex="row" justify="center" items="center"`, ic('check', 16, 'surface', 2.6)) : fr('Marca', `w={24} h={24} rounded={7} stroke=${c('stroke')} strokeWidth={1.75}`)}` });
def('C/Campo', { axes: { Estado: ['Vazio', 'Preenchido', 'Foco', 'Erro', 'Bloqueado'] }, texts: { Rótulo: 'E-mail', Valor: 'ada@cubecore.example', Ajuda: 'Texto de ajuda' }, bools: { 'Mostrar ajuda': false, 'Mostrar ícone': false }, swaps: { Ícone: ['eye', 'secondary', 22] }, w: 350,
  attrs: () => 'flex="col" gap={7}',
  inner: (v, { T, show, I }) => `${T('Rótulo', { size: 14, w: 650 })}${fr('Entrada', `w="fill" ${H(50)} rounded={14} bg=${c(v.Estado === 'Bloqueado' ? 'disabled' : 'raised')} stroke=${c({ Erro: 'danger', Foco: 'focus' }[v.Estado] || 'divider')} strokeWidth={${v.Estado === 'Foco' || v.Estado === 'Erro' ? 2 : 1}} px={14} flex="row" items="center" gap={8}`, `${fr('Texto', 'grow={1} flex="row" items="center"', `${T('Valor', { size: 16, color: v.Estado === 'Vazio' ? 'secondary' : v.Estado === 'Bloqueado' ? 'onDisabled' : 'ink', maxLines: 1 })}${v.Estado === 'Foco' ? `<Rectangle name="Cursor" w={2} h={22} bg=${c('focus')} />` : ''}`)}${show('Mostrar ícone', 'Espaço do ícone', 'flex="row"', I('Ícone'))}`)}${show('Mostrar ajuda', 'Ajuda', 'w="fill" flex="col"', T('Ajuda', { size: 13, color: v.Estado === 'Erro' ? 'danger' : 'secondary', w: v.Estado === 'Erro' ? 550 : 400, fill: true, lh: '140%' }))}` });
def('C/Toast', { texts: { Texto: 'Alterações salvas', Ação: 'Desfazer' }, bools: { 'Mostrar ação': false }, swaps: { Ícone: ['check', 'surface', 20] }, w: 358,
  attrs: () => `flex="row" items="center" gap={10} px={16} py={4} rounded={16} bg=${c('ink')}`,
  inner: (v, { T, show, I }) => `${I('Ícone')}${fr('Mensagem', 'grow={1} flex="col" py={9}', T('Texto', { size: 14, w: 550, color: 'surface', fill: true }))}${show('Mostrar ação', 'Ação', 'minW={44} h={44} flex="row" items="center" justify="center"', T('Ação', { size: 14, w: 700, color: 'toastAction' }))}` });
const NAV = [['home', 'Início'], ['explore', 'Explorar'], ['timer', 'Timer'], ['learn', 'Aprender'], ['profile', 'Perfil']];
def('C/Barra de navegação', { axes: { Ativa: NAV.map((n) => n[1]) }, w: 390,
  attrs: () => `${H(78)} flex="row" px={5} pb={14} bg=${c('surface')} strokeWeights={{top:1}} stroke=${c('divider')}`,
  inner: (v) => NAV.map(([i, l]) => { const a = l === v.Ativa; return fr(l, 'grow={1} h="fill" flex="col" items="center" gap={4}', `<Rectangle name="Marca" w={30} h={3} roundedBL={4} roundedBR={4} bg=${c(a ? 'navMark' : '#00000000')} />${sp(4)}${ic(i, 24, a ? 'link' : 'secondary', a ? 2.35 : 1.85)}${tx(l, { size: G.navSize || 12, w: a ? 700 : 500, color: a ? 'link' : 'secondary', ls: '0%' })}`); }).join('') });
// Large text: five labels do not fit side by side, so the bar keeps the current area, the Timer in the centre and a menu with all five.
const near = (a) => NAV.find((n) => n[1] === (a === 'Timer' ? 'Início' : a)); const lt = (s, o) => tx(s, { size: G.scale > 1 ? 12 : 24, ls: '0%', ...o });
export const compactNav = () => big() || (G.scale > 1.2 && G.w < 360);
def('C/Barra de navegação ampliada', { axes: { Ativa: NAV.map((n) => n[1]) }, w: 390,
  attrs: () => `minH={96} flex="row" px={8} pb={14} bg=${c('surface')} strokeWeights={{top:1}} stroke=${c('divider')}`,
  inner: (v) => [near(v.Ativa), NAV[2], ['menu', 'Menu']].map(([i, l], k) => { const a = l === v.Ativa; return fr(l, `${k === 1 ? 'w={92}' : 'grow={1}'} minH={81} flex="col" items="center" gap={4}`, `<Rectangle name="Marca" w={44} h={4} roundedBL={4} roundedBR={4} bg=${c(a ? 'navMark' : '#00000000')} />${sp(4)}${ic(i, 30, a ? 'link' : 'secondary', a ? 2.6 : 2.1)}${lt(l, { w: a ? 700 : 500, color: a ? 'link' : 'secondary' })}`); }).join('') });
export const navSheet = (active) => ({ sheet: `${fr('Alça', 'w="fill" h={20} flex="row" justify="center" items="center"', `<Rectangle w={36} h={5} rounded={3} bg=${c('stroke')} />`)}${row(`${lt('Ir para', { w: 700, fill: true })}${iconBtn('close', 'Fechar', { color: 'secondary' })}`, { name: 'Título da folha' })}${col(NAV.map(([i, l]) => fr(l, `w="fill" minH={64} px={14} py={12} gap={16} rounded={16} flex="row" items="center" bg=${c(l === active ? 'tint' : '#00000000')}`, `${ic(i, 30, l === active ? 'link' : 'ink', 2.1)}${lt(l, { w: l === active ? 700 : 500, color: l === active ? 'link' : 'ink', fill: true })}${l === active ? ic('check', 26, 'link', 2.4) : ''}`)).join(''), { gap: 4, name: 'Todos os destinos' })}` });
export const logo = (size = 32) => S.logo(size);
def('C/Marca', { attrs: () => 'flex="row" items="center" gap={6}', inner: () => logo(32) + tx('CubeCore', { size: 23, w: 700, ls: '-5.5%' }) });
const flags = { Brasil: '<svg name="Brasil" w={28} h={20} viewBox="0 0 28 20"><rect width="28" height="20" rx="4" fill="#009C3B"/><path fill="#FFDF00" d="M14 2.600 25 10 14 17.400 3 10Z"/><circle cx="14" cy="10" r="4.300" fill="#002776"/><path fill="none" stroke="#FFFFFF" stroke-width="1" d="M9.900 9.200Q14 8 18.100 11.300"/></svg>',
  'Estados Unidos': `<svg name="Estados Unidos" w={28} h={20} viewBox="0 0 28 20"><rect width="28" height="20" rx="4" fill="#FFFFFF"/><path fill="#B22234" d="M4 0h20a4 4 0 0 1 4 2.860H0A4 4 0 0 1 4 0ZM0 5.710h28v2.860H0ZM0 11.430h28v2.860H0ZM0 17.140h28A4 4 0 0 1 24 20H4A4 4 0 0 1 0 17.140Z"/><path fill="#3C3B6E" d="M4 0h9v11.430H0V4A4 4 0 0 1 4 0Z"/><path fill="none" stroke="#FFFFFF" stroke-width="1.300" stroke-linecap="round" d="M3 3h.01M6.500 3h.01M10 3h.01M4.700 5.700h.01M8.300 5.700h.01M3 8.400h.01M6.500 8.400h.01M10 8.400h.01"/></svg>` };
def('C/Bandeira do idioma', { axes: { Idioma: Object.keys(flags) }, attrs: () => 'w={44} h={44} flex="row" justify="center" items="center"', inner: (v) => fr('Bandeira', `rounded={5} stroke=${c('divider')} strokeWidth={1}`, flags[v.Idioma]) });
const SIZES = [28, 32, 44, 56, 88];
def('C/Avatar', { axes: { Tamanho: SIZES.map(String), Pessoa: Object.values(P).map((x) => x.name) }, attrs: (v) => `w={${v.Tamanho}} h={${v.Tamanho}} rounded={${v.Tamanho / 2}} overflow="hidden"`, wrap: 560,
  inner: (v) => avatarSvg(Object.keys(P).find((k) => P[k].name === v.Pessoa)).replace('<svg ', `<svg w={${v.Tamanho}} h={${v.Tamanho}} `) });
def('C/Cubo', { axes: { Pose: ['Marca', 'Sune'] }, attrs: () => 'w={240} h={240} flex="row"', wrap: 560, inner: (v) => `<Rectangle name="IMG:${v.Pose === 'Marca' ? 'turn' : 'sune'}" w="fill" h="fill" bg="#00000000" />` });
const KB = { Texto: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] };
const kkey = (k, o = '') => fr(`Tecla ${k}`, `h={42} rounded={6} bg=${c('key')} flex="row" justify="center" items="center" ${o || 'grow={1}'}`, tx(k, { size: 19, w: 400, ls: '0%' }));
def('C/Teclado', { axes: { Tipo: ['Texto', 'Numérico'] }, w: 390, attrs: () => `flex="col" gap={9} px={4} pt={8} pb={30} bg=${c('keyboard')}`,
  inner: (v) => (v.Tipo === 'Texto' ? `${KB.Texto.map((r, i) => row([...r].map((k) => kkey(k)).join(''), { gap: 6, extra: `px={${[0, 18, 52][i]}}` })).join('')}${row(`${fr('123', `w={88} h={42} rounded={6} bg=${c('keyAlt')} flex="row" justify="center" items="center"`, tx('123', { size: 15 }))}${kkey('espaço')}${fr('Retorno', `w={88} h={42} rounded={6} bg=${c('keyAlt')} flex="row" justify="center" items="center"`, tx('retorno', { size: 15 }))}`, { gap: 6 })}`
    : [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', '⌫']].map((r) => row(r.map((k) => kkey(k)).join(''), { gap: 6 })).join('')) });

// ---------- shortcuts
export const btn = (l, { kind = 'Primário', icon, w = 'fill', h, disabled } = {}) => { const k = disabled ? 'Desativado' : kind; return cmp('C/Botão', { Tipo: k }, { texts: { Rótulo: l }, bools: { 'Mostrar ícone': !!icon }, ...(icon ? { swaps: { Ícone: [icon, KIND[k][1], 20] } } : {}), w, h }); };
export const btn2 = (l, o = {}) => btn(l, { kind: 'Secundário', ...o });
export const ghost = (l, o = {}) => btn(l, { kind: 'Texto', ...o });
export const mini = (l, kind = 'Primário') => cmp('C/Botão compacto', { Tipo: kind }, { texts: { Rótulo: l } });
export const chip = (l, { icon, kind = 'Suave' } = {}) => cmp('C/Marcador', { Tipo: kind }, { texts: { Rótulo: l }, bools: { 'Mostrar ícone': !!icon }, ...(icon ? { swaps: { Ícone: [icon, CHIP[kind][1], 13] } } : {}) });
export const pbChip = () => chip('Recorde pessoal', { icon: 'cup', kind: 'Recorde' });
export const filters = (l, on = 0) => fr('Filtros', `w="fill" flex="row" gap={8} ${G.scale > 1 || G.w < 360 ? 'wrap rowGap={0}' : 'overflow="hidden"'}`, l.map((x, i) => cmp('C/Filtro', { Estado: i === on || (Array.isArray(on) && on.includes(i)) ? 'Ativo' : 'Inativo' }, { texts: { Rótulo: x } })).join(''));
export const wrapFilters = (l, on = []) => fr('Opções', 'w="fill" flex="row" wrap gap={8} rowGap={0}', l.map((x, i) => cmp('C/Filtro', { Estado: on.includes(i) ? 'Ativo' : 'Inativo' }, { texts: { Rótulo: x } })).join(''));
export const notice = (s, { kind = 'Neutro', icon = 'info', action } = {}) => cmp('C/Aviso', { Tipo: kind }, { texts: { Texto: s, ...(action ? { Ação: action } : {}) }, bools: { 'Mostrar ação': !!action }, swaps: { Ícone: [icon, kind === 'Neutro' ? 'secondary' : NOT[kind][1], 20] }, w: 'fill' });
export const li = (l, { icon, detail, value, dot: d, arrow = true, danger } = {}) => cmp('C/Linha', { Tipo: danger ? 'Perigo' : 'Padrão' }, { texts: { Título: l, ...(detail ? { Detalhe: detail } : {}), ...(value ? { Valor: value } : {}) }, bools: { 'Mostrar ícone': !!icon, 'Mostrar detalhe': !!detail, 'Mostrar valor': !!value, 'Mostrar ponto': !!d, 'Mostrar seta': arrow }, ...(icon ? { swaps: { Ícone: [icon, danger ? 'danger' : 'ink', 20] } } : {}), w: 'fill' });
export const toggle = (l, on, detail) => cmp('C/Interruptor', { Estado: on === null ? 'Bloqueado' : on ? 'Ligado' : 'Desligado' }, { texts: { Título: l, ...(detail ? { Detalhe: detail } : {}) }, bools: { 'Mostrar detalhe': !!detail }, w: 'fill' });
export const radio = (l, on, { detail, icon } = {}) => cmp('C/Escolha', { Estado: on ? 'Selecionada' : 'Inativa' }, { texts: { Título: l, ...(detail ? { Detalhe: detail } : {}) }, bools: { 'Mostrar detalhe': !!detail, 'Mostrar ícone': !!icon }, ...(icon ? { swaps: { Ícone: [icon, on ? 'link' : 'ink', 22] } } : {}), w: 'fill' });
export const radios = (list) => col(list.map(([l, on, detail, icon]) => radio(l, on, { detail, icon })).join(''), { gap: 8, name: 'Opções' });
export const check = (l, state = false, { detail, value } = {}) => cmp('C/Caixa de seleção', { Estado: state === 'fixo' ? 'Fixa' : state ? 'Marcada' : 'Desmarcada' }, { texts: { Título: l, ...(detail ? { Detalhe: detail } : {}), ...(value ? { Valor: value } : {}) }, bools: { 'Mostrar detalhe': !!detail, 'Mostrar valor': !!value }, w: 'fill' });
export const field = (l, v, { state, help, icon } = {}) => cmp('C/Campo', { Estado: state || 'Preenchido' }, { texts: { Rótulo: l, Valor: v, ...(help ? { Ajuda: help } : {}) }, bools: { 'Mostrar ajuda': !!help, 'Mostrar ícone': !!icon }, ...(icon ? { swaps: { Ícone: [icon, 'secondary', 22] } } : {}), w: 'fill' });
// People without a portrait, { name, handle }, show their initials.
export const who_ = (k) => (typeof k === 'string' ? P[k] : k);
export const avatar = (k, s = 44) => typeof k !== 'string' ? fr(`Avatar · ${k.name}`, `w={${s}} h={${s}} rounded={${s / 2}} bg=${c('tint')} flex="row" justify="center" items="center"`, tx(k.name.split(' ').map((x) => x[0]).join(''), { size: Math.round(s * 0.34), w: 700, color: 'link' })) : `<Instance name="Avatar · ${P[k].name}" of="Atlas/Avatar" Tamanho="${SIZES.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a))}" Pessoa="${P[k].name}" />`;
export const cube = (s = 120, pose = 'Marca') => `<Instance name="Cubo · ${pose}" of="Atlas/Cubo" Pose="${pose}" w={${s}} h={${s}} />`;
export const flag = () => `<Instance name="Trocar idioma" of="Atlas/Bandeira do idioma" Idioma="${G.lang === 'en' ? 'Estados Unidos' : 'Brasil'}" />`;
export const kb = (t = 'Texto') => (G.scale > 1 ? cmpKeep('C/Teclado', { Tipo: t }) : cmp('C/Teclado', { Tipo: t }, { w: 'fill' }));
const cmpKeep = (n, v) => { const s = G.scale; G.scale = 1; const r = cmp(n, v, { w: 'fill' }); G.scale = s; return r; };
export const iconBtn = (i, l, { dot: d, color = 'ink', size = 22 } = {}) => fr(l, 'w={44} h={44} flex="row" justify="center" items="center"', `${ic(i, size, color)}${d ? `<Ellipse name="Novidade" position="absolute" x={26} y={9} w={10} h={10} bg="#FA5B1C" stroke=${c('surface')} strokeWidth={2} />` : ''}`);
export const h1 = (s, o = {}) => tx(s, { size: 28, w: 700, fill: true, lh: '115%', ...o });
export const h2 = (s, o = {}) => tx(s, { size: 20, w: 700, fill: true, lh: '125%', ...o });
export const h3 = (s, o = {}) => tx(s, { size: 17, w: 700, fill: true, ...o });
export const p = (s, o = {}) => tx(s, { size: 15, color: 'secondary', fill: true, lh: '150%', ...o });
export const small = (s, o = {}) => tx(s, { size: 13, color: 'secondary', fill: true, lh: '145%', ...o });
export const cap = (s) => tx(s, { size: 12, w: 700, color: 'secondary', fill: true, ls: '4%' });
export const lk = (s, o = {}) => fr(`Link · ${s}`, 'minW={44} minH={44} flex="row" items="center" justify="center"', tx(s, { size: 14, w: 650, color: 'link', ...o }));
export const kv = (k, v, o = {}) => row(`${tx(k, { size: 14, color: 'secondary' })}${spacer}${tx(v, { size: 14, w: 600, align: 'right', tnum: true, ...o })}`, { extra: 'py={8}', name: `Dado · ${k}` });
export const pad = (inner, { gap = 12, px = 20, pt = 8, pb = 24, grow, name = 'Seção' } = {}) => fr(name, `w="fill"${grow ? ' grow={1}' : ''} flex="col" px={${G.w < 360 ? Math.min(px, 16) : px}} pt={${pt}} pb={${pb}} gap={${gap}}`, inner);
export const card = (inner, { gap = 8, p: pp = 16, bg = 'raised', extra = '', name = 'Cartão' } = {}) => fr(name, `w="fill" flex="col" gap={${gap}} p={${pp}} rounded={20} bg=${c(bg)} ${extra}`, inner);
export const group = (title, inner, { gap = 0 } = {}) => col(`${title ? fr('Título do grupo', 'w="fill" pt={10} pb={4} flex="col"', cap(title)) : ''}${inner}`, { gap, name: title || 'Grupo' });
export const time = (v, { size = 30, unit = true, color = 'ink', w = 700 } = {}) => `<Text name="Tempo" font="Inter" size={${size * (size > 60 ? 1 : G.scale)}} weight={${w}} color=${c(color)} letterSpacing="-5.5%" fontFeatures={{tnum:true}}>${v}${unit ? `<Span size={${Math.round(size * 0.7 * (size > 60 ? 1 : G.scale))}} weight={650}> s</Span>` : ''}</Text>`;
export const icTile = (i, { size = 64, color = 'link', bg = 'tint' } = {}) => fr('Ícone de estado', `w={${size}} h={${size}} rounded={${Math.round(size * 0.31)}} bg=${c(bg)} flex="row" justify="center" items="center"`, ic(i, Math.round(size * 0.44), color, 2));
export const state = (icon, title, body, buttons = '', { tone = 'link', extra = '' } = {}) => { const bg = { link: 'tint', secondary: 'raised', danger: 'dangerSurface', success: 'successSurface', bestInk: 'bestSurface' }[tone]; return pad(`${vspacer}${icon === 'cube' ? cube(132) : icTile(icon, { color: tone, bg })}${h2(title, { align: 'center' })}${p(body, { align: 'center' })}${extra}${buttons ? sp(8) + col(buttons, { gap: 10, name: 'Ações' }) : ''}${vspacer}${sp(24)}`, { grow: true, name: 'Estado', gap: 12 }).replace('flex="col"', 'flex="col" items="center"'); };

// ---------- chrome
// With large text and two actions, the title takes its own line, so no word breaks in the middle.
export const top = (title, { left = 'back', right = [], sub } = {}) => (big() && right.length > 1 && title.length > 8 ? fr('Barra superior', 'w="fill" flex="col" px={8} pt={8}', `${row(`${left ? iconBtn(left, left === 'back' ? 'Voltar' : 'Fechar') : ''}${spacer}${right.map((r) => (typeof r === 'string' ? r : iconBtn(r[0], r[1], r[2]))).join('')}`, { gap: 0 })}${fr('Título', 'w="fill" px={12} flex="col"', tx(title, { size: 17, w: 650, ls: '-3%', fill: true }))}`) : fr('Barra superior', 'w="fill" minH={60} flex="row" items="center" px={8} pt={4}',
  `${fr('Esquerda', `w={${Math.max(1, right.length) * 44}} flex="row"`, left ? iconBtn(left, left === 'back' ? 'Voltar' : 'Fechar') : '')}${fr('Título', 'flex="col" items="center" grow={1}', `${tx(title, { size: 17, w: 650, ls: '-3%', align: 'center', fill: big() })}${sub ? tx(sub, { size: 12, w: 500, color: 'secondary', ls: '0%' }) : ''}`)}${fr('Direita', `w={${Math.max(1, right.length) * 44}} flex="row" justify="end"`, right.map((r) => (typeof r === 'string' ? r : iconBtn(r[0], r[1], r[2]))).join(''))}`));
export const homeTop = ({ act = true, msg = false } = {}) => fr('Cabeçalho', 'w="fill" h={64} flex="row" items="center" justify="between" pl={20} pr={8} pt={4}', `${cmp('C/Marca')}${row(`${iconBtn('plus', 'Criar post')}${iconBtn('bell', 'Atividade', { dot: act })}${iconBtn('inbox', 'Mensagens', { dot: msg })}`, { w: 'hug', gap: 0, name: 'Ações' })}`);
export const accessTop = () => fr('Cabeçalho de acesso', `w="fill" h={64} flex="row" items="center" justify="between" pl={${G.w < 360 ? 16 : 20}} pr={${G.w < 360 ? 8 : 12}} pt={4}`, `${cmp('C/Marca')}${flag()}`);
export const tabs = (list, active, { center, tight = G.w < 360 && list.length > 4 } = {}) => fr('Abas', `w="fill" h={${big() ? 60 : 49}} flex="row" ${big() && !center ? 'gap={22} px={16} overflow="hidden"' : center ? 'justify="center" gap={26}' : tight ? 'justify="between" px={12}' : 'px={8}'} strokeWeights={{bottom:1}} stroke=${c('divider')}`, list.map((l) => { const a = l === active; return fr(`Aba ${l}`, `${center || tight || big() ? '' : 'grow={1} '}h={${big() ? 59 : 48}} flex="col" items="center"`, `${fr('Rótulo', 'grow={1} flex="row" items="center"', tx(l, { size: center ? 15 : tight ? 13 : 14, w: a ? 700 : 500, color: a ? 'ink' : 'secondary' }))}<Rectangle name="Indicador" w="fill" h={3} rounded={2} bg=${c(a ? 'tabMark' : '#00000000')} />`); }).join(''));
export const seg = (list, on = 0) => fr('Seletor segmentado', `w="fill" h={48} rounded={14} bg=${c('raised')} p={4} flex="row" gap={4}`, list.map((l, i) => fr(`Opção ${l}`, `grow={1} h="fill" rounded={11} bg=${c(i === on ? 'sheet' : '#00000000')} ${i === on ? 'shadow="0 1 4 #0B121C26"' : ''} flex="row" justify="center" items="center"`, tx(l, { size: 14, w: i === on ? 700 : 500, color: i === on ? 'ink' : 'secondary' }))).join(''));
export const search = (ph, { focus, value } = {}) => fr('Busca', `w="fill" minH={48} rounded={14} bg=${c('raised')} ${focus ? `stroke=${c('focus')} strokeWidth={2}` : ''} flex="row" items="center" gap={10} px={14}`, `${ic('search', 20, 'secondary')}${tx(value || ph, { size: 15, color: value ? 'ink' : 'secondary' })}${focus ? `<Rectangle name="Cursor" w={2} h={20} bg=${c('focus')} />` : ''}${value ? spacer + ic('close', 18, 'secondary') : ''}`);
export const footer = (inner) => fr('Barra de ação', `w="fill" flex="col" gap={8} px={${G.w < 360 ? 16 : 20}} pt={12} pb={28} bg=${c('surface')} strokeWeights={{top:1}} stroke=${c('divider')}`, inner);
export const saved = (s = 'Salvo neste dispositivo', icon = 'cloud') => row(`${ic(icon, 16, 'secondary', 2)}${tx(s, { size: 13, color: 'secondary', fill: big() })}`, { gap: 6, justify: 'center', name: 'Situação' });
export const toast = (s, { action, icon = 'check' } = {}) => ({ toast: cmp('C/Toast', {}, { texts: { Texto: s, ...(action ? { Ação: action } : {}) }, bools: { 'Mostrar ação': !!action }, swaps: { Ícone: [icon, 'surface', 20] }, w: 'fill' }) });
export const sheet = (title, inner, { gap = 12 } = {}) => ({ sheet: `${fr('Alça', 'w="fill" h={20} flex="row" justify="center" items="center"', `<Rectangle w={36} h={5} rounded={3} bg=${c('stroke')} />`)}${title ? row(`${tx(title, { size: 19, w: 700, fill: true, lh: '125%' })}${iconBtn('close', 'Fechar', { color: 'secondary' })}`, { name: 'Título da folha', extra: 'pb={6}' }) : ''}${col(inner, { gap, name: 'Conteúdo da folha' })}` });
export const dialog = (title, body, buttons, { icon, tone = 'link' } = {}) => ({ dialog: `${icon ? (icon.startsWith('<') ? icon : icTile(icon, { size: 56, color: tone, bg: { danger: 'dangerSurface', link: 'tint', bestInk: 'bestSurface', secondary: 'raised' }[tone] })) : ''}${h2(title, { align: 'center' })}${body.startsWith('<') ? body : p(body, { align: 'center' })}${sp(4)}${col(buttons, { gap: 10, name: 'Ações' })}` });
// body may be a list of blocks. `over` is the result of sheet(), dialog() or toast().
export function screen(name, { body, nav, foot = '', tail = '', over, kbd, dark, h = 844, long = true, bg = 'surface', full = '' }) {
  const fixed = over || kbd || !long; const w = G.w;
  const layers = [];
  if (over?.sheet) layers.push(fr('Folha sobre a tela', `position="absolute" x={0} y={0} w={${w}} h={${h}} flex="col" justify="end" bg=${c('scrim')}`, fr('Folha', `w="fill" flex="col" bg=${c('sheet')} roundedTL={24} roundedTR={24} px={${w < 360 ? 16 : 20}} pb={28}`, over.sheet)));
  if (over?.dialog) layers.push(fr('Diálogo sobre a tela', `position="absolute" x={0} y={0} w={${w}} h={${h}} flex="col" justify="center" px={20} bg=${c('scrim')}`, fr('Diálogo', `w="fill" flex="col" items="center" gap={12} p={24} rounded={24} bg=${c('sheet')}`, over.dialog)));
  if (over?.toast) layers.push(fr('Aviso temporário', `position="absolute" x={16} y={${h - (foot ? 104 : nav ? (compactNav() ? 96 : 78) : 24) - 68}} w={${w - 32}} flex="col"`, over.toast));
  return `<Frame name="${name}"${dark ? ' mode={dk}' : ''} w={${w}} ${fixed ? `h={${h}}` : `minH={${h}}`} flex="col" bg=${c(bg)} overflow="hidden">${fr('Conteúdo', `w="fill" ${fixed ? 'grow={1} overflow="hidden"' : 'grow={1}'} flex="col"`, body)}${foot ? footer(foot) : ''}${tail}${kbd ? kb(kbd) : ''}${nav ? cmp(compactNav() ? 'C/Barra de navegação ampliada' : 'C/Barra de navegação', { Ativa: nav }, { w: 'fill' }) : ''}${layers.join('')}${full}</Frame>`;
}
// ---------- art
const flatDots = (svg) => { const d = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="1.6"\/>/g)].map((m) => `M${m[1]} ${m[2]}h.01`).join(''); let first = true; return svg.replace(/<circle cx="[\d.]+" cy="[\d.]+" r="1.6"\/>/g, () => { if (first) { first = false; return `<path fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="3.2" stroke-linecap="round" d="${d}"/>`; } return ''; }); };
def('C/Arte', { axes: { Cor: ['ocean', 'sunset', 'night'] }, w: 350, attrs: () => 'h={210} overflow="hidden" rounded={0}', inner: (v) => flatDots(bannerSvg(v.Cor)).replace('<svg ', '<svg w={350} h={210} ') });
// Synthetic covers for the contrast test: a bright one, a dark one and one full of small details.
const block = (w, h, f) => `<svg width="700" height="420" viewBox="0 0 700 420">${f}</svg>`;
export const COVERS = { clara: block(700, 420, '<path fill="#FFFFFF" d="M0 0h700v420H0Z"/><path fill="#F3EFE6" d="M0 250 700 180v240H0Z"/><path fill="#FFF6D8" d="M430 0h270v170L430 120Z"/>'), escura: block(700, 420, '<path fill="#05080C" d="M0 0h700v420H0Z"/><path fill="#0E1A26" d="M0 260 700 200v220H0Z"/>'),
  detalhe: block(700, 420, `<path fill="#E9EEF1" d="M0 0h700v420H0Z"/>${['#FFFFFF', '#FA5B1C', '#FFBE17', '#00699D', '#102436', '#71DFAC'].map((k, i) => `<path fill="${k}" d="${[...Array(18)].map((_, y) => [...Array(30)].map((__, x) => ((x * 7 + y * 11 + ((x * y) % 5)) % 6 === i ? `M${x * 24} ${y * 24}h22v22h-22Z` : '')).join('')).join('')}"/>`).join('')}`) };
const coverSvg = (v) => COVERS[v] || flatDots(bannerSvg(v));
export const shade = (w, h, dir = 'up') => `<svg name="Proteção de contraste" position="absolute" x={0} y={${dir === 'up' ? '__Y__' : 0}} w={${w}} h={${h}} viewBox="0 0 ${w} ${h}"><defs><linearGradient id="p${dir}${w}x${h}" x1="0" y1="${dir === 'up' ? 1 : 0}" x2="0" y2="${dir === 'up' ? 0 : 1}"><stop stop-color="#05080C" stop-opacity="0.92"/><stop offset="0.6" stop-color="#05080C" stop-opacity="0.72"/><stop offset="1" stop-color="#05080C" stop-opacity="0"/></linearGradient></defs><path fill="url(#p${dir}${w}x${h})" d="M0 0h${w}v${h}H0Z"/></svg>`;
export const art = (w, h, { variant = 'ocean', cubeSize, pose = 'Marca', radius = 20, name = 'Vídeo', inner = '' } = {}) => {
  const bw = Math.max(w, h * 350 / 210), bh = bw * 210 / 350; const cs = cubeSize ?? Math.min(w, h * 1.25) * 0.62;
  return fr(name, `w={${w}} h={${h}} rounded={${radius}} overflow="hidden" bg="#00699D"`, `${fr('Fundo', `x={${((w - bw) / 2).toFixed(1)}} y={${((h - bh) / 2).toFixed(1)}} w={${bw.toFixed(1)}} h={${bh.toFixed(1)}}`, coverSvg(variant).replace('<svg ', `<svg w={${bw.toFixed(1)}} h={${bh.toFixed(1)}} `))}<Instance name="Cubo" of="Atlas/Cubo" Pose="${pose}" x={${((w - cs) / 2 + w * 0.03).toFixed(1)}} y={${((h - cs) / 2).toFixed(1)}} w={${cs.toFixed(1)}} h={${cs.toFixed(1)}} />${inner}`);
};
const glass = (x, y, inner, extra = '') => fr('Selo', `position="absolute" x={${x}} y={${y}} h={${big() ? 40 : 26}} px={9} rounded={9} bg="#081D32C9" flex="row" items="center" gap={4} ${extra}`, inner);
const durAt = (w, h) => (big() ? [w - 92, h - 54] : [w - 56, h - 38]);
export const wt = (s, size = 12, w = 600) => tx(s, { size, w, color: '#FFFFFF', tnum: true, ls: '0%' });
export function video({ w = G.w - (G.w < 360 ? 32 : 40), h = 238, variant, solve = true, state: st = 'pausado', dur = '0:12', msg, prog = 0.42, pose } = {}) {
  let i = solve ? glass(12, 12, `${ic('play', 11, '#FFFFFF')}${wt('Solve')}`) : '';
  if (msg) i += `<Rectangle name="Véu" position="absolute" x={0} y={0} w={${w}} h={${h}} bg="#081D32A6" />${fr('Andamento', `position="absolute" x={0} y={${h / 2 - 22}} w={${w}} flex="col" items="center" gap={10}`, `${wt(msg, 14)}${fr('Trilha', 'w={160} h={4} rounded={2} bg="#FFFFFF40"', `<Rectangle w={${Math.round(160 * prog)}} h={4} rounded={2} bg="#FFBE17" />`)}`)}`;
  else if (st === 'pausado') i += fr('Reproduzir', `position="absolute" x={${w / 2 - 28}} y={${h / 2 - 28}} w={56} h={56} rounded={28} bg="#081D32B3" stroke="#FFFFFF73" strokeWidth={1} flex="row" justify="center" items="center" pl={3}`, ic('play', 22, '#FFFFFF')) + glass(...durAt(w, h), wt(dur));
  else i += fr('Som', `position="absolute" x={12} y={${h - 56}} w={44} h={44} rounded={22} bg="#081D32C9" flex="row" justify="center" items="center"`, ic(st === 'mudo' ? 'mute' : 'volume', 19, '#FFFFFF')) + glass(...durAt(w, h), wt('0:07')) + `<Rectangle name="Trilha" position="absolute" x={0} y={${h - 6}} w={${w}} h={6} bg="#081D32D9" /><Rectangle name="Progresso" position="absolute" x={0} y={${h - 4}} w={${Math.round(w * prog)}} h={4} bg="#FFBE17" />`;
  return art(w, h, { variant, pose, inner: i });
}
export const icons = ICONS;
// Vector stand-ins for the system emoji, which the editor would flatten into cropped bitmaps.
const face = (extra) => `<circle cx="12" cy="13" r="9.5" fill="#FFC83D"/>${extra}`;
const REACT = {
  Fogo: '<path fill="#FA5B1C" d="M12 1c1 5 7.500 7 7.500 14a7.500 7.500 0 0 1-15 0c0-3.500 2.500-5 2.500-8.500 2 1 3 2.500 3 4.500 1.500-2.500 2.500-6 2-10Z"/><path fill="#FFC83D" d="M12.500 11c.5 3 3.500 3.500 3.500 7a4 4 0 0 1-8 0c0-2 1.500-2.500 2-4.500 1 .5 1.500 1 1.500 2 .8-1.200 1.200-2.500 1-4.500Z"/>',
  Aplausos: '<path fill="#F2A71B" d="M10 5.500 16.500 12l2-3.500c2 1 2.500 3 2 5-.5 3-3 7.500-6 8.500-2 .5-4 0-5.500-1.500L4 15.500Z"/><path fill="#FFC83D" d="M4.500 9 6 7.500l5 5L7.500 6 9.500 5l5 7.500.5-3.500c2 .5 3 2 3 4 0 4-3 8-6.500 8.500-2 .3-3.500-.5-5-2L2 14.500 3.500 13Z"/><path fill="none" stroke="#FA5B1C" stroke-width="1.600" stroke-linecap="round" d="M14 2v2.500M18 3l-1.200 2.200M21.500 6 19 7"/>',
  Uau: face('<path fill="#FA5B1C" d="M5 8c-3 0-3.500-4 0-4 .5-3 5-3.500 6.500-1.500C14 .5 18 1.500 18 4.200c3.500-.2 3.500 3.800.8 3.800Z"/><circle cx="8.500" cy="13" r="1.500" fill="#102433"/><circle cx="15.500" cy="13" r="1.500" fill="#102433"/><ellipse cx="12" cy="18.200" rx="2" ry="2.400" fill="#102433"/>'),
  Risada: face('<path fill="#102433" d="M6.500 14.500h11c0 3.500-2.500 5.500-5.500 5.500s-5.500-2-5.500-5.500Z"/><path fill="none" stroke="#102433" stroke-width="1.600" stroke-linecap="round" d="M6.500 11.500 8.500 9.500l2 2M13.500 11.500l2-2 2 2"/><path fill="#0A9BD8" d="M3.500 13c1.500 1 1.500 4-.3 4-1.700 0-1.700-2.500.3-4ZM20.500 13c-1.500 1-1.500 4 .3 4 1.700 0 1.700-2.500-.3-4Z"/>'),
  Curtir: '<path fill="#D9391C" d="M12 21C5 15.500 2 12.500 2 8.500A5.300 5.300 0 0 1 12 6a5.300 5.300 0 0 1 10 2.500c0 4-3 7-10 12.500Z"/>' };
export const react = (n, size = 24) => `<svg name="Reação · ${n}" w={${size}} h={${size}} viewBox="0 0 24 24">${REACT[n]}</svg>`;
