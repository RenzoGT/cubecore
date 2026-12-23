// Deferred by the founder in R2: community management, the review queue and appeals with a deadline.
// C26 and G09, sharing a session or a summary, joined them in R2.1. They were already post-MVP and hidden.
// The R1 drawings are kept as they were, on their own pages. MVP frames never link here.
import { later as shell } from './batch1.mjs';
import { later as social } from './batch2.mjs';
import { later as training } from './batch3.mjs';
const all = [...social, ...training, ...shell]; const ids = new Set(all.map((s) => s.id)); const here = (l) => (l || []).filter((x) => ids.has(x));
export const groups = [['K', 'Depois do MVP · Gestão de comunidades'], ['M', 'Depois do MVP · Fila de análise'], ['N', 'Depois do MVP · Área restrita'], ['C', 'Depois do MVP · Compartilhar sessão'], ['G', 'Depois do MVP · Compartilhar resumo']];
export const screens = all.map((s) => ({ ...s, batch: 6, st: 'pós-MVP', from: here(s.from), to: here(s.to) }));
