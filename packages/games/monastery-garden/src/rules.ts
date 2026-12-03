import { Rng, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';
import { HYBRIDS, crossResult, plantById, type BasePlantId, type HybridId, type PlantId } from '@brett-und-blatt/hof';

/**
 * Klostergarten (#1015, Konzept `docs/spiele/klostergarten.md`) – Legespiel mit Beeten.
 *
 * Jeder legt im Lauf eines Gartenjahres (Frühling, Sommer, Herbst) Beet-Plättchen aus dem offenen Saatgutmarkt in seinen
 * 5 × 5-Garten mit dem Brunnen in der Mitte. Wer zur richtigen Jahreszeit sät, gute Nachbarn pflanzt und Kreuzungen zieht
 * (die Kreuzungstabelle des Hofs, `packages/hof`), erntet am meisten. Gewertet wird die Ernte am Ende jeder Jahreszeit,
 * Klosteraufträge sofort und Nachbarn, neue Kreuzungen und junge Bäume im Winter.
 */

export const SIZE = 5;
export const CELLS = SIZE * SIZE;
/** Das mittlere Feld: der Brunnen. */
export const WELL = 12;
export const SEASONS = ['Frühling', 'Sommer', 'Herbst'] as const;
export type Season = 0 | 1 | 2;
/** Plättchen je Grundpflanze im Stapel. */
export const TILES_PER_PLANT = 16;
/** So viele Kreuzungen jeder Sorte liegen im Vorrat. */
export const HYBRIDS_PER_KIND = 2;
export const MARKET_SIZE = 4;
export const ORDER_FIRST = 5;
export const ORDER_LATER = 2;
/** Winterwertung: Punkte je in dieser Partie neu gezogener Kreuzungssorte. */
export const HYBRID_BONUS = 2;
/** Winterwertung: ein im Herbst gepflanzter Apfelbaum trägt im nächsten Jahr. */
export const FUTURE_TREE = 1;

export const BASE_ORDER: readonly BasePlantId[] = ['weizen', 'honig', 'salz', 'aepfel', 'kuerbis'];

export type Growth = 'hoch' | 'niedrig' | 'rankend';
export type Gift = 'Korn' | 'süß' | 'salzig' | 'Frucht';

export interface PlantRule {
  /** Jahreszeiten, in denen die Pflanze anwächst. */
  sow: readonly Season[];
  /** Jahreszeit der Ernte. */
  harvest: Season;
  /** So viele Jahreszeiten muss sie mindestens stehen, bevor sie trägt (0: noch in derselben). */
  minGrow: number;
  yield: number;
  growth: Growth;
  gift: Gift;
}

/** Saat, Ernte und Merkmale der fünf Grundpflanzen (Konzept, Abschnitte 4 und 6). */
export const BASE_RULES: Record<BasePlantId, PlantRule> = {
  weizen: { sow: [0], harvest: 1, minGrow: 1, yield: 1, growth: 'hoch', gift: 'Korn' },
  honig: { sow: [0, 1], harvest: 1, minGrow: 0, yield: 1, growth: 'niedrig', gift: 'süß' },
  salz: { sow: [0], harvest: 2, minGrow: 1, yield: 2, growth: 'niedrig', gift: 'salzig' },
  aepfel: { sow: [0, 2], harvest: 2, minGrow: 1, yield: 3, growth: 'hoch', gift: 'Frucht' },
  kuerbis: { sow: [0], harvest: 2, minGrow: 1, yield: 3, growth: 'rankend', gift: 'Frucht' },
};

const isBase = (id: PlantId): id is BasePlantId => (BASE_ORDER as readonly string[]).includes(id);

/** Regeln einer Pflanze; Kreuzungen erben den Wuchs vom ersten, die Gabe vom zweiten Elternteil der Hof-Tabelle. */
export function ruleOf(id: PlantId): PlantRule {
  if (isBase(id)) return BASE_RULES[id];
  const [a, b] = plantById(id)!.parents!;
  const ra = BASE_RULES[a];
  const rb = BASE_RULES[b];
  return {
    sow: [0, 1, 2],
    harvest: Math.max(ra.harvest, rb.harvest) as Season,
    minGrow: 0,
    yield: Math.ceil((ra.yield + rb.yield) / 2) + 1,
    growth: ra.growth,
    gift: rb.gift,
  };
}

export const plantName = (id: PlantId): string => plantById(id)?.name ?? id;

export interface Tile {
  plant: PlantId;
  /** Jahreszeit, in der das Plättchen gelegt wurde. */
  season: Season;
  /** Angewachsen (in der Saatzeit gelegt); sonst kümmerlich: zählt für Nachbarn und Aufträge, bringt keine Ernte. */
  grown: boolean;
  harvested?: boolean;
}

export type Cell = Tile | 'well' | null;

export type OrderId = 'kraeuterecke' | 'obstwiese' | 'bienenweide' | 'acker' | 'kreuzungsbeet' | 'suess' | 'hoch' | 'meer' | 'erntefest' | 'bunt';

export const ORDERS: readonly { id: OrderId; name: string; text: string }[] = [
  { id: 'kraeuterecke', name: 'Kräuterecke', text: 'Vier verschiedene Pflanzen in einem Quadrat aus 2 × 2 Feldern.' },
  { id: 'obstwiese', name: 'Obstwiese', text: 'Drei Apfelbäume in einer Reihe.' },
  { id: 'bienenweide', name: 'Bienenweide', text: 'Eine Honigblume mit vier Nachbarn, die Frucht tragen.' },
  { id: 'acker', name: 'Acker', text: 'Fünf Weizen in einer Reihe.' },
  { id: 'kreuzungsbeet', name: 'Kreuzungsbeet', text: 'Zwei Kreuzungen im Garten.' },
  { id: 'suess', name: 'Alles Süße', text: 'Drei Pflanzen mit der Gabe „süß“.' },
  { id: 'hoch', name: 'Hoch hinaus', text: 'Vier hohe Pflanzen in einer Reihe.' },
  { id: 'meer', name: 'Vom Meer', text: 'Zwei Salzkräuter, die nicht nebeneinander liegen, und eine salzige Kreuzung.' },
  { id: 'erntefest', name: 'Erntefest', text: 'Im Herbst mindestens 10 Ertrag auf einmal ernten.' },
  { id: 'bunt', name: 'Bunter Garten', text: 'Alle fünf Grundpflanzen und mindestens eine Kreuzung.' },
];

export interface FinalScore {
  harvest: number;
  orders: number;
  neighbors: number;
  hybrids: number;
  trees: number;
  total: number;
}

export interface GardenState {
  seats: number;
  gardens: Cell[][];
  market: BasePlantId[];
  /** Verdeckter Stapel; in Sichten nur `'?'`. */
  deck: (BasePlantId | '?')[];
  /** Vom Klosterbruder abgelegte Plättchen (nur allein), offen. */
  discard: BasePlantId[];
  /** Kreuzungen im Vorrat je Sorte. */
  hybrids: Partial<Record<HybridId, number>>;
  season: Season;
  /** Züge je Jahreszeit und Platz. */
  perSeason: number;
  /** Gelegte Plättchen in dieser Jahreszeit je Platz. */
  placed: number[];
  /** Hat der Platz in dieser Jahreszeit schon gekreuzt? */
  crossed: boolean[];
  turn: SeatId;
  orders: OrderId[];
  /** Wer welchen Auftrag erfüllt hat, in Reihenfolge. */
  claims: Partial<Record<OrderId, SeatId[]>>;
  /** Bisher geerntete Punkte je Platz. */
  harvest: number[];
  /** Ernte je Platz in der letzten gewerteten Jahreszeit (für die Anzeige). */
  lastHarvest: number[] | null;
  /** Gärtnerhilfe: Saatzeiten und Nachbarregeln am Feld zeigen (nur Oberfläche). */
  helper: boolean;
  finished: boolean;
  final: FinalScore[] | null;
  rng: RngState;
}

export type GardenMove = { type: 'place'; plant: BasePlantId; cell: number } | { type: 'cross'; cell: number; a: number; b: number };

// ---------------------------------------------------------------- Aufbau

export function parseOrders(value: unknown): number {
  return value === '2' ? 2 : value === '4' ? 4 : 3;
}

export function fullDeck(): BasePlantId[] {
  return BASE_ORDER.flatMap((p) => Array.from({ length: TILES_PER_PLANT }, () => p));
}

export function setup(seats: number, options: Options, seed: string): GardenState {
  const count = Math.max(1, Math.min(4, Number(seats) || 1));
  const rng = Rng.fromSeed(seed);
  const deck = rng.shuffle(fullDeck());
  const market = deck.splice(0, MARKET_SIZE);
  const orders = rng.shuffle(ORDERS.map((o) => o.id)).slice(0, parseOrders(options.orders));
  const garden = (): Cell[] => Array.from({ length: CELLS }, (_, i) => (i === WELL ? 'well' : null));
  return {
    seats: count,
    gardens: Array.from({ length: count }, garden),
    market,
    deck,
    discard: [],
    hybrids: Object.fromEntries(HYBRIDS.map((h) => [h.id, HYBRIDS_PER_KIND])) as Partial<Record<HybridId, number>>,
    season: 0,
    perSeason: options.short === 'yes' ? 4 : 6,
    placed: Array.from({ length: count }, () => 0),
    crossed: Array.from({ length: count }, () => false),
    turn: 0,
    orders,
    claims: {},
    harvest: Array.from({ length: count }, () => 0),
    lastHarvest: null,
    helper: options.helper !== 'off',
    finished: false,
    final: null,
    rng: rng.state,
  };
}

// ---------------------------------------------------------------- Raster

export const rowOf = (cell: number): number => Math.floor(cell / SIZE);
export const colOf = (cell: number): number => cell % SIZE;
export const cellName = (cell: number): string => `${'ABCDE'[colOf(cell)]}${rowOf(cell) + 1}`;

export function neighbors(cell: number): number[] {
  const r = rowOf(cell);
  const c = colOf(cell);
  const out: number[] = [];
  if (r > 0) out.push(cell - SIZE);
  if (c > 0) out.push(cell - 1);
  if (c < SIZE - 1) out.push(cell + 1);
  if (r < SIZE - 1) out.push(cell + SIZE);
  return out;
}

const tileAt = (garden: readonly Cell[], cell: number): Tile | null => {
  const t = garden[cell];
  return t && t !== 'well' ? t : null;
};

/** Alle Linien (Zeilen und Spalten) als Feldnummern. */
const LINES: number[][] = [
  ...Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => r * SIZE + c)),
  ...Array.from({ length: SIZE }, (_, c) => Array.from({ length: SIZE }, (_, r) => r * SIZE + c)),
];

