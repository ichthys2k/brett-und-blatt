import type { Riddle } from '../types';

/** Ein Tor, zwei Kunden: Der eingemauerte Holzplatz muss Meiler und Schmiede über eine Weiche versorgen. */
const ONE_GATE: Riddle = {
  id: 'holz-fuer-zwei',
  chapter: 4,
  title: 'Holz für zwei',
  place: 'An der Schmiedgasse',
  task: 'Der Holzplatz hat nur ein Tor, aber der Schmelzofen braucht Kohle und die Schmiede braucht Holz. Bring 3 Werkzeuge in der Minute zum Ziel.',
  hints: ['Zwei wollen etwas vom Holz. Aus dem Holzplatz führt aber nur ein Weg.', 'Setz hinter das Tor eine Weiche. Ein Band geht zu einem Meiler und von dort zum Ofen, das andere zur Schmiede.'],
  done: 'Die Weiche teilt das Holz gerecht, und in der Schmiede klingt der Hammer.',
  // Rund um den Holzplatz bleibt nur das eine Feld rechts oben frei.
  map: Array.from({ length: 10 }, (_, y) => (y === 3 || y === 6 ? `##${'.'.repeat(12)}` : y === 5 ? `..#${'.'.repeat(11)}` : '.'.repeat(14))),
  goals: [{ target: 5, ware: 'tool', amount: 3 }],
  fixed: [
    { part: 'woodlot', at: [0, 4] },
    { part: 'ore-mine', at: [5, 0] },
    { part: 'quarry', at: [11, 0] },
    { part: 'furnace', at: [8, 2] },
    { part: 'smithy', at: [8, 7] },
    { part: 'target', at: [12, 7], filter: 'tool' },
  ],
  broken: [
    { do: 'belt', path: [[7, 1], [8, 1]], end: 1 },
    { do: 'belt', path: [[10, 1], [9, 1]], end: 1 },
    { do: 'belt', path: [[10, 3], [10, 5], [9, 5], [9, 6]] },
    { do: 'belt', path: [[10, 8], [11, 8]] },
  ],
  parts: { splitter: 1, 'charcoal-pile': 1 },
  solutions: [
    [
      { do: 'belt', path: [[2, 4], [3, 4]] },
      { do: 'place', part: 'splitter', at: [3, 4] },
      { do: 'place', part: 'charcoal-pile', at: [5, 3] },
      { do: 'belt', path: [[4, 4]], end: 0 },
      { do: 'belt', path: [[7, 3]], end: 0 },
      { do: 'belt', path: [[3, 5], [3, 8], [7, 8]] },
    ],
    [
      { do: 'belt', path: [[2, 4], [3, 4]] },
      { do: 'place', part: 'splitter', at: [3, 4] },
      { do: 'place', part: 'charcoal-pile', at: [2, 0] },
      { do: 'belt', path: [[3, 3], [3, 2]] },
      { do: 'belt', path: [[4, 1], [4, 2], [7, 2]] },
      { do: 'belt', path: [[4, 4], [4, 8], [7, 8]] },
    ],
  ],
};

/** Die Kreuzung: Rohes Holz nützt dem Ofen nichts, es muss erst quer über das Erzband zum Meiler. */
const CHARCOAL_CROSSING: Riddle = {
  id: 'kreuzung-am-ofen',
  chapter: 4,
  title: 'Die Kreuzung am Ofen',
  place: 'In der Schlackengasse',
  task: 'Jemand hat rohes Holz zum Schmelzofen gelegt, und nun steht alles still. Bring 36 Nägel in der Minute zum Ziel.',
  hints: ['Der Ofen will kein Holz. Was braucht er stattdessen, und wer macht das?', 'Holz gehört zum Meiler, die Kohle zum Ofen und das Erz auch. Wo sich zwei Wege treffen, führt ein Band als Brücke darüber.'],
  done: 'Über die Brücke zum Meiler, als Kohle zurück zum Ofen. So werden aus Erz viele Nägel.',
  map: Array.from({ length: 13 }, (_, y) => (y >= 3 && y <= 6 ? '.'.repeat(14) : `###${'.'.repeat(7)}####`)),
  goals: [{ target: 6, ware: 'nails', amount: 36 }],
  fixed: [
    { part: 'ore-mine', at: [6, 0] },
    { part: 'woodlot', at: [0, 3] },
    { part: 'quarry', at: [0, 5] },
    { part: 'charcoal-pile', at: [11, 3] },
    { part: 'furnace', at: [5, 8] },
    { part: 'nail-forge', at: [8, 8] },
    { part: 'target', at: [8, 11], filter: 'nails' },
  ],
  broken: [
    { do: 'belt', path: [[2, 6], [4, 6], [4, 8]], end: 0 },
    { do: 'belt', path: [[7, 9]], end: 0 },
    { do: 'belt', path: [[8, 10]], end: 1 },
    { do: 'belt', path: [[2, 4], [5, 4], [5, 7]], end: 1 },
  ],
  parts: {},
  solutions: [
    [
      { do: 'remove', cells: [[5, 4], [5, 5], [5, 6], [5, 7]] },
      { do: 'belt', path: [[6, 2], [6, 7]], end: 1 },
      { do: 'belt', path: [[5, 4]], end: 0 },
      { do: 'belt', path: [[6, 4]], end: 0, bridge: true },
      { do: 'belt', path: [[7, 4], [10, 4]] },
      { do: 'belt', path: [[11, 5], [7, 5], [7, 8]], end: 2 },
    ],
    // Diesmal liegt das Holzband unten, und das Erz fährt über die Brücke.
    [
      { do: 'remove', cells: [[2, 4], [3, 4], [4, 4], [5, 4], [5, 5], [5, 6], [5, 7]] },
      { do: 'belt', path: [[2, 3], [10, 3]] },
      { do: 'belt', path: [[6, 2]], end: 1 },
      { do: 'belt', path: [[6, 3]], end: 1, bridge: true },
      { do: 'belt', path: [[6, 4], [6, 7]], end: 1 },
      { do: 'belt', path: [[11, 5], [11, 6], [7, 6], [7, 8]], end: 2 },
    ],
  ],
};

