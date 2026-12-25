/**
 * Ein Lauf: ein Akt für 1 bis 4 Personen, gemeinsam. Reines JSON mit eigenem Zufallszustand;
 * Begegnungen laufen über den Regelkern aus `encounter.ts`.
 */
import { Rng, type RngState } from '@brett-und-blatt/engine';
import { ACTS, BALANCE, FIGHTS, FIGHTS_ACT2, FIGHTS_ACT3, type FightKind } from './balance';
import { CARDS, cardDef, isUpgraded, UPGRADE_MARK } from './cards';
import { applyMove as applyEncounterMove, createEncounter, legalMoves as encounterMoves } from './encounter';
import { EVENTS, type Boon } from './events';
import { HEROES } from './heroes';
import { keepsakeDef, KEEPSAKES, SNACK_SLOTS, SNACKS } from './items';
import { createMap, type MapNode, type NodeType } from './map';
import { rewardOffer } from './rewards';
import type { EncounterEvent, EncounterState, EncounterView, HeroId, KeepsakeDef, Move } from './types';
import { playerView as encounterView, sampleHidden as sampleEncounter } from './view';

/** Erhöhen, sobald sich Regeln oder Stand so ändern, dass alte Läufe nicht mehr stimmen. */
export const RUN_RULES_VERSION = 2;
/** Stände der Fassung 1 (nur ein Akt) lassen sich unverändert zu Ende spielen. */
const READABLE_VERSIONS = [1, RUN_RULES_VERSION];
export const MAX_PLAYERS = 4;

export interface RunPlayer {
  hero: HeroId;
  courage: number;
  maxCourage: number;
  coins: number;
  /** Kartenkennungen; `+` am Ende heißt verbessert. */
  deck: string[];
  keepsakes: string[];
  snacks: string[];
}

export interface Offer {
  id: string;
  price: number;
  sold: boolean;
}

export interface Shop {
  cards: Offer[];
  keepsake: Offer | null;
  snacks: Offer[];
  removePrice: number;
  removed: boolean;
}

/** In jeder Phase außer der Begegnung wählt jede Person für sich; `done` bzw. `votes` hält das fest. */
export type RunPhase =
  /** Vor dem ersten Schritt sucht sich jede Person ihren Helden aus. */
  | { kind: 'heroes'; done: boolean[] }
  | { kind: 'map'; votes: (string | null)[] }
  | { kind: 'encounter'; fight: FightKind; encounter: EncounterState }
  | { kind: 'reward'; cards: string[][]; done: boolean[] }
  | { kind: 'treasure'; keepsakes: string[][]; done: boolean[] }
  | { kind: 'campfire'; done: boolean[] }
  | { kind: 'merchant'; shops: Shop[]; done: boolean[] }
  | { kind: 'event'; event: string; done: boolean[] }
  | { kind: 'over' };

export interface RunState {
  version: number;
  rng: RngState;
  /** Aktueller Akt und Länge des Laufs; fehlen beide, ist es ein Lauf mit einem Akt. */
  act?: number;
  acts?: number;
  /** Wochenweg: Kalenderwoche (`2026-w52`), aus der die Wegkarten aller Akte stammen. */
  week?: string;
  /** Reihen der Wegkarte. */
  map: MapNode[][];
  /** Feld, auf dem die Gruppe steht; `null` vor der ersten Wahl. */
  position: string | null;
  players: RunPlayer[];
  /** Schon erlebte Märchen, damit sich keines zu früh wiederholt. */
  seenEvents: string[];
  phase: RunPhase;
  outcome: 'won' | 'lost' | null;
  /** Aufladen durch Aufgaben (seit dem Start des Laufs); `false`: ruht, weil kein Stoff gewählt wurde. */
  recharge?: boolean;
}

export type RunMove =
  | Move
  | { type: 'hero'; hero: HeroId }
  | { type: 'vote'; node: string }
  | { type: 'take-card'; index: number }
  | { type: 'take-keepsake'; index: number }
  | { type: 'skip' }
  | { type: 'rest' }
  /** `index` ist der Platz der Karte im Deck. */
  | { type: 'upgrade'; index: number }
  | { type: 'buy-card'; index: number }
  | { type: 'buy-keepsake' }
  | { type: 'buy-snack'; index: number }
  | { type: 'remove-card'; index: number }
  | { type: 'leave' }
  | { type: 'choose'; option: string };

