/**
 * Die Aufträge als Daten. Nummern der festen Gebäude: 1, 2, … in der Reihenfolge von `fixed`.
 * `solutions` sind die Musterlösungen der Ergebniskarte; der Bot baut eine davon Zug für Zug nach.
 */
import { WARE, type BuildingKey, type WareKey } from '@brett-und-blatt/fabrik';
import type { BuildMove } from './rules';
import { SOLUTIONS } from './solutions';

export const WIDTH = 8;
export const HEIGHT = 10;
export const cellAt = (x: number, y: number): number => y * WIDTH + x;

export interface FixedBuilding {
  part: BuildingKey;
  at: number;
  /** Nur Ziele: Welche Ware zählt. */
  filter?: number;
}

export interface Goal {
  /** Nummer des festen Ziels. */
  target: number;
  ware: number;
  perMinute: number;
}

export interface Puzzle {
  id: string;
  /** Kapitel 1 bis 3. */
  chapter: number;
  name: string;
  task: string;
  /** Erste Hilfestufe: ein Gedanke in Worten, ohne den Weg zu verraten. Danach hilft der Tipp der App. */
  help: string;
  /** Halbfertiges Brett: liegt beim Start schon und lässt sich abreißen. */
  start?: readonly BuildMove[];
  fixed: readonly FixedBuilding[];
  blocked: readonly number[];
  /** Was man selbst setzen darf (Bahnen und Brücken gehen immer). */
  parts: readonly BuildingKey[];
  goals: readonly Goal[];
  /** Drei geprüfte Musterlösungen: einfach, gut, sehr knapp. */
  solutions: readonly (readonly BuildMove[])[];
}

const source = (part: BuildingKey, x: number, y: number): FixedBuilding => ({ part, at: cellAt(x, y) });
const target = (ware: WareKey, x: number, y: number): FixedBuilding => ({ part: 'target', at: cellAt(x, y), filter: WARE[ware] });
const column = (x: number, from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => cellAt(x, from + i));
const row = (y: number, from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => cellAt(from + i, y));

