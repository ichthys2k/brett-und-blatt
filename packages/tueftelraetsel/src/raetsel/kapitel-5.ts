import type { Action, Riddle } from '../types';

/** Kraft für die Alb: Das Wasserrad steht im Tal, die Werkstatt oben. Die Stangenkunst verbindet beide. */
const POWER_FOR_THE_ALB: Riddle = {
  id: 'kraft-fuer-die-alb',
  chapter: 5,
  title: 'Kraft für die Alb',
  place: 'Am Albtrauf',
  task: 'Der Steinmetz oben auf der Alb ist zu langsam. Bring die Kraft vom Bach hinauf, bis 18 Quader in der Minute ankommen.',
  hints: ['Wellen gehen nicht über eine Stufe. Ein Gestänge schon.', 'Stell einen Bock ans Wasserrad und einen neben den Steinmetz. Das Gestänge zwischen ihnen steigt den Hang hinauf.'],
  done: 'Das Gestänge klappert den Hang hinauf, und oben hat der Steinmetz Kraft.',
  map: Array.from({ length: 9 }, () => `.~${'.'.repeat(14)}`),
  levels: Array.from({ length: 9 }, () => `000000${'k'.repeat(10)}`),
  flow: 4,
  goals: [{ target: 3, ware: 'ashlar', amount: 18 }],
  fixed: [
    { part: 'quarry', at: [14, 1] },
    { part: 'quarry', at: [14, 5] },
    { part: 'stonemason', at: [10, 3] },
    { part: 'target', at: [7, 7], filter: 'ashlar' },
    { part: 'undershot-wheel', at: [2, 3] },
  ],
  broken: [
    { do: 'belt', path: [[13, 1], [13, 2]], end: 1 },
    { do: 'belt', path: [[13, 5], [13, 4]], end: 3 },
    { do: 'place', part: 'merger', at: [13, 3] },
    { do: 'belt', path: [[12, 3]], end: 2 },
    { do: 'belt', path: [[10, 5], [10, 7], [9, 7]] },
  ],
  parts: { flatrod: 2 },
  solutions: [
    [
      { do: 'place', part: 'flatrod', at: [4, 3] },
      { do: 'place', part: 'flatrod', at: [9, 3] },
    ],
    [
      { do: 'place', part: 'flatrod', at: [4, 4] },
      { do: 'place', part: 'flatrod', at: [9, 4] },
    ],
  ],
};

/** Das enge Tor: Drei Waren müssen durch eine Lücke, also zusammenführen und dahinter wieder sortieren. */
const NARROW_GATE: Riddle = {
  id: 'das-enge-tor',
  chapter: 5,
  title: 'Das enge Tor',
  place: 'Am Felsentor',
  task: 'Durch den Fels führt nur ein schmales Tor. Bring jede Minute 8 Salz, 8 Krapp und 12 Holz an ihre Plätze.',
  hints: ['Durch das Tor passt nur ein Band. Alle drei Waren müssen es sich teilen.', 'Führe die drei Bänder vor dem Tor zusammen. Hinter dem Tor trennen zwei Sortierweichen die Waren wieder.'],
  done: 'Alles drängt durch ein Tor und findet doch seinen Platz. Gut sortiert!',
  map: ['......#.......', '......#.......', '......#.......', '......#.......', '..............', '......#.......', '......#.......', '......#.......', '......#.......', '......#.......'],
  goals: [
    { target: 3, ware: 'salt', amount: 8 },
    { target: 4, ware: 'madder', amount: 8 },
    { target: 5, ware: 'wood', amount: 12 },
  ],
  fixed: [
    { part: 'salt-spring', at: [0, 0] },
    { part: 'madder-garden', at: [0, 4] },
    { part: 'woodlot', at: [0, 8] },
    { part: 'target', at: [12, 0], filter: 'salt' },
    { part: 'target', at: [12, 4], filter: 'madder' },
    { part: 'target', at: [12, 8], filter: 'wood' },
  ],
  parts: { merger: 1, sorter: 2 },
  solutions: [
    // Zuerst das Salz aussortieren, dann nach Süden weiter.
    [
      { do: 'place', part: 'merger', at: [4, 4] },
      { do: 'belt', path: [[2, 0], [4, 0], [4, 3]], end: 1 },
      { do: 'belt', path: [[2, 4], [3, 4]] },
      { do: 'belt', path: [[2, 8], [4, 8], [4, 5]], end: 3 },
      { do: 'belt', path: [[5, 4], [7, 4]] },
      { do: 'place', part: 'sorter', at: [8, 4], filter: 'salt' },
      { do: 'belt', path: [[9, 4], [10, 4], [10, 0], [11, 0]] },
      { do: 'belt', path: [[8, 5]], end: 1 },
      { do: 'place', part: 'sorter', at: [8, 6], filter: 'wood' },
      { do: 'belt', path: [[8, 7], [8, 8], [11, 8]] },
      { do: 'belt', path: [[9, 6], [11, 6], [11, 5]], end: 0 },
    ],
    // Zuerst das Holz aussortieren, dann nach Norden weiter.
    [
      { do: 'place', part: 'merger', at: [4, 4] },
      { do: 'belt', path: [[2, 0], [4, 0], [4, 3]], end: 1 },
      { do: 'belt', path: [[2, 4], [3, 4]] },
      { do: 'belt', path: [[2, 8], [4, 8], [4, 5]], end: 3 },
      { do: 'belt', path: [[5, 4], [7, 4]] },
      { do: 'place', part: 'sorter', at: [8, 4], filter: 'wood' },
      { do: 'belt', path: [[9, 4], [10, 4], [10, 8], [11, 8]] },
      { do: 'belt', path: [[8, 3]], end: 3 },
      { do: 'place', part: 'sorter', at: [8, 2], filter: 'salt' },
      { do: 'belt', path: [[8, 1], [8, 0], [11, 0]] },
      { do: 'belt', path: [[9, 2], [11, 2], [11, 4]], end: 0 },
    ],
  ] satisfies Action[][],
};