export type RunEvent =
  | EncounterEvent
  | { type: 'picked'; seat: number; hero: HeroId }
  | { type: 'voted'; seat: number; node: string }
  | { type: 'moved'; node: string; nodeType: NodeType }
  | { type: 'coins'; seat: number; amount: number }
  | { type: 'gained'; seat: number; what: 'card' | 'keepsake' | 'snack'; id: string }
  | { type: 'removed'; seat: number; card: string }
  | { type: 'upgraded'; seat: number; card: string }
  | { type: 'healed'; seat: number; amount: number }
  | { type: 'chose'; seat: number; event: string; option: string }
  | { type: 'act'; act: number }
  | { type: 'run-end'; outcome: 'won' | 'lost' };

export interface RunConfig {
  /** Fehlt ein Held, beginnt der Lauf mit der Heldenwahl. */
  players: { hero?: HeroId }[];
  /** Wochenweg: Alle mit derselben Woche bekommen dieselben Wegkarten und denselben Zufall. */
  week?: string;
}

/** Die Wegkarte eines Akts; im Wochenweg hängt sie nur an Woche und Akt, nicht am Spielverlauf. */
const mapFor = (week: string | undefined, act: number, rng: Rng): MapNode[][] => createMap(week ? Rng.fromSeed(`week:${week}`, `map-${act}`) : rng);

function newPlayer(hero: HeroId): RunPlayer {
  const { courage, starterDeck } = HEROES[hero];
  return { hero, courage, maxCourage: courage, coins: BALANCE.startCoins, deck: [...starterDeck], keepsakes: [], snacks: [] };
}

interface Ctx {
  state: RunState;
  rng: Rng;
  events: RunEvent[];
}

export interface RunStep {
  state: RunState;
  events: RunEvent[];
}

const waiting = (count: number): boolean[] => Array.from({ length: count }, () => false);

export function createRun(config: RunConfig, seed: string): RunState {
  const count = config.players.length;
  if (count < 1 || count > MAX_PLAYERS) throw new Error(`Spielerzahl muss 1 bis ${MAX_PLAYERS} sein: ${count}`);
  const rng = Rng.fromSeed(config.week ? `week:${config.week}` : seed, 'run');
  // Bis zur Wahl steht der Bär als Platzhalter da.
  const players = config.players.map(({ hero }) => newPlayer(hero ?? 'bear'));
  const choosing = config.players.some((p) => p.hero === undefined);
  const map = mapFor(config.week, 1, rng);
  return {
    version: RUN_RULES_VERSION, rng: rng.state, act: 1, acts: ACTS, map, position: null, players, seenEvents: [], ...(config.week && { week: config.week }),
    phase: choosing ? { kind: 'heroes', done: config.players.map((p) => p.hero !== undefined) } : { kind: 'map', votes: players.map(() => null) },
    outcome: null,
  };
}

/** Liest einen gespeicherten Lauf; fremde Regelstände und Unbrauchbares werden abgelehnt. */
export function loadRun(data: string | unknown): { ok: true; state: RunState } | { ok: false; reason: 'broken' | 'version' } {
  try {
    const state = (typeof data === 'string' ? JSON.parse(data) : structuredClone(data)) as RunState;
    if (typeof state !== 'object' || state === null || typeof state.version !== 'number') return { ok: false, reason: 'broken' };
    if (!READABLE_VERSIONS.includes(state.version)) return { ok: false, reason: 'version' };
    const sound =
      Array.isArray(state.rng) && state.rng.length === 4 && Array.isArray(state.map) && typeof state.phase?.kind === 'string' &&
      Array.isArray(state.players) && state.players.length >= 1 && state.players.length <= MAX_PLAYERS &&
      state.players.every((p) => {
        p.deck.forEach(cardDef);
        p.keepsakes.forEach(keepsakeDef);
        return p.hero in HEROES && p.snacks.every((id) => id in SNACKS);
      });
    return sound && playable(state) ? { ok: true, state } : { ok: false, reason: 'broken' };
  } catch {
    return { ok: false, reason: 'broken' };
  }
}

