import type { Riddle } from '../types';

/** Die ersten Bretter: Sägewerk hinstellen und Bänder um den Fels legen. */
const FIRST_BOARDS: Riddle = {
  id: 'erste-bretter',
  chapter: 1,
  title: 'Die ersten Bretter',
  place: 'Am Waldrand',
  task: 'Für das erste Haus braucht das Dorf Bretter. Bring 24 Bretter in der Minute zum Bauplatz.',
  hints: ['Aus Holz werden im Sägewerk Bretter.', 'Stell das Sägewerk in die Nähe der Holzfäller. Ein Band bringt das Holz hinein, ein zweites führt um den Fels zum Bauplatz.'],
  done: 'Die ersten Bretter sind da. Jetzt kann gebaut werden.',
  map: [
    '............',
    '............',
    '.......#....',
    '.......#....',
    '.......#....',
    '.......#....',
    '............',
    '............',
  ],
  goals: [{ target: 1, ware: 'board', amount: 24 }],
  fixed: [
    { part: 'woodlot', at: [0, 3] },
    { part: 'target', at: [10, 3], filter: 'board' },
  ],
  parts: { sawmill: 1 },
  solutions: [
    [
      { do: 'place', part: 'sawmill', at: [3, 3] },
      { do: 'belt', path: [[2, 3]], end: 0 },
      { do: 'belt', path: [[5, 3], [6, 3], [6, 1], [9, 1], [9, 3]], end: 0 },
    ],
    [
      { do: 'place', part: 'sawmill', at: [3, 0] },
      { do: 'belt', path: [[2, 3], [2, 0]], end: 0 },
      { do: 'belt', path: [[5, 0], [9, 0], [9, 3]], end: 0 },
    ],
  ],
};

/** Zwei Holzplätze und ein Tretrad: Das schnelle Sägewerk braucht auch doppelt so viel Holz. */
const TREADMILL_SAWMILL: Riddle = {
  id: 'flinke-saege',
  chapter: 1,
  title: 'Die flinke Säge',
  place: 'In der Sägegasse',
  task: 'Viele wollen jetzt bauen. Bring 52 Bretter in der Minute zum Bauplatz.',
  hints: ['Das Sägewerk kann schneller arbeiten, wenn ihm jemand hilft. Dann hat es aber auch mehr Hunger.', 'Stell das Tretrad direkt an das Sägewerk. Danach bring auch das Holz vom zweiten Holzplatz dorthin.'],
  done: 'Das Tretrad dreht sich, und die Säge singt.',
  map: Array<string>(10).fill('.'.repeat(13)),
  goals: [{ target: 3, ware: 'board', amount: 52 }],
  fixed: [
    { part: 'woodlot', at: [0, 1] },
    { part: 'woodlot', at: [0, 7] },
    { part: 'sawmill', at: [6, 3] },
    { part: 'target', at: [11, 3], filter: 'board' },
  ],
  broken: [
    { do: 'belt', path: [[2, 1], [4, 1], [4, 3], [5, 3]] },
    { do: 'belt', path: [[8, 3], [10, 3]] },
  ],
  parts: { treadwheel: 1, shaft: 2, merger: 1 },
  solutions: [
    [
      { do: 'place', part: 'treadwheel', at: [6, 1] },
      { do: 'belt', path: [[2, 7], [4, 7], [4, 4]], end: 3 },
      { do: 'place', part: 'merger', at: [4, 3] },
    ],
    [
      { do: 'place', part: 'treadwheel', at: [6, 5] },
      { do: 'belt', path: [[2, 7], [3, 7], [3, 4], [5, 4]], end: 0 },
    ],
  ],
};

/** Zwei Waren müssen die Seiten tauschen: mit einer Brücke oder auf einem gemeinsamen Band mit Sortierweiche. */
const CROSSWISE: Riddle = {
  id: 'ueber-kreuz',
  chapter: 1,
  title: 'Über Kreuz',
  place: 'Am Dorfanger',
  task: 'Der Lehm soll nach oben rechts und das Korn nach unten rechts. Bring 16 Lehm und 24 Korn in der Minute ans Ziel.',
  hints: ['Die beiden Wege kommen sich in die Quere. Ein Band kann über ein anderes hinweg.', 'Leg ein Stück des zweiten Bandes als Brücke über das erste. Oder lass beide zusammen fahren und trenn sie am Ende mit der Sortierweiche.'],
  done: 'Lehm und Korn kommen beide an, und nichts gerät durcheinander.',
  map: Array<string>(6).fill('.'.repeat(12)),
  goals: [{ target: 2, ware: 'clay', amount: 16 }, { target: 3, ware: 'grain', amount: 24 }],
  fixed: [
    { part: 'field', at: [0, 0] },
    { part: 'clay-pit', at: [0, 4] },
    { part: 'target', at: [10, 0], filter: 'clay' },
    { part: 'target', at: [10, 4], filter: 'grain' },
  ],
  parts: { merger: 1, sorter: 1 },
  solutions: [
    [
      { do: 'belt', path: [[2, 1], [2, 2], [7, 2], [7, 4], [9, 4]], end: 0 },
      { do: 'belt', path: [[2, 4], [4, 4], [4, 3]], end: 3 },
      { do: 'belt', path: [[4, 2]], end: 3, bridge: true },
      { do: 'belt', path: [[4, 1], [4, 0], [9, 0]], end: 0 },
    ],
    [
      { do: 'belt', path: [[2, 1], [3, 1], [3, 2], [7, 2]], end: 0 },
      { do: 'belt', path: [[2, 4], [4, 4], [4, 3]], end: 3 },
      { do: 'place', part: 'merger', at: [4, 2] },
      { do: 'place', part: 'sorter', at: [7, 2], filter: 'clay' },
      { do: 'belt', path: [[8, 2], [8, 0], [9, 0]], end: 0 },
      { do: 'belt', path: [[7, 3], [7, 4], [9, 4]], end: 0 },
    ],
  ],
};

export const CHAPTER_1: readonly Riddle[] = [FIRST_BOARDS, TREADMILL_SAWMILL, CROSSWISE];
