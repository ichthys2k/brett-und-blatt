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
  /** Nur Ziele und Lager: Welche Ware zählt. */
  filter?: number;
}

export interface Goal {
  /** Nummer des festen Ziels. */
  target: number;
  ware: number;
  perMinute: number;
  /** Das Ziel ist ein Lager: Alle `every` Minuten holt der Marktwagen bis zu `amount` Stück. */
  wagon?: { every: number; amount: number };
}

/** So viel muss je Minute ankommen bzw. im Wagen liegen. */
export const needOf = (goal: Goal): number => goal.wagon?.amount ?? goal.perMinute;

export interface Puzzle {
  id: string;
  /** Kapitel 1 bis 6. */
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
  /** Waren, für die es eine Sortierweiche gibt (`parts` enthält dann `sorter`). */
  sorts?: readonly number[];
  goals: readonly Goal[];
  /** Drei geprüfte Musterlösungen: einfach, gut, sehr knapp. */
  solutions: readonly (readonly BuildMove[])[];
}

const source = (part: BuildingKey, x: number, y: number): FixedBuilding => ({ part, at: cellAt(x, y) });
const target = (ware: WareKey, x: number, y: number): FixedBuilding => ({ part: 'target', at: cellAt(x, y), filter: WARE[ware] });
const store = (ware: WareKey, x: number, y: number): FixedBuilding => ({ part: 'store', at: cellAt(x, y), filter: WARE[ware] });
const wagon = (target: number, ware: WareKey, amount: number, every: number): Goal => ({ target, ware: WARE[ware], perMinute: amount / every, wagon: { every, amount } });
/** Eine Mauer quer über das Brett mit genau einem Durchlass. */
const wall = (y: number, gap: number): number[] => Array.from({ length: WIDTH }, (_, x) => cellAt(x, y)).filter((cell) => cell !== cellAt(gap, y));
const lay = (...cells: [x: number, y: number, dir: 0 | 1 | 2 | 3][]): BuildMove => ({ type: 'belt', cells: cells.map(([x, y, dir]) => ({ at: cellAt(x, y), dir })) });
const put = (part: 'merger', x: number, y: number): BuildMove => ({ type: 'place', part, at: cellAt(x, y) });
const column = (x: number, from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => cellAt(x, from + i));
const row = (y: number, from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => cellAt(from + i, y));

/** Eine Mühle, die allein nicht reicht: die halbe Bäckerei steht schon. */
const START_SECOND_MILL: readonly BuildMove[] = [
  { type: 'place', part: 'mill', at: 58 },
  { type: 'place', part: 'kneading-room', at: 45 },
  { type: 'belt', cells: [{ at: 17, dir: 1 }, { at: 25, dir: 1 }, { at: 33, dir: 1 }, { at: 41, dir: 1 }, { at: 49, dir: 1 }, { at: 57, dir: 0 }] },
  { type: 'belt', cells: [{ at: 61, dir: 1 }, { at: 69, dir: 1 }, { at: 77, dir: 2 }, { at: 76, dir: 2 }, { at: 75, dir: 2 }, { at: 74, dir: 2 }] },
  { type: 'belt', cells: [{ at: 62, dir: 3 }] },
  { type: 'belt', cells: [{ at: 51, dir: 0 }, { at: 52, dir: 0 }] },
];

/** Zwei Quellen laufen über eine Zusammenführung durch die Lücke. */
const START_MIXED_BELT: readonly BuildMove[] = [
  put('merger', 3, 2),
  lay([0, 2, 0], [1, 2, 0], [2, 2, 0]),
  lay([6, 2, 2], [5, 2, 2], [4, 2, 2]),
  lay([3, 3, 1], [3, 4, 1], [3, 5, 1]),
];