/** Längste zusammenhängende Läufe in allen Linien, für die `ok` gilt. */
function runs(garden: readonly Cell[], ok: (t: Tile) => boolean): number[] {
  const out: number[] = [];
  for (const line of LINES) {
    let run = 0;
    for (const cell of line) {
      const t = tileAt(garden, cell);
      if (t && ok(t)) run++;
      else {
        if (run > 0) out.push(run);
        run = 0;
      }
    }
    if (run > 0) out.push(run);
  }
  return out;
}

// ---------------------------------------------------------------- Ablauf

export function currentPlayers(state: GardenState): SeatId[] {
  return state.finished ? [] : [state.turn];
}

/** Wächst diese Pflanze an, wenn sie jetzt gelegt wird? */
export function growsNow(plant: PlantId, season: Season): boolean {
  return ruleOf(plant).sow.includes(season);
}

/** Bringt ein Plättchen noch Ernte in diesem Jahr? */
export function willHarvest(tile: Tile): boolean {
  if (!tile.grown || tile.harvested) return false;
  const rule = ruleOf(tile.plant);
  return rule.harvest - tile.season >= rule.minGrow;
}

/** Mögliche Kreuzungen im Garten: freies Feld, an das zwei angewachsene verschiedene Grundpflanzen grenzen. */
export function crossMoves(state: GardenState, seat: SeatId): GardenMove[] {
  if (state.crossed[seat]) return [];
  const garden = state.gardens[seat]!;
  const moves: GardenMove[] = [];
  for (let cell = 0; cell < CELLS; cell++) {
    if (garden[cell] !== null) continue;
    const around = neighbors(cell).filter((n) => {
      const t = tileAt(garden, n);
      return t !== null && t.grown && isBase(t.plant);
    });
    for (let i = 0; i < around.length; i++) {
      for (let j = i + 1; j < around.length; j++) {
        const a = around[i]!;
        const b = around[j]!;
        const hybrid = crossResult(tileAt(garden, a)!.plant, tileAt(garden, b)!.plant);
        if (hybrid && (state.hybrids[hybrid.id as HybridId] ?? 0) > 0) moves.push({ type: 'cross', cell, a, b });
      }
    }
  }
  return moves;
}

