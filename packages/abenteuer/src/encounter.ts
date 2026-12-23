/** Die Regeln einer Begegnung: aufstellen, Züge, Ergebnis. */
import { Rng } from '@brett-und-blatt/engine';
import { cardDef } from './cards';
import { keepsakeDef, snackDef } from './items';
import { HEROES } from './heroes';
import { GROUPS, OPPONENTS } from './opponents';
import type {
  Actor, CardDef, CardInstance, Effect, EncounterConfig, EncounterEvent, EncounterState, FoeMove, FoeState, Move, PlayerState, StatusId, Statuses,
} from './types';

export const HAND_SIZE = 5;
export const HAND_LIMIT = 10;
/** Mut, mit dem Ausgeschiedene nach gewonnener Begegnung zurückkommen. */
export const RETURN_COURAGE = 8;
/** Danach gilt die Begegnung als verloren, damit nichts endlos läuft. */
export const MAX_ROUNDS = 40;

interface Ctx {
  state: EncounterState;
  rng: Rng;
  events: EncounterEvent[];
}

export function createEncounter(config: EncounterConfig, seed: string): { state: EncounterState; events: EncounterEvent[] } {
  const count = config.players.length;
  const group = GROUPS[count - 1];
  if (!group) throw new Error(`Spielerzahl muss 1 bis ${GROUPS.length} sein: ${count}`);
  const rng = Rng.fromSeed(seed, 'encounter');
  let uid = 1;
  const players: PlayerState[] = config.players.map((entry) => {
    const hero = HEROES[entry.hero];
    const deck = (entry.deck ?? hero.starterDeck).map((card) => ({ uid: uid++, card: cardDef(card).id }));
    const maxCourage = entry.maxCourage ?? hero.courage;
    const courage = Math.max(0, Math.min(maxCourage, entry.courage ?? maxCourage));
    return {
      hero: hero.id, courage, maxCourage, calm: 0, energy: hero.energy, honey: 0, statuses: {},
      draw: rng.shuffle(deck), hand: [], discard: [], exhausted: [], habits: [],
      keepsakes: (entry.keepsakes ?? []).map((id) => keepsakeDef(id).id), snacks: (entry.snacks ?? []).map((id) => snackDef(id).id),
      ready: false, out: courage === 0,
    };
  });
  if (players.every((p) => p.out)) throw new Error('Niemand hat noch Mut.');
  const foes: FoeState[] = (config.opponents ?? group.opponents).map((id) => {
    const grummel = Math.round((OPPONENTS[id].grummel * (config.grummelPercent ?? group.grummelPercent)) / 100);
    const loudness = config.loudnessPercent ?? group.loudnessPercent;
    return { id, grummel, maxGrummel: grummel, calm: 0, statuses: {}, loudness, intent: { move: '', target: null }, history: [] };
  });
  const ctx: Ctx = { state: { round: 0, players, foes, outcome: null, rng: rng.state, ...(config.recharge ? { recharge: true } : {}) }, rng, events: [] };
  startRound(ctx);
  ctx.state.players.forEach((player, seat) => {
    if (player.out) return;
    for (const id of player.keepsakes) for (const effect of keepsakeDef(id).start ?? []) apply(ctx, effect, seat, undefined, 0);
  });
  ctx.state.rng = rng.state;
  return { state: ctx.state, events: ctx.events };
}

/** Was `legalMoves` braucht; so passt auch die Sicht eines Platzes. */
export interface MoveSource {
  outcome: EncounterState['outcome'];
  players: readonly Pick<PlayerState, 'hand' | 'snacks' | 'energy' | 'honey' | 'ready' | 'out'>[];
  foes: readonly Pick<FoeState, 'grummel'>[];
}

/** Mögliche Ziele einer Karte; `[undefined]` heißt: ohne Wahl. */
function targetsOf(source: MoveSource, card: Pick<CardDef, 'target' | 'effects'>): (number | undefined)[] {
  if (card.target === 'none') return [undefined];
  if (card.target === 'opponent') return source.foes.flatMap((foe, i) => (foe.grummel > 0 ? [i] : []));
  // Wer schon fertig ist, hat von Karten und Tatendrang nichts mehr.
  const needsTurn = card.effects.some((e) => (e.kind === 'draw' || e.kind === 'energy') && e.to === 'target');
  return source.players.flatMap((p, i) => (p.out || (needsTurn && p.ready) ? [] : [i]));
}