/** Dazu eine Kreisbahn, in die die gemischte Bahn mündet. */
const START_ROUNDABOUT: readonly BuildMove[] = [
  put('merger', 3, 2),
  put('merger', 3, 5),
  lay([0, 2, 0], [1, 2, 0], [2, 2, 0]),
  lay([6, 2, 2], [5, 2, 2], [4, 2, 2]),
  lay([3, 3, 1], [3, 4, 1]),
  lay([4, 5, 0], [5, 5, 0], [6, 5, 1], [6, 6, 2], [5, 6, 2], [4, 6, 2], [3, 6, 2], [2, 6, 2], [1, 6, 3], [1, 5, 0], [2, 5, 0]),
];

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
  {
    id: 'second-mill',
    chapter: 4,
    name: 'Die volle Mühle',
    task: 'Liefere 14 Teig je Minute. Eine Mühle reicht dafür nicht.',
    help: 'Lass es einmal laufen und frag „Wo ist es eng?“. Dann bau daneben, was dort fehlt.',
    start: START_SECOND_MILL,
    fixed: [source('field', 0, 0), source('field', 6, 0), source('well', 6, 8), target('dough', 0, 8)],
    blocked: [],
    parts: ['mill', 'kneading-room'],
    goals: [{ target: 4, ware: WARE.dough, perMinute: 14 }],
    solutions: SOLUTIONS['second-mill']!,
  },
  {
    id: 'two-saws',
    chapter: 4,
    name: 'Zwei Sägen',
    task: 'Säge 56 Bretter je Minute.',
    help: 'Ein Sägewerk schafft höchstens 30 Bretter in der Minute. Jeder Holzplatz bekommt sein eigenes.',
    fixed: [source('woodlot', 0, 0), source('woodlot', 6, 0), target('board', 3, 8)],
    blocked: [...row(5, 3, 4)],
    parts: ['sawmill'],
    goals: [{ target: 3, ware: WARE.board, perMinute: 56 }],
    solutions: SOLUTIONS['two-saws']!,
  },
  {
    id: 'paper-twice',
    chapter: 4,
    name: 'Viel Papier',
    task: 'Liefere 36 Papier je Minute.',
    help: 'Zwei Papiermühlen nebeneinander. Der Brunnen schafft Wasser für beide: Zieh zwei Bahnen von ihm weg.',
    fixed: [source('rag-collector', 0, 0), source('rag-collector', 6, 0), source('well', 3, 0), target('paper', 3, 8)],
    blocked: [],
    parts: ['paper-mill'],
    goals: [{ target: 4, ware: WARE.paper, perMinute: 36 }],
    solutions: SOLUTIONS['paper-twice']!,
  },
  {
    id: 'cloth',
    chapter: 4,
    name: 'Garn für den Webstuhl',
    task: 'Webe 7 Tuch je Minute.',
    help: 'Der Webstuhl ist hungrig: Eine Spinnstube allein schafft nicht genug Garn.',
    fixed: [source('pasture', 0, 0), source('pasture', 6, 0), target('cloth', 3, 8)],
    blocked: [],
    parts: ['spinning-room', 'loom'],
    goals: [{ target: 3, ware: WARE.cloth, perMinute: 7 }],
    solutions: SOLUTIONS['cloth']!,
  },
  {
    id: 'jugs-twice',
    chapter: 4,
    name: 'Zwei Brennöfen',
    task: 'Liefere 16 Krüge je Minute.',
    help: 'Baue zweimal die ganze Kette aus Töpferei und Brennofen. Das Holz reicht für beide Öfen.',
    fixed: [source('clay-pit', 0, 0), source('clay-pit', 6, 0), source('woodlot', 3, 0), target('jug', 3, 8)],
    blocked: [],
    parts: ['pottery', 'kiln'],
    goals: [{ target: 4, ware: WARE.jug, perMinute: 16 }],
    solutions: SOLUTIONS['jugs-twice']!,
  },
  {
    id: 'double-bakery',
    chapter: 4,
    name: 'Große Backstube',
    task: 'Backe 12 Mutscheln je Minute.',
    help: 'Wie beim kleinen Backen, nur mit zwei Mühlen. Eine Knetstube und ein Backofen reichen.',
    fixed: [source('field', 0, 0), source('field', 6, 0), source('well', 3, 0), source('woodlot', 0, 8), target('mutschel', 6, 8)],
    blocked: [],
    parts: ['mill', 'kneading-room', 'oven'],
    goals: [{ target: 5, ware: WARE.mutschel, perMinute: 12 }],
    solutions: SOLUTIONS['double-bakery']!,
  },
  {
    id: 'market-wagon',
    chapter: 5,
    name: 'Der Marktwagen',
    task: 'Der Wagen holt alle 2 Minuten 50 Korn aus dem Lager.',
    help: 'Das Lager sammelt, bis der Wagen kommt. Zieh eine Bahn vom Acker ins Lager.',
    fixed: [source('field', 0, 0), store('grain', 6, 8)],
    blocked: [...row(3, 0, 5), ...row(6, 2, 7)],
    parts: [],
    goals: [wagon(2, 'grain', 50, 2)],
    solutions: SOLUTIONS['market-wagon']!,
  },
  {
    id: 'flour-wagon',
    chapter: 5,
    name: 'Mehl auf Vorrat',
    task: 'Alle 2 Minuten holt der Wagen 24 Mehl ab.',
    help: 'Die Mühle mahlt stetig, das Lager bewahrt das Mehl bis zum nächsten Wagen auf.',
    fixed: [source('field', 0, 0), store('flour', 6, 8)],
    blocked: [...row(4, 2, 5)],
    parts: ['mill'],
    goals: [wagon(2, 'flour', 24, 2)],
    solutions: SOLUTIONS['flour-wagon']!,
  },
  {
    id: 'two-barns',
    chapter: 5,
    name: 'Zwei Lager',
    task: 'Alle 2 Minuten holt der Wagen 26 Bretter und 12 Holz.',
    help: 'Eine Weiche teilt das Holz: eine Bahn zur Säge, eine direkt ins Holzlager.',
    fixed: [source('woodlot', 3, 0), store('board', 0, 8), store('wood', 6, 8)],
    blocked: [...row(5, 3, 4)],
    parts: ['sawmill', 'splitter'],
    goals: [wagon(2, 'board', 26, 2), wagon(3, 'wood', 12, 2)],
    solutions: SOLUTIONS['two-barns']!,
  },
  {
    id: 'mutschel-wagon',
    chapter: 5,
    name: 'Markttag',
    task: 'Alle 3 Minuten holt der Wagen 18 Mutscheln.',
    help: 'Das ist die ganze Backstube. Am Ende steht kein Ziel, sondern das Lager.',
    fixed: [source('field', 0, 0), source('well', 6, 0), source('woodlot', 0, 8), store('mutschel', 6, 8)],
    blocked: [],
    parts: ['mill', 'kneading-room', 'oven'],
    goals: [wagon(4, 'mutschel', 18, 3)],
    solutions: SOLUTIONS['mutschel-wagon']!,
  },
  {
    id: 'jug-wagon',
    chapter: 5,
    name: 'Krüge für die Fuhre',
    task: 'Alle 2 Minuten holt der Wagen 18 Krüge.',
    help: 'Töpferei, dann Brennofen, dann ins Lager. Das Holz braucht nur der Ofen.',
    fixed: [source('clay-pit', 0, 0), source('woodlot', 6, 0), store('jug', 3, 8)],
    blocked: [...row(4, 3, 4)],
    parts: ['pottery', 'kiln'],
    goals: [wagon(3, 'jug', 18, 2)],
    solutions: SOLUTIONS['jug-wagon']!,
  },
  {
    id: 'two-wagons',
    chapter: 5,
    name: 'Zwei Wagen, ein Acker',
    task: 'Alle 2 Minuten holt der Wagen 28 Korn und 14 Mehl.',
    help: 'Halbe-halbe: Eine Weiche schickt jedes zweite Korn zur Mühle.',
    fixed: [source('field', 3, 0), store('grain', 0, 8), store('flour', 6, 8)],
    blocked: [...row(4, 3, 4)],
    parts: ['mill', 'splitter'],
    goals: [wagon(2, 'grain', 28, 2), wagon(3, 'flour', 14, 2)],
    solutions: SOLUTIONS['two-wagons']!,
  },
  {
    id: 'mixed-belt',
    chapter: 6,
    name: 'Gemischte Bahn',
    task: 'Korn und Holz kommen auf einer Bahn an. Trenne sie: 30 Korn und 15 Holz je Minute.',
    help: 'Setz die Sortierweiche auf das Ende der gemischten Bahn. Die gewählte Ware fährt geradeaus, alles andere biegt ab.',
    sorts: [WARE.grain, WARE.wood],
    start: START_MIXED_BELT,
    fixed: [source('field', 0, 0), source('woodlot', 6, 0), target('grain', 0, 8), target('wood', 6, 8)],
    blocked: [...wall(3, 3)],
    parts: ['sorter', 'merger'],
    goals: [{ target: 3, ware: WARE.grain, perMinute: 30 }, { target: 4, ware: WARE.wood, perMinute: 15 }],
    solutions: SOLUTIONS['mixed-belt']!,
  },
  {
    id: 'needle-eye',
    chapter: 6,
    name: 'Durch das Nadelöhr',
    task: 'Nur eine Bahn passt durch die Mauer. Liefere 30 Korn und 30 Wasser je Minute.',
    help: 'Erst zusammenführen, dann durch die Lücke, dahinter sortieren.',
    sorts: [WARE.grain, WARE.water],
    fixed: [source('field', 0, 0), source('well', 6, 0), target('water', 0, 8), target('grain', 6, 8)],
    blocked: [...wall(3, 4)],
    parts: ['sorter', 'merger'],
    goals: [{ target: 3, ware: WARE.water, perMinute: 30 }, { target: 4, ware: WARE.grain, perMinute: 30 }],
    solutions: SOLUTIONS['needle-eye']!,
  },
  {
    id: 'sort-and-saw',
    chapter: 6,
    name: 'Sortieren und Verarbeiten',
    task: 'Hinter der Mauer: 15 Mehl und 30 Bretter je Minute.',
    help: 'Sortiere gleich hinter der Lücke: das Korn zur Mühle, das Holz ins Sägewerk.',
    sorts: [WARE.grain, WARE.wood],
    fixed: [source('field', 0, 0), source('woodlot', 6, 0), target('flour', 0, 8), target('board', 6, 8)],
    blocked: [...wall(3, 3)],
    parts: ['mill', 'sawmill', 'sorter', 'merger'],
    goals: [{ target: 3, ware: WARE.flour, perMinute: 15 }, { target: 4, ware: WARE.board, perMinute: 28 }],
    solutions: SOLUTIONS['sort-and-saw']!,
  },
  {
    id: 'three-through',
    chapter: 6,
    name: 'Drei durch eine',
    task: 'Korn, Wasser und Holz durch dieselbe Lücke: 30, 30 und 15 je Minute.',
    help: 'Zwei Sortierweichen nacheinander. Jede lässt eine Ware geradeaus und schickt den Rest zur Seite.',
    sorts: [WARE.grain, WARE.water, WARE.wood],
    fixed: [source('field', 0, 0), source('well', 2, 0), source('woodlot', 6, 0), target('wood', 0, 8), target('water', 3, 8), target('grain', 6, 8)],
    blocked: [...wall(4, 5)],
    parts: ['sorter', 'merger'],
    goals: [{ target: 4, ware: WARE.wood, perMinute: 15 }, { target: 5, ware: WARE.water, perMinute: 30 }, { target: 6, ware: WARE.grain, perMinute: 30 }],
    solutions: SOLUTIONS['three-through']!,
  },
  {
    id: 'baker-behind-wall',
    chapter: 6,
    name: 'Backstube hinter der Mauer',
    task: 'Korn und Holz kommen durch dieselbe Lücke. Backe 6 Mutscheln und liefere 6 Holz je Minute.',
    help: 'Sortiere gleich hinter der Lücke. Der Ofen braucht wenig Holz: Gib den Rest über eine Weiche ans Ziel, sonst staut sich alles.',
    sorts: [WARE.grain, WARE.wood],
    fixed: [source('field', 0, 0), source('woodlot', 6, 0), source('well', 0, 8), target('mutschel', 3, 8), target('wood', 6, 8)],
    blocked: [...wall(3, 3)],
    parts: ['mill', 'kneading-room', 'oven', 'sorter', 'merger', 'splitter'],
    goals: [{ target: 4, ware: WARE.mutschel, perMinute: 6 }, { target: 5, ware: WARE.wood, perMinute: 6 }],
    solutions: SOLUTIONS['baker-behind-wall']!,
  },
  {
    id: 'roundabout',
    chapter: 6,
    name: 'Im Kreis',
    task: 'Die Waren fahren im Kreis. Hol sie heraus: 30 Korn und 15 Holz je Minute.',
    help: 'Setz zwei Sortierweichen in die untere Kreisbahn und zieh von jeder eine Bahn nach unten weg.',
    sorts: [WARE.grain, WARE.wood],
    start: START_ROUNDABOUT,
    fixed: [source('field', 0, 0), source('woodlot', 6, 0), target('grain', 0, 8), target('wood', 6, 8)],
    blocked: [...wall(3, 3)],
    parts: ['sorter', 'merger'],
    goals: [{ target: 3, ware: WARE.grain, perMinute: 28 }, { target: 4, ware: WARE.wood, perMinute: 14 }],
    solutions: SOLUTIONS['roundabout']!,
  },
];

export const puzzleOf = (id: string): Puzzle => PUZZLES.find((p) => p.id === id) ?? PUZZLES[0]!;

/** „2.3“: Kapitel und Platz darin. */
export const puzzleNumber = (id: string): string => {
  const { chapter } = puzzleOf(id);
  return `${chapter}.${PUZZLES.filter((p) => p.chapter === chapter).findIndex((p) => p.id === id) + 1}`;
};