export const PUZZLES: readonly Puzzle[] = [
  {
    id: 'first-belt',
    chapter: 1,
    name: 'Erste Bahn',
    task: 'Bring 30 Korn je Minute zum Müller.',
    help: 'Die Felsen lassen links und rechts eine Lücke. Fang beim Acker an.',
    fixed: [source('field', 0, 0), target('grain', 6, 8)],
    blocked: [...row(3, 0, 4), ...row(6, 3, 7)],
    parts: [],
    goals: [{ target: 2, ware: WARE.grain, perMinute: 30 }],
    solutions: SOLUTIONS['first-belt']!,
  },
  {
    id: 'round-the-rock',
    chapter: 1,
    name: 'Um den Fels',
    task: 'Bring 30 Wasser je Minute zum Ziel.',
    help: 'Geh in Schlangenlinien: erst an der einen Seite vorbei, dann an der anderen.',
    fixed: [source('well', 6, 0), target('water', 0, 8)],
    blocked: [...row(3, 3, 7), ...row(6, 0, 4)],
    parts: [],
    goals: [{ target: 2, ware: WARE.water, perMinute: 30 }],
    solutions: SOLUTIONS['round-the-rock']!,
  },
  {
    id: 'long-wall',
    chapter: 1,
    name: 'Die lange Mauer',
    task: 'Bring 15 Holz je Minute auf die andere Seite.',
    help: 'Nur ganz oben ist noch ein Durchgang.',
    fixed: [source('woodlot', 0, 7), target('wood', 6, 7)],
    blocked: [...column(3, 1, 9)],
    parts: [],
    goals: [{ target: 2, ware: WARE.wood, perMinute: 15 }],
    solutions: SOLUTIONS['long-wall']!,
  },
  {
    id: 'side-by-side',
    chapter: 1,
    name: 'Zwei Wege',
    task: 'Bring Korn und Wasser nach unten, je 30 in der Minute.',
    help: 'Jede Quelle bekommt ihre eigene Bahn zu ihrem eigenen Ziel.',
    fixed: [source('field', 0, 0), source('well', 6, 0), target('grain', 0, 8), target('water', 6, 8)],
    blocked: [...row(4, 3, 4), ...row(5, 3, 4)],
    parts: [],
    goals: [{ target: 3, ware: WARE.grain, perMinute: 30 }, { target: 4, ware: WARE.water, perMinute: 30 }],
    solutions: SOLUTIONS['side-by-side']!,
  },
  {
    id: 'crosswise',
    chapter: 1,
    name: 'Über Kreuz',
    task: 'Die Ziele liegen vertauscht: je 30 Korn und Wasser in der Minute.',
    help: 'Zieh die zweite Bahn gerade über die erste. Dann entsteht eine Brücke.',
    fixed: [source('field', 0, 0), source('well', 6, 0), target('water', 0, 8), target('grain', 6, 8)],
    blocked: [],
    parts: [],
    goals: [{ target: 3, ware: WARE.water, perMinute: 30 }, { target: 4, ware: WARE.grain, perMinute: 30 }],
    solutions: SOLUTIONS['crosswise']!,
  },
  {
    id: 'three-belts',
    chapter: 1,
    name: 'Drei Bahnen',
    task: 'Holz, Korn und Wasser sollen ankommen: 15, 30 und 30 je Minute.',
    help: 'Fang mit der längsten Bahn an und lass gerade Stücke zum Überqueren.',
    fixed: [source('field', 0, 0), source('well', 3, 0), source('woodlot', 6, 0), target('wood', 0, 8), target('grain', 3, 8), target('water', 6, 8)],
    blocked: [],
    parts: [],
    goals: [{ target: 4, ware: WARE.wood, perMinute: 15 }, { target: 5, ware: WARE.grain, perMinute: 30 }, { target: 6, ware: WARE.water, perMinute: 30 }],
    solutions: SOLUTIONS['three-belts']!,
  },
  {
    id: 'flour',
    chapter: 2,
    name: 'Mehl mahlen',
    task: 'Liefere 15 Mehl je Minute.',
    help: 'Die Mühle steht zwischen Acker und Ziel: eine Bahn hinein, eine hinaus.',
    fixed: [source('field', 0, 0), target('flour', 6, 8)],
    blocked: [...row(4, 2, 5)],
    parts: ['mill'],
    goals: [{ target: 2, ware: WARE.flour, perMinute: 15 }],
    solutions: SOLUTIONS['flour']!,
  },
  {
    id: 'dough',
    chapter: 2,
    name: 'Teig kneten',
    task: 'Liefere 7 Teig je Minute.',
    help: 'Die Knetstube braucht Mehl und Wasser.',
    fixed: [source('field', 0, 0), source('well', 6, 0), target('dough', 3, 8)],
    blocked: [],
    parts: ['mill', 'kneading-room'],
    goals: [{ target: 3, ware: WARE.dough, perMinute: 7 }],
    solutions: SOLUTIONS['dough']!,
  },
  {
    id: 'paper',
    chapter: 2,
    name: 'Papier schöpfen',
    task: 'Liefere 18 Papier je Minute.',
    help: 'Die Papiermühle braucht Lumpen und Wasser.',
    fixed: [source('rag-collector', 0, 0), source('well', 6, 0), target('paper', 3, 8)],
    blocked: [...row(3, 3, 4)],
    parts: ['paper-mill'],
    goals: [{ target: 3, ware: WARE.paper, perMinute: 18 }],
    solutions: SOLUTIONS['paper']!,
  },
  {
    id: 'jugs',
    chapter: 2,
    name: 'Krüge brennen',
    task: 'Liefere 8 Krüge je Minute.',
    help: 'Aus Lehm wird in der Töpferei ein Rohkrug. Der Brennofen braucht dazu Holz.',
    fixed: [source('clay-pit', 0, 0), source('woodlot', 6, 0), target('jug', 3, 8)],
    blocked: [],
    parts: ['pottery', 'kiln'],
    goals: [{ target: 3, ware: WARE.jug, perMinute: 8 }],
    solutions: SOLUTIONS['jugs']!,
  },
  {
    id: 'first-mutschel',
    chapter: 2,
    name: 'Mahlen und Backen',
    task: 'Backe 6 Mutscheln je Minute.',
    help: 'Von hinten gedacht: Der Backofen braucht Teig und Holz, der Teig braucht Mehl und Wasser.',
    fixed: [source('field', 0, 0), source('well', 6, 0), source('woodlot', 0, 8), target('mutschel', 6, 8)],
    blocked: [],
    parts: ['mill', 'kneading-room', 'oven'],
    goals: [{ target: 4, ware: WARE.mutschel, perMinute: 6 }],
    solutions: SOLUTIONS['first-mutschel']!,
  },
  {
    id: 'mutschel-rocks',
    chapter: 2,
    name: 'Backen zwischen Felsen',
    task: 'Backe 6 Mutscheln je Minute, rund um die Felsen.',
    help: 'Stell zuerst die Werkstätten so, dass sie nah an ihren Zutaten liegen.',
    fixed: [source('field', 0, 0), source('well', 6, 0), source('woodlot', 0, 8), target('mutschel', 6, 8)],
    blocked: [cellAt(3, 2), cellAt(3, 3), cellAt(4, 3), cellAt(2, 6), cellAt(5, 6)],
    parts: ['mill', 'kneading-room', 'oven'],
    goals: [{ target: 4, ware: WARE.mutschel, perMinute: 6 }],
    solutions: SOLUTIONS['mutschel-rocks']!,
  },
  {
    id: 'one-for-two',
    chapter: 3,
    name: 'Eins für zwei',
    task: 'Beide Ziele wollen 7 Holz je Minute, aber vom Holzplatz führt nur eine Bahn weg.',
    help: 'Beginn die zweite Bahn mitten auf der ersten. Dort entsteht eine Weiche.',
    fixed: [source('woodlot', 0, 4), target('wood', 6, 0), target('wood', 6, 8)],
    blocked: [cellAt(2, 4), cellAt(0, 3), cellAt(1, 3), cellAt(0, 6), cellAt(1, 6)],
    parts: ['splitter'],
    goals: [{ target: 2, ware: WARE.wood, perMinute: 7 }, { target: 3, ware: WARE.wood, perMinute: 7 }],
    start: [{ type: 'belt', cells: [{ at: cellAt(2, 5), dir: 0 }, { at: cellAt(3, 5), dir: 0 }, { at: cellAt(4, 5), dir: 3 }, { at: cellAt(4, 4), dir: 3 }, { at: cellAt(4, 3), dir: 3 }, { at: cellAt(4, 2), dir: 3 }, { at: cellAt(4, 1), dir: 0 }, { at: cellAt(5, 1), dir: 0 }] }],
    solutions: SOLUTIONS['one-for-two']!,
  },
  {
    id: 'two-into-one',
    chapter: 3,
    name: 'Zwei für eins',
    task: 'Liefere 45 Korn je Minute. Am Ziel ist nur noch ein Feld frei.',
    help: 'Lass die zweite Bahn auf der ersten enden. Dort entsteht eine Zusammenführung.',
    fixed: [source('field', 0, 0), source('field', 6, 0), target('grain', 3, 8)],
    blocked: [cellAt(2, 8), cellAt(2, 9), cellAt(5, 8), cellAt(5, 9), cellAt(4, 7)],
    parts: ['merger'],
    goals: [{ target: 3, ware: WARE.grain, perMinute: 45 }],
    solutions: SOLUTIONS['two-into-one']!,
  },
  {
    id: 'saw-and-wood',
    chapter: 3,
    name: 'Sägen und sparen',
    task: 'Liefere 12 Bretter und 6 Holz je Minute aus einem Holzplatz.',
    help: 'Eine Weiche teilt das Holz: eine Hälfte sägen, die andere so liefern.',
    fixed: [source('woodlot', 0, 0), target('board', 6, 8), target('wood', 6, 0)],
    blocked: [cellAt(2, 0), cellAt(2, 1), cellAt(0, 2)],
    parts: ['sawmill', 'splitter'],
    goals: [{ target: 2, ware: WARE.board, perMinute: 12 }, { target: 3, ware: WARE.wood, perMinute: 6 }],
    solutions: SOLUTIONS['saw-and-wood']!,
  },
  {
    id: 'split-and-cross',
    chapter: 3,
    name: 'Teilen und Kreuzen',
    task: 'Ein Holzplatz für beide: 12 Bretter und 6 Holz je Minute. Der Müller will außerdem 30 Korn.',
    help: 'Erst die Weiche am Holz, dann die Kornbahn. Wo sie sich treffen, hilft eine Brücke.',
    fixed: [source('woodlot', 0, 0), source('field', 6, 0), target('grain', 0, 8), target('board', 6, 8), target('wood', 6, 4)],
    blocked: [cellAt(2, 0), cellAt(2, 1), cellAt(0, 2)],
    parts: ['sawmill', 'splitter', 'merger'],
    goals: [{ target: 3, ware: WARE.grain, perMinute: 30 }, { target: 4, ware: WARE.board, perMinute: 12 }, { target: 5, ware: WARE.wood, perMinute: 6 }],
    solutions: SOLUTIONS['split-and-cross']!,
  },
  {
    id: 'split-the-grain',
    chapter: 3,
    name: 'Halbe Ernte',
    task: 'Liefere 14 Korn und 7 Mehl je Minute aus einem Acker, dazu 30 Wasser.',
    help: 'Eine Weiche teilt das Korn zwischen Ziel und Mühle.',
    fixed: [source('field', 0, 0), source('well', 6, 0), target('grain', 0, 8), target('flour', 6, 8), target('water', 0, 4)],
    blocked: [cellAt(2, 0), cellAt(2, 1), cellAt(0, 2)],
    parts: ['mill', 'splitter'],
    goals: [{ target: 3, ware: WARE.grain, perMinute: 14 }, { target: 4, ware: WARE.flour, perMinute: 7 }, { target: 5, ware: WARE.water, perMinute: 30 }],
    solutions: SOLUTIONS['split-the-grain']!,
  },
  {
    id: 'bakery-and-saw',
    chapter: 3,
    name: 'Bäcker und Schreiner',
    task: 'Backe 6 Mutscheln und säge 12 Bretter je Minute. Es gibt nur einen Holzplatz.',
    help: 'Der Ofen braucht nur wenig Holz. Teile es mit einer Weiche zwischen Ofen und Säge.',
    fixed: [source('field', 0, 0), source('well', 6, 0), source('woodlot', 0, 8), target('mutschel', 6, 8), target('board', 6, 4)],
    blocked: [cellAt(2, 8), cellAt(2, 9), cellAt(0, 7)],
    parts: ['mill', 'kneading-room', 'oven', 'sawmill', 'splitter'],
    goals: [{ target: 4, ware: WARE.mutschel, perMinute: 6 }, { target: 5, ware: WARE.board, perMinute: 12 }],
    solutions: SOLUTIONS['bakery-and-saw']!,
  },
];

export const puzzleOf = (id: string): Puzzle => PUZZLES.find((p) => p.id === id) ?? PUZZLES[0]!;

/** „2.3“: Kapitel und Platz darin. */
export const puzzleNumber = (id: string): string => {
  const { chapter } = puzzleOf(id);
  return `${chapter}.${PUZZLES.filter((p) => p.chapter === chapter).findIndex((p) => p.id === id) + 1}`;
};