export function placeMoves(state: GardenState, seat: SeatId): GardenMove[] {
  const garden = state.gardens[seat]!;
  const plants = BASE_ORDER.filter((p) => state.market.includes(p));
  const moves: GardenMove[] = [];
  for (const plant of plants) for (let cell = 0; cell < CELLS; cell++) if (garden[cell] === null) moves.push({ type: 'place', plant, cell });
  return moves;
}

export function legalMoves(state: GardenState, seat: SeatId): GardenMove[] {
  if (state.finished || seat !== state.turn) return [];
  return [...crossMoves(state, seat), ...placeMoves(state, seat)];
}

const sameMove = (a: GardenMove, b: GardenMove): boolean =>
  a.type === 'place' && b.type === 'place' ? a.plant === b.plant && a.cell === b.cell : a.type === 'cross' && b.type === 'cross' && a.cell === b.cell && a.a === b.a && a.b === b.b;

// ---------------------------------------------------------------- Aufträge

const giftOf = (t: Tile): Gift => ruleOf(t.plant).gift;
const tiles = (garden: readonly Cell[]): Tile[] => garden.filter((c): c is Tile => c !== null && c !== 'well');
const hybridKinds = (garden: readonly Cell[]): Set<PlantId> => new Set(tiles(garden).filter((t) => !isBase(t.plant)).map((t) => t.plant));

