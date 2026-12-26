/** Geführter Einstieg (#2384): sieben Stellungen aus echten Aufträgen, je ein neuer Handgriff. */
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import { cellAt } from './puzzles';
import { WARE } from '@brett-und-blatt/fabrik';
import { SOLUTIONS } from './solutions';
import { applyMove, setup, simulate, tryMove, type BuildMove, type MoveCell, type TinkerMove, type TinkerState } from './rules';

const east = (at: number): MoveCell => ({ at, dir: 0 });
const south = (at: number): MoveCell => ({ at, dir: 1 });
const belt = (...cells: MoveCell[]): BuildMove => ({ type: 'belt', cells });
const after = (puzzle: string, ...moves: BuildMove[]): TinkerState => moves.reduce((s: TinkerState, move) => applyMove(s, 0, move).state, setup(puzzle));

/** Jeder Bauzug dieser Art, nach dem der Lauf gelingt, zählt. */
const solves = (type: 'belt' | 'place') => (move: TinkerMove, state: TinkerState): boolean => {
  if (move.type !== type) return false;
  const next = tryMove(state, 0, move);
  return next !== null && simulate(next.state).solved;
};

/** Die fertige Wasserbahn vom Brunnen ins Ziel darunter. */
const SIDE_WATER: readonly MoveCell[] = Array.from({ length: 6 }, (_, i) => south(cellAt(6, 2 + i)));
/** Die Bahn vom Acker ins Ziel darunter, in zwei Stücken. */
const COLUMN: readonly MoveCell[] = Array.from({ length: 6 }, (_, i) => south(cellAt(0, 2 + i)));
const FIRST_HALF = belt(...COLUMN.slice(0, 3));
const SECOND_HALF = belt(...COLUMN.slice(3));

const CROSS_WATER = belt(
  south(cellAt(6, 2)), south(cellAt(6, 3)), { at: cellAt(6, 4), dir: 2 }, { at: cellAt(5, 4), dir: 2 }, { at: cellAt(4, 4), dir: 2 },
  { at: cellAt(3, 4), dir: 2 }, { at: cellAt(2, 4), dir: 2 }, { at: cellAt(1, 4), dir: 2 }, south(cellAt(0, 4)), south(cellAt(0, 5)), south(cellAt(0, 6)), south(cellAt(0, 7)),
);
const CROSS_GRAIN = belt(
  south(cellAt(1, 2)), south(cellAt(1, 3)), { at: cellAt(1, 4), dir: 1, bridge: true }, south(cellAt(1, 5)), east(cellAt(1, 6)), east(cellAt(2, 6)),
  east(cellAt(3, 6)), east(cellAt(4, 6)), east(cellAt(5, 6)), east(cellAt(6, 6)), south(cellAt(7, 6)), south(cellAt(7, 7)),
);

/** Acker oben links, Mehlziel unten rechts: hinein von oben, hinaus nach rechts. */
const MILL_BELTS: readonly BuildMove[] = [
  belt(south(cellAt(0, 2)), south(cellAt(0, 3)), south(cellAt(0, 4)), south(cellAt(0, 5)), south(cellAt(0, 6)), east(cellAt(0, 7)), east(cellAt(1, 7)), east(cellAt(2, 7))),
  belt(east(cellAt(5, 8))),
];

/** Zweigt mitten auf der halbfertigen Bahn zum unteren Ziel ab. */
const BRANCH: BuildMove = {
  type: 'belt',
  cells: [south(cellAt(4, 6)), south(cellAt(4, 7)), east(cellAt(4, 8)), east(cellAt(5, 8))],
  routers: [{ at: cellAt(4, 5), part: 'splitter' }],
};

/** Die knappste Bahn des ersten Wagen-Auftrags, in zwei Stücken. */
const TO_STORE = (SOLUTIONS['market-wagon']![2]![0] as Extract<BuildMove, { type: 'belt' }>).cells;
const HALF = Math.floor(TO_STORE.length / 2);

/** Hinter der gemischten Bahn liegen die beiden Ausgänge schon, die Sortierweiche fehlt. */
const SORT_EXITS: readonly BuildMove[] = [
  belt(south(cellAt(3, 6)), { at: cellAt(3, 7), dir: 2 }, { at: cellAt(2, 7), dir: 2 }, south(cellAt(1, 7))),
  belt(east(cellAt(4, 5)), east(cellAt(5, 5)), south(cellAt(6, 5)), south(cellAt(6, 6)), south(cellAt(6, 7))),
];

