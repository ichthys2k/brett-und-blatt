import type { Riddle } from '../types';

/** Die stehende Mühle: Der Mühlgraben ist zugerutscht, das Rad bekommt kein Wasser. */
const STANDING_MILL: Riddle = {
  id: 'stehende-muehle',
  chapter: 3,
  title: 'Die stehende Mühle',
  place: 'Am Mühlbach',
  task: 'Ein Hang ist in den Mühlgraben gerutscht. Bring das Wasser wieder zum Rad, bis 24 Mehl in der Minute ankommen.',
  hints: ['Wasser fließt geradeaus oder bergab, aber nie bergauf.', 'Grab die zwei hohen Felder auf die Höhe des Grabens ab und leg dort wieder Wassergräben.'],
  done: 'Das Rad dreht sich wieder, und die Mühle mahlt doppelt so schnell.',
  map: Array.from({ length: 9 }, () => `~${'.'.repeat(13)}`),
  // Der Grund liegt auf 50 cm, die Rutschung auf 90 cm.
  levels: ['55555555555555', '55555555555555', '55599555555555', '55555555555555', '55555555555555', '55555555555555', '55555555555555', '55555555555555', '55555555555555'],
  flow: 4,
  goals: [{ target: 3, ware: 'flour', amount: 24 }],
  fixed: [
    { part: 'field', at: [6, 6] },
    { part: 'field', at: [10, 6] },
    { part: 'mill', at: [8, 2] },
    { part: 'target', at: [12, 2], filter: 'flour' },
    { part: 'undershot-wheel', at: [6, 2] },
  ],
  broken: [
    { do: 'place', part: 'channel', at: [1, 2] },
    { do: 'place', part: 'channel', at: [2, 2] },
    { do: 'place', part: 'channel', at: [5, 2] },
    { do: 'belt', path: [[8, 6]], end: 3 },
    { do: 'belt', path: [[9, 6], [9, 5]], end: 2 },
    { do: 'place', part: 'merger', at: [8, 5] },
    { do: 'belt', path: [[8, 4]], end: 3 },
    { do: 'belt', path: [[10, 2], [11, 2]] },
  ],
  parts: { channel: 4 },
  dig: [[[3, 1], [4, 3]]],
  solutions: [
    [
      { do: 'dig', from: [3, 2], to: [4, 2], level: 5 },
      { do: 'place', part: 'channel', at: [3, 2] },
      { do: 'place', part: 'channel', at: [4, 2] },
    ],
    // Außen herum um die Rutschung.
    [
      { do: 'place', part: 'channel', at: [2, 1] },
      { do: 'place', part: 'channel', at: [3, 1] },
      { do: 'place', part: 'channel', at: [4, 1] },
      { do: 'place', part: 'channel', at: [5, 1] },
    ],
  ],
};

const rows = (height: number, row: string): string[] => Array<string>(height).fill(row);

/** Das Felsentor: Zwei Waren müssen durch eine Lücke, erst zusammenführen, dann wieder sortieren. */
const ROCK_GATE: Riddle = {
  id: 'felsentor',
  chapter: 3,
  title: 'Das Felsentor',
  place: 'Am Wackerstein',
  task: 'Durch den Felsen führt nur ein schmales Tor. Bring in der Minute 18 Garn und 4 Seile auf die andere Seite zu den Zielen.',
  hints: ['Durch das Tor passt nur ein Band. Darauf dürfen ruhig zwei Sachen hintereinander fahren.', 'Führe Wolle und Flachs vor dem Tor zusammen. Dahinter trennt eine Sortierweiche die beiden wieder.'],
  done: 'Wolle und Flachs reisen gemeinsam durchs Tor, und jedes findet seine Werkstatt.',
  map: Array.from({ length: 9 }, (_, y) => (y === 4 ? '.'.repeat(15) : `......#${'.'.repeat(8)}`)),
  goals: [{ target: 4, ware: 'yarn', amount: 18 }, { target: 5, ware: 'rope', amount: 4 }],
  fixed: [
    { part: 'pasture', at: [0, 0] },
    { part: 'flax-field', at: [0, 7] },
    { part: 'spinning-room', at: [9, 1] },
    { part: 'ropery', at: [9, 6] },
    { part: 'target', at: [13, 1], filter: 'yarn' },
    { part: 'target', at: [13, 6], filter: 'rope' },
  ],
  broken: [
    { do: 'belt', path: [[2, 1], [3, 1], [3, 4], [8, 4], [8, 2]], end: 0 },
    { do: 'belt', path: [[11, 1], [12, 1]] },
    { do: 'belt', path: [[11, 6], [12, 6]] },
  ],
  parts: { merger: 1, sorter: 1 },
  solutions: [
    [
      { do: 'place', part: 'merger', at: [4, 4] },
      { do: 'belt', path: [[2, 7], [4, 7], [4, 5]], end: 3 },
      { do: 'place', part: 'sorter', at: [7, 4], filter: 'wool' },
      { do: 'belt', path: [[7, 5], [7, 6], [8, 6]] },
    ],
    // Andersherum sortiert: Der Flachs fährt geradeaus, die Wolle biegt ab.
    [
      { do: 'place', part: 'merger', at: [3, 4] },
      { do: 'belt', path: [[2, 7], [3, 7], [3, 5]], end: 3 },
      { do: 'remove', cells: [[8, 4], [8, 3], [8, 2]] },
      { do: 'place', part: 'sorter', at: [7, 4], filter: 'flax' },
      { do: 'belt', path: [[7, 3], [7, 2], [8, 2]] },
      { do: 'belt', path: [[8, 4], [8, 6]], end: 0 },
    ],
  ],
};