/** Wind für zwei: Säge und Schreinerei brauchen beide Kraft, und die schnelle Säge braucht einen zweiten Holzplatz. */
const WIND_FOR_TWO: Riddle = {
  id: 'wind-fuer-zwei',
  chapter: 5,
  title: 'Wind für zwei',
  place: 'Auf der Schreinerhöhe',
  task: 'Die Zunft wünscht sich Spielbretter. Bring jede Minute 16 Spielbretter ins Lager der Zunft.',
  hints: ['Eine Werkstatt mit Kraft arbeitet doppelt so schnell. Und dann braucht sie auch doppelt so viel.', 'Säge und Schreinerei brauchen beide Kraft, vom Windrad oder vom Tretrad. Die schnelle Säge braucht auch einen zweiten Holzplatz.'],
  done: 'Oben pfeift der Wind, unten fliegen die Späne. Die Spielbretter sind fertig.',
  map: Array<string>(9).fill('.'.repeat(16)),
  windy: true,
  goals: [{ target: 3, ware: 'game-board', amount: 16 }],
  fixed: [
    { part: 'woodlot', at: [0, 1] },
    { part: 'sawmill', at: [4, 1] },
    { part: 'joinery', at: [10, 1] },
    { part: 'target', at: [14, 1], filter: 'game-board' },
  ],
  broken: [
    { do: 'belt', path: [[2, 1], [3, 1]] },
    { do: 'belt', path: [[6, 1], [9, 1]] },
    { do: 'belt', path: [[12, 1], [13, 1]] },
  ],
  parts: { woodlot: 1, windmill: 1, treadwheel: 1, shaft: 3 },
  solutions: [
    // Ein Windrad in der Mitte, Wellen nach beiden Seiten.
    [
      { do: 'place', part: 'woodlot', at: [0, 4] },
      { do: 'belt', path: [[2, 4], [4, 4], [4, 3]], end: 3 },
      { do: 'place', part: 'windmill', at: [6, 3] },
      { do: 'place', part: 'shaft', at: [5, 3] },
      { do: 'place', part: 'shaft', at: [9, 3] },
      { do: 'place', part: 'shaft', at: [10, 3] },
    ],
    // Tretrad an der Säge, Windrad an der Schreinerei.
    [
      { do: 'place', part: 'woodlot', at: [0, 4] },
      { do: 'belt', path: [[2, 4], [4, 4], [4, 3]], end: 3 },
      { do: 'place', part: 'treadwheel', at: [6, 2] },
      { do: 'place', part: 'windmill', at: [10, 3] },
    ],
  ] satisfies Action[][],
};

