import * as g1 from './gruppe1';
import * as g2 from './gruppe2';
import * as g3 from './gruppe3';
import * as g4 from './gruppe4';
import * as g5 from './gruppe5';
import * as g6 from './gruppe6';
import type { FigureSet } from './kit';

/** Eigene Zeichnungen je Stil; was fehlt (die Helden), bleibt in der sanften Zeichnung aus `svg.ts`. */
export const STYLE_FIGURES: Record<'kantig' | 'wild', FigureSet> = {
  kantig: { ...g1.KANTIG, ...g2.KANTIG, ...g3.KANTIG, ...g4.KANTIG, ...g5.KANTIG, ...g6.KANTIG },
  wild: { ...g1.WILD, ...g2.WILD, ...g3.WILD, ...g4.WILD, ...g5.WILD, ...g6.WILD },
};
