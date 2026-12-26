/**
 * Je Auftrag drei Musterlösungen (einfach, gut, sehr knapp), mit einer Zufallssuche über den Rechenkern
 * gefunden: zuerst die Teile, dann je Bahnstück ein Zug. Die Tests rechnen jede nach.
 */
import type { BuildMove } from './rules';

export const SOLUTIONS: Record<string, readonly (readonly BuildMove[])[]> = {
  'first-belt': [
    [
      { type: 'belt', cells: [{ at: 10, dir: 0 }, { at: 11, dir: 0 }, { at: 12, dir: 0 }, { at: 13, dir: 1 }, { at: 21, dir: 1 }, { at: 29, dir: 1 }, { at: 37, dir: 1 }, { at: 45, dir: 2 }, { at: 44, dir: 2 }, { at: 43, dir: 2 }, { at: 42, dir: 2 }, { at: 41, dir: 2 }, { at: 40, dir: 1 }, { at: 48, dir: 1 }, { at: 56, dir: 1 }, { at: 64, dir: 1 }, { at: 72, dir: 0 }, { at: 73, dir: 0 }, { at: 74, dir: 0 }, { at: 75, dir: 0 }, { at: 76, dir: 0 }, { at: 77, dir: 0 }] },
    ],
    [
      { type: 'belt', cells: [{ at: 10, dir: 0 }, { at: 11, dir: 0 }, { at: 12, dir: 0 }, { at: 13, dir: 0 }, { at: 14, dir: 1 }, { at: 22, dir: 1 }, { at: 30, dir: 1 }, { at: 38, dir: 1 }, { at: 46, dir: 2 }, { at: 45, dir: 2 }, { at: 44, dir: 2 }, { at: 43, dir: 2 }, { at: 42, dir: 1 }, { at: 50, dir: 1 }, { at: 58, dir: 1 }, { at: 66, dir: 0 }, { at: 67, dir: 0 }, { at: 68, dir: 0 }, { at: 69, dir: 0 }] },
    ],
    [
      { type: 'belt', cells: [{ at: 10, dir: 0 }, { at: 11, dir: 0 }, { at: 12, dir: 0 }, { at: 13, dir: 1 }, { at: 21, dir: 1 }, { at: 29, dir: 1 }, { at: 37, dir: 1 }, { at: 45, dir: 2 }, { at: 44, dir: 2 }, { at: 43, dir: 2 }, { at: 42, dir: 1 }, { at: 50, dir: 1 }, { at: 58, dir: 1 }, { at: 66, dir: 0 }, { at: 67, dir: 0 }, { at: 68, dir: 0 }, { at: 69, dir: 0 }] },
    ],
  ],
  'first-mutschel': [
    [
      { type: 'place', part: 'mill', at: 49 },
      { type: 'place', part: 'kneading-room', at: 38 },
      { type: 'place', part: 'oven', at: 19 },
      { type: 'belt', cells: [{ at: 17, dir: 1 }, { at: 25, dir: 1 }, { at: 33, dir: 1 }, { at: 41, dir: 1 }] },
      { type: 'belt', cells: [{ at: 22, dir: 1 }, { at: 30, dir: 1 }] },
      { type: 'belt', cells: [{ at: 37, dir: 2 }, { at: 36, dir: 3 }] },
      { type: 'belt', cells: [{ at: 51, dir: 0 }, { at: 52, dir: 0 }, { at: 53, dir: 0 }, { at: 54, dir: 3 }] },
      { type: 'belt', cells: [{ at: 29, dir: 1 }, { at: 37, dir: 1, bridge: true }, { at: 45, dir: 1 }, { at: 53, dir: 1, bridge: true }, { at: 61, dir: 1 }, { at: 69, dir: 0 }] },
      { type: 'belt', cells: [{ at: 66, dir: 0 }, { at: 67, dir: 3 }, { at: 59, dir: 3 }, { at: 51, dir: 3, bridge: true }, { at: 43, dir: 3 }, { at: 35, dir: 3 }] },
    ],
    [
      { type: 'place', part: 'mill', at: 49 },
      { type: 'place', part: 'kneading-room', at: 54 },
      { type: 'place', part: 'oven', at: 67 },
      { type: 'belt', cells: [{ at: 17, dir: 1 }, { at: 25, dir: 1 }, { at: 33, dir: 1 }, { at: 41, dir: 1 }] },
      { type: 'belt', cells: [{ at: 22, dir: 1 }, { at: 30, dir: 1 }, { at: 38, dir: 1 }, { at: 46, dir: 1 }] },
      { type: 'belt', cells: [{ at: 51, dir: 0 }, { at: 52, dir: 0 }, { at: 53, dir: 0 }] },
      { type: 'belt', cells: [{ at: 61, dir: 2 }, { at: 60, dir: 1 }] },
      { type: 'belt', cells: [{ at: 66, dir: 0 }] },
      { type: 'belt', cells: [{ at: 69, dir: 0 }] },
    ],
    [
      { type: 'place', part: 'mill', at: 3 },
      { type: 'place', part: 'kneading-room', at: 29 },
      { type: 'place', part: 'oven', at: 59 },
      { type: 'belt', cells: [{ at: 2, dir: 0 }] },
      { type: 'belt', cells: [{ at: 20, dir: 1 }, { at: 28, dir: 0 }] },
      { type: 'belt', cells: [{ at: 22, dir: 1 }] },
      { type: 'belt', cells: [{ at: 45, dir: 1 }, { at: 53, dir: 1 }, { at: 61, dir: 2 }] },
      { type: 'belt', cells: [{ at: 66, dir: 0 }] },
      { type: 'belt', cells: [{ at: 69, dir: 0 }] },
    ],
  ],
  'split-and-cross': [
    [
      { type: 'place', part: 'sawmill', at: 54 },
      { type: 'place', part: 'splitter', at: 51 },
      { type: 'belt', cells: [{ at: 17, dir: 1 }, { at: 25, dir: 1 }, { at: 33, dir: 1 }, { at: 41, dir: 1 }, { at: 49, dir: 0 }, { at: 50, dir: 0 }] },
      { type: 'belt', cells: [{ at: 43, dir: 0 }, { at: 44, dir: 0 }, { at: 45, dir: 0 }] },
      { type: 'belt', cells: [{ at: 52, dir: 0 }, { at: 53, dir: 0 }] },
      { type: 'belt', cells: [{ at: 61, dir: 2 }, { at: 60, dir: 2 }, { at: 59, dir: 2 }, { at: 58, dir: 1 }, { at: 66, dir: 0 }, { at: 67, dir: 0 }, { at: 68, dir: 0 }, { at: 69, dir: 0 }] },
      { type: 'belt', cells: [{ at: 22, dir: 1 }, { at: 30, dir: 2 }, { at: 29, dir: 2 }, { at: 28, dir: 2 }, { at: 27, dir: 2 }, { at: 26, dir: 2 }, { at: 25, dir: 2, bridge: true }, { at: 24, dir: 1 }, { at: 32, dir: 1 }, { at: 40, dir: 1 }, { at: 48, dir: 1 }, { at: 56, dir: 1 }] },
    ],
    [
      { type: 'place', part: 'sawmill', at: 66 },
      { type: 'place', part: 'splitter', at: 49 },
      { type: 'belt', cells: [{ at: 17, dir: 1 }, { at: 25, dir: 1 }, { at: 33, dir: 1 }, { at: 41, dir: 1 }] },
      { type: 'belt', cells: [{ at: 50, dir: 0 }, { at: 51, dir: 0 }, { at: 52, dir: 0 }, { at: 53, dir: 0 }, { at: 54, dir: 3 }] },
      { type: 'belt', cells: [{ at: 57, dir: 0 }, { at: 58, dir: 1 }] },
      { type: 'belt', cells: [{ at: 68, dir: 0 }, { at: 69, dir: 0 }] },
      { type: 'belt', cells: [{ at: 22, dir: 1 }, { at: 30, dir: 2 }, { at: 29, dir: 2 }, { at: 28, dir: 2 }, { at: 27, dir: 2 }, { at: 26, dir: 2 }, { at: 25, dir: 2, bridge: true }, { at: 24, dir: 1 }, { at: 32, dir: 1 }, { at: 40, dir: 1 }, { at: 48, dir: 1 }, { at: 56, dir: 1 }] },
    ],
    [
      { type: 'place', part: 'sawmill', at: 59 },
      { type: 'place', part: 'splitter', at: 44 },
      { type: 'belt', cells: [{ at: 17, dir: 0 }, { at: 18, dir: 0 }, { at: 19, dir: 0 }, { at: 20, dir: 1 }, { at: 28, dir: 1 }, { at: 36, dir: 1 }] },
      { type: 'belt', cells: [{ at: 45, dir: 0 }] },
      { type: 'belt', cells: [{ at: 52, dir: 1 }] },
      { type: 'belt', cells: [{ at: 69, dir: 0 }] },
      { type: 'belt', cells: [{ at: 13, dir: 1 }, { at: 21, dir: 1 }, { at: 29, dir: 1 }, { at: 37, dir: 1 }, { at: 45, dir: 1, bridge: true }, { at: 53, dir: 2 }, { at: 52, dir: 2, bridge: true }, { at: 51, dir: 2 }, { at: 50, dir: 2 }, { at: 49, dir: 1 }, { at: 57, dir: 1 }] },
    ],
  ],
};
