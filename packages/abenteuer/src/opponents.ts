/** Gegenüber als Daten: Grummel und Züge mit Gewicht und Wiederholgrenze. Kennungen wie in `buehne2d`. */
import type { OpponentDef, OpponentId } from './types';

export const OPPONENTS: Record<OpponentId, OpponentDef> = {
  mushroom: {
    id: 'mushroom',
    name: 'Grummelpilz',
    grummel: 34,
    moves: [
      { id: 'spore-huff', name: 'Sporenschnauben', weight: 4, maxInRow: 2, effects: [{ kind: 'grumble', amount: 7 }] },
      { id: 'sulk', name: 'Schmollen', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 6 }, { kind: 'grumble', amount: 3 }] },
      { id: 'puff-up', name: 'Aufplustern', weight: 2, maxInRow: 1, effects: [{ kind: 'momentum', amount: 2 }] },
      { id: 'damp-mood', name: 'Miese Stimmung', weight: 1, maxInRow: 1, effects: [{ kind: 'grumble', amount: 3, all: true }] },
    ],
  },
  crow: {
    id: 'crow',
    name: 'Nörgelkrähe',
    grummel: 28,
    moves: [
      { id: 'caw-caw', name: 'Doppelkrächzen', weight: 3, maxInRow: 2, effects: [{ kind: 'grumble', amount: 3, times: 2 }] },
      { id: 'long-nag', name: 'Langes Nörgeln', weight: 3, maxInRow: 1, effects: [{ kind: 'grumble', amount: 9 }] },
      { id: 'interject', name: 'Dazwischenreden', weight: 2, maxInRow: 1, effects: [{ kind: 'distract', amount: 1 }, { kind: 'grumble', amount: 4 }] },
      { id: 'ruffle', name: 'Federn schütteln', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 8 }] },
    ],
  },
};

/** Gruppe, Grummel und Lärm je Spielerzahl (Index 0 = allein). Mit dem Bot abgestimmt. */
export const GROUPS: { opponents: OpponentId[]; grummelPercent: number; loudnessPercent: number }[] = [
  { opponents: ['mushroom', 'crow'], grummelPercent: 120, loudnessPercent: 135 },
  { opponents: ['mushroom', 'crow', 'mushroom'], grummelPercent: 170, loudnessPercent: 190 },
  { opponents: ['mushroom', 'crow', 'mushroom', 'crow'], grummelPercent: 190, loudnessPercent: 230 },
  { opponents: ['mushroom', 'crow', 'mushroom', 'crow', 'mushroom'], grummelPercent: 185, loudnessPercent: 260 },
];