/** Ist ein Auftrag im Garten erfüllt? (`erntefest` prüft die Herbsternte, nicht den Garten.) */
export function orderDone(order: OrderId, garden: readonly Cell[]): boolean {
  const all = tiles(garden);
  switch (order) {
    case 'kraeuterecke':
      for (let r = 0; r < SIZE - 1; r++) {
        for (let c = 0; c < SIZE - 1; c++) {
          const square = [r * SIZE + c, r * SIZE + c + 1, (r + 1) * SIZE + c, (r + 1) * SIZE + c + 1].map((i) => tileAt(garden, i));
          if (square.every((t) => t !== null) && new Set(square.map((t) => t!.plant)).size === 4) return true;
        }
      }
      return false;
    case 'obstwiese':
      return runs(garden, (t) => t.plant === 'aepfel').some((n) => n >= 3);
    case 'bienenweide':
      return garden.some((_, cell) => {
        const t = tileAt(garden, cell);
        if (t?.plant !== 'honig') return false;
        const around = neighbors(cell);
        return around.length === 4 && around.every((n) => {
          const o = tileAt(garden, n);
          return o !== null && giftOf(o) === 'Frucht';
        });
      });
    case 'acker':
      return runs(garden, (t) => t.plant === 'weizen').some((n) => n >= 5);
    case 'kreuzungsbeet':
      return all.filter((t) => !isBase(t.plant)).length >= 2;
    case 'suess':
      return all.filter((t) => giftOf(t) === 'süß').length >= 3;
    case 'hoch':
      return runs(garden, (t) => ruleOf(t.plant).growth === 'hoch').some((n) => n >= 4);
    case 'meer': {
      const salt = garden.flatMap((_, i) => (tileAt(garden, i)?.plant === 'salz' ? [i] : []));
      const apart = salt.some((a) => salt.some((b) => a < b && !neighbors(a).includes(b)));
      return apart && all.some((t) => !isBase(t.plant) && giftOf(t) === 'salzig');
    }
    case 'bunt':
      return BASE_ORDER.every((p) => all.some((t) => t.plant === p)) && all.some((t) => !isBase(t.plant));
    case 'erntefest':
      return false;
  }
}