export function canPay(player: Pick<PlayerState, 'energy' | 'honey'>, card: CardDef): boolean {
  const honey = card.honey === 'all' ? 1 : (card.honey ?? 0);
  return player.energy >= card.cost && player.honey >= honey;
}

/** Je Kartenart bzw. Vorrat und Ziel ein Zug (Gleiches zählt einmal), dazu „fertig“. */
export function legalMoves(source: MoveSource, seat: number): Move[] {
  const player = source.players[seat];
  if (!player || source.outcome || player.out || player.ready) return [];
  const moves: Move[] = [];
  const seen = new Set<string>();
  for (const { uid, card } of player.hand) {
    if (seen.has(card)) continue;
    seen.add(card);
    const def = cardDef(card);
    if (!canPay(player, def)) continue;
    for (const target of targetsOf(source, def)) moves.push(target === undefined ? { type: 'play', uid } : { type: 'play', uid, target });
  }
  player.snacks.forEach((id, slot) => {
    if (player.snacks.indexOf(id) !== slot) return;
    for (const target of targetsOf(source, snackDef(id))) moves.push(target === undefined ? { type: 'snack', slot } : { type: 'snack', slot, target });
  });
  moves.push({ type: 'ready' });
  return moves;
}

export function result(state: Pick<EncounterState, 'outcome' | 'round'>): { outcome: 'won' | 'lost'; rounds: number } | null {
  return state.outcome ? { outcome: state.outcome, rounds: state.round } : null;
}

/** Führt einen Zug auf einer Kopie aus; unerlaubte Züge werfen. */
export function applyMove(previous: EncounterState, seat: number, move: Move): { state: EncounterState; events: EncounterEvent[] } {
  const state = structuredClone(previous);
  const player = state.players[seat];
  if (!player || state.outcome || player.out || player.ready) throw new Error(`Platz ${seat} ist nicht am Zug.`);
  const ctx: Ctx = { state, rng: new Rng(state.rng), events: [] };
  if (move.type === 'ready') {
    player.ready = true;
    ctx.events.push({ type: 'ready', seat });
    if (state.players.every((p) => p.out || p.ready)) endRound(ctx);
  } else if (move.type === 'snack') {
    snack(ctx, seat, move.slot, move.target);
  } else {
    play(ctx, seat, move.uid, move.target);
  }
  state.rng = ctx.rng.state;
  return { state, events: ctx.events };
}

function play(ctx: Ctx, seat: number, uid: number, target: number | undefined): void {
  const player = ctx.state.players[seat]!;
  const index = player.hand.findIndex((c) => c.uid === uid);
  const instance = player.hand[index];
  if (!instance) throw new Error(`Karte ${uid} ist nicht auf der Hand.`);
  const card = cardDef(instance.card);
  if (!canPay(player, card)) throw new Error(`${card.name} ist nicht bezahlbar.`);
  if (!targetsOf(ctx.state, card).includes(target)) throw new Error(`${card.name}: unerlaubtes Ziel ${String(target)}.`);
  player.hand.splice(index, 1);
  player.energy -= card.cost;
  const honey = card.honey === 'all' ? player.honey : (card.honey ?? 0);
  player.honey -= honey;
  ctx.events.push(target === undefined ? { type: 'card', seat, card: card.id } : { type: 'card', seat, card: card.id, target });
  const fills = (c: CardDef) => {
    const rule = HEROES[player.hero].reserve.gain;
    if (rule === 'stance') return c.type === 'stance';
    if (rule === 'status') return c.effects.some((e) => e.kind === 'status' && e.status !== 'momentum' && (e.to === 'foes' || e.to === 'target'));
    return rule === 'card';
  };
  // Erst nach der Wirkung ablegen, damit sich eine Karte nicht selbst nachzieht.
  for (const effect of card.effects) apply(ctx, effect, seat, target, honey);
  if (card.honey === undefined && fills(card)) player.honey = Math.min(reserveCap(player), player.honey + 1);
  if (card.type === 'habit') player.habits.push(instance);
  else if (card.exhaust) player.exhausted.push(instance);
  else player.discard.push(instance);
  checkWon(ctx);
}

