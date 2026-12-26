/** Geführter Einstieg (#2384): fünf Stellungen aus echten Aufträgen, je ein neuer Handgriff. */
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import { cellAt } from './puzzles';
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
];

export const lessonSets: readonly LessonSet<TinkerState, TinkerMove>[] = [
  { id: 'einstieg', title: 'Einstieg', hint: '5 kurze Lektionen an der Werkbank', seats: 1, names: ['Du'], lessons },
];