/** Glas für die Kirche: Der Handelsposten holt die falsche Ware, und ein Holzplatz reicht nicht für Asche und Kohle. */
const GLASS_FOR_THE_CHURCH: Riddle = {
  id: 'glas-fuer-die-kirche',
  chapter: 5,
  title: 'Glas für die Kirche',
  place: 'An der Glashütte',
  task: 'Für die Kirchenfenster fehlt Glas. Bring jede Minute 9 Glas zum Bauplatz. Irgendetwas ist hier falsch eingestellt.',
  hints: ['Schau nach, was beim Handelsposten ankommt. Braucht die Glashütte das?', 'Der Handelsposten muss Quarzsand holen. Und ein zweiter Holzplatz hilft dem Aschehaus und dem Meiler.'],
  done: 'Klares Glas in vielen Scheiben. Die Fenster können kommen.',
  map: Array<string>(12).fill('.'.repeat(16)),
  goals: [{ target: 4, ware: 'glass', amount: 9 }],
  fixed: [
    { part: 'woodlot', at: [0, 6] },
    { part: 'ash-house', at: [5, 3] },
    { part: 'charcoal-pile', at: [5, 8] },
    { part: 'glassworks', at: [8, 4] },
    { part: 'target', at: [12, 5], filter: 'glass' },
    { part: 'gravel-bank', at: [13, 2] },
  ],
  broken: [
    { do: 'place', part: 'trading-post', at: [8, 0], recipe: 'copper-ore' },
    { do: 'belt', path: [[8, 2], [8, 3]] },
    { do: 'belt', path: [[12, 3], [11, 3], [11, 4], [10, 4]], end: 2 },
    { do: 'belt', path: [[2, 6], [4, 6]] },
    { do: 'place', part: 'splitter', at: [5, 6] },
    { do: 'belt', path: [[5, 5]], end: 3 },
    { do: 'belt', path: [[5, 7]], end: 1 },
    { do: 'belt', path: [[7, 4]], end: 0 },
    { do: 'belt', path: [[7, 8], [8, 8], [8, 6]], end: 3 },
    { do: 'belt', path: [[10, 5], [11, 5]] },
  ],
  parts: { 'trading-post': 1, woodlot: 1, merger: 1 },
  solutions: [
    // Ein Holzplatz für das Aschehaus, einer für den Meiler.
    [
      { do: 'remove', cells: [[8, 0]] },
      { do: 'place', part: 'trading-post', at: [8, 0], recipe: 'quartz-sand' },
      { do: 'remove', cells: [[5, 7]] },
      { do: 'place', part: 'woodlot', at: [1, 9] },
      { do: 'belt', path: [[3, 9], [4, 9]] },
    ],
    // Beide Holzplätze vor der Weiche zusammenführen.
    [
      { do: 'remove', cells: [[8, 0]] },
      { do: 'place', part: 'trading-post', at: [8, 0], recipe: 'quartz-sand' },
      { do: 'place', part: 'woodlot', at: [0, 9] },
      { do: 'place', part: 'merger', at: [3, 6] },
      { do: 'belt', path: [[2, 9], [3, 9], [3, 7]], end: 3 },
    ],
  ] satisfies Action[][],
};

/** Die Rampe: Ein Band schafft die Stufe nur in kleinen Schritten, und die Hütte braucht ebenen Grund. */
const COPPER_ON_THE_TERRACE: Riddle = {
  id: 'kupfer-auf-der-stufe',
  chapter: 5,
  title: 'Die Rampe zur Kupferhütte',
  place: 'An der Hangstufe',
  task: 'Die Kupferhütte soll oben auf der Stufe stehen. Bring jede Minute 4 Kupfer ins Lager.',
  hints: ['Ein Band klettert nur kleine Stufen. Und ein Haus steht nur auf ebenem Grund.', 'Grab oder schütte eine Rampe mit zwei Zwischenstufen für das Holz. Ebne dann vier Felder für die Hütte.'],
  done: 'Das Holz rollt die Rampe hinauf, und oben glänzt das erste Kupfer.',
  map: Array<string>(10).fill('.'.repeat(14)),
  // Unten 0, oben f mit lauter kleinen Buckeln.
  levels: [
    '000000fhfhfffh',
    '000000hfhfhfff',
    '000000fhfhfhfh',
    '000000ffffhfhf',
    '000000fhfffhfh',
    '000000hfhfhfhf',
    '000000fhfhfhfh',
    '000000hfhfhfff',
    '000000fhfhfffh',
    '000000hfhfhfhf',
  ],
  goals: [{ target: 3, ware: 'copper', amount: 4 }],
  fixed: [
    { part: 'woodlot', at: [0, 3] },
    { part: 'charcoal-pile', at: [8, 3] },
    { part: 'trading-post', at: [11, 7], recipe: 'copper-ore' },
    { part: 'target', at: [11, 0], filter: 'copper' },
  ],
  parts: { 'copper-works': 1 },
  dig: [[[4, 2], [7, 5]], [[10, 2], [13, 6]]],
  solutions: [
    // Die Rampe oben in die Stufe graben.
    [
      { do: 'dig', from: [6, 3], level: 5 },
      { do: 'dig', from: [7, 3], level: 10 },
      { do: 'belt', path: [[2, 3], [7, 3]] },
      { do: 'dig', from: [11, 3], to: [12, 4], level: 15 },
      { do: 'place', part: 'copper-works', at: [11, 3] },
      { do: 'belt', path: [[10, 3]], end: 0 },
      { do: 'belt', path: [[11, 6], [11, 5]], end: 3 },
      { do: 'belt', path: [[11, 2]], end: 3 },
    ],
    // Die Rampe unten aufschütten.
    [
      { do: 'dig', from: [4, 3], level: 5 },
      { do: 'dig', from: [5, 3], level: 10 },
      { do: 'belt', path: [[2, 3], [7, 3]] },
      { do: 'dig', from: [12, 4], to: [13, 5], level: 15 },
      { do: 'place', part: 'copper-works', at: [12, 4] },
      { do: 'belt', path: [[10, 3], [11, 3], [11, 4]], end: 0 },
      { do: 'belt', path: [[12, 6]], end: 3 },
      { do: 'belt', path: [[12, 3], [12, 2]], end: 3 },
    ],
  ] satisfies Action[][],
};

export const CHAPTER_5: readonly Riddle[] = [POWER_FOR_THE_ALB, NARROW_GATE, WIND_FOR_TWO, GLASS_FOR_THE_CHURCH, COPPER_ON_THE_TERRACE];