/** Obergrenzen weit über allem, was ein Lauf erreicht; sie fangen nur Unsinn ab. */
const MAX_SAVED_COURAGE = 1_000;
const MAX_SAVED_COINS = 100_000;

const within = (value: unknown, min: number, max: number): boolean => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** Lässt sich der Lauf weiterspielen? Zahlen im Rahmen, Standort auf der Karte, und solange er läuft, kann jemand ziehen. */
function playable(state: RunState): boolean {
  const running = !state.outcome;
  if (!state.players.every((p) => within(p.maxCourage, 1, MAX_SAVED_COURAGE) && within(p.courage, 0, p.maxCourage) && within(p.coins, 0, MAX_SAVED_COINS))) return false;
  // Einzelne dürfen ausgeschieden sein; läuft der Lauf noch, muss aber jemand Mut haben.
  if (running && !state.players.some((p) => p.courage > 0)) return false;
  openNodes(state); // wirft bei einem Standort außerhalb der Karte
  // Sicht und Zugliste werfen bei unbrauchbaren Ständen (der Aufrufer fängt das ab).
  playerView(state, 0);
  return !running || currentSeats(state).length > 0;
}

export function nodeById(map: readonly MapNode[][], id: string): MapNode {
  const node = map.flat().find((n) => n.id === id);
  if (!node) throw new Error(`Unbekanntes Feld: ${id}`);
  return node;
}

/** Die Felder, die als Nächstes gewählt werden können. */
export function openNodes(state: Pick<RunState, 'map' | 'position'>): MapNode[] {
  if (state.position === null) return state.map[0]!;
  return nodeById(state.map, state.position).next.map((id) => nodeById(state.map, id));
}

/** Was die Zugliste braucht; so passen Stand und Sicht. */
export type RunSource = Pick<RunState, 'map' | 'position' | 'players' | 'outcome'> & {
  phase: Exclude<RunPhase, { kind: 'encounter' }> | { kind: 'encounter'; fight: FightKind; encounter: Parameters<typeof encounterMoves>[0] };
};

/** Deckplätze, gleiche Karten nur einmal. */
function deckChoices(deck: readonly string[], allowed: (id: string) => boolean): number[] {
  return deck.flatMap((id, i) => (deck.indexOf(id) === i && allowed(id) ? [i] : []));
}

export function legalMoves(source: RunSource, seat: number): RunMove[] {
  const player = source.players[seat];
  const { phase } = source;
  if (!player || source.outcome) return [];
  if (phase.kind === 'encounter') return encounterMoves(phase.encounter, seat);
  if (phase.kind === 'over') return [];
  if (phase.kind === 'map') return phase.votes[seat] === null ? openNodes(source).map((n) => ({ type: 'vote', node: n.id })) : [];
  if (phase.done[seat]) return [];
  switch (phase.kind) {
    case 'heroes':
      return (Object.keys(HEROES) as HeroId[]).map((hero) => ({ type: 'hero', hero }));
    case 'reward':
      return [...phase.cards[seat]!.map((_, index): RunMove => ({ type: 'take-card', index })), { type: 'skip' }];
    case 'treasure':
      return [...phase.keepsakes[seat]!.map((_, index): RunMove => ({ type: 'take-keepsake', index })), { type: 'skip' }];
    case 'campfire':
      return [{ type: 'rest' }, ...deckChoices(player.deck, (id) => !isUpgraded(id)).map((index): RunMove => ({ type: 'upgrade', index }))];
    case 'merchant': {
      const shop = phase.shops[seat]!;
      const can = (offer: Offer) => !offer.sold && offer.price <= player.coins;
      return [
        ...shop.cards.flatMap((o, index): RunMove[] => (can(o) ? [{ type: 'buy-card', index }] : [])),
        ...(shop.keepsake && can(shop.keepsake) ? [{ type: 'buy-keepsake' } as const] : []),
        ...shop.snacks.flatMap((o, index): RunMove[] => (can(o) && player.snacks.length < SNACK_SLOTS ? [{ type: 'buy-snack', index }] : [])),
        ...(!shop.removed && shop.removePrice <= player.coins && player.deck.length > 5
          ? deckChoices(player.deck, () => true).map((index): RunMove => ({ type: 'remove-card', index }))
          : []),
        { type: 'leave' },
      ];
    }
    case 'event':
      return EVENTS[phase.event]!.options.filter((o) => o.boons.every((b) => b.kind !== 'coins' || player.coins + b.amount >= 0)).map((o) => ({ type: 'choose', option: o.id }));
  }
}