/** Wind und Erz: Erst Wind und eine zweite Erzgrube zusammen machen den Ofen doppelt so schnell. */
const WIND_AND_ORE: Riddle = {
  id: 'wind-fuer-den-ofen',
  chapter: 4,
  title: 'Wind für den Ofen',
  place: 'Auf der Nagelhöhe',
  task: 'Hier oben weht immer Wind. Mach den Schmelzofen so fleißig, dass 70 Nägel in der Minute ankommen.',
  hints: ['Mit Wind arbeitet der Ofen doppelt so schnell. Dann will er aber auch mehr zu essen.', 'Bring die Kraft vom Windrad mit Wellen zum Ofen. Und bau eine zweite Erzgrube, denn eine reicht dann nicht mehr.'],
  done: 'Das Windrad dreht sich, zwei Gruben liefern Erz, und die Nägel prasseln nur so.',
  map: Array<string>(12).fill('.'.repeat(16)),
  windy: true,
  goals: [{ target: 8, ware: 'nails', amount: 70 }],
  fixed: [
    { part: 'quarry', at: [7, 0] },
    { part: 'woodlot', at: [13, 0] },
    { part: 'woodlot', at: [13, 10] },
    { part: 'charcoal-pile', at: [11, 2] },
    { part: 'charcoal-pile', at: [11, 8] },
    { part: 'ore-mine', at: [0, 8] },
    { part: 'furnace', at: [7, 4] },
    { part: 'nail-forge', at: [3, 3] },
    { part: 'target', at: [0, 3], filter: 'nails' },
  ],
  broken: [
    { do: 'belt', path: [[7, 2], [7, 3]] },
    { do: 'belt', path: [[13, 2]], end: 2 },
    { do: 'belt', path: [[13, 9]], end: 2 },
    { do: 'belt', path: [[10, 3], [9, 3], [9, 4]], end: 2 },
    { do: 'belt', path: [[10, 8], [9, 8], [9, 5]], end: 2 },
    { do: 'belt', path: [[2, 8], [7, 8], [7, 6]], end: 3 },
    { do: 'belt', path: [[6, 4], [5, 4]] },
    { do: 'belt', path: [[2, 3]], end: 2 },
  ],
  parts: { windmill: 1, 'ore-mine': 1, shaft: 4 },
  solutions: [
    [
      { do: 'place', part: 'ore-mine', at: [9, 10] },
      { do: 'belt', path: [[8, 10], [8, 6]], end: 3 },
      { do: 'place', part: 'windmill', at: [3, 0] },
      { do: 'place', part: 'shaft', at: [6, 2] },
      { do: 'place', part: 'shaft', at: [8, 2] },
      { do: 'place', part: 'shaft', at: [8, 3] },
    ],
    [
      { do: 'place', part: 'ore-mine', at: [3, 10] },
      { do: 'belt', path: [[5, 10], [8, 10], [8, 6]], end: 3 },
      { do: 'place', part: 'windmill', at: [2, 5] },
      { do: 'place', part: 'shaft', at: [5, 5] },
      { do: 'place', part: 'shaft', at: [6, 5] },
    ],
  ],
};

export const CHAPTER_4: readonly Riddle[] = [ONE_GATE, CHARCOAL_CROSSING, WIND_AND_ORE];