export function orderName(id: OrderId): string {
  return ORDERS.find((o) => o.id === id)?.name ?? id;
}

function claim(state: GardenState, seat: SeatId, order: OrderId, events: GameEvent[]): GardenState {
  const list = state.claims[order] ?? [];
  if (list.includes(seat)) return state;
  const points = list.length === 0 ? ORDER_FIRST : ORDER_LATER;
  events.push({ type: 'order', seat, order, points });
  return { ...state, claims: { ...state.claims, [order]: [...list, seat] } };
}

function checkOrders(state: GardenState, seat: SeatId, events: GameEvent[]): GardenState {
  let next = state;
  for (const order of state.orders) if (orderDone(order, state.gardens[seat]!)) next = claim(next, seat, order, events);
  return next;
}

export function orderPoints(state: Pick<GardenState, 'claims'>, seat: SeatId): number {
  let sum = 0;
  for (const list of Object.values(state.claims)) {
    const i = (list ?? []).indexOf(seat);
    if (i >= 0) sum += i === 0 ? ORDER_FIRST : ORDER_LATER;
  }
  return sum;
}

// ---------------------------------------------------------------- Wertung

/** Nachbarpunkte (Mischkultur) eines Gartens; zählt auch kümmerliche Pflanzen. */
export function neighborScore(garden: readonly Cell[]): number {
  let score = 0;
  for (let cell = 0; cell < CELLS; cell++) {
    const t = tileAt(garden, cell);
    if (!t) continue;
    for (const n of neighbors(cell)) {
      if (garden[n] === 'well') score += 1;
      const o = tileAt(garden, n);
      if (!o) continue;
      if (t.plant === 'honig' && giftOf(o) === 'Frucht') score += 1;
      // Paare nur einmal zählen.
      if (n > cell) {
        if (t.plant === 'kuerbis' && o.plant === 'kuerbis') score -= 1;
        if ((t.plant === 'salz' && o.plant === 'aepfel') || (t.plant === 'aepfel' && o.plant === 'salz')) score -= 1;
      }
    }
  }
  for (const run of runs(garden, (t) => t.plant === 'weizen')) if (run >= 3) score += (run - 2) * 2;
  return score;
}

export function finalScore(state: GardenState, seat: SeatId): FinalScore {
  const garden = state.gardens[seat]!;
  const harvest = state.harvest[seat] ?? 0;
  const orders = orderPoints(state, seat);
  const neighbors = neighborScore(garden);
  const hybrids = hybridKinds(garden).size * HYBRID_BONUS;
  const trees = tiles(garden).filter((t) => t.plant === 'aepfel' && t.grown && t.season === 2).length * FUTURE_TREE;
  return { harvest, orders, neighbors, hybrids, trees, total: harvest + orders + neighbors + hybrids + trees };
}