/** Platz für den Esel: Der Göpel passt erst, wenn das krumme Band neu gelegt ist, und muss beide Werkstätten treiben. */
const DONKEY_ROOM: Riddle = {
  id: 'platz-fuer-den-esel',
  chapter: 3,
  title: 'Platz für den Esel',
  place: 'Auf dem Zimmerplatz',
  task: 'Der Esel soll den Steinmetz und die Seilerei antreiben. Bring in der Minute 14 Quader und 9 Seile zu den Zielen.',
  hints: ['Der Göpel braucht viel Platz. Was liegt dort im Weg, wo er beiden Werkstätten nahe wäre?', 'Reiß das krumme Quaderband ab und leg es gerade. Dann passt der Göpel zwischen Steinmetz und Seilerei.'],
  done: 'Der Esel dreht seine Runden, und beide Werkstätten arbeiten doppelt so schnell.',
  map: [
    ...rows(3, '.'.repeat(14)),
    ...rows(3, `###${'.'.repeat(11)}`),
    ...rows(5, '.'.repeat(14)),
  ],
  goals: [{ target: 5, ware: 'ashlar', amount: 14 }, { target: 6, ware: 'rope', amount: 9 }],
  fixed: [
    { part: 'quarry', at: [0, 1] },
    { part: 'flax-field', at: [0, 6] },
    { part: 'flax-field', at: [0, 9] },
    { part: 'stonemason', at: [3, 1] },
    { part: 'ropery', at: [3, 7] },
    { part: 'target', at: [12, 1], filter: 'ashlar' },
    { part: 'target', at: [12, 8], filter: 'rope' },
  ],
  broken: [
    { do: 'belt', path: [[2, 1]], end: 0 },
    { do: 'belt', path: [[2, 7]], end: 0 },
    { do: 'belt', path: [[2, 9], [3, 9]], end: 3 },
    { do: 'belt', path: [[5, 1], [5, 4], [9, 4], [9, 1], [11, 1]] },
    { do: 'belt', path: [[5, 8], [11, 8]] },
  ],
  parts: { 'horse-gin': 1, shaft: 4 },
  solutions: [
    [
      { do: 'remove', cells: [[5, 2], [5, 3], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [9, 3], [9, 2], [9, 1], [5, 1]] },
      { do: 'belt', path: [[5, 1], [9, 1]] },
      { do: 'place', part: 'horse-gin', at: [3, 3] },
    ],
    // Der Göpel steht weiter rechts, Wellen bringen die Kraft herüber.
    [
      { do: 'remove', cells: [[5, 2], [5, 3], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [9, 3], [9, 2], [9, 1], [5, 1]] },
      { do: 'belt', path: [[5, 1], [9, 1]] },
      { do: 'place', part: 'horse-gin', at: [6, 3] },
      { do: 'place', part: 'shaft', at: [4, 3] },
      { do: 'place', part: 'shaft', at: [5, 3] },
      { do: 'place', part: 'shaft', at: [4, 6] },
      { do: 'place', part: 'shaft', at: [5, 6] },
    ],
  ],
};