export function result(state: Pick<RunState, 'outcome' | 'position' | 'map'>): { outcome: 'won' | 'lost'; row: number } | null {
  if (!state.outcome) return null;
  return { outcome: state.outcome, row: state.position === null ? 0 : nodeById(state.map, state.position).row };
}

/** Plätze, die noch etwas tun können. */
export function currentSeats(state: RunSource): number[] {
  return state.players.map((_, seat) => seat).filter((seat) => legalMoves(state, seat).length > 0);
}

function keepsakeSum(player: RunPlayer, key: 'healAfterWin' | 'coinsAfterWin' | 'restBonus' | 'discount'): number {
  return player.keepsakes.reduce((sum, id) => sum + ((keepsakeDef(id) as KeepsakeDef)[key] ?? 0), 0);
}

function heal(ctx: Ctx, seat: number, amount: number): void {
  const player = ctx.state.players[seat]!;
  const next = Math.max(1, Math.min(player.maxCourage, player.courage + amount));
  if (next === player.courage) return;
  ctx.events.push({ type: 'healed', seat, amount: next - player.courage });
  player.courage = next;
}

function coins(ctx: Ctx, seat: number, amount: number): void {
  const player = ctx.state.players[seat]!;
  player.coins = Math.max(0, player.coins + amount);
  ctx.events.push({ type: 'coins', seat, amount });
}

function freeKeepsakes(ctx: Ctx, seat: number): string[] {
  const { keepsakes, hero } = ctx.state.players[seat]!;
  const owned = new Set(keepsakes);
  return ctx.rng.shuffle(Object.keys(KEEPSAKES).filter((id) => !owned.has(id) && (KEEPSAKES[id]!.hero ?? hero) === hero));
}

function gain(ctx: Ctx, seat: number, what: 'card' | 'keepsake' | 'snack', id: string): void {
  const player = ctx.state.players[seat]!;
  (what === 'card' ? player.deck : what === 'keepsake' ? player.keepsakes : player.snacks).push(id);
  ctx.events.push({ type: 'gained', seat, what, id });
}

function randomSnack(ctx: Ctx, seat: number): void {
  if (ctx.state.players[seat]!.snacks.length < SNACK_SLOTS) gain(ctx, seat, 'snack', ctx.rng.pick(Object.keys(SNACKS)));
}

function upgrade(ctx: Ctx, seat: number, index: number): void {
  const player = ctx.state.players[seat]!;
  const card = player.deck[index]!;
  player.deck[index] = `${card}${UPGRADE_MARK}`;
  ctx.events.push({ type: 'upgraded', seat, card });
}

function remove(ctx: Ctx, seat: number, index: number): void {
  const [card] = ctx.state.players[seat]!.deck.splice(index, 1);
  ctx.events.push({ type: 'removed', seat, card: card! });
}

function toMap(ctx: Ctx): void {
  ctx.state.phase = { kind: 'map', votes: ctx.state.players.map(() => null) };
}

function end(ctx: Ctx, outcome: 'won' | 'lost'): void {
  ctx.state.outcome = outcome;
  ctx.state.phase = { kind: 'over' };
  ctx.events.push({ type: 'run-end', outcome });
}

export function fightKind(node: Pick<MapNode, 'row' | 'type'>): FightKind {
  if (node.type === 'trial') return 'trial';
  if (node.type === 'guardian') return 'guardian';
  return node.row < 3 ? 'early' : node.row < 7 ? 'middle' : 'late';
}

