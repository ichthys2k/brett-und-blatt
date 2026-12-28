import type { Action, Riddle } from '../types';

/** Die halbe Bäckerei: Eine Mühle allein schafft die Knetstube nicht. */
const HALF_BAKERY: Riddle = {
  id: 'halbe-baeckerei',
  chapter: 2,
  title: 'Die halbe Bäckerei',
  place: 'Am Backhaus',
  task: 'Die Knetstube wartet auf Mehl. Bring 12 Teig in der Minute zum Backhaus.',
  hints: ['Schau, wo es stockt. Die Knetstube steht oft still, weil ihr etwas fehlt.', 'Beim zweiten Acker steht noch keine Mühle. Beide Mehlbänder können sich treffen.'],
  done: 'Jetzt mahlen zwei Mühlen, und die Knetstube hat immer zu tun.',
  map: Array<string>(10).fill('.'.repeat(14)),
  goals: [{ target: 3, ware: 'dough', amount: 12 }],
  fixed: [
    { part: 'field', at: [0, 0] },
    { part: 'field', at: [0, 6] },
    { part: 'well', at: [8, 7] },
    { part: 'target', at: [12, 3], filter: 'dough' },
  ],
  broken: [
    { do: 'place', part: 'mill', at: [4, 0] },
    { do: 'place', part: 'kneading-room', at: [8, 3] },
    { do: 'belt', path: [[2, 0], [3, 0]] },
    { do: 'belt', path: [[6, 0], [7, 0], [7, 3]], end: 0 },
    { do: 'belt', path: [[10, 3], [11, 3]] },
    { do: 'belt', path: [[8, 6], [8, 5]] },
  ],
  parts: { mill: 1, merger: 1 },
  solutions: [
    [
      { do: 'place', part: 'mill', at: [4, 6] },
      { do: 'belt', path: [[2, 6], [3, 6]] },
      { do: 'belt', path: [[6, 6], [6, 2]], end: 0 },
      { do: 'place', part: 'merger', at: [7, 2] },
    ],
    [
      { do: 'place', part: 'mill', at: [4, 4] },
      { do: 'belt', path: [[2, 6], [3, 6], [3, 4]], end: 0 },
      { do: 'belt', path: [[6, 4], [6, 2]], end: 0 },
      { do: 'place', part: 'merger', at: [7, 2] },
    ],
  ] satisfies Action[][],
};

/** Durch die eine Lücke passt nur ein Band: Die Sortierweiche trennt, was darauf durcheinander fährt. */
const GAP_IN_THE_WALL: Riddle = {
  id: 'luecke-in-der-mauer',
  chapter: 2,
  title: 'Die Lücke in der Mauer',
  place: 'An der alten Mauer',
  task: 'Lehm und Kalkstein fahren auf einem Band durch die Mauer, und die Ziegelei steht still. Bring 18 Ziegel und 24 Kalkstein in der Minute ans Ziel.',
  hints: ['Die Ziegelei will keinen Kalkstein. Er versperrt dem Lehm den Weg.', 'Setz hinter der Mauer die Sortierweiche auf das Band. Sie schickt den Lehm in die eine Richtung und den Kalkstein in die andere.'],
  done: 'Sauber getrennt. Die Ziegelei brennt wieder, und der Kalkstein hat seinen eigenen Weg.',
  map: Array.from({ length: 10 }, (_, y) => (y === 4 ? '.'.repeat(14) : `......#${'.'.repeat(7)}`)),
  goals: [{ target: 4, ware: 'brick', amount: 18 }, { target: 5, ware: 'limestone', amount: 24 }],
  fixed: [
    { part: 'quarry', at: [0, 1] },
    { part: 'clay-pit', at: [0, 6] },
    { part: 'brickworks', at: [9, 5] },
    { part: 'woodlot', at: [9, 8] },
    { part: 'target', at: [12, 5], filter: 'brick' },
    { part: 'target', at: [12, 1], filter: 'limestone' },
  ],
  broken: [
    { do: 'belt', path: [[2, 2], [4, 2], [4, 3]], end: 1 },
    { do: 'belt', path: [[2, 6], [4, 6], [4, 5]], end: 3 },
    { do: 'place', part: 'merger', at: [4, 4] },
    { do: 'belt', path: [[5, 4], [8, 4], [8, 5]], end: 0 },
    { do: 'belt', path: [[9, 7]], end: 3 },
    { do: 'belt', path: [[11, 5]], end: 0 },
  ],
  parts: { sorter: 1 },
  solutions: [
    [
      { do: 'place', part: 'sorter', at: [7, 4], filter: 'clay' },
      { do: 'belt', path: [[7, 3], [7, 1], [11, 1]], end: 0 },
    ],
    [
      { do: 'place', part: 'sorter', at: [8, 4], filter: 'limestone' },
      { do: 'belt', path: [[9, 4], [11, 4], [11, 1]], end: 0 },
    ],
  ],
};

