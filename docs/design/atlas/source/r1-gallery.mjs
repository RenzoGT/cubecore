// Exports the short R0 to R1 comparison and writes previews/r1/README.md.
//   node r1-gallery.mjs <R0 document id> <R0 frames.json> <R1 document id>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { call } from './mcp.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '../previews/r1'); fs.mkdirSync(out, { recursive: true });
const [D0, F0, D1] = process.argv.slice(2); const i0 = JSON.parse(fs.readFileSync(F0, 'utf8')), i1 = JSON.parse(fs.readFileSync(path.join(here, '../frames.json'), 'utf8'));
const shot = async (D, ix, id, th, tag) => { const f = ix.frames.find((x) => x.id === id && x.frame.endsWith(th) && !x.preview.startsWith('checks')); const name = `${tag}-${id}${th === 'Escuro' ? '-dark' : ''}.webp`; const e = await call('export_image', { document_id: D, page_id: f.page, ids: [f.node], scale: 1, maxEdge: 1400, format: 'WEBP' }); fs.writeFileSync(path.join(out, name), Buffer.from(e.images[0], 'base64')); return name; };
// title, what changed, frame in R0, same frame in R1, a new state, theme
const ROWS = [
  ['Age and guardian', 'One checkbox became a date of birth with no age shown on screen. From 13 to 16 in Brazil, a guardian answers an invite.', 'O01', 'O01', 'F02'],
  ['Private profile by default', 'The choice says what others see. Practice stays private in both cases.', 'O04', 'O04', 'O11'],
  ['Privacy settings', 'Profile, posts, practice and contact are separate rows, each with its current value.', 'S17', 'S17', 'S55'],
  ['Communities', 'Any eligible member creates one. The creator manages it and nobody waits for approval by the team.', 'K08', 'K08', 'K16'],
  ['Appeal', 'The decision shows the reason, who decided and the last day to appeal.', 'M06', 'M06', 'M11'],
  ['Delete account', '30 days to give up, with the exact date. Signing in does not reactivate the account.', 'S13', 'S14', 'S60'],
  ['Video limits', '500 MB and 10 minutes, checked together, with a specific error. The draft stays.', 'C05', 'C05', 'C28'],
  ['Message requests', 'Any adult member can ask. One text waits until it is accepted, declined, blocked or reported.', 'S22', 'S22', 'I06'],
  ['Touch areas, tabs and labels', 'The action in the notice is 44 × 44 px, labels are 12 px and the active tab line reaches 4.4:1 on white.', 'H05', 'H05', null],
  ['Same screen in dark', 'The dark theme received the same changes.', 'H05', 'H05', null, 'Escuro'],
];
let t = '# Preview gallery · What changed in R1\n\n[Atlas](../../README.md) · [Coverage](../../coverage.md)\n\nTen comparisons to review the second version without opening every frame. The left column is the file kept in [versions](../../versions/CubeCore-Atlas-R0.fig). Nothing here is approved yet.\n';
for (const [title, text, a, b, n, th = 'Claro'] of ROWS) {
  const A = await shot(D0, i0, a, th, 'r0'), B = await shot(D1, i1, b, th, 'r1'), N = n && await shot(D1, i1, n, th, 'new'); const l = (x) => `[${x}](../../inventory.md#${x.toLowerCase()})`; const im = (f, x) => `<img src="${f}" width="260" alt="${x}">`;
  t += `\n## ${title}\n\n${text}\n\n| R0 · ${a} | R1 · ${l(b)} |${n ? ` New · ${l(n)} |` : ''}\n| --- | --- |${n ? ' --- |' : ''}\n| ${im(A, `${a} in R0`)} | ${im(B, `${b} in R1`)} |${N ? ` ${im(N, n)} |` : ''}\n`;
}
t += '\n## Measured panels\n\n[Navigation labels at 11 and 12 px](../checks/V-NAVa.webp) · [Touch areas](../checks/V-TQa.webp) · [Contrast over covers](../checks/V-CPa.webp) · [Text at 200%](../checks/V-2Xa.webp) · [Keyboard and focus](../checks/V-KBa.webp) · [Landscape](../checks/V-LSa.webp) · [Concept under 13](../concept/README.md)\n';
fs.writeFileSync(path.join(out, 'README.md'), t); console.log('pairs', ROWS.length);