export const lessons: readonly Lesson<TinkerState, TinkerMove>[] = [
  {
    id: 'ziehen',
    title: 'Die Bahn verlängern',
    text: 'Die Bahn vom Acker hört mitten auf dem Brett auf. Zieh von ihrem Ende bis zum Ziel.',
    position: () => after('side-by-side', belt(...SIDE_WATER), FIRST_HALF),
    solution: SECOND_HALF,
    accepts: solves('belt'),
    success: 'Die Bahn reicht bis zum Ziel. Jetzt kommen Korn und Wasser an.',
    retry: 'Die Bahn muss bis ins Ziel für Korn führen.',
  },
  {
    id: 'bruecke',
    title: 'Über Kreuz',
    text: 'Das Korn muss nach rechts unten, die Wasserbahn liegt im Weg. Zieh einfach gerade darüber.',
    position: () => after('crosswise', CROSS_WATER),
    solution: CROSS_GRAIN,
    accepts: solves('belt'),
    success: 'Eine Brücke! Sie entsteht von selbst, wenn du eine Bahn gerade überquerst.',
    retry: 'Zieh vom Acker bis ins Ziel für Korn und kreuze die Wasserbahn gerade.',
  },
  {
    id: 'muehle',
    title: 'Die Mühle',
    text: 'Aus Korn wird Mehl. Wähle die Mühle und setz sie zwischen die beiden Bahnen.',
    position: () => after('flour', ...MILL_BELTS),
    solution: { type: 'place', part: 'mill', at: cellAt(3, 7) },
    accepts: solves('place'),
    success: 'Die Mühle nimmt Korn an und gibt Mehl ab.',
    retry: 'Die Mühle braucht eine Bahn, die hineinführt, und eine, die hinausführt.',
  },
  {
    id: 'weiche',
    title: 'Die Weiche',
    text: 'Beide Ziele wollen Holz. Beginn die zweite Bahn mitten auf der ersten und zieh zum unteren Ziel.',
    position: () => after('one-for-two'),
    solution: BRANCH,
    accepts: solves('belt'),
    success: 'Eine Weiche: Sie gibt das Holz abwechselnd in beide Bahnen.',
    retry: 'Fang mitten auf der liegenden Bahn an und hör im unteren Ziel auf.',
  },
  {
    id: 'laufen',
    title: 'Laufen lassen',
    text: 'Alles ist gebaut. Drück auf „Laufen lassen“ und sieh zu.',
    position: () => after('side-by-side', belt(...SIDE_WATER), FIRST_HALF, SECOND_HALF),
    solution: { type: 'run' },
    success: 'So prüfst du jeden Auftrag: Das Ziel muss drei Minuten hintereinander erreicht werden.',
    retry: 'Tippe auf „Laufen lassen“.',
  },
  {
    id: 'lager',
    title: 'Ins Lager',
    text: 'Alle zwei Minuten holt der Marktwagen Korn aus dem Lager. Zieh die Bahn bis ins Lager.',
    position: () => after('market-wagon', belt(...TO_STORE.slice(0, HALF))),
    solution: belt(...TO_STORE.slice(HALF)),
    accepts: solves('belt'),
    success: 'Das Lager sammelt, bis der Wagen kommt. Er muss jedes Mal voll werden.',
    retry: 'Die Bahn muss bis ins Lager führen.',
  },
  {
    id: 'sortieren',
    title: 'Die Sortierweiche',
    text: 'Korn und Holz kommen durcheinander. Setz die Sortierweiche „Korn“ auf die Stelle, an der die gemischte Bahn weitergeht.',
    position: () => after('mixed-belt', ...SORT_EXITS),
    solution: { type: 'place', part: 'sorter', at: cellAt(3, 5), filter: WARE.grain },
    accepts: solves('place'),
    success: 'Korn fährt geradeaus, alles andere biegt ab.',
    retry: 'Die Sortierweiche „Korn“ gehört auf die Stelle, wo unten das Korn und rechts das Holz weitergeht.',
  },
];

export const lessonSets: readonly LessonSet<TinkerState, TinkerMove>[] = [
  { id: 'einstieg', title: 'Einstieg', hint: '7 kurze Lektionen an der Werkbank', seats: 1, names: ['Du'], lessons },
];