/** Ein Göpel für zwei Werkstätten: Töpferei und Brennofen müssen beide schneller werden. */
const DONKEY_FOR_TWO: Riddle = {
  id: 'ein-esel-fuer-zwei',
  chapter: 2,
  title: 'Ein Esel für zwei',
  place: 'In der Töpfergasse',
  task: 'Zum Dorffest werden Krüge gebraucht. Bring 18 Krüge in der Minute zum Festplatz.',
  hints: ['Der Göpel ist stark genug für zwei Werkstätten. Wird nur eine schneller, wartet die andere.', 'Verbinde den Göpel mit der Töpferei und mit dem Brennofen, zum Beispiel mit Wellen. Dann reicht eine Lehmgrube nicht mehr.'],
  done: 'Der Esel dreht seine Runden, und die Krüge stapeln sich für das Fest.',
  map: Array<string>(10).fill('.'.repeat(16)),
  goals: [{ target: 5, ware: 'jug', amount: 18 }],
  fixed: [
    { part: 'clay-pit', at: [0, 1] },
    { part: 'clay-pit', at: [0, 5] },
    { part: 'pottery', at: [5, 1] },
    { part: 'kiln', at: [10, 1] },
    { part: 'woodlot', at: [14, 4] },
    { part: 'target', at: [14, 1], filter: 'jug' },
  ],
  broken: [
    { do: 'belt', path: [[2, 1], [4, 1]] },
    { do: 'belt', path: [[7, 1], [9, 1]] },
    { do: 'belt', path: [[12, 1], [13, 1]] },
    { do: 'belt', path: [[13, 4], [11, 4], [11, 3]], end: 3 },
  ],
  parts: { 'horse-gin': 1, shaft: 3, merger: 1 },
  solutions: [
    [
      { do: 'place', part: 'horse-gin', at: [6, 3] },
      { do: 'place', part: 'shaft', at: [9, 2] },
      { do: 'belt', path: [[2, 5], [3, 5], [3, 2]], end: 3 },
      { do: 'place', part: 'merger', at: [3, 1] },
    ],
    [
      { do: 'place', part: 'horse-gin', at: [6, 4] },
      { do: 'place', part: 'shaft', at: [6, 3] },
      { do: 'place', part: 'shaft', at: [9, 3] },
      { do: 'place', part: 'shaft', at: [9, 2] },
      { do: 'belt', path: [[2, 5], [4, 5], [4, 2]], end: 0 },
    ],
  ],
};