/** Zwei Räder, ein Graben: Der Bach ist schwach, aber dasselbe Wasser kann zwei Räder drehen. */
const TWO_WHEELS: Riddle = {
  id: 'zwei-raeder',
  chapter: 3,
  title: 'Zwei Räder am dünnen Bach',
  place: 'Am Rinnenbächle',
  task: 'Der Bach führt nur wenig Wasser. Bring Kraft zu beiden Steinmetzen, bis 36 Quader in der Minute ankommen.',
  hints: ['Ein Rad allein ist zu schwach. Verbraucht ein Rad das Wasser eigentlich?', 'Stell zwei Räder auf. Beide dürfen aus demselben Graben schöpfen, und jedes treibt einen Steinmetz.'],
  done: 'Zwei Räder klappern am selben Wasser, und beide Steinmetze klopfen flink.',
  map: rows(12, `~${'.'.repeat(15)}`),
  // Links liegt der Bach oben auf der Kante, 2 Meter über der Werkstatt.
  levels: rows(12, `kkk${'0'.repeat(13)}`),
  flow: 1,
  goals: [{ target: 6, ware: 'ashlar', amount: 36 }],
  fixed: [
    { part: 'quarry', at: [13, 0] },
    { part: 'quarry', at: [13, 3] },
    { part: 'quarry', at: [13, 7] },
    { part: 'quarry', at: [13, 10] },
    { part: 'stonemason', at: [10, 1] },
    { part: 'stonemason', at: [10, 8] },
    { part: 'target', at: [7, 5], filter: 'ashlar' },
  ],
  broken: [
    { do: 'belt', path: [[12, 1]], end: 2 },
    { do: 'belt', path: [[12, 3], [11, 3]], end: 3 },
    { do: 'belt', path: [[12, 8]], end: 2 },
    { do: 'belt', path: [[12, 10], [11, 10]], end: 3 },
    { do: 'belt', path: [[9, 2], [8, 2], [8, 4]], end: 1 },
    { do: 'belt', path: [[9, 8], [8, 8], [8, 7]], end: 3 },
  ],
  parts: { channel: 12, shaft: 8, 'undershot-wheel': 2, 'overshot-wheel': 1 },
  solutions: [
    [
      ...[1, 2, 3, 4].map((x) => ({ do: 'place' as const, part: 'channel' as const, at: [x, 5] as const })),
      ...[2, 3, 4, 6, 7, 8].map((y) => ({ do: 'place' as const, part: 'channel' as const, at: [4, y] as const })),
      { do: 'place', part: 'undershot-wheel', at: [5, 1] },
      { do: 'place', part: 'undershot-wheel', at: [5, 8] },
      { do: 'place', part: 'shaft', at: [7, 1] },
      { do: 'place', part: 'shaft', at: [8, 1] },
      { do: 'place', part: 'shaft', at: [9, 1] },
      { do: 'place', part: 'shaft', at: [7, 9] },
      { do: 'place', part: 'shaft', at: [8, 9] },
      { do: 'place', part: 'shaft', at: [9, 9] },
    ],
    // Erst fällt das Wasser von oben auf ein Rad, unten treibt es noch ein zweites.
    [
      { do: 'place', part: 'channel', at: [1, 1] },
      { do: 'place', part: 'channel', at: [2, 1] },
      { do: 'place', part: 'overshot-wheel', at: [3, 1] },
      ...[3, 4, 5, 6, 7, 8].map((y) => ({ do: 'place' as const, part: 'channel' as const, at: [4, y] as const })),
      { do: 'place', part: 'undershot-wheel', at: [5, 8] },
      ...[5, 6, 7, 8, 9].map((x) => ({ do: 'place' as const, part: 'shaft' as const, at: [x, 1] as const })),
      { do: 'place', part: 'shaft', at: [7, 9] },
      { do: 'place', part: 'shaft', at: [8, 9] },
      { do: 'place', part: 'shaft', at: [9, 9] },
    ],
  ],
};

/** Die Erdtreppe: Vom Steinbruch geht es zwei Meter hinab, das Band braucht gegrabene oder geschüttete Stufen. */
const EARTH_STAIRS: Riddle = {
  id: 'erdtreppe',
  chapter: 3,
  title: 'Die Erdtreppe',
  place: 'Am Kalkbuckel',
  task: 'Der Steinbruch liegt hoch über dem Steinmetz. Bau den Kalkstein hinunter, bis 9 Quader in der Minute ankommen.',
  hints: ['Ein Band schafft nur eine kleine Stufe auf einmal. Zwei Meter sind zu viel.', 'Mach aus der hohen Kante eine Treppe. Drei Felder, jedes einen halben Meter tiefer als das davor.'],
  done: 'Stufe für Stufe rollt der Kalkstein hinunter zum Steinmetz.',
  map: rows(8, '.'.repeat(13)),
  levels: rows(8, `kkkkk${'0'.repeat(8)}`),
  goals: [{ target: 2, ware: 'ashlar', amount: 9 }],
  fixed: [
    { part: 'quarry', at: [0, 1] },
    { part: 'stonemason', at: [9, 1] },
    { part: 'target', at: [9, 5], filter: 'ashlar' },
  ],
  broken: [{ do: 'belt', path: [[9, 3], [9, 4]] }],
  parts: {},
  dig: [[[2, 1], [7, 3]]],
  solutions: [
    [
      { do: 'dig', from: [2, 2], level: 15 },
      { do: 'dig', from: [3, 2], level: 10 },
      { do: 'dig', from: [4, 2], level: 5 },
      { do: 'belt', path: [[2, 2], [8, 2]] },
    ],
    // Unten eine Rampe aufschütten statt oben eine Rinne zu graben.
    [
      { do: 'dig', from: [5, 2], level: 15 },
      { do: 'dig', from: [6, 2], level: 10 },
      { do: 'dig', from: [7, 2], level: 5 },
      { do: 'belt', path: [[2, 2], [8, 2]] },
    ],
  ],
};

export const CHAPTER_3: readonly Riddle[] = [STANDING_MILL, ROCK_GATE, DONKEY_ROOM, EARTH_STAIRS, TWO_WHEELS];
