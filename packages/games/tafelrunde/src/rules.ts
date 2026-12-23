import { questionsFromOption, Rng, type Actor, type GameEvent, type MoveResult, type Options, type QuizQuestion, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';
import {
  AUGMENT_CHOICES,
  AUGMENT_IDS,
  AUGMENT_VALUES,
  BENCH_SIZE,
  BONDS,
  CAROUSEL_COSTS,
  COACH_IDS,
  COACH_VALUES,
  copiesOf,
  countBonds,
  FIELD_COLS,
  FIELD_SIZE,
  FIGURE_IDS,
  FIGURES,
  INTEREST_MAX,
  interestOf,
  isCarouselRound,
  ITEM_IDS,
  LEARN_MIN,
  LEARN_REWARD,
  MAX_ACTIONS,
  MAX_LEVEL,
  NEUTRAL_LINEUPS,
  POOL_COPIES,
  REROLL_COST,
  sellValue,
  SHOP_ODDS,
  SHOP_SIZE,
  streakBonus,
  survivorLoss,
  WIN_BONUS,
  XP_COST,
  XP_STEP,
  XP_TO_NEXT,
  inShortSet,
  paceOf,
  SPECIES,
  type Species,
  type AugmentId,
  type CoachId,
  type FigureId,
  type ItemId,
  type Stars, RANK_MIN_ROUND } from './data';
import { simulate, TICKS_PER_SECOND, type Film, type Lineup, type Side, type SideReport } from './sim';

/*
 * Tafelrunde: Alle planen gleichzeitig, dann rechnet die Spielleitung die Wettstreite und zeigt sie als Film. Die Regeln
 * kennen keine Uhr; Planungszeit und Filmdauer laufen als verzögerte Systemzüge (`systemDelayMs`). Mut und Ausscheiden
 * werden erst nach dem Film verbucht, damit die Rangliste den Ausgang nicht vorwegnimmt.
 */

export type Phase = 'pick' | 'augment' | 'carousel' | 'plan' | 'fight' | 'finished';
export interface Spot {
  zone: 'bench' | 'field';
  /** Bank 0–7; Feld: Reihe × 7 + Spalte, Reihe 0 ist vorn am Gegner. */
  index: number;
}
export interface OwnedUnit {
  /** Bleibt beim Umstellen und Aufsteigen gleich (für Bewegungen in der Oberfläche). */
  uid: number;
  figure: FigureId;
  stars: Stars;
  item: ItemId | null;
  at: Spot;
}
export interface Income {
  base: number;
  interest: number;
  streak: number;
  win: number;
  orchard: number;
  coach: number;
  /** Aus einer Verstärkung. */
  augment?: number;
  total: number;
}

export type PlanAction =
  | { type: 'buy'; slot: number }
  | { type: 'sell'; at: Spot }
  | { type: 'reroll' }
  /** Laden für die nächste Runde festhalten bzw. wieder lösen. */
  | { type: 'freeze' }
  | { type: 'xp' }
  /** Umstellen; auf einem besetzten Platz tauschen beide. */
  | { type: 'move'; from: Spot; to: Spot }
  /** `item`: Platz im Vorrat; eine schon getragene Ausrüstung kommt zurück in den Vorrat. */
  | { type: 'equip'; item: number; at: Spot }
  /** `skipFilm`: Dieser Platz braucht den Film nicht (Bots), niemand muss dann auf ihn warten. */
  | { type: 'ready'; skipFilm?: true };

/** Eine Figur in der Mitte des Karussells, mit ihrem Ausrüstungsteil. */
export interface CarouselOffer {
  figure: FigureId;
  item: ItemId;
  /** null: liegt noch da. */
  takenBy: SeatId | null;
}
/** Das Karussell liegt offen in der Mitte: Alles darin sehen alle. */
export interface Carousel {
  offers: CarouselOffer[];
  /** Reihenfolge der Wahl: wer am wenigsten Mut hat, zuerst. */
  order: SeatId[];
  /** Stelle in `order`, die gerade wählt. */
  turn: number;
}

export type TafelrundeMove =
  | { type: 'coach'; coach: CoachId }
  /** Eine der angebotenen Verstärkungen nehmen. */
  | { type: 'augment'; slot: number }
  /** Im Karussell eine Figur nehmen. */
  | { type: 'take'; slot: number }
  | PlanAction
  /** Die Lernfrage dieser Runde beantworten (einmal, beim Planen). */
  | { type: 'answer'; option: number }
  /** Mehrere Handlungen auf einmal (Bots; spart online Nachrichten). */
  | { type: 'batch'; actions: PlanAction[] }
  /** Film gesehen, weiter. */
  | { type: 'next' }
  /** Aufgeben. */
  | { type: 'leave' }
  /** Systemzug: Zeit ist um. */
  | { type: 'close' };

export interface PlayerState {
  coach: CoachId | null;
  courage: number;
  gold: number;
  level: number;
  xp: number;
  /** Positiv: Siege in Folge, negativ: Niederlagen in Folge. */
  streak: number;
  wins: number;
  lastWon: boolean;
  shop: (FigureId | null)[];
  frozen: boolean;
  freeReroll: boolean;
  units: OwnedUnit[];
  items: ItemId[];
  nextUid: number;
  ready: boolean;
  skipFilm: boolean;
  actions: number;
  /** Endplatz, sobald jemand ausgeschieden ist. */
  place: number | null;
  lastOpponent: SeatId | null;
  /** Aufstellung des letzten Wettstreits – mehr sehen andere nicht. */
  lineup: Lineup | null;
  /** Einnahmen zu Beginn dieser Runde. */
  income: Income | null;
  /** Augenzahl von Wanda Würfel in dieser Runde. */
  dice: number | null;
  augments: AugmentId[];
  /** Nur in der Phase „augment“: die eigenen drei Angebote. */
  augmentOffers: AugmentId[];
  /** Die offene Lernfrage dieser Runde. */
  question: QuizQuestion | null;
  /** Die letzte Antwort, zum Anzeigen der Auflösung; gilt bis zur nächsten Runde. */
  answer: { question: QuizQuestion; chosen: number; right: boolean } | null;
}

/** Lernstoff der Partie. Die Lösungen stehen nur hier; die Sicht zeigt die offene Frage ohne Lösung. */
export interface LearnPart {
  name: string;
  questions: QuizQuestion[];
  /** Nächste noch nicht gestellte Frage. */
  next: number;
  /** Für den Karteikasten: welche Fragen saßen. */
  results: { row: string; seat: SeatId; right: boolean; trap?: string }[];
}

export interface Pairing {
  home: SeatId;
  away: SeatId;
  /** `away` ist nur eine Kopie der Aufstellung; ihr Besitzer spielt woanders. */
  ghost: boolean;
}
export interface FightResult {
  home: SeatId;
  /** null: Schneefiguren. */
  away: SeatId | null;
  ghost: boolean;
  winner: Side | null;
  /** Mut, den Seite 0 bzw. 1 verliert (bei Geistern zählt Seite 1 nicht). */
  loss: [number, number];
  /** Beute aus den ersten Runden (Seite 0). */
  loot: ItemId | null;
}
export interface Fight extends FightResult {
  /** Nur während des Films. */
  film: Film | null;
  reports: [SideReport, SideReport] | null;
}

export interface TafelrundeState {
  seats: number;
  phase: Phase;
  round: number;
  players: PlayerState[];
  /** Gemeinsamer Vorrat, Reihenfolge wie `FIGURE_IDS`. */
  pool: number[];
  pairs: Pairing[];
  fights: Fight[];
  /** Nur in der Phase „carousel“. */
  carousel: Carousel | null;
  /** false: eine vor dem Karussell begonnene Partie. */
  withCarousel: boolean;
  /** false: eine vor den Verstärkungen begonnene Partie. */
  withAugments: boolean;
  /** Nur im Kurzmodus: welche Spielart diesmal fehlt. Ohne das Feld läuft die normale Partie. */
  short?: { out: Species };
  /** null: ohne Lernstoff. */
  learn: LearnPart | null;
  /** null: ohne Uhr. */
  planMs: number | null;
  rng: RngState;
}

/** Was `actionProblem` braucht; die eigene Hand in der Sicht erfüllt es ebenso. */
export type Hand = Pick<PlayerState, 'gold' | 'level' | 'shop' | 'units' | 'items' | 'freeReroll' | 'actions' | 'augments'>;

/** Pause nach dem Film, damit der Bericht lesbar bleibt. */
const FILM_PAUSE_MS = 6_000;
/** Schaut kein lebender Platz zu (nur Bots übrig), geht es schneller weiter. */
const UNWATCHED_FILM_MS = 8_000;
const PICK_MS = 45_000;
/** Bedenkzeit für eine Verstärkung (nur mit Planungszeit). */
const AUGMENT_MS = 30_000;
/** Bedenkzeit je Wahl im Karussell (nur mit Planungszeit). */
const CAROUSEL_MS = 20_000;

export const sameSpot = (a: Spot, b: Spot): boolean => a.zone === b.zone && a.index === b.index;
export const unitAt = (units: readonly OwnedUnit[], spot: Spot): OwnedUnit | undefined => units.find((u) => sameSpot(u.at, spot));
export const fieldUnits = (units: readonly OwnedUnit[]): OwnedUnit[] => units.filter((u) => u.at.zone === 'field');
export const livingSeats = (state: { players: readonly { place: number | null }[] }): SeatId[] => state.players.flatMap((p, seat) => (p.place === null ? [seat] : []));
const isSpot = (s: unknown): s is Spot => {
  const spot = s as Spot | null;
  return !!spot && typeof spot === 'object' && Number.isInteger(spot.index) && spot.index >= 0 && ((spot.zone === 'bench' && spot.index < BENCH_SIZE) || (spot.zone === 'field' && spot.index < FIELD_SIZE));
};
const freeBench = (units: readonly OwnedUnit[]): number => {
  for (let i = 0; i < BENCH_SIZE; i++) if (!unitAt(units, { zone: 'bench', index: i })) return i;
  return -1;
};
const single = (hand: Hand, figure: FigureId): number => hand.units.filter((u) => u.figure === figure && u.stars === 1).length;
export const rerollCost = (hand: Pick<PlayerState, 'freeReroll' | 'augments'>): number => (hand.freeReroll ? 0 : hand.augments.includes('bargain') ? AUGMENT_VALUES.bargainCost : REROLL_COST);
/** So viele Figuren dürfen aufs Feld. */
export const fieldLimit = (hand: Pick<PlayerState, 'level' | 'augments'>): number => hand.level + (hand.augments.includes('stool') ? 1 : 0);
export const interestMax = (hand: Pick<PlayerState, 'augments'>): number => (hand.augments.includes('piggy') ? AUGMENT_VALUES.piggyMax : INTEREST_MAX);

/** Warum geht diese Handlung gerade nicht? null: Sie ist erlaubt. Die Texte zeigt die Oberfläche direkt an. */
export function actionProblem(hand: Hand, action: PlanAction): string | null {
  if (!action || typeof action !== 'object') return 'Unbekannte Handlung.';
  if (action.type === 'ready') return null;
  if (hand.actions >= MAX_ACTIONS) return 'Genug geplant für diese Runde – tippe auf „Fertig“.';
  switch (action.type) {
    case 'buy': {
      const figure = Number.isInteger(action.slot) ? hand.shop[action.slot] : undefined;
      if (!figure) return 'Dieser Ladenplatz ist leer.';
      if (hand.gold < FIGURES[figure].cost) return 'Zu wenig Mutscheln.';
      return freeBench(hand.units) < 0 && single(hand, figure) < 2 ? 'Die Bank ist voll.' : null;
    }
    case 'sell':
      return isSpot(action.at) && unitAt(hand.units, action.at) ? null : 'Hier steht keine Figur.';
    case 'reroll':
      return hand.gold < rerollCost(hand) ? 'Zu wenig Mutscheln.' : null;
    case 'freeze':
      return hand.shop.some((s) => s !== null) ? null : 'Der Laden ist leer.';
    case 'xp':
      return hand.level >= MAX_LEVEL ? 'Höchste Stufe erreicht.' : hand.gold < XP_COST ? 'Zu wenig Mutscheln.' : null;
    case 'move': {
      if (!isSpot(action.from) || !isSpot(action.to) || sameSpot(action.from, action.to)) return 'Dorthin geht es nicht.';
      if (!unitAt(hand.units, action.from)) return 'Hier steht keine Figur.';
      const joins = action.from.zone === 'bench' && action.to.zone === 'field' && !unitAt(hand.units, action.to);
      const limit = fieldLimit(hand);
      return joins && fieldUnits(hand.units).length >= limit ? `Auf Stufe ${hand.level} ${limit === 1 ? 'darf nur 1 Figur' : `dürfen nur ${limit} Figuren`} aufs Feld.` : null;
    }
    case 'equip':
      if (!Number.isInteger(action.item) || !hand.items[action.item]) return 'Diese Ausrüstung hast du nicht.';
      return isSpot(action.at) && unitAt(hand.units, action.at) ? null : 'Hier steht keine Figur.';
    default:
      return 'Unbekannte Handlung.';
  }
}

// ---------------------------------------------------------------- Aufbau

/** Voller Vorrat; im Kurzmodus fehlen die Figuren außerhalb des kleinen Satzes ganz. */
export const poolOf = (short: TafelrundeState['short'] | null): number[] => FIGURE_IDS.map((id) => (short && !inShortSet(id, short.out) ? 0 : POOL_COPIES[FIGURES[id].cost - 1]!));

export function setup(seats: number, options: Options, seed: string): TafelrundeState {
  const seconds = options.planTime ?? 'none';
  // Kurzmodus: Welche Spielart fehlt, lost ein eigener Zufallsstrom, damit normale Partien unverändert bleiben.
  const short = options.mode === 'short' ? { out: Rng.fromSeed(seed, 'tafelrunde-kurz').pick(SPECIES) } : null;
  const pace = paceOf(short);
  return {
    ...(short ? { short } : {}),
    seats,
    phase: 'pick',
    round: 0,
    players: Array.from({ length: seats }, () => ({
      coach: null,
      courage: pace.startCourage,
      gold: 0,
      level: 1,
      xp: 0,
      streak: 0,
      wins: 0,
      lastWon: false,
      shop: new Array<null>(SHOP_SIZE).fill(null),
      frozen: false,
      freeReroll: false,
      units: [],
      items: [],
      nextUid: 1,
      ready: false,
      skipFilm: false,
      actions: 0,
      place: null,
      lastOpponent: null,
      lineup: null,
      income: null,
      dice: null,
      augments: [],
      augmentOffers: [],
      question: null,
      answer: null,
    })),
    pool: poolOf(short),
    pairs: [],
    fights: [],
    carousel: null,
    withCarousel: options.carousel !== 'off',
    withAugments: options.augments !== 'off',
    learn: learnFrom(options, seed),
    planMs: seconds === 'none' ? null : Number(seconds) * 1000,
    rng: Rng.fromSeed(seed, 'tafelrunde').state,
  };
}

function learnFrom(options: Options, seed: string): LearnPart | null {
  const own = questionsFromOption(options, Rng.fromSeed(seed, 'tafelrunde-lernen'));
  return own && own.questions.length >= LEARN_MIN ? { name: own.name, questions: own.questions, next: 0, results: [] } : null;
}

/** Arbeitskopie: Spieler, Vorrat und Listen dürfen verändert werden, der alte Stand bleibt unberührt. */
function draft(state: TafelrundeState): TafelrundeState {
  return { ...state, players: state.players.map((p) => ({ ...p })), pool: [...state.pool] };
}

const poolIndex = (figure: FigureId): number => FIGURE_IDS.indexOf(figure);
const putBack = (state: TafelrundeState, figure: FigureId, copies: number): void => void (state.pool[poolIndex(figure)]! += copies);

function drawFigure(state: TafelrundeState, level: number, rng: Rng): FigureId | null {
  const odds = SHOP_ODDS[level - 1]!;
  const stock = odds.map((_, c) => FIGURE_IDS.reduce((sum, id, i) => sum + (FIGURES[id].cost === c + 1 ? state.pool[i]! : 0), 0));
  // Leere Kostenstufen fallen heraus, die übrigen Chancen behalten ihr Verhältnis.
  const weights = odds.map((chance, c) => (stock[c]! > 0 ? chance : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  let roll = rng.int(total);
  const tier = weights.findIndex((w) => (roll -= w) < 0);
  let pick = rng.int(stock[tier]!);
  for (const [i, id] of FIGURE_IDS.entries()) {
    if (FIGURES[id].cost !== tier + 1) continue;
    pick -= state.pool[i]!;
    if (pick < 0) {
      state.pool[i]!--;
      return id;
    }
  }
  return null;
}

/** Füllt den Laden: `keep` behält, was da liegt, und ergänzt nur leere Plätze. */
function fillShop(state: TafelrundeState, p: PlayerState, rng: Rng, keep: boolean): void {
  if (!keep) for (const figure of p.shop) if (figure) putBack(state, figure, 1);
  const old = keep ? p.shop : [];
  p.shop = Array.from({ length: SHOP_SIZE }, (_, i) => old[i] ?? drawFigure(state, p.level, rng));
}

function addXp(p: PlayerState, amount: number): boolean {
  if (p.level >= MAX_LEVEL) return false;
  const before = p.level;
  p.xp += amount;
  while (p.level < MAX_LEVEL && p.xp >= XP_TO_NEXT[p.level - 1]!) {
    p.xp -= XP_TO_NEXT[p.level - 1]!;
    p.level++;
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  return p.level > before;
}

/** Drei gleiche werden eine mit einem Stern mehr – so lange, bis nichts mehr passt. */
function merge(p: PlayerState, seat: SeatId, events: GameEvent[]): void {
  for (;;) {
    const group = p.units.map((u) => p.units.filter((o) => o.figure === u.figure && o.stars === u.stars && o.stars < 3)).find((g) => g.length >= 3);
    if (!group) return;
    const three = [...group].sort((a, b) => Number(b.at.zone === 'field') - Number(a.at.zone === 'field') || Number(b.item !== null) - Number(a.item !== null) || a.uid - b.uid).slice(0, 3);
    const keep = three[0]!;
    const items = three.flatMap((u) => (u.item ? [u.item] : []));
    const merged: OwnedUnit = { ...keep, stars: (keep.stars + 1) as Stars, item: items[0] ?? null };
    p.items = [...p.items, ...items.slice(1)];
    p.units = p.units.filter((u) => !three.includes(u) || u === keep).map((u) => (u === keep ? merged : u));
    events.push({ type: 'merged', seat, uid: keep.uid, figure: keep.figure, stars: merged.stars });
  }
}

// ---------------------------------------------------------------- Ablauf

function drawPairs(state: TafelrundeState, rng: Rng): Pairing[] {
  const living = livingSeats(state);
  if (living.length < 2) return [];
  let best: Pairing[] = [];
  let fewest = Infinity;
  for (let attempt = 0; attempt < 12 && fewest > 0; attempt++) {
    const order = rng.shuffle(living);
    const pairs: Pairing[] = [];
    for (let i = 0; i + 1 < order.length; i += 2) pairs.push({ home: order[i]!, away: order[i + 1]!, ghost: false });
    if (order.length % 2 === 1) pairs.push({ home: order[order.length - 1]!, away: rng.pick(order.slice(0, -1)), ghost: true });
    const repeats = pairs.reduce((n, { home, away, ghost }) => n + Number(state.players[home]!.lastOpponent === away) + Number(!ghost && state.players[away]!.lastOpponent === home), 0);
    if (repeats < fewest) {
      fewest = repeats;
      best = pairs;
    }
  }
  return best;
}

export function bondIncome(units: readonly OwnedUnit[]): number {
  const orchard = countBonds(fieldUnits(units).map((u) => u.figure)).find((b) => b.bond === 'orchard');
  return orchard && orchard.step > 0 ? BONDS.orchard.values[orchard.step - 1]! : 0;
}

/** Figur der gewünschten Kostenstufe aus dem Vorrat; ist sie leer, die nächstliegende. */
function drawCarouselFigure(state: TafelrundeState, cost: number, rng: Rng): FigureId | null {
  for (const tier of [1, 2, 3, 4, 5].sort((a, b) => Math.abs(a - cost) - Math.abs(b - cost) || a - b)) {
    const stock = FIGURE_IDS.flatMap((id, i) => (FIGURES[id].cost === tier && state.pool[i]! > 0 ? [id] : []));
    if (stock.length === 0) continue;
    const figure = rng.pick(stock);
    state.pool[poolIndex(figure)]!--;
    return figure;
  }
  return null;
}

/** Legt eine Figur mehr in die Mitte, als gewählt wird, damit auch die Letzten noch eine Wahl haben. */
function openCarousel(state: TafelrundeState, rng: Rng, events: GameEvent[]): void {
  const round = state.round + 1;
  const living = livingSeats(state);
  const cost = CAROUSEL_COSTS[Math.min(CAROUSEL_COSTS.length, round / paceOf(state.short).carouselEvery) - 1]!;
  const offers: CarouselOffer[] = [];
  for (let i = 0; i <= living.length; i++) {
    const figure = drawCarouselFigure(state, cost, rng);
    if (figure) offers.push({ figure, item: rng.pick(ITEM_IDS), takenBy: null });
  }
  if (offers.length === 0) return startRound(state, rng, events);
  const order = rng.shuffle(living).sort((a, b) => state.players[a]!.courage - state.players[b]!.courage || state.players[a]!.wins - state.players[b]!.wins);
  state.phase = 'carousel';
  state.carousel = { offers, order, turn: 0 };
  events.push({ type: 'carouselStart', round });
}

/** Unberührtes geht zurück in den Vorrat, dann beginnt die Runde. */
function closeCarousel(state: TafelrundeState, rng: Rng, events: GameEvent[]): void {
  for (const offer of state.carousel?.offers ?? []) if (offer.takenBy === null) putBack(state, offer.figure, 1);
  state.carousel = null;
  startRound(state, rng, events);
}

/**
 * Was mit einer genommenen Figur geschieht: auf die Bank (oder sie vervollständigt drei gleiche), bei voller Bank aufs
 * Feld, und ist auch dort kein Platz, wird sie zu Mutscheln und nur die Ausrüstung bleibt.
 */
export function takeTarget(hand: Pick<Hand, 'units' | 'level' | 'augments'>, figure: FigureId): 'bench' | 'field' | 'sold' {
  if (freeBench(hand.units) >= 0 || hand.units.filter((u) => u.figure === figure && u.stars === 1).length >= 2) return 'bench';
  return fieldUnits(hand.units).length < fieldLimit(hand) ? 'field' : 'sold';
}

function takeOffer(state: TafelrundeState, slot: number, rng: Rng, events: GameEvent[]): void {
  const carousel = state.carousel!;
  const seat = carousel.order[carousel.turn]!;
  const { figure, item } = carousel.offers[slot]!;
  const p = state.players[seat]!;
  state.carousel = { ...carousel, offers: carousel.offers.map((o, i) => (i === slot ? { ...o, takenBy: seat } : o)), turn: carousel.turn + 1 };
  events.push({ type: 'taken', seat, figure, item });
  const target = takeTarget(p, figure);
  if (target === 'sold') {
    const gold = sellValue(figure, 1);
    p.gold += gold;
    p.items = [...p.items, item];
    putBack(state, figure, 1);
    events.push({ type: 'sold', seat, figure, gold });
  } else {
    const free = freeBench(p.units);
    const at: Spot = target === 'field' ? { zone: 'field', index: suggestedCell(p.units, figure) } : { zone: 'bench', index: free < 0 ? BENCH_SIZE : free };
    const uid = p.nextUid++;
    p.units = [...p.units, { uid, figure, stars: 1, item, at }];
    merge(p, seat, events);
    // Bei voller Bank kann die neue Figur beim Zusammenlegen die bleibende sein: Sie rückt auf einen freien Platz.
    p.units = p.units.map((u) => (u.at.zone === 'bench' && u.at.index >= BENCH_SIZE ? { ...u, at: { zone: 'bench', index: freeBench(p.units) } } : u));
  }
  if (state.carousel.turn >= state.carousel.order.length) closeCarousel(state, rng, events);
}

/** Wer die Zeit verstreichen lässt, bekommt die Figur, die ihm am meisten bringt: eine eigene Art, sonst die erste. */
export function autoSlot(state: { carousel: Carousel | null }, units: readonly OwnedUnit[]): number {
  const offers = state.carousel?.offers ?? [];
  const own = offers.findIndex((o) => o.takenBy === null && units.some((u) => u.figure === o.figure && u.stars < 3));
  return own >= 0 ? own : offers.findIndex((o) => o.takenBy === null);
}

function startRound(state: TafelrundeState, rng: Rng, events: GameEvent[]): void {
  state.round++;
  state.phase = 'plan';
  for (const seat of livingSeats(state)) {
    const p = state.players[seat]!;
    p.ready = false;
    p.skipFilm = false;
    p.actions = 0;
    p.answer = null;
    if (state.learn) {
      p.question = state.learn.questions[state.learn.next % state.learn.questions.length]!;
      state.learn = { ...state.learn, next: state.learn.next + 1 };
    }
    p.dice = null;
    let coach = 0;
    if (p.coach === 'wuerfel') {
      p.dice = 1 + rng.int(6);
      if (p.dice >= COACH_VALUES.wandaFrom) coach = COACH_VALUES.wandaGold;
    }
    const first = state.round === 1;
    const income: Income = {
      base: paceOf(state.short).baseIncome,
      interest: interestOf(p.gold, interestMax(p)),
      streak: streakBonus(p.streak),
      win: p.lastWon ? WIN_BONUS : 0,
      orchard: first ? 0 : bondIncome(p.units),
      coach,
      ...(p.augments.includes('allowance') ? { augment: AUGMENT_VALUES.allowance } : {}),
      total: 0,
    };
    income.total = income.base + income.interest + income.streak + income.win + income.orchard + income.coach + (income.augment ?? 0);
    p.income = income;
    p.gold += income.total;
    if (!first) addXp(p, paceOf(state.short).xpPerRound);
    if (p.augments.includes('scholar')) addXp(p, AUGMENT_VALUES.scholarXp);
    if (p.coach === 'ente' && state.round % 2 === 0) addXp(p, COACH_VALUES.ernaXp);
    p.freeReroll = p.coach === 'roessel';
    const kept = p.frozen;
    fillShop(state, p, rng, kept);
    p.frozen = false;
    if (p.coach === 'joker' && state.round % 2 === 0 && !kept && p.units.length > 0) {
      for (let slot = 0; slot < COACH_VALUES.jokerSlots; slot++) {
        const known = [...new Set(p.units.filter((u) => u.stars < 3).map((u) => u.figure))].filter((f) => state.pool[poolIndex(f)]! > 0);
        if (known.length === 0) break;
        const figure = rng.pick(known);
        const old = p.shop[slot];
        if (old) putBack(state, old, 1);
        state.pool[poolIndex(figure)]!--;
        p.shop = p.shop.map((s, i) => (i === slot ? figure : s));
      }
    }
  }
  state.pairs = state.round > paceOf(state.short).neutralRounds ? drawPairs(state, rng) : [];
  events.push({ type: 'planStart', round: state.round });
}

const power = (u: OwnedUnit): number => FIGURES[u.figure].cost * copiesOf(u.stars);
const FRONT_FIRST = [3, 2, 4, 1, 5, 0, 6];

/** Freie Plätze auf dem Feld füllt die Bank von selbst, die stärksten zuerst. */
function fillField(p: PlayerState): void {
  const waiting = p.units.filter((u) => u.at.zone === 'bench').sort((a, b) => power(b) - power(a) || a.uid - b.uid);
  for (const unit of waiting) {
    if (fieldUnits(p.units).length >= fieldLimit(p)) return;
    const role = FIGURES[unit.figure].role;
    const rows = role === 'front' ? [0, 1, 2, 3] : role === 'middle' ? [1, 2, 0, 3] : [3, 2, 1, 0];
    const cell = rows.flatMap((r) => FRONT_FIRST.map((c) => r * FIELD_COLS + c)).find((c) => !unitAt(p.units, { zone: 'field', index: c }))!;
    p.units = p.units.map((u) => (u === unit ? { ...u, at: { zone: 'field', index: cell } } : u));
  }
}

function startFight(state: TafelrundeState, rng: Rng, events: GameEvent[]): void {
  state.phase = 'fight';
  const living = livingSeats(state);
  for (const seat of living) {
    const p = state.players[seat]!;
    fillField(p);
    p.question = null;
    p.lineup = { coach: p.coach, ...(p.augments.length > 0 ? { augments: p.augments } : {}), units: fieldUnits(p.units).map((u) => ({ figure: u.figure, stars: u.stars, item: u.item, cell: u.at.index })) };
    p.ready = p.skipFilm;
  }
  const lossOf = (lineup: Lineup, offset: number, survivors: readonly number[]): number =>
    paceOf(state.short).roundLoss(state.round) + lineup.units.reduce((sum, u, i) => sum + (survivors.includes(offset + i) ? survivorLoss(u.figure, u.stars) : 0), 0);
  const play = (home: SeatId, away: SeatId | null, ghost: boolean): Fight => {
    const a = state.players[home]!.lineup!;
    const b: Lineup = away === null ? { coach: null, units: NEUTRAL_LINEUPS[state.round - 1]!.map((u) => ({ ...u, stars: 1, item: null })) } : state.players[away]!.lineup!;
    const sim = simulate(a, b, `${rng.int(0x40000000)}`);
    const winner = sim.film.winner;
    // Unentschieden kostet beide den Grundwert.
    const loss: [number, number] = [
      winner === 0 ? 0 : winner === 1 ? lossOf(b, a.units.length, sim.survivors) : paceOf(state.short).roundLoss(state.round),
      winner === 1 ? 0 : winner === 0 ? lossOf(a, 0, sim.survivors) : paceOf(state.short).roundLoss(state.round),
    ];
    for (const [side, seat] of [[0, home], [1, away]] as const) {
      if (seat !== null && loss[side] > 0 && state.players[seat]!.coach === 'herzeline') loss[side] = Math.max(1, loss[side] - COACH_VALUES.herzelineSpares);
    }
    if (away === null || ghost) loss[1] = 0;
    return { home, away, ghost, winner, loss, loot: away === null && winner === 0 ? rng.pick(ITEM_IDS) : null, film: sim.film, reports: sim.reports };
  };
  if (state.round <= paceOf(state.short).neutralRounds) {
    state.fights = living.map((seat) => play(seat, null, false));
  } else {
    // Ist seit der Auslosung jemand gegangen, wird neu gelost.
    const paired = new Set(state.pairs.flatMap((p) => (p.ghost ? [p.home] : [p.home, p.away])));
    if (paired.size !== living.length || state.pairs.some((p) => state.players[p.away]!.place !== null)) state.pairs = drawPairs(state, rng);
    state.fights = state.pairs.map((p) => play(p.home, p.away, p.ghost));
    for (const p of state.pairs) {
      state.players[p.home]!.lastOpponent = p.away;
      if (!p.ghost) state.players[p.away]!.lastOpponent = p.home;
    }
  }
  events.push({ type: 'fightStart', round: state.round });
}

/** Verteilt die Plätze an alle, die gleichzeitig ausscheiden: mehr Restmut, dann mehr Siege, dann das Los. */
function eliminate(state: TafelrundeState, seats: SeatId[], rng: Rng, events: GameEvent[]): void {
  const order = rng.shuffle(seats).sort((a, b) => state.players[b]!.courage - state.players[a]!.courage || state.players[b]!.wins - state.players[a]!.wins);
  const left = livingSeats(state).length - seats.length;
  order.forEach((seat, i) => {
    const p = state.players[seat]!;
    p.place = left + 1 + i;
    p.courage = Math.max(0, p.courage);
    p.ready = true;
    for (const u of p.units) putBack(state, u.figure, copiesOf(u.stars));
    for (const figure of p.shop) if (figure) putBack(state, figure, 1);
    Object.assign(p, { augmentOffers: [], units: [], items: [], shop: new Array<null>(SHOP_SIZE).fill(null), frozen: false, gold: 0 });
    events.push({ type: 'eliminated', seat, place: p.place });
  });
}

function finishIfDecided(state: TafelrundeState, events: GameEvent[]): boolean {
  const living = livingSeats(state);
  if (living.length > 1) return false;
  if (living.length === 1) state.players[living[0]!]!.place = 1;
  state.phase = 'finished';
  state.fights = state.fights.map((f) => ({ ...f, film: null }));
  events.push({ type: 'gameOver' });
  return true;
}

/** Nach dem Film: Mut, Serien und Beute verbuchen, dann ausscheiden oder weiter. */
function endFight(state: TafelrundeState, rng: Rng, events: GameEvent[]): void {
  for (const fight of state.fights) {
    const sides: [SeatId, Side][] = fight.away === null || fight.ghost ? [[fight.home, 0]] : [[fight.home, 0], [fight.away, 1]];
    for (const [seat, side] of sides) {
      const p = state.players[seat]!;
      if (p.place !== null) continue;
      const won = fight.winner === side;
      p.lastWon = won;
      p.courage -= fight.loss[side];
      if (fight.away === null) {
        if (fight.loot) p.items = [...p.items, fight.loot];
        else p.gold += 2;
      } else {
        if (won) p.wins++;
        p.streak = fight.winner === null ? 0 : won ? Math.max(0, p.streak) + 1 : Math.min(0, p.streak) - 1;
      }
      events.push({ type: 'fightEnd', seat, won, loss: fight.loss[side] });
    }
  }
  const out = livingSeats(state).filter((seat) => state.players[seat]!.courage <= 0);
  if (out.length > 0) eliminate(state, out, rng, events);
  if (finishIfDecided(state, events)) return;
  state.fights = state.fights.map((f) => ({ ...f, film: null }));
  if (state.withAugments && paceOf(state.short).augmentRounds.includes(state.round + 1)) openAugments(state, rng, events);
  else if (state.withCarousel && isCarouselRound(state.round + 1, paceOf(state.short).carouselEvery)) openCarousel(state, rng, events);
  else startRound(state, rng, events);
}

/** Alle wählen gleichzeitig, jeder aus eigenen Angeboten ohne schon Gewähltes. */
function openAugments(state: TafelrundeState, rng: Rng, events: GameEvent[]): void {
  state.phase = 'augment';
  for (const seat of livingSeats(state)) {
    const p = state.players[seat]!;
    p.ready = false;
    p.augmentOffers = rng.shuffle(AUGMENT_IDS.filter((id) => !p.augments.includes(id))).slice(0, AUGMENT_CHOICES);
  }
  events.push({ type: 'augmentStart', round: state.round + 1 });
}

/** Nimmt ein Angebot und löst Sofortwirkungen aus. */
function takeAugment(state: TafelrundeState, seat: SeatId, slot: number, rng: Rng, events: GameEvent[]): void {
  const p = state.players[seat]!;
  const id = p.augmentOffers[slot]!;
  p.augments = [...p.augments, id];
  p.augmentOffers = [];
  p.ready = true;
  if (id === 'windfall') p.gold += AUGMENT_VALUES.windfall;
  if (id === 'heart') p.courage += AUGMENT_VALUES.heartCourage;
  if (id === 'toolbox') p.items = [...p.items, ...Array.from({ length: AUGMENT_VALUES.toolboxItems }, () => rng.pick(ITEM_IDS))];
  events.push({ type: 'augmentPicked', seat });
}

export function currentPlayers(state: TafelrundeState): Actor[] {
  if (state.phase === 'finished') return [];
  if (state.phase === 'carousel') {
    const picker = state.carousel!.order[state.carousel!.turn]!;
    return state.planMs === null ? [picker] : [picker, 'system'];
  }
  const open = livingSeats(state).filter((seat) => !state.players[seat]!.ready);
  if (state.phase === 'fight') return [...open, 'system'];
  return state.planMs === null ? open : [...open, 'system'];
}

/** Dauer des Films samt Pause zum Lesen. */
function filmMs(state: TafelrundeState): number {
  const full = Math.max(0, ...state.fights.map((f) => f.film?.ticks ?? 0)) * (1000 / TICKS_PER_SECOND) + FILM_PAUSE_MS;
  return livingSeats(state).every((seat) => state.players[seat]!.skipFilm) ? Math.min(full, UNWATCHED_FILM_MS) : full;
}
export function systemDelayMs(state: TafelrundeState): number {
  if (state.phase === 'pick') return state.planMs === null ? 0 : PICK_MS;
  if (state.phase === 'augment') return state.planMs === null ? 0 : AUGMENT_MS;
  if (state.phase === 'plan') return state.planMs ?? 0;
  if (state.phase === 'carousel') return state.planMs === null ? 0 : CAROUSEL_MS;
  return state.phase === 'fight' ? filmMs(state) : 0;
}
/** Im Karussell läuft die Uhr je Wahl neu. */
export const systemTimerKey = (state: TafelrundeState): string => `${state.phase}:${state.round}${state.phase === 'carousel' ? `:${state.carousel!.turn}` : ''}`;

// ---------------------------------------------------------------- Züge

/** Nächster sinnvoller freier Platz für eine Figur von der Bank (nur als Beispielzug in `legalMoves`). */
function suggestedCell(units: readonly OwnedUnit[], figure: FigureId): number {
  const role = FIGURES[figure].role;
  const rows = role === 'front' ? [0, 1, 2, 3] : role === 'middle' ? [1, 2, 0, 3] : [3, 2, 1, 0];
  return rows.flatMap((r) => FRONT_FIRST.map((c) => r * FIELD_COLS + c)).find((c) => !unitAt(units, { zone: 'field', index: c }))!;
}

/** Alle Handlungen außer dem freien Umstellen; dafür steht je Figur nur ein Beispiel (alle Felder prüft `isLegal`). */
export function listActions(hand: Hand): PlanAction[] {
  const actions: PlanAction[] = [{ type: 'ready' }, { type: 'reroll' }, { type: 'xp' }, { type: 'freeze' }];
  hand.shop.forEach((_, slot) => actions.push({ type: 'buy', slot }));
  for (const u of hand.units) {
    actions.push({ type: 'sell', at: u.at });
    const free = freeBench(hand.units);
    if (u.at.zone === 'bench') actions.push({ type: 'move', from: u.at, to: { zone: 'field', index: suggestedCell(hand.units, u.figure) } });
    else if (free >= 0) actions.push({ type: 'move', from: u.at, to: { zone: 'bench', index: free } });
  }
  hand.items.forEach((item, i) => {
    // Gleiche Ausrüstung nur einmal anbieten, und nur für Figuren ohne eigene.
    if (hand.items.indexOf(item) === i) for (const u of fieldUnits(hand.units)) if (!u.item) actions.push({ type: 'equip', item: i, at: u.at });
  });
  return actions.filter((a) => actionProblem(hand, a) === null);
}

export function legalMoves(state: TafelrundeState, actor: Actor): TafelrundeMove[] {
  if (!currentPlayers(state).includes(actor)) return [];
  if (actor === 'system') return [{ type: 'close' }];
  if (state.phase === 'pick') return COACH_IDS.map((coach) => ({ type: 'coach', coach }));
  if (state.phase === 'fight') return [{ type: 'next' }];
  if (state.phase === 'augment') return state.players[actor]!.augmentOffers.map((_, slot) => ({ type: 'augment' as const, slot }));
  if (state.phase === 'carousel') return state.carousel!.offers.flatMap((o, slot) => (o.takenBy === null ? [{ type: 'take' as const, slot }] : []));
  const answers = state.players[actor]!.question?.options.map((_, option) => ({ type: 'answer' as const, option })) ?? [];
  return [...listActions(state.players[actor]!), ...answers];
}

/**
 * Prüft auch an der Sicht: Der Browser ruft `isLegal` online vor dem Senden mit der eigenen Sicht auf. Dort steht die
 * Hand unter `own`; alles Übrige, was hier gelesen wird (Phase, Bereitschaft, Platz), heißt wie im Spielstand.
 */
export function isLegal(state: TafelrundeState, actor: Actor, move: TafelrundeMove): boolean {
  const view = 'own' in state ? (state as unknown as { own: (Hand & { augmentOffers: readonly AugmentId[]; question: QuizQuestion | null }) | null }) : null;
  if (!move || typeof move !== 'object') return false;
  if (move.type === 'leave') return actor !== 'system' && state.phase !== 'finished' && state.players[actor]?.place === null;
  if (!currentPlayers(state).includes(actor)) return false;
  if (actor === 'system') return move.type === 'close';
  if (state.phase === 'pick') return move.type === 'coach' && COACH_IDS.includes(move.coach);
  if (state.phase === 'fight') return move.type === 'next';
  if (state.phase === 'augment') {
    const offers = view ? view.own?.augmentOffers : state.players[actor]?.augmentOffers;
    return move.type === 'augment' && Number.isInteger(move.slot) && offers?.[move.slot] !== undefined;
  }
  // Das Karussell steht unter demselben Namen in der Sicht.
  if (state.phase === 'carousel') return move.type === 'take' && Number.isInteger(move.slot) && state.carousel?.offers[move.slot]?.takenBy === null;
  switch (move.type) {
    case 'coach':
    case 'take':
    case 'augment':
    case 'next':
    case 'close':
      return false;
    case 'answer': {
      const question = view ? view.own?.question : state.players[actor]?.question;
      return Number.isInteger(move.option) && move.option >= 0 && move.option < (question?.options.length ?? 0);
    }
    case 'batch': {
      if (!Array.isArray(move.actions) || move.actions.length === 0 || move.actions.length > MAX_ACTIONS + 1) return false;
      // Nach einem Ladenwechsel ist der neue Laden geheim: Er darf nur am Ende stehen, sonst ließe sich hier blind kaufen.
      if (move.actions.some((a, i) => (a?.type === 'reroll' || a?.type === 'ready') && i < move.actions.length - 1)) return false;
      // Aus der Sicht lässt sich die Folge nicht durchspielen; die erste Handlung genügt, der Server prüft alles.
      if (view) return view.own !== null && actionProblem(view.own, move.actions[0]!) === null;
      const copy = draft(state);
      const rng = new Rng(state.rng);
      for (const action of move.actions) {
        if (actionProblem(copy.players[actor]!, action) !== null) return false;
        perform(copy, actor, action, rng, []);
      }
      return true;
    }
    default: {
      const hand = view ? view.own : state.players[actor];
      return !!hand && actionProblem(hand, move) === null;
    }
  }
}

/** Führt eine geprüfte Handlung auf der Arbeitskopie aus. */
function perform(state: TafelrundeState, seat: SeatId, action: PlanAction, rng: Rng, events: GameEvent[]): void {
  const p = state.players[seat]!;
  if (action.type !== 'ready') p.actions++;
  switch (action.type) {
    case 'buy': {
      const figure = p.shop[action.slot]!;
      p.gold -= FIGURES[figure].cost;
      p.shop = p.shop.map((s, i) => (i === action.slot ? null : s));
      const uid = p.nextUid++;
      p.units = [...p.units, { uid, figure, stars: 1, item: null, at: { zone: 'bench', index: freeBench(p.units) } }];
      events.push({ type: 'bought', seat, uid, figure });
      merge(p, seat, events);
      return;
    }
    case 'sell': {
      const unit = unitAt(p.units, action.at)!;
      p.units = p.units.filter((u) => u !== unit);
      p.gold += sellValue(unit.figure, unit.stars);
      if (unit.item) p.items = [...p.items, unit.item];
      putBack(state, unit.figure, copiesOf(unit.stars));
      events.push({ type: 'sold', seat, figure: unit.figure, gold: sellValue(unit.figure, unit.stars) });
      return;
    }
    case 'reroll':
      p.gold -= rerollCost(p);
      p.freeReroll = false;
      p.frozen = false;
      fillShop(state, p, rng, false);
      events.push({ type: 'rerolled', seat });
      return;
    case 'freeze':
      p.frozen = !p.frozen;
      events.push({ type: 'frozen', seat, frozen: p.frozen });
      return;
    case 'xp':
      p.gold -= XP_COST;
      events.push(addXp(p, XP_STEP) ? { type: 'levelUp', seat, level: p.level } : { type: 'learned', seat });
      return;
    case 'move': {
      const { from, to } = action;
      p.units = p.units.map((u) => (sameSpot(u.at, from) ? { ...u, at: { zone: to.zone, index: to.index } } : sameSpot(u.at, to) ? { ...u, at: { zone: from.zone, index: from.index } } : u));
      events.push({ type: 'moved', seat, from, to });
      return;
    }
    case 'equip': {
      const item = p.items[action.item]!;
      const unit = unitAt(p.units, action.at)!;
      p.items = [...p.items.filter((_, i) => i !== action.item), ...(unit.item ? [unit.item] : [])];
      p.units = p.units.map((u) => (u === unit ? { ...u, item } : u));
      events.push({ type: 'equipped', seat, uid: unit.uid, item });
      return;
    }
    case 'ready':
      p.ready = true;
      p.skipFilm = action.skipFilm === true;
      events.push({ type: 'ready', seat });
  }
}

function answer(state: TafelrundeState, seat: SeatId, chosen: number, events: GameEvent[]): void {
  const p = state.players[seat]!;
  const question = p.question!;
  const right = chosen === question.correct;
  p.question = null;
  p.answer = { question, chosen, right };
  if (right) p.gold += LEARN_REWARD;
  const trap = !right && question.traps?.[chosen] && question.traps[chosen] !== '-' ? question.traps[chosen] : undefined;
  state.learn = { ...state.learn!, results: [...state.learn!.results, { row: question.id, seat, right, ...(trap ? { trap } : {}) }] };
  events.push({ type: 'answered', seat, right });
}

export function applyMove(state: TafelrundeState, actor: Actor, move: TafelrundeMove): MoveResult<TafelrundeState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug.');
  const next = draft(state);
  const rng = new Rng(state.rng);
  const events: GameEvent[] = [];
  const allReady = (): boolean => livingSeats(next).every((seat) => next.players[seat]!.ready);
  const advance = (): void => {
    if (next.phase === 'pick' || next.phase === 'augment') startRound(next, rng, events);
    else if (next.phase === 'plan') startFight(next, rng, events);
    else endFight(next, rng, events);
  };
  switch (move.type) {
    case 'close':
      // Wer keinen Spielleiter gewählt hat, bekommt einen zugelost.
      if (next.phase === 'carousel') {
        takeOffer(next, autoSlot(next, next.players[next.carousel!.order[next.carousel!.turn]!]!.units), rng, events);
        break;
      }
      if (next.phase === 'pick') for (const p of next.players) p.coach ??= rng.pick(COACH_IDS);
      // Wer keine Verstärkung gewählt hat, bekommt das erste Angebot.
      if (next.phase === 'augment') for (const seat of livingSeats(next)) if (!next.players[seat]!.ready) takeAugment(next, seat, 0, rng, events);
      advance();
      break;
    case 'take':
      takeOffer(next, move.slot, rng, events);
      break;
    case 'augment':
      takeAugment(next, actor as SeatId, move.slot, rng, events);
      if (allReady()) advance();
      break;
    case 'coach':
      next.players[actor as SeatId]!.coach = move.coach;
      next.players[actor as SeatId]!.ready = true;
      events.push({ type: 'coachPicked', seat: actor });
      if (allReady()) advance();
      break;
    case 'next':
      next.players[actor as SeatId]!.ready = true;
      if (allReady()) advance();
      break;
    case 'leave':
      next.players[actor as SeatId]!.courage = 0;
      // Aufgeben heißt immer: letzter der noch Mitspielenden.
      eliminate(next, [actor as SeatId], rng, events);
      if (next.phase === 'carousel') {
        // Wer geht, fällt aus der Reihenfolge.
        const { order, turn } = next.carousel!;
        const at = order.indexOf(actor as SeatId);
        next.carousel = { ...next.carousel!, order: order.filter((s) => s !== actor), turn: at >= 0 && at < turn ? turn - 1 : turn };
        if (finishIfDecided(next, events)) {
          for (const offer of next.carousel.offers) if (offer.takenBy === null) putBack(next, offer.figure, 1);
          next.carousel = null;
        } else if (next.carousel.turn >= next.carousel.order.length) closeCarousel(next, rng, events);
        break;
      }
      if (!finishIfDecided(next, events) && next.phase !== 'fight' && allReady()) advance();
      break;
    case 'answer':
      answer(next, actor as SeatId, move.option, events);
      break;
    default:
      for (const action of move.type === 'batch' ? move.actions : [move]) perform(next, actor as SeatId, action, rng, events);
      if (allReady()) advance();
  }
  next.rng = rng.state;
  return { state: next, events };
}

export function resignMove(state: TafelrundeState, seat: SeatId): TafelrundeMove | null {
  return isLegal(state, seat, { type: 'leave' }) ? { type: 'leave' } : null;
}

export function timeoutMove(state: TafelrundeState, seat: SeatId): TafelrundeMove {
  if (state.phase === 'carousel') return { type: 'take', slot: autoSlot(state, state.players[seat]!.units) };
  if (state.phase === 'augment') return { type: 'augment', slot: 0 };
  if (state.phase === 'pick') return { type: 'coach', coach: COACH_IDS[seat % COACH_IDS.length]! };
  return state.phase === 'plan' ? { type: 'ready' } : { type: 'next' };
}

export function result(state: TafelrundeState): Result | null {
  if (state.phase !== 'finished') return null;
  return { kind: 'win', winners: state.players.flatMap((p, seat) => (p.place === 1 ? [seat] : [])) };
}

export function rankedPlaces(state: TafelrundeState): (number | null)[] | null {
  // Kurzpartien zählen nicht: halbe Dauer für dieselben Punkte würde die Rangliste verzerren.
  return state.phase === 'finished' && !state.short && state.round >= RANK_MIN_ROUND ? state.players.map((p) => p.place) : null;
}

/** Was jemand kauft und umstellt, geht die anderen nichts an; Ablauf und Ausscheiden sehen alle. */
const PUBLIC_EVENTS = new Set(['planStart', 'fightStart', 'fightEnd', 'eliminated', 'gameOver', 'ready', 'coachPicked', 'levelUp', 'carouselStart', 'taken', 'augmentStart', 'augmentPicked']);
export function eventView(event: GameEvent, seat: SeatId | 'spectator'): GameEvent | null {
  return PUBLIC_EVENTS.has(event.type) || event.seat === seat ? event : null;
}
