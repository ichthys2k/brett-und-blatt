import type { Action, Riddle } from '../types';

/** Kreuzweg: Harz und Holz müssen übereinander, und ein Schieferbruch reicht für den Schwelofen nicht. */
const INK_CROSSING: Riddle = {
  id: 'tinte-am-kreuzweg',
  chapter: 6,
  title: 'Tinte am Kreuzweg',
  place: 'An der Tintenküche',
  task: 'Die Druckerei braucht Tinte. Bring jede Minute 12 Tinte ins Lager.',
  hints: ['Das Harz muss am Holzband vorbei. Und bekommt der Schwelofen genug Schiefer?', 'Eine Brücke führt das Harz über das Holz. Ein zweiter Schieferbruch macht den Schwelofen satt.'],
  done: 'Schwarz und glänzend läuft die Tinte. Jetzt kann gedruckt werden.',
  map: Array<string>(11).fill('.'.repeat(16)),
  goals: [{ target: 5, ware: 'ink', amount: 12 }],
  fixed: [
    { part: 'shale-quarry', at: [0, 4] },
    { part: 'retort', at: [6, 4] },
    { part: 'ink-kitchen', at: [10, 4] },
    { part: 'trading-post', at: [3, 0], recipe: 'resin' },
    { part: 'woodlot', at: [12, 0] },
    { part: 'target', at: [13, 4], filter: 'ink' },
  ],
  broken: [
    { do: 'belt', path: [[2, 4], [5, 4]] },
    { do: 'belt', path: [[11, 1], [7, 1], [7, 3]], end: 1 },
    { do: 'belt', path: [[8, 4], [9, 4]] },
    { do: 'belt', path: [[12, 4]], end: 0 },
  ],
  parts: { 'shale-quarry': 1, merger: 1 },
  solutions: [
    // Brücke über das Holzband.
    [
      { do: 'belt', path: [[4, 2], [6, 2]] },
      { do: 'belt', path: [[7, 2]], end: 0, bridge: true },
      { do: 'belt', path: [[8, 2], [10, 2], [10, 3]], end: 1 },
      { do: 'place', part: 'shale-quarry', at: [0, 8] },
      { do: 'place', part: 'merger', at: [4, 4] },
      { do: 'belt', path: [[2, 8], [4, 8], [4, 5]], end: 3 },
    ],
    // Das Holz außen herum führen, dann braucht es keine Brücke.
    [
      { do: 'remove', cells: [[11, 1], [10, 1], [9, 1], [8, 1], [7, 1], [7, 2], [7, 3]] },
      { do: 'belt', path: [[14, 1], [15, 1], [15, 7], [7, 7], [7, 6]], end: 3 },
      { do: 'belt', path: [[4, 2], [10, 2], [10, 3]], end: 1 },
      { do: 'place', part: 'shale-quarry', at: [0, 8] },
      { do: 'belt', path: [[2, 8], [6, 8], [6, 6]], end: 3 },
    ],
  ] satisfies Action[][],
};

/** Das Rad unter der Stufe: Ein Graben bringt das Wasser an die Kante, das fallende Wasser treibt die Papiermühle. */
const WHEEL_BELOW_THE_STEP: Riddle = {
  id: 'rad-unter-der-stufe',
  chapter: 6,
  title: 'Das Rad unter der Stufe',
  place: 'Am Wasserfall',
  task: 'Für das Schulfest sollen jede Minute 24 Flugblätter fertig werden. Oben fließt ein Bach, unten steht die Papiermühle.',
  hints: ['Wasser, das von oben auf ein Rad fällt, hat viel Kraft.', 'Grab oben einen Wassergraben bis an die Kante und stell unten das oberschlächtige Wasserrad darunter. Wellen bringen die Kraft zur Mühle. Reicht eine Druckerei?'],
  done: 'Das Wasser stürzt aufs Rad, und die Flugblätter stapeln sich.',
  map: ['~...............', '~...............', '#...............', ...Array<string>(9).fill('.'.repeat(16))],
  // Die obere Stufe liegt 2 Meter höher.
  levels: [...Array<string>(3).fill('k'.repeat(16)), ...Array<string>(9).fill('0'.repeat(16))],
  flow: 4,
  goals: [{ target: 5, ware: 'leaflet', amount: 24 }],
  fixed: [
    { part: 'rag-collector', at: [7, 9] },
    { part: 'rag-collector', at: [10, 9] },
    { part: 'well', at: [4, 9] },
    { part: 'paper-mill', at: [7, 4] },
    { part: 'print-shop', at: [10, 4] },
    { part: 'target', at: [13, 4], filter: 'leaflet' },
  ],
  broken: [
    { do: 'belt', path: [[7, 8], [7, 6]], end: 3 },
    { do: 'belt', path: [[10, 8], [8, 8], [8, 6]], end: 3 },
    { do: 'belt', path: [[6, 9], [6, 4]], end: 0 },
    { do: 'belt', path: [[9, 4]], end: 0 },
    { do: 'belt', path: [[12, 4]], end: 0 },
  ],
  parts: { channel: 6, 'overshot-wheel': 1, shaft: 6, 'print-shop': 1 },
  solutions: [
    // Kraft für Mühle und Druckerei.
    [
      { do: 'place', part: 'channel', at: [1, 1] },
      { do: 'place', part: 'channel', at: [2, 1] },
      { do: 'place', part: 'channel', at: [3, 1] },
      { do: 'place', part: 'channel', at: [4, 1] },
      { do: 'place', part: 'channel', at: [4, 2] },
      { do: 'place', part: 'overshot-wheel', at: [4, 3] },
      { do: 'place', part: 'shaft', at: [6, 3] },
      { do: 'place', part: 'shaft', at: [7, 3] },
      { do: 'place', part: 'shaft', at: [8, 3] },
      { do: 'place', part: 'shaft', at: [9, 3] },
      { do: 'place', part: 'shaft', at: [10, 3] },
    ],
    // Kraft nur für die Mühle, dafür eine zweite Druckerei.
    [
      { do: 'place', part: 'channel', at: [1, 1] },
      { do: 'place', part: 'channel', at: [1, 2] },
      { do: 'place', part: 'channel', at: [2, 2] },
      { do: 'place', part: 'channel', at: [3, 2] },
      { do: 'place', part: 'channel', at: [4, 2] },
      // Das Rad reicht über das Wasserband bis an die Mühle.
      { do: 'place', part: 'overshot-wheel', at: [4, 3] },
      { do: 'place', part: 'print-shop', at: [12, 6] },
      { do: 'belt', path: [[9, 5], [9, 6], [11, 6]], end: 0 },
      { do: 'belt', path: [[14, 6]], end: 3 },
    ],
  ] satisfies Action[][],
};