/** Ernte einer Jahreszeit für einen Garten: Punkte und der Garten mit geernteten Plättchen. */
export function harvestGarden(garden: readonly Cell[], season: Season): { points: number; garden: Cell[] } {
  let points = 0;
  const next = garden.map((c) => {
    if (c === null || c === 'well' || !willHarvest(c) || ruleOf(c.plant).harvest !== season) return c;
    points += ruleOf(c.plant).yield;
    return { ...c, harvested: true };
  });
  return { points, garden: next };
}

function endSeason(state: GardenState, events: GameEvent[]): GardenState {
  let next = state;
  const gardens: Cell[][] = [];
  const harvest = [...state.harvest];
  const last: number[] = [];
  for (let seat = 0; seat < state.seats; seat++) {
    const h = harvestGarden(state.gardens[seat]!, state.season);
    gardens.push(h.garden);
    harvest[seat] = (harvest[seat] ?? 0) + h.points;
    last.push(h.points);
  }
  events.push({ type: 'harvest', season: state.season, points: last });
  next = { ...next, gardens, harvest, lastHarvest: last };
  if (state.season === 2 && state.orders.includes('erntefest')) {
    // Erntefest: Reihenfolge nach Platz ab dem Startspieler dieser Jahreszeit.
    for (let i = 0; i < state.seats; i++) {
      const seat = (2 + i) % state.seats;
      if ((last[seat] ?? 0) >= 10) next = claim(next, seat, 'erntefest', events);
    }
  }
  if (state.season === 2) {
    const final = Array.from({ length: state.seats }, (_, seat) => finalScore(next, seat));
    events.push({ type: 'end', totals: final.map((f) => f.total) });
    return { ...next, finished: true, final };
  }
  const season = (state.season + 1) as Season;
  events.push({ type: 'season', season });
  return {
    ...next,
    season,
    placed: next.placed.map(() => 0),
    crossed: next.crossed.map(() => false),
    turn: season % state.seats,
  };
}

function refill(market: BasePlantId[], deck: BasePlantId[]): { market: BasePlantId[]; deck: BasePlantId[] } {
  const m = [...market];
  const d = [...deck];
  while (m.length < MARKET_SIZE && d.length > 0) m.push(d.shift()!);
  return { market: m, deck: d };
}

export function applyMove(state: GardenState, seat: SeatId, move: GardenMove): MoveResult<GardenState> {
  if (!legalMoves(state, seat).some((m) => sameMove(m, move))) throw new Error('Unzulässiger Zug');
  const events: GameEvent[] = [];
  const garden = [...state.gardens[seat]!];

  if (move.type === 'cross') {
    const hybrid = crossResult(tileAt(garden, move.a)!.plant, tileAt(garden, move.b)!.plant)!;
    garden[move.cell] = { plant: hybrid.id, season: state.season, grown: true };
    const id = hybrid.id as HybridId;
    let next: GardenState = {
      ...state,
      gardens: state.gardens.map((g, s) => (s === seat ? garden : g)),
      hybrids: { ...state.hybrids, [id]: (state.hybrids[id] ?? 0) - 1 },
      crossed: state.crossed.map((c, s) => (s === seat ? true : c)),
    };
    events.push({ type: 'crossed', seat, cell: move.cell, plant: hybrid.id });
    next = checkOrders(next, seat, events);
    return { state: next, events };
  }

  const grown = growsNow(move.plant, state.season);
  garden[move.cell] = { plant: move.plant, season: state.season, grown };
  const market = [...state.market];
  market.splice(market.indexOf(move.plant), 1);
  let deck = state.deck as BasePlantId[];
  let discard = state.discard;
  let filled = refill(market, deck);
  if (state.seats === 1 && filled.market.length > 0) {
    // Allein: Der Klosterbruder legt das Plättchen ganz links ab, damit der Markt sich dreht.
    discard = [...discard, filled.market[0]!];
    filled = refill(filled.market.slice(1), filled.deck);
  }
  deck = filled.deck;
  events.push({ type: 'placed', seat, cell: move.cell, plant: move.plant, grown });
  const placed = state.placed.map((p, s) => (s === seat ? p + 1 : p));
  let next: GardenState = { ...state, gardens: state.gardens.map((g, s) => (s === seat ? garden : g)), market: filled.market, deck, discard, placed };
  next = checkOrders(next, seat, events);
  if (placed.every((p) => p >= state.perSeason)) return { state: endSeason(next, events), events };
  next = { ...next, turn: (seat + 1) % state.seats };
  return { state: next, events };
}

