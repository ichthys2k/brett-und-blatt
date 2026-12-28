import type { Riddle } from '../types';

/** Der Wind muss um die Ecke: Zwei weit auseinander stehende Werkstätten brauchen die Kraft desselben Windrads. */
const WIND_FOR_RAILS: Riddle = {
  id: 'wind-fuer-die-schienen',
  chapter: 8,
  title: 'Wind für die Schienen',
  place: 'Auf der Albhöhe',
  task: 'Alle Bänder liegen, aber das Walzwerk bekommt zu wenig Eisen. Bring 9 Schienen in zwei Minuten zur Sammelstelle.',
  hints: ['Das Windrad dreht sich, doch seine Kraft kommt nirgends an. Wer ist hier zu langsam?', 'Der Meiler und der Schmelzofen brauchen beide Kraft. Führe Wellen oder Gestänge vom Windrad zu beiden.'],
  done: 'Meiler und Ofen laufen mit Windkraft, und die Schienen kommen Stück für Stück.',
  map: Array<string>(12).fill('.'.repeat(15)),
  windy: true,
  goals: [{ target: 9, ware: 'rail', amount: 9, every: 2 }],
  fixed: [
    { part: 'woodlot', at: [0, 0] },
    { part: 'woodlot', at: [0, 5] },
    { part: 'charcoal-pile', at: [4, 3] },
    { part: 'quarry', at: [9, 0] },
    { part: 'ore-mine', at: [13, 0] },
    { part: 'ore-mine', at: [13, 5] },
    { part: 'furnace', at: [9, 3] },
    { part: 'rolling-mill', at: [8, 7] },
    { part: 'windmill', at: [2, 8] },
    { part: 'target', at: [8, 10], filter: 'rail' },
  ],
  broken: [
    { do: 'belt', path: [[2, 1], [2, 2]], end: 1 },
    { do: 'belt', path: [[2, 5], [2, 4]], end: 3 },
    { do: 'place', part: 'merger', at: [2, 3] },
    { do: 'belt', path: [[3, 3]], end: 0 },
    { do: 'belt', path: [[6, 3], [8, 3]] },
    { do: 'belt', path: [[9, 2]], end: 1 },
    { do: 'belt', path: [[12, 1], [12, 2]], end: 1 },
    { do: 'belt', path: [[12, 5], [12, 4]], end: 3 },
    { do: 'place', part: 'merger', at: [12, 3] },
    { do: 'belt', path: [[11, 3]], end: 2 },
    { do: 'belt', path: [[9, 5], [9, 6]] },
    { do: 'belt', path: [[8, 9]], end: 1 },
  ],
  parts: { shaft: 8, flatrod: 3 },
  solutions: [
    [
      ...[[4, 7], [4, 6], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5], [10, 5]].map(([x, y]) => ({ do: 'place', part: 'shaft', at: [x!, y!] }) as const),
    ],
    // Mit Gestänge, das über alles hinweg reicht.
    [
      { do: 'place', part: 'flatrod', at: [4, 7] },
      { do: 'place', part: 'flatrod', at: [4, 5] },
      { do: 'place', part: 'flatrod', at: [10, 5] },
    ],
  ],
};

