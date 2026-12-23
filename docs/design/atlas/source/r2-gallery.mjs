// Exports the short R2 gallery and writes previews/r2/README.md.
//   node r2-gallery.mjs <R2 document id>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { call } from './mcp.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '../previews/r2'); fs.mkdirSync(out, { recursive: true });
const D = process.argv[2]; const ix = JSON.parse(fs.readFileSync(path.join(here, '../frames.json'), 'utf8'));
const shot = async (id, th) => { const f = ix.frames.find((x) => x.id === id && x.frame.endsWith(th) && !x.preview.startsWith('checks')); const name = `${id}${th === 'Escuro' ? '-dark' : ''}.webp`; const e = await call('export_image', { document_id: D, page_id: f.page, ids: [f.node], scale: 1, maxEdge: 1400, format: 'WEBP' }); fs.writeFileSync(path.join(out, name), Buffer.from(e.images[0], 'base64')); return name; };
// title, text, frames in order, theme
const ROWS = [
  ['Create a community', 'One step instead of two. Any eligible member creates it, everyone joins at once and nobody manages it. Reports go to the CubeCore team. *Decision: creation without approval and no management in the MVP. Proposals: free entry, who is eligible, and the CubeCore team correcting clear errors, duplicates or abuse.*', ['K01', 'K08', 'K14', 'K04']],
  ['First access', 'Two steps instead of five, then straight to Início. The date starts empty and is skipped when an accepted age signal exists. Private comes selected. Interests are optional and wait in Início and Settings. *Decision: Google and Apple first, only what is missing, private by default. Proposal: the two steps. Pending: the contract for each missing item and the legal texts.*', ['A01', 'O01', 'O02', 'H08']],
  ['Coming back', 'A valid session with a finished sign-up and nothing pending goes from the opening to Início, with nothing in between. A new sign-in with a password always asks for the code. O09 appears only when one required item is missing. *Decision: no repeated steps. Pending: which changes ask for a new acceptance.*', ['N01', 'H01', 'O09']],
  ['Protected path', 'Separate from the common sign-up. An adult never sees these frames. O10 marks the place of the check and names no method. F02 no longer promises the Timer or lessons. *Decision: social accounts from 13 and a guardian link in Brazil from 13 to 16. Pending: methods, provider and legal review.*', ['O10', 'O15', 'F01', 'F02']],
  ['Visual adjustments', 'Reduced motion follows the system or is always on, and never overrides a device that asks for less. An invalid video asks to replace it or go on without it, and only then opens the review, without the Solve badge. *Both are proposals.*', ['S28', 'C28', 'C23']],
  ['Same changes in dark', 'Contrast, touch areas and privacy of R1 stay.', ['K08', 'O02', 'S28', 'C28'], 'Escuro'],
];
let t = '# Preview gallery · What changed in R2\n\n[Atlas](../../README.md) · [Coverage](../../coverage.md) · [Deferred frames](../later/README.md)\n\nThe short version of the second review. R1 stays in [versions](../../versions/CubeCore-Atlas-R1.fig). Nothing here is approved yet. The frames follow the corrections of R2.1, listed in [Transitions](../../transitions.md).\n\n| Journey | R1 | R2 |\n| --- | --- | --- |\n| Steps to create a community | 2 | 1 |\n| Steps of a first access with Google or Apple | 5, then a welcome screen | 2, or 1 with an accepted age signal |\n| Steps to come back with a valid session | 0 | 0 |\n';
for (const [title, text, ids, th = 'Claro'] of ROWS) {
  const im = []; for (const id of ids) im.push(`<img src="${await shot(id, th)}" width="220" alt="${id}">`);
  t += `\n## ${title}\n\n${text}\n\n| ${ids.map((id) => `[${id}](../../inventory.md#${id.toLowerCase()})`).join(' | ')} |\n|${ids.map(() => ' --- |').join('')}\n| ${im.join(' | ')} |\n`;
}
t += '\n## Bottom bar with large text\n\nAt the default size the five labels stay at 12 px. When they no longer fit, the bar shows the current area, Timer in the centre and Menu, which opens the five destinations at full size. *Proposal.*\n\n![Bar at 100%, 135% and 200%, and the open menu](../checks/V-2Xc.webp)\n\n[Dark](../checks/V-2Xd.webp) · [Touch and safe area](../checks/V-2Xe.webp)\n';
fs.writeFileSync(path.join(out, 'README.md'), t); console.log('rows', ROWS.length);