/** Platz für den Esel: Der Göpel ist groß, dafür muss das Lumpenband weichen. */
const ROOM_FOR_THE_DONKEY: Riddle = {
  id: 'esel-im-papierwinkel',
  chapter: 6,
  title: 'Der Esel im Papierwinkel',
  place: 'Im Papierwinkel',
  task: 'Die Schule braucht Papier. Bring jede Minute 32 Papier ins Schulhaus. Der Esel hilft gern, aber er braucht viel Platz.',
  hints: ['Der Göpel ist groß. Was liegt da im Weg und kann auch woanders entlang?', 'Reiß das Lumpenband ab und leg es um den Göpel herum. Die schnelle Mühle braucht auch einen zweiten Lumpensammler.'],
  done: 'Der Esel läuft im Kreis, und das Papier stapelt sich im Schulhaus.',
  map: [
    '########......', '########......', '##............', '##............', '..............',
    '..........####', '##........####', '.........#####', '..############', '##############',
  ],
  goals: [{ target: 3, ware: 'paper', amount: 32 }],
  fixed: [
    { part: 'rag-collector', at: [0, 4] },
    { part: 'well', at: [12, 3] },
    { part: 'paper-mill', at: [9, 3] },
    { part: 'target', at: [9, 0], filter: 'paper' },
  ],
  broken: [
    { do: 'belt', path: [[2, 4], [8, 4]] },
    { do: 'belt', path: [[11, 3]], end: 2 },
    { do: 'belt', path: [[9, 2]], end: 3 },
  ],
  parts: { 'horse-gin': 1, 'rag-collector': 1, merger: 1, shaft: 2 },
  solutions: [
    // Das Band unten herum, der Göpel direkt an der Mühle.
    [
      { do: 'remove', cells: [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4]] },
      { do: 'place', part: 'horse-gin', at: [5, 2] },
      { do: 'belt', path: [[2, 4], [3, 4], [3, 6], [9, 6], [9, 5]], end: 3 },
      { do: 'place', part: 'rag-collector', at: [0, 7] },
      { do: 'place', part: 'merger', at: [3, 6] },
      { do: 'belt', path: [[2, 7], [3, 7]], end: 3 },
    ],
    // Das Band oben herum, der Göpel unten mit einer Welle.
    [
      { do: 'remove', cells: [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4]] },
      { do: 'belt', path: [[2, 4], [2, 3], [8, 3]] },
      { do: 'place', part: 'horse-gin', at: [4, 4] },
      { do: 'place', part: 'shaft', at: [8, 4] },
      { do: 'place', part: 'rag-collector', at: [0, 7] },
      { do: 'place', part: 'merger', at: [3, 3] },
      { do: 'belt', path: [[2, 7], [3, 7], [3, 4]], end: 3 },
    ],
  ] satisfies Action[][],
};

export const CHAPTER_6: readonly Riddle[] = [INK_CROSSING, WHEEL_BELOW_THE_STEP, ROOM_FOR_THE_DONKEY];