// ---------------------------------------------------------------- Ergebnis, Sicht

/** Rang allein nach Punkten. */
export function soloRank(total: number): string {
  return total >= 65 ? 'Meistergärtner' : total >= 50 ? 'Gärtner' : 'Novize';
}

export function result(state: GardenState): Result | null {
  if (!state.finished || !state.final) return null;
  const best = Math.max(...state.final.map((f) => f.total));
  let winners = state.final.flatMap((f, i) => (f.total === best ? [i as SeatId] : []));
  if (winners.length > 1) {
    const kinds = (s: SeatId) => hybridKinds(state.gardens[s]!).size;
    const most = Math.max(...winners.map(kinds));
    winners = winners.filter((s) => kinds(s) === most);
  }
  if (state.seats === 1) return { kind: 'win', winners, reason: `${soloRank(best)} – ${best} Punkte` };
  return { kind: 'win', winners };
}

export function playerView(state: GardenState): GardenState {
  return { ...state, deck: state.deck.map(() => '?' as const), rng: [0, 0, 0, 0] };
}

/** Plättchen, die noch im Stapel sein müssen: alle minus Markt, Gärten und Ablage. */
export function remainingTiles(view: Pick<GardenState, 'market' | 'gardens' | 'discard'>): BasePlantId[] {
  const left: Record<BasePlantId, number> = { weizen: TILES_PER_PLANT, honig: TILES_PER_PLANT, salz: TILES_PER_PLANT, aepfel: TILES_PER_PLANT, kuerbis: TILES_PER_PLANT };
  const take = (p: PlantId) => {
    if (isBase(p)) left[p]--;
  };
  view.market.forEach(take);
  view.discard.forEach(take);
  for (const g of view.gardens) for (const t of tiles(g)) take(t.plant);
  return BASE_ORDER.flatMap((p) => Array.from({ length: Math.max(0, left[p]) }, () => p));
}

export function sampleHidden(view: GardenState, _seat: SeatId, rng: Rng): GardenState {
  const pool = rng.shuffle(remainingTiles(view));
  return { ...view, deck: pool.slice(0, view.deck.length), rng: rng.state };
}

/** Stand im Lauf der Partie: Ernte und Aufträge schon gewertet, Winterwertung vorausgeschätzt. */
export function evaluate(state: GardenState, seat: SeatId): number {
  if (state.final) {
    const mine = state.final[seat]!.total;
    const best = Math.max(...state.final.filter((_, s) => s !== seat).map((f) => f.total), -Infinity);
    return state.seats === 1 ? mine : mine - best;
  }
  const own = (s: SeatId) => {
    const f = finalScore(state, s);
    const pending = tiles(state.gardens[s]!).filter(willHarvest).reduce((a, t) => a + ruleOf(t.plant).yield, 0);
    return f.total + pending;
  };
  if (state.seats === 1) return own(seat);
  const others = Array.from({ length: state.seats }, (_, s) => s).filter((s) => s !== seat);
  return own(seat) - Math.max(...others.map(own));
}

export function timeoutMove(state: GardenState, seat: SeatId): GardenMove {
  const moves = placeMoves(state, seat);
  return moves.find((m) => m.type === 'place' && growsNow(m.plant, state.season)) ?? moves[0]!;
}