/** Die Stufe ist zu hoch für ein Band: oben abgraben oder unten anschütten. */
const STEP_AT_THE_QUARRY: Riddle = {
  id: 'stufe-am-steinbruch',
  chapter: 2,
  title: 'Die Stufe am Steinbruch',
  place: 'Am Kalkfelsen',
  task: 'Der Steinbruch liegt oben, der Bauplatz unten. Bring 7 Branntkalk in der Minute zum Bauplatz.',
  hints: ['Ein Band schafft nur eine kleine Stufe. Diese hier ist doppelt so hoch.', 'Mach aus der großen Stufe zwei kleine. Grab ein Feld an der Kante halb so hoch ab oder schütte unten eines auf.'],
  done: 'Stufe für Stufe rollt der Kalkstein hinunter, und der Kalkofen raucht.',
  map: Array<string>(9).fill('.'.repeat(14)),
  // Oben liegt der Grund auf 100 cm, unten auf 0.
  levels: Array<string>(9).fill('aaaaaa00000000'),
  goals: [{ target: 2, ware: 'quicklime', amount: 7 }],
  fixed: [
    { part: 'quarry', at: [1, 1] },
    { part: 'woodlot', at: [8, 6] },
    { part: 'target', at: [12, 1], filter: 'quicklime' },
  ],
  broken: [{ do: 'belt', path: [[8, 5], [8, 3]], end: 3 }],
  parts: { 'lime-kiln': 1 },
  dig: [[[5, 0], [6, 8]]],
  solutions: [
    [
      { do: 'dig', from: [6, 1], level: 5 },
      { do: 'place', part: 'lime-kiln', at: [8, 1] },
      { do: 'belt', path: [[3, 1], [7, 1]] },
      { do: 'belt', path: [[10, 1], [11, 1]] },
    ],
    [
      { do: 'dig', from: [5, 2], level: 5 },
      { do: 'place', part: 'lime-kiln', at: [8, 1] },
      { do: 'belt', path: [[3, 2], [7, 2]] },
      { do: 'belt', path: [[10, 1], [11, 1]] },
    ],
  ],
};

/** Der Holzplatz hat nur einen Ausgang: Eine Weiche versorgt zwei Öfen. */
const ONE_WOODLOT: Riddle = {
  id: 'holz-fuer-zwei-oefen',
  chapter: 2,
  title: 'Holz für zwei Öfen',
  place: 'Im Ofenwinkel',
  task: 'Ein neuer Kalkofen soll her, aber es gibt nur einen Holzplatz. Bring 18 Ziegel und 7 Branntkalk in der Minute ans Ziel.',
  hints: ['Der Holzplatz schafft genug Holz für beide Öfen. Es kommt nur nicht bei beiden an.', 'Setz die Weiche auf das Holzband. Von dort führst du ein zweites Band zum Kalkofen.'],
  done: 'Die Weiche teilt das Holz gerecht, und beide Öfen glühen.',
  map: [
    '..............',
    '..............',
    '..............',
    '##............',
    '..............',
    '..#...........',
    '##............',
    '..............',
    '..............',
    '..............',
  ],
  goals: [{ target: 4, ware: 'brick', amount: 18 }, { target: 5, ware: 'quicklime', amount: 7 }],
  fixed: [
    { part: 'quarry', at: [0, 0] },
    { part: 'woodlot', at: [0, 4] },
    { part: 'clay-pit', at: [0, 8] },
    { part: 'brickworks', at: [6, 6] },
    { part: 'target', at: [11, 6], filter: 'brick' },
    { part: 'target', at: [11, 1], filter: 'quicklime' },
  ],
  broken: [
    { do: 'belt', path: [[2, 4], [5, 4], [5, 6]], end: 0 },
    { do: 'belt', path: [[2, 8], [4, 8], [4, 7], [5, 7]] },
    { do: 'belt', path: [[8, 6], [10, 6]] },
  ],
  parts: { 'lime-kiln': 1, splitter: 1 },
  solutions: [
    [
      { do: 'place', part: 'lime-kiln', at: [6, 1] },
      { do: 'place', part: 'splitter', at: [4, 4] },
      { do: 'belt', path: [[4, 3], [4, 2], [5, 2]] },
      { do: 'belt', path: [[2, 1], [5, 1]] },
      { do: 'belt', path: [[8, 1], [10, 1]] },
    ],
    [
      { do: 'place', part: 'lime-kiln', at: [6, 2] },
      { do: 'place', part: 'splitter', at: [3, 4] },
      { do: 'belt', path: [[3, 3], [5, 3]] },
      { do: 'belt', path: [[2, 1], [4, 1], [4, 2], [5, 2]] },
      { do: 'belt', path: [[8, 2], [9, 2], [9, 1], [10, 1]] },
    ],
  ],
};

export const CHAPTER_2: readonly Riddle[] = [HALF_BAKERY, GAP_IN_THE_WALL, DONKEY_FOR_TWO, STEP_AT_THE_QUARRY, ONE_WOODLOT];
