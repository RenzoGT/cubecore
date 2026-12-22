// Deferred by the founder in R2: community management, the review queue and appeals with a deadline.
// The R1 drawings are kept as they were, on their own pages. MVP frames never link here.
import { later as shell } from './batch1.mjs';
import { later as social } from './batch2.mjs';
const all = [...social, ...shell]; const ids = new Set(all.map((s) => s.id)); const here = (l) => (l || []).filter((x) => ids.has(x));
export const groups = [['K', 'Depois do MVP · Gestão de comunidades'], ['M', 'Depois do MVP · Fila de análise'], ['N', 'Depois do MVP · Área restrita']];
export const screens = all.map((s) => ({ ...s, batch: 6, st: 'pós-MVP', from: here(s.from), to: here(s.to) }));
