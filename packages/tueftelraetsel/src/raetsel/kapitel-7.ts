import type { Riddle } from '../types';

/** Der Damm mit der Lücke: Erst ein geschlossener Damm macht aus dem Loch einen Stauweiher, und der bringt dem Rad Wasser. */
const GAPPED_DAM: Riddle = {
  id: 'damm-mit-luecke',
  chapter: 7,
  title: 'Der Damm mit der Lücke',
  place: 'Am Weihergrund',
  task: 'Der Bach führt nur wenig Wasser, und das Rad dreht sich müde. Bring zu jeder Sammelstelle 19 Quader in der Minute.',
  hints: ['Ein Stauweiher gibt mehr Wasser. Aber er braucht rundherum einen Damm.', 'Dem Damm fehlt eine Seite. Schütte sie auf die Höhe der anderen auf und setz den Stauweiher hinein.'],
  done: 'Der Weiher füllt sich, das Rad läuft rund, und beide Steinmetze haben volle Kraft.',
  map: Array.from({ length: 12 }, () => `~${'.'.repeat(15)}`),
  // Der Grund liegt auf 0, die angefangenen Dämme auf 100 cm.
  levels: [
    '00aaaa0000000000',
    '0a00000000000000',
    '0a00000000000000',
    '0a00000000000000',
    '0a00000000000000',
    '0000000000000000',
    '0a0000a000000000',
    '0a0000a000000000',
    '0a0000a000000000',
    '0a0000a000000000',
    '0000000000000000',
    '0000000000000000',
  ],
  flow: 1,
  goals: [{ target: 6, ware: 'ashlar', amount: 19 }, { target: 7, ware: 'ashlar', amount: 19 }],
  fixed: [
    { part: 'quarry', at: [12, 0] },
    { part: 'quarry', at: [12, 4] },
    { part: 'quarry', at: [12, 6] },
    { part: 'quarry', at: [12, 10] },
    { part: 'stonemason', at: [8, 3] },
    { part: 'stonemason', at: [8, 7] },
    { part: 'target', at: [8, 0], filter: 'ashlar' },
    { part: 'target', at: [8, 10], filter: 'ashlar' },
    { part: 'undershot-wheel', at: [8, 5] },
  ],
  broken: [
    ...[1, 2, 3, 4, 5, 6, 7].map((x) => ({ do: 'place', part: 'channel', at: [x, 5] }) as const),
    { do: 'belt', path: [[11, 1], [11, 2]], end: 1 },
    { do: 'belt', path: [[11, 4]], end: 3 },
    { do: 'place', part: 'merger', at: [11, 3] },
    { do: 'belt', path: [[10, 3]], end: 2 },
    { do: 'belt', path: [[11, 7]], end: 1 },
    { do: 'belt', path: [[11, 10], [11, 9]], end: 3 },
    { do: 'place', part: 'merger', at: [11, 8] },
    { do: 'belt', path: [[10, 8]], end: 2 },
    { do: 'belt', path: [[8, 2]], end: 3 },
    { do: 'belt', path: [[8, 9]], end: 1 },
  ],
  parts: { 'mill-pond': 1 },
  dig: [[[6, 1], [6, 4]], [[2, 10], [5, 10]]],
  solutions: [
    [
      { do: 'dig', from: [6, 1], to: [6, 4], level: 10 },
      { do: 'place', part: 'mill-pond', at: [2, 1] },
    ],
    [
      { do: 'dig', from: [2, 10], to: [5, 10], level: 10 },
      { do: 'place', part: 'mill-pond', at: [2, 6] },
    ],
  ],
};