/** Ein Loch in der Felswand: Zwei Waren müssen sich ein Band teilen und hinter der Wand wieder getrennt werden. */
const ONE_GAP: Riddle = {
  id: 'loch-in-der-felswand',
  chapter: 8,
  title: 'Das Loch in der Felswand',
  place: 'Am Felsentor',
  task: 'Für den Bahndamm braucht es Schotter und Bretter. Bring in jeder Minute 28 Schotter und 28 Bretter auf die andere Seite zu ihren Sammelstellen.',
  hints: ['Es gibt nur einen Durchgang. Beide Waren müssen sich das Band teilen.', 'Führe Stein und Holz vor der Wand zusammen. Dahinter schickt eine Sortierweiche jede Ware zu ihrer Werkstatt.'],
  done: 'Ein Band für zwei Waren, und hinter der Wand findet jede ihren Weg.',
  map: Array.from({ length: 9 }, (_, y) => `......${y === 4 ? '.' : '#'}.......`),
  goals: [{ target: 4, ware: 'gravel', amount: 28 }, { target: 5, ware: 'board', amount: 28 }],
  fixed: [
    { part: 'quarry', at: [0, 0] },
    { part: 'woodlot', at: [0, 7] },
    { part: 'crusher', at: [9, 1] },
    { part: 'sawmill', at: [9, 6] },
    { part: 'target', at: [12, 1], filter: 'gravel' },
    { part: 'target', at: [12, 6], filter: 'board' },
  ],
  broken: [
    { do: 'belt', path: [[11, 1]], end: 0 },
    { do: 'belt', path: [[11, 6]], end: 0 },
  ],
  parts: { merger: 1, sorter: 1 },
  solutions: [
    // Der Stein fährt an der Sortierweiche geradeaus.
    [
      { do: 'belt', path: [[2, 1], [4, 1], [4, 3]] },
      { do: 'belt', path: [[2, 7], [4, 7], [4, 5]] },
      { do: 'place', part: 'merger', at: [4, 4] },
      { do: 'belt', path: [[5, 4], [7, 4]] },
      { do: 'place', part: 'sorter', at: [8, 4], filter: 'limestone' },
      { do: 'belt', path: [[9, 4], [9, 3]] },
      { do: 'belt', path: [[8, 5], [8, 6]], end: 0 },
    ],
    // Das Holz fährt geradeaus, der Stein biegt ab.
    [
      { do: 'belt', path: [[2, 1], [4, 1], [4, 3]] },
      { do: 'belt', path: [[2, 7], [4, 7], [4, 5]] },
      { do: 'place', part: 'merger', at: [4, 4] },
      { do: 'belt', path: [[5, 4], [7, 4]] },
      { do: 'place', part: 'sorter', at: [8, 4], filter: 'wood' },
      { do: 'belt', path: [[9, 4], [9, 5]] },
      { do: 'belt', path: [[8, 3], [8, 2]], end: 0 },
    ],
  ],
};