function snack(ctx: Ctx, seat: number, slot: number, target: number | undefined): void {
  const player = ctx.state.players[seat]!;
  const id = player.snacks[slot];
  if (id === undefined) throw new Error(`Vorratsplatz ${slot} ist leer.`);
  const def = snackDef(id);
  if (!targetsOf(ctx.state, def).includes(target)) throw new Error(`${def.name}: unerlaubtes Ziel ${String(target)}.`);
  player.snacks.splice(slot, 1);
  ctx.events.push(target === undefined ? { type: 'snack', seat, snack: id } : { type: 'snack', seat, snack: id, target });
  for (const effect of def.effects) apply(ctx, effect, seat, target, 0);
  checkWon(ctx);
}

/** Größe des Vorrats, mit Andenken. */
export function reserveCap(player: Pick<PlayerState, 'hero' | 'keepsakes'>): number {
  return player.keepsakes.reduce((sum, id) => sum + (keepsakeDef(id).reserveBonus ?? 0), HEROES[player.hero].reserve.cap);
}

/** Wert nach Schwung, Ablenkung des Handelnden und Rührung des Ziels. */
export function modified(amount: number, from: Statuses, to: Statuses): number {
  let value = amount + (from.momentum ?? 0);
  if (from.distracted) value *= 0.75;
  if (to.touched) value *= 1.5;
  return Math.floor(value);
}

function addStatus(ctx: Ctx, who: Actor, statuses: Statuses, status: StatusId, amount: number): void {
  statuses[status] = (statuses[status] ?? 0) + amount;
  ctx.events.push({ type: 'status', who, status, amount });
}

function tick(statuses: Statuses, status: StatusId): void {
  const value = statuses[status];
  if (value === undefined) return;
  if (value <= 1) delete statuses[status];
  else statuses[status] = value - 1;
}

function sootheFoe(ctx: Ctx, index: number, amount: number): void {
  const foe = ctx.state.foes[index]!;
  if (foe.grummel <= 0) return;
  const blocked = Math.min(foe.calm, amount);
  foe.calm -= blocked;
  const lost = Math.min(foe.grummel, amount - blocked);
  foe.grummel -= lost;
  ctx.events.push({ type: 'loss', who: { side: 'foe', index }, amount: lost, blocked });
  if (foe.grummel === 0) {
    foe.calm = 0;
    foe.statuses = {};
    ctx.events.push({ type: 'cheered', foe: index });
  }
}

function apply(ctx: Ctx, effect: Effect, seat: number, target: number | undefined, honey: number): void {
  const { state } = ctx;
  const self = state.players[seat]!;
  const foeIndices = (to: 'target' | 'foes') => (to === 'foes' ? state.foes.map((_, i) => i) : [target!]);
  const seats = (to: 'self' | 'target' | 'party') => (to === 'self' ? [seat] : to === 'target' ? [target!] : state.players.flatMap((p, i) => (p.out ? [] : [i])));
  switch (effect.kind) {
    case 'soothe':
      for (let i = 0; i < (effect.times ?? 1); i++) {
        for (const index of foeIndices(effect.to)) {
          sootheFoe(ctx, index, modified(effect.amount + (effect.perHoney ?? 0) * honey, self.statuses, state.foes[index]!.statuses));
        }
      }
      break;
    case 'calm':
      for (const index of seats(effect.to)) {
        state.players[index]!.calm += effect.amount;
        ctx.events.push({ type: 'calm', who: { side: 'player', index }, amount: effect.amount });
      }
      break;
    case 'status':
      // Welche Seite `target` meint, entscheidet der Status: Schwung stärkt Personen, alles andere trifft Gegenüber.
      if (effect.to === 'foes' || (effect.to === 'target' && effect.status !== 'momentum')) {
        for (const index of foeIndices(effect.to)) {
          const foe = state.foes[index]!;
          if (foe.grummel > 0) addStatus(ctx, { side: 'foe', index }, foe.statuses, effect.status, effect.amount);
        }
      } else {
        for (const index of seats(effect.to)) addStatus(ctx, { side: 'player', index }, state.players[index]!.statuses, effect.status, effect.amount);
      }
      break;
    case 'draw':
      for (const index of seats(effect.to)) drawCards(ctx, state.players[index]!, effect.count);
      break;
    case 'energy':
      for (const index of seats(effect.to)) state.players[index]!.energy += effect.amount;
      break;
    case 'honey':
      self.honey = Math.min(reserveCap(self), self.honey + effect.amount);
      break;
    case 'courage':
      for (const index of seats(effect.to)) {
        const player = state.players[index]!;
        const gained = Math.min(effect.amount, player.maxCourage - player.courage);
        player.courage += gained;
        ctx.events.push({ type: 'courage', seat: index, amount: gained });
      }
      break;
  }
}

