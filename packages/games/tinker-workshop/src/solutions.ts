/** Musterlösungen, mit einer Zufallssuche über den Rechenkern gefunden: zuerst Gebäude, dann je Bahn ein Zug. */
import type { BuildMove } from './rules';

export const SOLUTIONS: Record<'first-belt' | 'first-mutschel' | 'split-and-cross', readonly BuildMove[]> = {
  'first-belt': [
    { type: 'belt', cells: [{ at: 10, dir: 0 }, { at: 11, dir: 0 }, { at: 12, dir: 0 }, { at: 13, dir: 1 }, { at: 21, dir: 1 }, { at: 29, dir: 1 }, { at: 37, dir: 2 }, { at: 36, dir: 1 }, { at: 44, dir: 2 }, { at: 43, dir: 2 }, { at: 42, dir: 1 }, { at: 50, dir: 1 }, { at: 58, dir: 1 }, { at: 66, dir: 0 }, { at: 67, dir: 0 }, { at: 68, dir: 0 }, { at: 69, dir: 0 }] },
  ],
  'first-mutschel': [
    { type: 'place', part: 'mill', at: 18 },
    { type: 'place', part: 'kneading-room', at: 29 },
    { type: 'place', part: 'oven', at: 59 },
    { type: 'belt', cells: [{ at: 10, dir: 1 }] },
    { type: 'belt', cells: [{ at: 36, dir: 1 }, { at: 44, dir: 1 }, { at: 52, dir: 1 }] },
    { type: 'belt', cells: [{ at: 69, dir: 0 }] },
    { type: 'belt', cells: [{ at: 66, dir: 0 }] },
    { type: 'belt', cells: [{ at: 28, dir: 0 }] },
    { type: 'belt', cells: [{ at: 22, dir: 1 }] },
  ],
  'split-and-cross': [
    { type: 'place', part: 'splitter', at: 36 },
    { type: 'place', part: 'sawmill', at: 52 },
    { type: 'belt', cells: [{ at: 17, dir: 1 }, { at: 25, dir: 0 }, { at: 26, dir: 0 }, { at: 27, dir: 1 }, { at: 35, dir: 0 }] },
    { type: 'belt', cells: [{ at: 37, dir: 0 }] },
    { type: 'belt', cells: [{ at: 44, dir: 1 }] },
    { type: 'belt', cells: [{ at: 62, dir: 1 }] },
    { type: 'belt', cells: [{ at: 22, dir: 1 }, { at: 30, dir: 2 }, { at: 29, dir: 1 }, { at: 37, dir: 1, bridge: true }, { at: 45, dir: 2 }, { at: 44, dir: 2, bridge: true }, { at: 43, dir: 1 }, { at: 51, dir: 1 }, { at: 59, dir: 1 }, { at: 67, dir: 2 }, { at: 66, dir: 2 }] },
  ],
};