/** Das hohe Wasser: Ein oberschlächtiges Rad dreht sich nur, wenn die Rinne oben bleibt, also muss die Senke aufgeschüttet werden. */
const HIGH_WATER: Riddle = {
  id: 'wasser-von-oben',
  chapter: 8,
  title: 'Wasser von oben',
  place: 'Am Wassersprung',
  task: 'Der Brecher ist zu langsam für den Bahndamm. Bring 55 Schotter in der Minute zur Sammelstelle.',
  hints: ['Ein Rad, auf das Wasser von oben fällt, braucht eine Rinne, die oben bleibt.', 'Schütte die Senke auf, leg Wassergräben bis an die Kante und setz das große Wasserrad unten neben den Brecher.'],
  done: 'Das Wasser stürzt auf das Rad, und der Brecher zermahlt Stein um Stein.',
  map: Array.from({ length: 10 }, () => `~${'.'.repeat(13)}`),
  // Oben 2 m mit einer Senke, unten 0.
  levels: Array<string>(10).fill('kkkk00kkk00000'),
  flow: 1,
  goals: [{ target: 3, ware: 'gravel', amount: 55 }],
  fixed: [
    { part: 'quarry', at: [12, 0] },
    { part: 'quarry', at: [12, 6] },
    { part: 'crusher', at: [9, 3] },
    { part: 'target', at: [9, 7], filter: 'gravel' },
  ],
  broken: [
    { do: 'belt', path: [[12, 2]], end: 1 },
    { do: 'belt', path: [[12, 5], [12, 4]], end: 3 },
    { do: 'place', part: 'merger', at: [12, 3] },
    { do: 'belt', path: [[11, 3]], end: 2 },
    { do: 'belt', path: [[9, 5], [9, 6]] },
    { do: 'place', part: 'channel', at: [1, 3] },
    { do: 'place', part: 'channel', at: [2, 3] },
    { do: 'place', part: 'channel', at: [3, 3] },
  ],
  parts: { channel: 6, 'overshot-wheel': 1 },
  dig: [[[4, 1], [5, 4]]],
  solutions: [
    [
      { do: 'dig', from: [4, 3], to: [5, 3], level: 20 },
      ...[[4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [8, 2]].map(([x, y]) => ({ do: 'place', part: 'channel', at: [x!, y!] }) as const),
      { do: 'place', part: 'overshot-wheel', at: [9, 1] },
    ],
    // Dieselbe Idee eine Reihe weiter oben, die Rinne führt direkt am Rad vorbei.
    [
      { do: 'dig', from: [4, 2], to: [5, 2], level: 20 },
      ...[3, 4, 5, 6, 7, 8].map((x) => ({ do: 'place', part: 'channel', at: [x, 2] }) as const),
      { do: 'place', part: 'overshot-wheel', at: [9, 1] },
    ],
  ],
};

/** Knappe Bänder: Die Werkstätten müssen so stehen, dass die langen Wege kurz werden. */
const SHORT_BELTS: Riddle = {
  id: 'knappe-baender',
  chapter: 8,
  title: 'Die knappen Bänder',
  place: 'Am Güterschuppen',
  task: 'Die Lokomotive braucht Riemen. Du hast nur 12 Felder Band. Bring 9 Riemen in zwei Minuten zur Sammelstelle.',
  hints: ['Überlege zuerst, wo die Werkstätten stehen sollen. Erst dann legst du Band.', 'Stell die Spinnstube und den Webstuhl nah zur Schafweide und den Riemenmacher unten in die Nähe der Sammelstelle.'],
  done: 'Alles steht dicht beisammen, und die Riemen sind fertig für die Lokomotive.',
  map: Array<string>(10).fill('.'.repeat(14)),
  goals: [{ target: 2, ware: 'drive-belt', amount: 9, every: 2 }],
  fixed: [
    { part: 'pasture', at: [0, 0] },
    { part: 'trading-post', at: [12, 7], recipe: 'rubber' },
    { part: 'target', at: [0, 8], filter: 'drive-belt' },
  ],
  parts: { 'spinning-room': 1, loom: 1, 'belt-maker': 1 },
  belts: 12,
  solutions: [
    [
      { do: 'place', part: 'spinning-room', at: [0, 3] },
      { do: 'place', part: 'loom', at: [3, 3] },
      { do: 'place', part: 'belt-maker', at: [3, 6] },
      { do: 'belt', path: [[0, 2]], end: 1 },
      { do: 'belt', path: [[2, 3]], end: 0 },
      { do: 'belt', path: [[3, 5]], end: 1 },
      { do: 'belt', path: [[11, 7], [5, 7]] },
      { do: 'belt', path: [[2, 7], [2, 8]], end: 2 },
    ],
    // Die Spinnstube steht oben neben der Weide statt darunter.
    [
      { do: 'place', part: 'spinning-room', at: [3, 0] },
      { do: 'place', part: 'loom', at: [3, 3] },
      { do: 'place', part: 'belt-maker', at: [3, 6] },
      { do: 'belt', path: [[2, 0]], end: 0 },
      { do: 'belt', path: [[3, 2]], end: 1 },
      { do: 'belt', path: [[3, 5]], end: 1 },
      { do: 'belt', path: [[11, 7], [5, 7]] },
      { do: 'belt', path: [[2, 7], [2, 8]], end: 2 },
    ],
  ],
};

export const CHAPTER_8: readonly Riddle[] = [WIND_FOR_RAILS, ONE_GAP, HIGH_WATER, SHORT_BELTS];