function drawCards(ctx: Ctx, player: PlayerState, count: number): void {
  for (let i = 0; i < count && player.hand.length < HAND_LIMIT; i++) {
    if (player.draw.length === 0) {
      if (player.discard.length === 0) return;
      player.draw = ctx.rng.shuffle<CardInstance>(player.discard);
      player.discard = [];
    }
    player.hand.push(player.draw.pop()!);
  }
}

function habits(ctx: Ctx, seat: number, on: 'roundStart' | 'roundEnd'): void {
  for (const { card } of ctx.state.players[seat]!.habits) {
    const habit = cardDef(card).habit;
    if (habit?.on === on) for (const effect of habit.effects) apply(ctx, effect, seat, undefined, 0);
  }
}

function finish(ctx: Ctx, outcome: 'won' | 'lost'): void {
  const { state } = ctx;
  state.outcome = outcome;
  if (outcome === 'won') {
    state.players.forEach((player, seat) => {
      if (!player.out) return;
      player.courage = Math.min(RETURN_COURAGE, player.maxCourage);
      player.out = false;
      ctx.events.push({ type: 'courage', seat, amount: player.courage });
    });
  }
  ctx.events.push({ type: 'end', outcome });
}

function checkWon(ctx: Ctx): boolean {
  if (ctx.state.outcome) return true;
  if (ctx.state.foes.some((f) => f.grummel > 0)) return false;
  finish(ctx, 'won');
  return true;
}

function sitOut(ctx: Ctx, seat: number): void {
  const player = ctx.state.players[seat]!;
  player.out = true;
  player.calm = 0;
  player.statuses = {};
  player.discard.push(...player.hand);
  player.hand = [];
  ctx.events.push({ type: 'out', seat });
}

/** Alle sind fertig: Gewohnheiten, Handkarten weg, dann handeln die Gegenüber. */
function endRound(ctx: Ctx): void {
  const { state } = ctx;
  state.players.forEach((player, seat) => {
    if (player.out) return;
    habits(ctx, seat, 'roundEnd');
    if (HEROES[player.hero].reserve.gain === 'leftover') player.honey = Math.min(reserveCap(player), player.honey + player.energy);
    player.energy = 0;
    player.discard.push(...player.hand);
    player.hand = [];
    tick(player.statuses, 'distracted');
  });

  // Gelassenheit der Gegenüber hält bis zu ihrem nächsten Zug; Kichern wirkt davor.
  state.foes.forEach((foe, index) => {
    foe.calm = 0;
    const giggle = foe.statuses.giggle;
    if (giggle && foe.grummel > 0) {
      tick(foe.statuses, 'giggle');
      sootheFoe(ctx, index, giggle);
    }
  });
  if (checkWon(ctx)) return;

  state.foes.forEach((foe, index) => {
    if (foe.grummel <= 0 || state.outcome) return;
    act(ctx, foe, index);
    tick(foe.statuses, 'touched');
    tick(foe.statuses, 'distracted');
  });
  if (state.players.every((p) => p.out)) return finish(ctx, 'lost');
  if (state.round >= MAX_ROUNDS) return finish(ctx, 'lost');
  startRound(ctx);
}

/** Lärm eines Zugs nach der Spielerzahl, noch ohne Status. */
export function grumbleBase(foe: Pick<FoeState, 'loudness'>, amount: number): number {
  return Math.round((amount * foe.loudness) / 100);
}

export function foeMove(foe: Pick<FoeState, 'id' | 'intent'>): FoeMove {
  const move = OPPONENTS[foe.id].moves.find((m) => m.id === foe.intent.move);
  if (!move) throw new Error(`Unbekannter Zug: ${foe.intent.move}`);
  return move;
}