function startFight(ctx: Ctx, kind: FightKind): void {
  const { players } = ctx.state;
  const count = players.length;
  const act = ctx.state.act ?? 1;
  const extra = act === 3 ? BALANCE.act3 : act === 2 ? BALANCE.act2 : undefined;
  const base = ctx.rng.pick([FIGHTS, FIGHTS_ACT2, FIGHTS_ACT3][act - 1]![kind]);
  const solo = kind === 'trial' || kind === 'guardian';
  const size = solo ? base.length : Math.min(5, base.length + count - 1);
  const opponents = Array.from({ length: size }, (_, i) => base[i % base.length]!);
  const scale = BALANCE.fights[kind];
  const { state: encounter, events } = createEncounter(
    {
      players: players.map((p) => ({ hero: p.hero, courage: p.courage, maxCourage: p.maxCourage, deck: p.deck, keepsakes: p.keepsakes, snacks: p.snacks })),
      opponents,
      recharge: ctx.state.recharge,
      grummelPercent: Math.round((scale.grummel[count - 1]! * (extra?.grummel[count - 1] ?? 100) * (ctx.state.recharge ? BALANCE.recharge.grummel : 100)) / 10_000),
      loudnessPercent: Math.round((scale.loudness[count - 1]! * (extra?.loudness[count - 1] ?? 100) * (ctx.state.recharge ? BALANCE.recharge.loudness : 100)) / 10_000),
    },
    String(ctx.rng.next()),
  );
  ctx.state.phase = { kind: 'encounter', fight: kind, encounter };
  ctx.events.push(...events);
}

function afterFight(ctx: Ctx, kind: FightKind, encounter: EncounterState): void {
  const { state } = ctx;
  if (encounter.outcome === 'lost') {
    state.players.forEach((p, i) => (p.courage = encounter.players[i]!.courage));
    return end(ctx, 'lost');
  }
  state.players.forEach((player, seat) => {
    player.courage = encounter.players[seat]!.courage;
    player.snacks = [...encounter.players[seat]!.snacks];
  });
  if (kind === 'guardian') return (state.act ?? 1) < (state.acts ?? 1) ? nextAct(ctx) : end(ctx, 'won');
  const cards = state.players.map((player, seat) => {
    heal(ctx, seat, BALANCE.breather + keepsakeSum(player, 'healAfterWin'));
    coins(ctx, seat, BALANCE.coins[kind] + keepsakeSum(player, 'coinsAfterWin'));
    if (kind === 'trial') {
      const keepsake = freeKeepsakes(ctx, seat)[0];
      if (keepsake) gain(ctx, seat, 'keepsake', keepsake);
    }
    if (ctx.rng.chance(BALANCE.snackPercent / 100)) randomSnack(ctx, seat);
    return rewardOffer(player.hero, ctx.rng, kind === 'trial' ? 50 : 15);
  });
  state.phase = { kind: 'reward', cards, done: waiting(state.players.length) };
}

/** Zwischen den Akten: voller Mut, ein Andenken, eine seltene Karte zur Wahl und eine neue Wegkarte. */
function nextAct(ctx: Ctx): void {
  const { state } = ctx;
  state.act = (state.act ?? 1) + 1;
  state.map = mapFor(state.week, state.act, ctx.rng);
  state.position = null;
  ctx.events.push({ type: 'act', act: state.act });
  const cards = state.players.map((player, seat) => {
    heal(ctx, seat, player.maxCourage);
    const keepsake = freeKeepsakes(ctx, seat)[0];
    if (keepsake) gain(ctx, seat, 'keepsake', keepsake);
    return rewardOffer(player.hero, ctx.rng, 100);
  });
  state.phase = { kind: 'reward', cards, done: waiting(state.players.length) };
}

function shopFor(ctx: Ctx, seat: number): Shop {
  const player = ctx.state.players[seat]!;
  const price = (base: number) => Math.round((base * (100 - keepsakeSum(player, 'discount'))) / 100);
  const offer = (id: string, base: number): Offer => ({ id, price: price(base), sold: false });
  const keepsake = freeKeepsakes(ctx, seat)[0];
  return {
    cards: rewardOffer(player.hero, ctx.rng, 25).map((id) => offer(id, CARDS[id]!.rarity ? BALANCE.prices.rareCard : BALANCE.prices.card)),
    keepsake: keepsake ? offer(keepsake, BALANCE.prices.keepsake) : null,
    snacks: ctx.rng.shuffle(Object.keys(SNACKS)).slice(0, 2).map((id) => offer(id, BALANCE.prices.snack)),
    removePrice: price(BALANCE.prices.remove),
    removed: false,
  };
}

