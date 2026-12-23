// Checks the access flows against the drawing sources and writes transitions.md. Exits with 1 when they disagree.
//   node transitions.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const all = []; for (const b of [1, 2, 3, 4, 5, 6]) all.push(...(await import(`./batch${b}.mjs`)).screens);
const by = new Map(all.map((s) => [s.id, s])); const out = new Map(all.map((s) => [s.id, new Set()])); const errors = [];
const add = (a, b) => { if (a === 'EXT' || b === 'EXT') return; if (!out.has(a) || !by.has(b)) errors.push(`unknown ${a} > ${b}`); else out.get(a).add(b); };
for (const s of all) { for (const k of s.to || []) add(s.id, k); for (const k of s.from || []) add(k, s.id); }
// basis: C current contract, F founder rule, P proposal, O open
const BASIS = { C: 'Current contract', F: 'Founder decision', P: 'Proposal', O: 'Open decision' };
const FLOWS = [
  ['Opening the app', 'N01 only reads the session on the device. With a session, the account checks below decide the destination.', [
    ['N01', 'No valid session', 'A01', 'C'], ['N01', 'Valid session, finished sign-up, nothing pending', 'H01', 'F'], ['N01', 'No network', 'N05 N06', 'P'], ['N01', 'No provider answers', 'A05', 'P'],
  ]],
  ['Account checks', 'Run after every accepted proof (A02, A08) and at the opening with a session (N01), before Início. The first condition that applies wins, in this order.', [
    ['A02 A08', 'Suspended account', 'S16', 'O'], ['N01 A02 A08', 'Deletion scheduled, still inside the 30 days', 'S60', 'F'], ['A02 A08', 'Deletion scheduled, 30 days over', 'S62', 'P'],
    ['N01 A02 A08', 'Guardian link required and still waiting', 'F02', 'P'], ['N01 A02 A08', 'Guardian link required and ended', 'F16', 'P'], ['N01 A02 A08', 'One required item is missing', 'O09', 'P'], ['A02 A08', 'The device holds training of another account', 'Y09', 'P'], ['A02 A08', 'None of these', 'H01', 'C'],
  ]],
  ['Sign-in with a password', 'The code is asked at every password sign-in. Signing in without it is a proposal for the future (D52) and is not drawn.', [
    ['A06', 'Correct password', 'A08', 'C'], ['A06', 'Wrong email or password', 'A07', 'C'], ['A06', 'Forgot the password', 'A14', 'C'], ['A06', 'Uses Google or Apple instead', 'A02', 'P'], ['A06', 'No network', 'A11', 'P'], ['A06', 'Back', 'A01', 'P'],
    ['A08', 'Wrong, expired or used code', 'A09', 'C'], ['A08', 'Too many codes or attempts', 'A10', 'C'], ['A08', 'Correct code, nothing pending, and the person came from A18', 'A19', 'P'],
    ['A09', 'Came from sign-in', 'A08', 'C'], ['A09', 'Came from sign-up', 'A13', 'C'], ['A09', 'Too many codes or attempts', 'A10', 'C'], ['A10', 'Back to sign-in', 'A01', 'C'],
    ['A19', 'Links now', 'S08', 'C'], ['A19', 'Not now', 'H01', 'P'],
  ]],
  ['Google or Apple', 'A known member follows the account checks. Without a redundant code only when the proof is accepted and no required check is left (D55).', [
    ['A02', 'New member, a required check of the address is left', 'A13', 'C'], ['A02', 'New member, no accepted age signal', 'O01', 'P'], ['A02', 'Address already belongs to a member', 'A18', 'C'], ['A02', 'Cancelled', 'A03', 'C'], ['A02', 'Provider failed', 'A04', 'C'], ['A02', 'Opened from Settings to link', 'S08', 'C'],
    ['A18', 'Signs in the usual way', 'A06', 'P'], ['A18', 'Uses another address', 'A12', 'P'],
  ]],
  ['Sign-up with email', 'A13 is required. There is no way from A12 to the date or the profile without it.', [
    ['A12', 'Email and password sent', 'A13', 'C'], ['A12', 'Uses Google or Apple instead', 'A02', 'P'], ['A12', 'Already has an account', 'A01', 'P'],
    ['A13', 'Correct code, no accepted age signal', 'O01', 'P'], ['A13', 'Correct code, address already belongs to a member', 'A18', 'C'], ['A13', 'Wrong, expired or used code', 'A09', 'C'], ['A13', 'Too many codes or attempts', 'A10', 'C'],
  ]],
  ['Age range', 'The same rule applies to an accepted signal (A02, A13), to the date (O01) and to a finished check (O10). When the signal is accepted, O01 is not shown and the next frame carries no step count.', [
    ['A02 A13 O01 O10', 'Under 13', 'O06', 'F'], ['A02 A13 O01 O10', 'From 13 to 17', 'O15', 'P'], ['A02 A13 O01 O10', '18 or older', 'O02', 'P'], ['A02 A13 O01', 'The answer is not certain enough', 'O10', 'O'],
    ['O10', 'The check needs a person to review it', 'O14', 'O'], ['O10', 'Fazer depois, during sign-up: signs out, creates and opens nothing', 'A01', 'P'], ['O10', 'Fazer depois, from Settings: every protection stays on', 'S55', 'P'],
    ['O06', 'Back to sign-in, nothing was created', 'A01', 'P'], ['O06', 'Typed the wrong date', 'O13', 'P'], ['O13', 'Asks for a second signal', 'O10', 'O'], ['O13', 'Needs a person to review it', 'O14', 'O'],
    ['O14', 'During sign-up', 'A01', 'P'], ['O14', 'From Settings', 'S55', 'P'], ['O14', 'Asks for help', 'U02', 'P'],
    ['O15', 'Brazil, from 13 to 16 inclusive', 'F01', 'F'], ['O15', 'No guardian link required', 'H08', 'P'], ['O02', 'Profile created', 'H08', 'P'],
  ]],
  ['Guardian link', 'Profile, posts and messages stay closed until F06. A confirmed email, a declaration or a social login alone never proves the relationship.', [
    ['F01', 'Invite sent', 'F02', 'P'], ['F01', 'Reads what the guardian will see, as a preview', 'F14', 'P'], ['F02', 'Sends it again', 'F03', 'P'], ['F02', 'Changes the address or cancels the invite', 'F01', 'P'], ['F02', 'The invite expired', 'F04', 'P'], ['F02', 'The guardian refused', 'F05', 'P'], ['F02', 'The link was accepted', 'F06', 'P'], ['F02', 'Leaves', 'A01', 'P'],
    ['F03', 'Waits for the answer', 'F02', 'P'], ['F04', 'Sends another invite', 'F03', 'P'], ['F04 F05 F16', 'Invites another person', 'F01', 'P'], ['F04 F05 F16', 'Leaves', 'A01', 'P'], ['F05', 'Deletes the account', 'S13', 'P'], ['F06', 'Goes to Início', 'H01', 'P'], ['F06', 'Reads what the guardian sees', 'F14', 'P'],
  ]],
  ['Account in deletion', 'Signing in never reactivates. Only the button in S60 does, after the server confirms it.', [
    ['S15', 'Every session ended', 'A01', 'F'], ['S60', 'Reactivates, confirmed by the server', 'S61', 'F'], ['S60', 'The request failed', 'S63', 'P'], ['S60', 'The deadline passed with the screen open', 'S62', 'P'], ['S60', 'Exports training, then returns to S60', 'D13', 'P'], ['S60', 'Leaves and keeps the date', 'A01', 'P'],
    ['S61', 'Goes to Início, once nothing else is pending', 'H01', 'P'], ['S61', 'Reviews privacy', 'S17', 'P'], ['S63', 'Tries again', 'S61', 'P'], ['S62 S63', 'Asks for help', 'U02', 'P'], ['S62', 'Creates a new account', 'A12', 'P'],
  ]],
  ['Suspended account', 'The contract answers with the generic sign-in error today. S16 depends on D30.', [
    ['S16', 'Contests the decision, then returns to S16', 'M06', 'O'], ['S16', 'Asks for help', 'U02', 'O'],
  ]],
  ['Recovery', 'Recovery never signs in. The person enters again with the new password and a code.', [
    ['A14', 'Request sent, same answer for any address', 'A15', 'C'], ['A15', 'Opens a valid link', 'A16', 'C'], ['A15', 'Back to sign-in', 'A01', 'C'], ['A16', 'New password saved, every session ended', 'A06', 'C'], ['A16', 'The link expired or was used', 'A17', 'C'], ['A17', 'Asks for a new link', 'A14', 'C'],
  ]],
  ['One missing item', 'The person is a member with an accepted proof. Answers already given are not asked again.', [
    ['O09', 'The item was accepted', 'H01', 'P'], ['O09 O02 O15', 'Reads the terms and returns', 'U07', 'P'], ['O09 O02 O15', 'Reads the privacy text and returns', 'U08', 'P'],
  ]],
];
// 1. Every row exists in the sources, and every exit of these frames has a row.
const COVERED = 'N01 A02 A06 A08 A09 A10 A12 A13 A14 A15 A16 A17 A18 A19 O01 O06 O09 O10 O13 O14 O15 F01 F02 F03 F04 F05 F06 F16 S15 S16 S60 S61 S62 S63'.split(' ');
const seen = new Set(); let rows = 0;
for (const [, , list] of FLOWS) for (const [a, , b] of list) for (const x of a.split(' ')) for (const y of b.split(' ')) { rows += 1; seen.add(`${x}>${y}`); if (!out.get(x)?.has(y)) errors.push(`row without a source ${x} > ${y}`); }
for (const x of COVERED) for (const y of out.get(x)) if (!seen.has(`${x}>${y}`)) errors.push(`exit without a condition ${x} > ${y}`);
// 2. Exits that must not exist.
const NEVER = ['A01>H01', 'A06>H01', 'A06>H08', 'A12>O01', 'A12>O02', 'A12>H01', 'A13>H01', 'A16>H01', 'A18>H01', 'O01>H01', 'O01>H08', 'O10>H01', 'O10>H08', 'O14>H01', 'O15>H01', 'O15>O02', 'F01>H01', 'F02>H01', 'F16>H01', 'S15>S60', 'S60>H01', 'S62>S61', 'Q02>C26', 'G01>G09'];
for (const e of NEVER) { const [a, b] = e.split('>'); if (out.get(a)?.has(b)) errors.push(`forbidden ${e}`); }
// 3. No path around a required step. Legal texts, support, export and the previews return to where they were opened.
const SHARED = 'U01 U02 U04 U07 U08 U09 D13 D14 S13 F14'.split(' '); const OPEN = ['H01', 'H08', 'T01', 'P01', 'C01', 'I04'];
const reach = (a, stop) => { const q = [a], s = new Set([a, ...stop, ...SHARED]); while (q.length) for (const k of out.get(q.shift())) if (!s.has(k)) { s.add(k); q.push(k); } return OPEN.filter((x) => s.has(x)); };
const GATES = [['A06', 'A08', 'A01 A02 A12', 'A password sign-in opens nothing before the code'], ['A12', 'A13', 'A01 A02', 'An email sign-up opens nothing before the address is confirmed'], ['A16', 'A06', 'A01', 'Recovery opens nothing before a new sign-in'], ['O10', 'O02 O15', 'A01 S55', 'An unfinished age check opens nothing'], ['F02', 'F06', 'A01', 'A pending guardian link opens nothing before it is accepted'], ['F16', 'F06', 'A01', 'An ended guardian link opens nothing before a new one'], ['S60', 'S61', 'A01 S62', 'An account in deletion opens nothing before it is reactivated']];
for (const [a, g, leave, l] of GATES) { const r = reach(a, [...g.split(' '), ...leave.split(' ')]); if (r.length) errors.push(`gate ${a} reaches ${r.join(' ')} (${l})`); }
// 4. Scope of every link in the atlas.
const mvp = all.filter((s) => s.batch < 5), later = all.filter((s) => s.batch === 6), concept = all.filter((s) => s.batch === 5); let edges = 0;
for (const [a, l] of out) for (const b of l) { edges += 1; if ((by.get(a).batch < 5) !== (by.get(b).batch < 5)) errors.push(`crosses the MVP ${a} > ${b}`); }
for (const s of mvp) if (s.st === 'pós-MVP' || s.st === 'conceito') errors.push(`status ${s.id} ${s.st}`); for (const s of later) if (s.st !== 'pós-MVP') errors.push(`status ${s.id} ${s.st}`);
const into = new Set([...out.values()].flatMap((l) => [...l])); for (const s of mvp) if (!into.has(s.id) && !(s.from || []).includes('EXT') && s.id !== 'N01') errors.push(`no way in ${s.id}`);
const stuck = mvp.filter((s) => !out.get(s.id).size && !(s.to || []).includes('EXT')).map((s) => s.id);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const ln = (l) => l.split(' ').map((x) => `[${x}](inventory.md#${x.toLowerCase()}) ${by.get(x).title}`).join('<br>'); const lk = (l) => l.split(' ').map((x) => `[${x}](inventory.md#${x.toLowerCase()})`).join(' ');
let t = `# Product atlas · Access transitions\n\n[Atlas](README.md) · [Inventory](inventory.md) · [Navigation](navigation.md) · [Coverage](coverage.md)\n\nEvery exit of the sign-in, sign-up, recovery, age, guardian and deletion frames, with its condition. Generated and checked by [transitions.mjs](source/transitions.mjs) against the sources that draw the frames. A proposal is not an approval.\n\n| Basis | Meaning |\n| --- | --- |\n| Current contract | The [identity contract](../../../services/api/docs/identity-contract.md) or an approved text already works this way |\n| Founder decision | Renzo set the rule. The drawing still waits for review |\n| Proposal | The option drawn, waiting for Renzo |\n| Open decision | Depends on a technical, legal or product decision |\n`;
for (const [h, intro, list] of FLOWS) t += `\n## ${h}\n\n${intro}\n\n| From | Condition | To | Basis |\n| --- | --- | --- | --- |\n${list.map(([a, c, b, k]) => `| ${a.includes(' ') ? lk(a) : ln(a)} | ${c} | ${ln(b)} | ${BASIS[k]} |`).join('\n')}\n`;
t += `\n## What was corrected in R2.1\n\n| Before | Now | Why |\n| --- | --- | --- |\n| A06 to H01 | A06 to A08, then the account checks | The contract asks for the code at every password sign-in |\n| A12 to O01 | A12 to A13 only | The address must be confirmed first |\n| A01 to H01, S60, S62 and S16 | From N01, A02 or A08 | A01 has no proof of who is entering |\n| A02 to O02 for any accepted signal | O02, O15, O06 or O10 by age range | A protected or refused age reached the common profile |\n| A09 only back to A08 | Back to A08 or A13 | A sign-up code could end in the sign-in code |\n| A16 without a way on | A16 to A06 | Recovery never signs in |\n| O10 without a mapped Fazer depois | A01, or S55 from Settings | The way out unlocks nothing |\n| F02 and F16 only right after the invite | Also after every sign-in and opening | A new sign-in skipped the pending link |\n| S04 to A08 | Removed | A08 opens a session. The code for a new address has no frame yet |\n| O02 to P19 | H08 to P19 | Sign-up ends in Início |\n| N03 to signed-in posts | N03 to A01 only | A shared link opens after sign-in and the checks |\n| Q02 to C26, G01 to G09 | Removed. C26 and G09 moved to the deferred page | They were post-MVP inside the MVP count |\n`;
t += `\n## Checks\n\n| Check | Result |\n| --- | --- |\n| Rows in the tables above | ${rows} transitions, all present in the sources |\n| Exits of the ${COVERED.length} access frames without a written condition | 0 |\n| Exits that must not exist | 0 of ${NEVER.length} found |\n${GATES.map((g) => `| ${g[3]} | No path around ${g[1].split(' ').join(' or ')} |`).join('\n')}\n| Links in the whole atlas | ${edges}, none to a frame that does not exist |\n| Links between the MVP and a deferred or concept frame | 0 |\n| Frames of the MVP that nothing opens | 0 |\n| Frames of the MVP without a way on | ${stuck.map((x) => lk(x)).join(' ')}${stuck.join() === 'S47' ? ', a notice over the same screen' : ''} |\n| Destinations and states | ${mvp.length} MVP, ${later.length} deferred, ${concept.length} concept, ${all.length} in total |\n\nLegal texts, support, export and the guardian preview return to where they were opened, so the path checks do not cross them. The checks read the documented connections. They do not test an app.\n`;
fs.writeFileSync(path.join(here, '../transitions.md'), t); console.log('transitions', rows, 'links', edges, 'mvp', mvp.length, 'later', later.length, 'concept', concept.length, 'stuck', stuck.join(' '));