function act(ctx: Ctx, foe: FoeState, index: number): void {
  const { state } = ctx;
  const move = foeMove(foe);
  const standing = () => state.players.flatMap((p, i) => (p.out ? [] : [i]));
  let target = foe.intent.target;
  // Ist die angezeigte Person schon ausgeschieden, rückt der nächste Platz nach.
  if (target !== null && state.players[target]!.out) {
    const seats = standing();
    target = seats.find((s) => s > target!) ?? seats[0] ?? null;
  }
  ctx.events.push({ type: 'intent', foe: index, move: move.id, target });
  const aimed = (all?: boolean) => (all ? standing() : target === null || state.players[target]!.out ? [] : [target]);
  for (const effect of move.effects) {
    switch (effect.kind) {
      case 'grumble':
        for (let i = 0; i < (effect.times ?? 1); i++) {
          for (const seat of aimed(effect.all)) {
            const player = state.players[seat]!;
            const amount = modified(grumbleBase(foe, effect.amount), foe.statuses, player.statuses);
            const blocked = Math.min(player.calm, amount);
            player.calm -= blocked;
            const lost = Math.min(player.courage, amount - blocked);
            player.courage -= lost;
            ctx.events.push({ type: 'loss', who: { side: 'player', index: seat }, amount: lost, blocked });
            if (player.courage === 0) sitOut(ctx, seat);
          }
        }
        break;
      case 'calm':
        foe.calm += effect.amount;
        ctx.events.push({ type: 'calm', who: { side: 'foe', index }, amount: effect.amount });
        break;
      case 'momentum':
        addStatus(ctx, { side: 'foe', index }, foe.statuses, 'momentum', effect.amount);
        break;
      case 'distract':
      case 'tire': {
        const status = effect.kind === 'tire' ? 'sleepy' : 'distracted';
        for (const seat of aimed(effect.all)) {
          const player = state.players[seat]!;
          if (!player.out) addStatus(ctx, { side: 'player', index: seat }, player.statuses, status, effect.amount);
        }
        break;
      }
    }
  }
}

/** Ob ein Zug eine einzelne Person meint (dann wird das Ziel angezeigt). */
function needsTarget(move: FoeMove): boolean {
  return move.effects.some((e) => (e.kind === 'grumble' || e.kind === 'distract' || e.kind === 'tire') && !e.all);
}

function nextMove(foe: FoeState, round: number, rng: Rng): FoeMove {
  const { moves, cycle } = OPPONENTS[foe.id];
  if (cycle) return moves.find((m) => m.id === cycle[(round - 1) % cycle.length])!;
  const allowed = moves.filter((m) => !(foe.history.length >= m.maxInRow && foe.history.slice(-m.maxInRow).every((id) => id === m.id)));
  let roll = rng.next() * allowed.reduce((sum, m) => sum + m.weight, 0);
  return allowed.find((m) => (roll -= m.weight) < 0) ?? allowed[allowed.length - 1]!;
}

/**
 * Wählt für jedes Gegenüber den nächsten Zug und sein Ziel. Ziele werden ausgelost,
 * aber erst wieder dieselbe Person, wenn alle anderen auch eines abbekommen haben.
 */
function planIntents(ctx: Ctx): void {
  const { state, rng } = ctx;
  const seats = state.players.flatMap((p, i) => (p.out ? [] : [i]));
  let open: number[] = [];
  for (const foe of state.foes) {
    if (foe.grummel <= 0) continue;
    const move = nextMove(foe, state.round, rng);
    let target: number | null = null;
    if (needsTarget(move)) {
      if (open.length === 0) open = rng.shuffle(seats);
      target = open.pop()!;
    }
    foe.intent = { move: move.id, target };
    foe.history = [...foe.history, move.id].slice(-3);
  }
}

function startRound(ctx: Ctx): void {
  const { state } = ctx;
  state.round++;
  ctx.events.push({ type: 'round', round: state.round });
  planIntents(ctx);
  state.players.forEach((player, seat) => {
    if (player.out) return;
    player.ready = false;
    player.calm = 0;
    player.energy = HEROES[player.hero].energy - (player.statuses.sleepy ? 1 : 0) - (state.recharge ? 1 : 0);
    tick(player.statuses, 'sleepy');
    // Anlauf hält nur eine Runde.
    if (HEROES[player.hero].reserve.gain === 'card') player.honey = 0;
    drawCards(ctx, player, HAND_SIZE);
    habits(ctx, seat, 'roundStart');
    for (const id of player.keepsakes) {
      const every = keepsakeDef(id).round;
      if (every && state.round % every.every === 0) for (const effect of every.effects) apply(ctx, effect, seat, undefined, 0);
    }
  });
}