/** Die vertauschte Kiste: Der Handelsposten liefert das Falsche, und das Seil muss über das Bambusband oder außen herum. */
const SWAPPED_CRATE: Riddle = {
  id: 'vertauschte-kiste',
  chapter: 7,
  title: 'Die vertauschte Kiste',
  place: 'Am Stapelplatz',
  task: 'Der Gerüstbau wartet auf Bambus und Seil. Bring 9 Gerüste in zwei Minuten zur Sammelstelle.',
  hints: ['Schau genau hin, was der Handelsposten auf das Band legt.', 'Bau den Handelsposten neu und lass ihn Bambus holen. Das Seil kommt über eine Brücke oder außen herum zum Gerüstbau.'],
  done: 'Bambus und Seil sind beisammen, und die ersten Gerüste stehen.',
  map: Array<string>(10).fill('.'.repeat(14)),
  goals: [{ target: 3, ware: 'scaffold', amount: 9, every: 2 }],
  fixed: [
    { part: 'flax-field', at: [0, 0] },
    { part: 'ropery', at: [4, 0] },
    { part: 'scaffold-works', at: [6, 6] },
    { part: 'target', at: [10, 7], filter: 'scaffold' },
  ],
  broken: [
    { do: 'place', part: 'trading-post', at: [0, 3], recipe: 'copper-ore' },
    { do: 'belt', path: [[2, 0], [3, 0]] },
    { do: 'belt', path: [[2, 3], [12, 3], [12, 6], [8, 6]] },
    { do: 'belt', path: [[8, 7], [9, 7]] },
  ],
  parts: {},
  solutions: [
    [
      { do: 'remove', cells: [[0, 3]] },
      { do: 'place', part: 'trading-post', at: [0, 3], recipe: 'bamboo' },
      { do: 'belt', path: [[4, 2]], end: 1 },
      { do: 'belt', path: [[4, 3]], end: 1, bridge: true },
      { do: 'belt', path: [[4, 4], [4, 6], [5, 6]] },
    ],
    // Außen herum um das ganze Bambusband.
    [
      { do: 'remove', cells: [[0, 3]] },
      { do: 'place', part: 'trading-post', at: [0, 3], recipe: 'bamboo' },
      { do: 'belt', path: [[6, 1], [13, 1], [13, 9], [7, 9], [7, 8]] },
    ],
  ],
};

/** Die Rampe: Ein Band schafft die Wand zur Alb nicht, erst eine gegrabene oder geschüttete Rampe führt es hinunter. */
const RAMP: Riddle = {
  id: 'rampe-zum-steinmetz',
  chapter: 7,
  title: 'Die Rampe zum Steinmetz',
  place: 'Am Steilhang',
  task: 'Die Steinbrüche liegen oben, der Steinmetz unten. Bring 18 Quader in der Minute zur Sammelstelle.',
  hints: ['Ein Band kommt nur in kleinen Stufen hinunter. Baue ihm eine Treppe aus Erde.', 'Jedes Feld der Rampe darf 5 Höhenschritte tiefer liegen als das davor. Danach treffen sich beide Steinbrüche, und der Steinmetz braucht Kraft.'],
  done: 'Die Steine rollen die Rampe hinunter, und der Steinmetz kommt kaum zum Verschnaufen.',
  map: Array<string>(9).fill('.'.repeat(14)),
  // Unten 0, oben 2 m.
  levels: Array<string>(9).fill(`${'0'.repeat(7)}${'k'.repeat(7)}`),
  goals: [{ target: 3, ware: 'ashlar', amount: 18 }],
  fixed: [
    { part: 'quarry', at: [11, 1] },
    { part: 'quarry', at: [11, 6] },
    { part: 'stonemason', at: [2, 3] },
    { part: 'target', at: [2, 7], filter: 'ashlar' },
  ],
  broken: [
    { do: 'belt', path: [[11, 3]], end: 1 },
    { do: 'belt', path: [[11, 5]], end: 3 },
    { do: 'belt', path: [[2, 5], [2, 6]] },
  ],
  parts: { merger: 1, treadwheel: 1 },
  dig: [[[5, 4], [10, 4]]],
  solutions: [
    // Halb graben, halb schütten.
    [
      { do: 'dig', from: [8, 4], level: 15 },
      { do: 'dig', from: [7, 4], level: 10 },
      { do: 'dig', from: [6, 4], level: 5 },
      { do: 'place', part: 'merger', at: [11, 4] },
      { do: 'belt', path: [[10, 4], [4, 4]] },
      { do: 'place', part: 'treadwheel', at: [2, 1] },
    ],
    // Nur graben: ein Einschnitt in den Berg.
    [
      { do: 'dig', from: [9, 4], level: 15 },
      { do: 'dig', from: [8, 4], level: 10 },
      { do: 'dig', from: [7, 4], level: 5 },
      { do: 'place', part: 'merger', at: [11, 4] },
      { do: 'belt', path: [[10, 4], [4, 4]] },
      { do: 'place', part: 'treadwheel', at: [0, 3] },
    ],
  ],
};

export const CHAPTER_7: readonly Riddle[] = [GAPPED_DAM, SWAPPED_CRATE, RAMP];