function enter(ctx: Ctx, node: MapNode): void {
  const { state, rng } = ctx;
  state.position = node.id;
  ctx.events.push({ type: 'moved', node: node.id, nodeType: node.type });
  const done = waiting(state.players.length);
  switch (node.type) {
    case 'encounter':
    case 'trial':
    case 'guardian':
      return startFight(ctx, fightKind(node));
    case 'campfire':
      state.phase = { kind: 'campfire', done };
      return;
    case 'merchant':
      state.phase = { kind: 'merchant', shops: state.players.map((_, seat) => shopFor(ctx, seat)), done };
      return;
    case 'treasure':
      state.players.forEach((_, seat) => coins(ctx, seat, BALANCE.treasureCoins));
      state.phase = { kind: 'treasure', keepsakes: state.players.map((_, seat) => freeKeepsakes(ctx, seat).slice(0, 2)), done };
      return;
    case 'event': {
      let open = Object.keys(EVENTS).filter((id) => !state.seenEvents.includes(id));
      if (open.length === 0) {
        state.seenEvents = [];
        open = Object.keys(EVENTS);
      }
      const event = rng.pick(open);
      state.seenEvents.push(event);
      state.phase = { kind: 'event', event, done };
    }
  }
}

function boon(ctx: Ctx, seat: number, gift: Boon): void {
  const player = ctx.state.players[seat]!;
  switch (gift.kind) {
    case 'coins':
      return coins(ctx, seat, gift.amount);
    case 'courage':
      return heal(ctx, seat, gift.amount);
    case 'maxCourage':
      player.maxCourage += gift.amount;
      return heal(ctx, seat, gift.amount);
    case 'snack':
      return randomSnack(ctx, seat);
    case 'keepsake': {
      const id = freeKeepsakes(ctx, seat)[0];
      return id ? gain(ctx, seat, 'keepsake', id) : coins(ctx, seat, BALANCE.treasureCoins);
    }
    case 'card':
      return gain(ctx, seat, 'card', rewardOffer(player.hero, ctx.rng)[0]!);
    case 'upgrade': {
      const open = player.deck.flatMap((id, i) => (isUpgraded(id) ? [] : [i]));
      if (open.length > 0) upgrade(ctx, seat, ctx.rng.pick(open));
      return;
    }
    case 'remove': {
      const starter = new Set(HEROES[player.hero].starterDeck);
      const open = player.deck.flatMap((id, i) => (starter.has(id) ? [i] : []));
      if (open.length > 0) remove(ctx, seat, ctx.rng.pick(open));
    }
  }
}

function vote(ctx: Ctx, seat: number, node: string): void {
  const { state } = ctx;
  if (state.phase.kind !== 'map') return;
  const { votes } = state.phase;
  votes[seat] = node;
  ctx.events.push({ type: 'voted', seat, node });
  if (votes.some((v) => v === null)) return;
  const count = (id: string) => votes.filter((v) => v === id).length;
  const open = openNodes(state);
  const best = Math.max(...open.map((n) => count(n.id)));
  const leading = open.filter((n) => count(n.id) === best);
  enter(ctx, leading.length === 1 ? leading[0]! : ctx.rng.pick(leading));
}

/** Führt einen Zug auf einer Kopie aus; unerlaubte Züge werfen. */
export function applyMove(previous: RunState, seat: number, move: RunMove): RunStep {
  const allowed = legalMoves(previous, seat);
  const wanted = JSON.stringify(move, Object.keys(move).sort());
  // In der Begegnung prüft deren Regelkern selbst: Auch eine zweite gleiche Karte ist erlaubt.
  if (previous.phase.kind !== 'encounter' && !allowed.some((m) => JSON.stringify(m, Object.keys(m).sort()) === wanted)) {
    throw new Error(`Platz ${seat}: unerlaubter Zug ${JSON.stringify(move)}.`);
  }
  const state = structuredClone(previous);
  const ctx: Ctx = { state, rng: new Rng(state.rng), events: [] };
  const { phase } = state;
  if (phase.kind === 'encounter') {
    const step = applyEncounterMove(phase.encounter, seat, move as Move);
    phase.encounter = step.state;
    ctx.events.push(...step.events);
    if (step.state.outcome) afterFight(ctx, phase.fight, step.state);
  } else if (move.type === 'vote') {
    vote(ctx, seat, move.node);
  } else if (move.type === 'hero' && phase.kind === 'heroes') {
    state.players[seat] = newPlayer(move.hero);
    phase.done[seat] = true;
    ctx.events.push({ type: 'picked', seat, hero: move.hero });
    if (phase.done.every(Boolean)) toMap(ctx);
  } else if (phase.kind === 'reward' || phase.kind === 'treasure' || phase.kind === 'campfire' || phase.kind === 'merchant' || phase.kind === 'event') {
    const player = state.players[seat]!;
    let finished = true;
    switch (move.type) {
      case 'take-card':
        if (phase.kind === 'reward') gain(ctx, seat, 'card', phase.cards[seat]![move.index]!);
        break;
      case 'take-keepsake':
        if (phase.kind === 'treasure') gain(ctx, seat, 'keepsake', phase.keepsakes[seat]![move.index]!);
        break;
      case 'rest':
        heal(ctx, seat, Math.round((player.maxCourage * BALANCE.restPercent) / 100) + keepsakeSum(player, 'restBonus'));
        break;
      case 'upgrade':
        upgrade(ctx, seat, move.index);
        break;
      case 'buy-card':
      case 'buy-keepsake':
      case 'buy-snack': {
        if (phase.kind !== 'merchant') break;
        const shop = phase.shops[seat]!;
        const offer = move.type === 'buy-card' ? shop.cards[move.index]! : move.type === 'buy-snack' ? shop.snacks[move.index]! : shop.keepsake!;
        offer.sold = true;
        coins(ctx, seat, -offer.price);
        gain(ctx, seat, move.type === 'buy-card' ? 'card' : move.type === 'buy-snack' ? 'snack' : 'keepsake', offer.id);
        finished = false;
        break;
      }
      case 'remove-card':
        if (phase.kind !== 'merchant') break;
        coins(ctx, seat, -phase.shops[seat]!.removePrice);
        phase.shops[seat]!.removed = true;
        remove(ctx, seat, move.index);
        finished = false;
        break;
      case 'choose':
        if (phase.kind === 'event') {
          ctx.events.push({ type: 'chose', seat, event: phase.event, option: move.option });
          for (const gift of EVENTS[phase.event]!.options.find((o) => o.id === move.option)!.boons) boon(ctx, seat, gift);
        }
        break;
      default:
        break;
    }
    if (finished) {
      phase.done[seat] = true;
      if (phase.done.every(Boolean)) toMap(ctx);
    }
  }
  state.rng = ctx.rng.state;
  return { state, events: ctx.events };
}

export type RunPhaseView = Exclude<RunPhase, { kind: 'encounter' }> | { kind: 'encounter'; fight: FightKind; encounter: EncounterView };

export interface RunView extends Omit<RunState, 'rng' | 'phase'> {
  seat: number;
  phase: RunPhaseView;
}

/**
 * Sicht eines Platzes. Im Koop ist alles offen (Wege, Decks, Angebote); verborgen bleiben nur
 * der Zufallszustand und die Ziehfolge in der Begegnung.
 */
export function playerView(state: RunState, seat: number): RunView {
  const { rng: _rng, phase, ...rest } = state;
  return structuredClone({
    ...rest,
    seat,
    phase: phase.kind === 'encounter' ? { kind: 'encounter', fight: phase.fight, encounter: encounterView(phase.encounter, seat) } : phase,
  });
}

/** Ein möglicher Stand zu einer Sicht (für Bots, die vorausplanen). */
export function sampleRunHidden(view: RunView, rng: Rng): RunState {
  const { seat: _seat, phase, ...rest } = view;
  const next: RunPhase = phase.kind === 'encounter' ? { kind: 'encounter', fight: phase.fight, encounter: sampleEncounter(phase.encounter, rng) } : phase;
  return structuredClone({ ...rest, phase: next, rng: Rng.fromSeed(String(rng.next()), 'sample').state });
}
