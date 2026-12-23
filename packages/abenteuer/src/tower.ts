/**
 * „Der Turm der Eule“: eigener Weg des Karten-Abenteuers, in dem das Rechnen selbst der Kampf ist (Probe für Klasse 1 bis 6).
 * Jedes Gegenüber hat für jede Person eine eigene Grummelzahl; eine Karte ist eine Rechnung, die man selbst ausrechnet.
 * Reine Logik, der Stand ist JSON mit eigenem Zufallszustand.
 */
import { parseRational, rat, ratAdd, ratDiv, ratEq, ratSub, Rng, type Rational, type RngState } from '@brett-und-blatt/engine';

export type Grade = 1 | 2 | 3 | 4 | 5 | 6;
export const TOWER_GRADES: readonly Grade[] = [1, 2, 3, 4, 5, 6];
export type TowerFoeId = 'tapir' | 'chameleon' | 'pelican' | 'owl';

export const TOWER_ENERGY = 3;
export const TOWER_HAND = 4;
export const TOWER_COURAGE = 30;
/** Mut, der zwischen zwei Stockwerken zurückkommt. */
export const TOWER_HEAL = 10;
export const TOWER_MAX_ROUNDS = 30;
/** So lang darf eine getippte Antwort höchstens sein. */
export const TOWER_ANSWER_LENGTH = 20;
/** Lärm in Prozent je Spielerzahl: Allein bekäme man sonst jede Ankündigung ab. */
const NOISE_PERCENT = [55, 90, 120, 150];

export const TOWER_FOES: Record<TowerFoeId, { name: string; noise: number; trait: string }> = {
  tapir: { name: 'Teiler-Tapir', noise: 5, trait: 'Teilen kostet bei ihm keinen Tatendrang.' },
  chameleon: { name: 'Klammer-Chamäleon', noise: 6, trait: 'Rechnungen mit Klammer oder Punkt vor Strich geben 3 Gelassenheit dazu.' },
  pelican: { name: 'Bruch-Pelikan', noise: 6, trait: 'Verrechnest du dich bei ihm, wird er lauter.' },
  owl: { name: 'Rätseleule', noise: 8, trait: 'Sie bewacht die Turmspitze.' },
};

export interface TowerFloor {
  foes: TowerFoeId[];
  /** Bereich der Grummelzahlen je Klasse. */
  range: Record<Grade, [number, number]>;
}

export const TOWER_FLOORS: readonly TowerFloor[] = [
  { foes: ['tapir'], range: { 1: [8, 12], 2: [30, 48], 3: [100, 160], 4: [500, 900], 5: [36, 72], 6: [6, 11] } },
  { foes: ['chameleon', 'tapir'], range: { 1: [8, 14], 2: [36, 60], 3: [100, 200], 4: [500, 1100], 5: [36, 84], 6: [6, 12] } },
  { foes: ['pelican', 'chameleon'], range: { 1: [10, 16], 2: [40, 72], 3: [120, 240], 4: [700, 1300], 5: [48, 96], 6: [8, 14] } },
  { foes: ['owl'], range: { 1: [16, 20], 2: [80, 100], 3: [300, 450], 4: [1500, 2400], 5: [132, 216], 6: [20, 30] } },
];

export interface TowerCard {
  id: string;
  grade: Grade;
  /** `sub` zieht den Wert ab, `div` teilt durch ihn, `calm` gibt so viel Gelassenheit. */
  op: 'sub' | 'div' | 'calm';
  /** Die Rechnung, wie sie auf der Karte steht. */
  text: string;
  /** Ihr Wert als Bruch in Textform. */
  value: string;
  /** Klammer oder Punkt vor Strich. */
  term?: true;
  cost: number;
}

const card = (id: string, grade: Grade, op: TowerCard['op'], text: string, value: string, term = false): TowerCard => ({ id, grade, op, text, value, cost: 1, ...(term && { term: true }) });

export const TOWER_CARDS: Readonly<Record<string, TowerCard>> = Object.fromEntries(
  [
    card('e2', 1, 'sub', '− 2', '2'),
    card('e3', 1, 'sub', '− 3', '3'),
    card('e4', 1, 'sub', '− 4', '4'),
    card('e5', 1, 'sub', '− 5', '5'),
    card('e6', 1, 'sub', '− 6', '6'),
    card('e8', 1, 'sub', '− 8', '8'),
    card('e10', 1, 'sub', '− 10', '10'),
    card('es1', 1, 'calm', '2 + 3', '5'),
    card('es2', 1, 'calm', '10 − 4', '6'),
    card('es3', 1, 'calm', '3 + 4', '7'),
    card('z6', 2, 'sub', '− 6', '6'),
    card('z8', 2, 'sub', '− 8', '8'),
    card('z15', 2, 'sub', '− 15', '15'),
    card('z20', 2, 'sub', '− 20', '20'),
    card('zm', 2, 'sub', '− 3 · 4', '12', true),
    card('zn', 2, 'sub', '− 5 · 5', '25', true),
    card('z2', 2, 'div', '÷ 2', '2'),
    card('z5', 2, 'div', '÷ 5', '5'),
    card('zs1', 2, 'calm', '2 · 3', '6'),
    card('zs2', 2, 'calm', '15 ÷ 3', '5'),
    card('zs3', 2, 'calm', '4 · 2', '8'),
    card('d25', 3, 'sub', '− 25', '25'),
    card('d40', 3, 'sub', '− 40', '40'),
    card('d75', 3, 'sub', '− 75', '75'),
    card('d100', 3, 'sub', '− 100', '100'),
    card('dm', 3, 'sub', '− 6 · 7', '42', true),
    card('dn', 3, 'sub', '− 8 · 9', '72', true),
    card('d2', 3, 'div', '÷ 2', '2'),
    card('d4', 3, 'div', '÷ 4', '4'),
    card('d5', 3, 'div', '÷ 5', '5'),
    card('ds1', 3, 'calm', '56 ÷ 8', '7'),
    card('ds2', 3, 'calm', '72 ÷ 9', '8'),
    card('v125', 4, 'sub', '− 125', '125'),
    card('v250', 4, 'sub', '− 250', '250'),
    card('v400', 4, 'sub', '− 400', '400'),
    card('v750', 4, 'sub', '− 750', '750'),
    card('vm', 4, 'sub', '− 20 · 30', '600', true),
    card('vn', 4, 'sub', '− 15 · 20', '300', true),
    card('v4', 4, 'div', '÷ 4', '4'),
    card('v5', 4, 'div', '÷ 5', '5'),
    card('v10', 4, 'div', '÷ 10', '10'),
    card('vs1', 4, 'calm', '240 ÷ 40', '6'),
    card('vs2', 4, 'calm', '7 · 8 − 48', '8', true),
    card('a7', 5, 'sub', '− 7', '7'),
    card('a9', 5, 'sub', '− 9', '9'),
    card('a12', 5, 'sub', '− 12', '12'),
    card('a25', 5, 'sub', '− 25', '25'),
    card('a2', 5, 'div', '÷ 2', '2'),
    card('a3', 5, 'div', '÷ 3', '3'),
    card('a4', 5, 'div', '÷ 4', '4'),
    card('k1', 5, 'sub', '− (8 + 7)', '15', true),
    card('k2', 5, 'sub', '− 4 · 6', '24', true),
    card('k3', 5, 'sub', '− (40 − 4 · 6)', '16', true),
    card('s1', 5, 'calm', '12 − 2 · 3', '6'),
    card('s2', 5, 'calm', '(2 + 7) − 4', '5'),
    card('s3', 5, 'calm', '48 ÷ 6', '8'),
    card('b14', 6, 'sub', '− 1,5', '3/2'),
    card('b34', 6, 'sub', '− 3/4', '3/4'),
    card('b25', 6, 'sub', '− 2,25', '9/4'),
    card('b42', 6, 'sub', '− 4,5', '9/2'),
    card('b2', 6, 'div', '÷ 2', '2'),
    card('b3', 6, 'div', '÷ 3', '3'),
    card('bh', 6, 'div', '÷ 4', '4'),
    card('f1', 6, 'sub', '− (1/2 + 1/4)', '3/4', true),
    card('f2', 6, 'sub', '− 0,5 · 7', '7/2', true),
    card('f3', 6, 'sub', '− (5 − 3/4)', '17/4', true),
    card('t1', 6, 'calm', '3 1/2 + 2,5', '6'),
    card('t2', 6, 'calm', '10 · 0,7', '7'),
    card('t3', 6, 'calm', '3/4 · 8', '6'),
  ].map((c) => [c.id, c]),
);

export const towerCard = (id: string): TowerCard => {
  const found = TOWER_CARDS[id];
  if (!found) throw new Error(`Unbekannte Karte: ${id}`);
  return found;
};

export const STARTER_DECKS: Record<Grade, readonly string[]> = {
  1: ['e2', 'e3', 'e3', 'e4', 'e5', 'e5', 'e6', 'es1', 'es2', 'e4'],
  2: ['z6', 'z8', 'z8', 'z15', 'zm', 'z2', 'z5', 'zs1', 'zs2', 'z15'],
  3: ['d25', 'd25', 'd40', 'd75', 'dm', 'd2', 'd4', 'ds1', 'ds2', 'd40'],
  4: ['v125', 'v125', 'v250', 'v400', 'vn', 'v4', 'v5', 'vs1', 'vs2', 'v250'],
  5: ['a7', 'a7', 'a9', 'a12', 'a2', 'a3', 'k1', 's1', 's2', 'a12'],
  6: ['b14', 'b14', 'b34', 'b25', 'b2', 'b3', 'f1', 't1', 't2', 'b25'],
};
const REWARDS: Record<Grade, readonly string[]> = {
  1: ['e8', 'e10', 'e6', 'es3', 'e5'],
  2: ['z20', 'zn', 'zm', 'zs3', 'z2', 'z15'],
  3: ['d100', 'dn', 'd5', 'd75', 'dm', 'ds2'],
  4: ['v750', 'vm', 'v10', 'v400', 'v5', 'vn'],
  5: ['a25', 'a4', 'k2', 'k3', 's3', 'a3', 'a12'],
  6: ['b42', 'bh', 'f2', 'f3', 't3', 'b3', 'b25'],
};
/** Was die Grundkarte abziehen kann; sie liegt immer bereit, damit es stets einen Weg gibt. */
export const FEATHER: Record<Grade, readonly string[]> = {
  1: ['1', '2', '3'],
  2: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
  3: ['1', '2', '5', '10', '20'],
  4: ['1', '5', '10', '50', '100'],
  5: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
  6: ['1/4', '1/2', '3/4', '1', '2', '3'],
};

/** Zahl in deutscher Schreibweise: ganz, sonst Dezimalzahl, sonst Bruch. */
export function towerNumber(value: string | Rational): string {
  const r = typeof value === 'string' ? fromText(value) : value;
  if (r.d === 1) return String(r.n);
  if ([2, 4, 5, 10].includes(r.d)) return String(r.n / r.d).replace('.', ',');
  return `${r.n}/${r.d}`;
}
const toText = (r: Rational): string => (r.d === 1 ? String(r.n) : `${r.n}/${r.d}`);
const fromText = (text: string): Rational => {
  const [n, d] = text.split('/').map(Number);
  return rat(n!, d ?? 1);
};

export interface TowerInstance {
  uid: number;
  card: string;
}

/** Die letzte Rechnung einer Person, für die Rückmeldung. */
export interface TowerAttempt {
  /** Ganze Rechnung mit richtigem Ergebnis, z. B. „48 − 7 = 41“. */
  solution: string;
  ok: boolean;
}

export interface TowerFighter {
  draw: TowerInstance[];
  hand: TowerInstance[];
  discard: TowerInstance[];
  energy: number;
  calm: number;
  ready: boolean;
  out: boolean;
  last: TowerAttempt | null;
}

export interface TowerFoeState {
  id: TowerFoeId;
  /** Grummelzahl je Platz (Bruch als Text). */
  numbers: string[];
  starts: string[];
  /** Lärm in dieser Runde und wen er trifft. */
  noise: number;
  seat: number;
  /** Zusatz durch Verrechnen (Pelikan). */
  anger: number;
}

export interface TowerFight {
  round: number;
  fighters: TowerFighter[];
  foes: TowerFoeState[];
  uid: number;
}

export interface TowerPlayer {
  grade: Grade;
  courage: number;
  maxCourage: number;
  deck: string[];
}

export type TowerPhase =
  | { kind: 'grade'; done: boolean[] }
  | { kind: 'fight'; fight: TowerFight }
  | { kind: 'reward'; cards: string[][]; done: boolean[] }
  | { kind: 'over' };

export interface TowerState {
  /** Kennzeichen des Turms; daran unterscheidet das Spiel die beiden Wege. */
  tower: 1;
  rng: RngState;
  /** 0 = unten. */
  floor: number;
  players: TowerPlayer[];
  phase: TowerPhase;
  outcome: 'won' | 'lost' | null;
}

export type TowerView = Omit<TowerState, 'rng'> & { seat: number };

export type TowerMove =
  | { type: 'grade'; grade: Grade }
  /** `foe` fehlt bei Schutzkarten. */
  | { type: 'calc'; uid: number; foe?: number; answer: string }
  | { type: 'feather'; foe: number; amount: string; answer: string }
  | { type: 'ready' }
  | { type: 'take-card'; index: number }
  | { type: 'skip' };

export type TowerEvent =
  | { type: 'picked'; seat: number; grade: Grade }
  | { type: 'calc-right'; seat: number }
  | { type: 'calc-wrong'; seat: number; solution: string }
  | { type: 'cheered'; foe: number }
  | { type: 'loss'; seat: number; amount: number; blocked: number }
  | { type: 'out'; seat: number }
  | { type: 'round'; round: number }
  | { type: 'gained'; seat: number; card: string }
  | { type: 'floor'; floor: number }
  | { type: 'run-end'; outcome: 'won' | 'lost' };

interface Ctx {
  state: TowerState;
  rng: Rng;
  events: TowerEvent[];
}

export function createTower(seats: number, seed: string): TowerState {
  const rng = Rng.fromSeed(seed, 'tower');
  return {
    tower: 1, rng: rng.state, floor: 0,
    players: Array.from({ length: seats }, () => ({ grade: 5 as Grade, courage: TOWER_COURAGE, maxCourage: TOWER_COURAGE, deck: [...STARTER_DECKS[5]] })),
    phase: { kind: 'grade', done: Array.from({ length: seats }, () => false) },
    outcome: null,
  };
}

export const isTower = (state: unknown): state is TowerState | TowerView => typeof state === 'object' && state !== null && (state as { tower?: unknown }).tower === 1;

const zero = (text: string) => text === '0';

/** Ein Gegenüber zieht für diese Person mit, wenn ihre Zahl bei 0 ist. */
export const foeDone = (fight: TowerFight, foe: number, seat: number): boolean => zero(fight.foes[foe]!.numbers[seat]!);

/** Alle, die noch Mut haben, haben ihre Zahl auf 0 gebracht. */
export const foeCheered = (fight: TowerFight, foe: number): boolean => fight.foes[foe]!.numbers.every((n, seat) => zero(n) || fight.fighters[seat]!.out);

/** Ergebnis, wenn die Karte auf diese Zahl angewendet wird; `null`, wenn die Rechnung in dieser Klasse nicht aufgeht. */
export function applyOp(number: string, op: 'sub' | 'div', value: string, grade: Grade): string | null {
  const current = fromText(number);
  const next = op === 'sub' ? ratSub(current, fromText(value)) : ratDiv(current, fromText(value));
  if (next.n < 0) return null;
  const allowed = grade === 6 ? [1, 2, 4] : [1];
  return allowed.includes(next.d) ? toText(next) : null;
}

const costAgainst = (def: TowerCard, foe: TowerFoeState | undefined): number => (def.op === 'div' && foe?.id === 'tapir' ? 0 : def.cost);

/** Ziele, auf die eine Karte gerade gespielt werden kann. */
export function targetsFor(fight: TowerFight, seat: number, grade: Grade, def: TowerCard): number[] {
  const fighter = fight.fighters[seat]!;
  if (def.op === 'calm') return [];
  const op = def.op;
  return fight.foes.flatMap((foe, i) => {
    const number = foe.numbers[seat]!;
    return !zero(number) && fighter.energy >= costAgainst(def, foe) && applyOp(number, op, def.value, grade) !== null ? [i] : [];
  });
}

/** Je Karte und Ziel ein Zug mit dem Platzhalter „?“: Ausrechnen muss man selbst. */
export function towerLegalMoves(source: Pick<TowerState, 'phase' | 'players' | 'outcome'>, seat: number): TowerMove[] {
  const { phase } = source;
  const player = source.players[seat];
  if (!player || source.outcome || phase.kind === 'over') return [];
  if (phase.kind === 'grade') return phase.done[seat] ? [] : TOWER_GRADES.map((grade) => ({ type: 'grade', grade }));
  if (phase.kind === 'reward') return phase.done[seat] ? [] : [...phase.cards[seat]!.map((_, index): TowerMove => ({ type: 'take-card', index })), { type: 'skip' }];
  const { fight } = phase;
  const fighter = fight.fighters[seat]!;
  if (fighter.out || fighter.ready) return [];
  const moves: TowerMove[] = [];
  const seen = new Set<string>();
  for (const { uid, card: id } of fighter.hand) {
    if (seen.has(id)) continue;
    seen.add(id);
    const def = towerCard(id);
    if (def.op === 'calm') {
      if (fighter.energy >= def.cost) moves.push({ type: 'calc', uid, answer: '?' });
    } else for (const foe of targetsFor(fight, seat, player.grade, def)) moves.push({ type: 'calc', uid, foe, answer: '?' });
  }
  if (fighter.energy >= 1) {
    fight.foes.forEach((foe, i) => {
      if (zero(foe.numbers[seat]!)) return;
      for (const amount of FEATHER[player.grade]) if (applyOp(foe.numbers[seat]!, 'sub', amount, player.grade) !== null) moves.push({ type: 'feather', foe: i, amount, answer: '?' });
    });
  }
  moves.push({ type: 'ready' });
  return moves;
}

const answerOk = (answer: unknown): answer is string => typeof answer === 'string' && answer.length > 0 && answer.length <= TOWER_ANSWER_LENGTH;

export function isTowerMoveLegal(state: Pick<TowerState, 'phase' | 'players' | 'outcome'>, seat: number, move: TowerMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if ((move.type === 'calc' || move.type === 'feather') && !answerOk(move.answer)) return false;
  return towerLegalMoves(state, seat).some((open) => {
    if (open.type !== move.type) return false;
    if (open.type === 'grade') return open.grade === (move as typeof open).grade;
    if (open.type === 'take-card') return open.index === (move as typeof open).index;
    if (open.type === 'feather') return open.foe === (move as typeof open).foe && open.amount === (move as typeof open).amount;
    if (open.type === 'calc') {
      const other = move as typeof open;
      if (open.foe !== other.foe || state.phase.kind !== 'fight') return false;
      const hand = state.phase.fight.fighters[seat]!.hand;
      // Gleiche Karten stehen nur einmal in der Liste; jede von ihnen darf gespielt werden.
      return hand.find((c) => c.uid === open.uid)?.card === hand.find((c) => c.uid === other.uid)?.card;
    }
    return true;
  });
}

/** Stimmt die getippte Antwort mit dem Ergebnis überein? Komma, Bruch und gemischte Zahl zählen gleich. */
export function answerMatches(answer: string, expected: string): boolean {
  const parsed = parseRational(answer.trim());
  return parsed !== null && ratEq(parsed, fromText(expected));
}

function drawHand(ctx: Ctx, fighter: TowerFighter): void {
  fighter.discard.push(...fighter.hand);
  fighter.hand = [];
  while (fighter.hand.length < TOWER_HAND) {
    if (fighter.draw.length === 0) {
      if (fighter.discard.length === 0) return;
      fighter.draw = ctx.rng.shuffle(fighter.discard);
      fighter.discard = [];
    }
    fighter.hand.push(fighter.draw.pop()!);
  }
}

function startRound(ctx: Ctx, fight: TowerFight): void {
  fight.round++;
  ctx.events.push({ type: 'round', round: fight.round });
  const standing = fight.fighters.flatMap((f, seat) => (f.out ? [] : [seat]));
  fight.foes.forEach((foe, i) => {
    foe.noise = Math.round(((TOWER_FOES[foe.id].noise + foe.anger) * NOISE_PERCENT[fight.fighters.length - 1]!) / 100);
    // Reihum, damit niemand alles abbekommt.
    const open = standing.filter((seat) => !zero(foe.numbers[seat]!));
    const pool = open.length > 0 ? open : standing;
    foe.seat = pool[(fight.round + i) % pool.length] ?? 0;
  });
  for (const fighter of fight.fighters) {
    if (fighter.out) continue;
    fighter.ready = false;
    fighter.calm = 0;
    fighter.energy = TOWER_ENERGY;
    drawHand(ctx, fighter);
  }
}

/** Schrittweite der Grummelzahlen in der Grundschule. */
const STEP: Partial<Record<Grade, number>> = { 1: 1, 2: 1, 3: 5, 4: 10 };

/** Grummelzahl für eine Klasse: in der Grundschule glatte Schritte, in Klasse 5 oft gut teilbar, in Klasse 6 in Viertelschritten. */
function grummel(rng: Rng, grade: Grade, [low, high]: [number, number]): string {
  const step = STEP[grade];
  if (step) return String(step * (Math.ceil(low / step) + rng.int(Math.floor(high / step) - Math.ceil(low / step) + 1)));
  if (grade === 5) {
    const base = 12 * (Math.ceil(low / 12) + rng.int(Math.floor(high / 12) - Math.ceil(low / 12) + 1));
    return String(base + rng.pick([0, 0, 1, 3, 5]));
  }
  return toText(ratAdd(rat(low + rng.int(high - low + 1)), rat(rng.int(4), 4)));
}

function startFight(ctx: Ctx): void {
  const { state } = ctx;
  const floor = TOWER_FLOORS[state.floor]!;
  const fight: TowerFight = {
    round: 0,
    uid: 1,
    fighters: [],
    foes: floor.foes.map((id) => {
      const numbers = state.players.map((p) => grummel(ctx.rng, p.grade, floor.range[p.grade]));
      return { id, numbers, starts: [...numbers], noise: 0, seat: 0, anger: 0 };
    }),
  };
  fight.fighters = state.players.map((player) => ({
    draw: ctx.rng.shuffle(player.deck.map((id) => ({ uid: fight.uid++, card: id }))),
    hand: [], discard: [], energy: 0, calm: 0, ready: false, out: player.courage <= 0, last: null,
  }));
  state.phase = { kind: 'fight', fight };
  ctx.events.push({ type: 'floor', floor: state.floor });
  startRound(ctx, fight);
}

function end(ctx: Ctx, outcome: 'won' | 'lost'): void {
  ctx.state.outcome = outcome;
  ctx.state.phase = { kind: 'over' };
  ctx.events.push({ type: 'run-end', outcome });
}

function winFight(ctx: Ctx, fight: TowerFight): void {
  const { state } = ctx;
  if (state.floor === TOWER_FLOORS.length - 1) return end(ctx, 'won');
  state.players.forEach((player, seat) => {
    // Wer ausgeschieden war, kommt mit etwas Mut zurück.
    player.courage = Math.min(player.maxCourage, (fight.fighters[seat]!.out ? 0 : player.courage) + TOWER_HEAL);
  });
  const cards = state.players.map((p) => ctx.rng.shuffle([...REWARDS[p.grade]]).slice(0, 3));
  state.phase = { kind: 'reward', cards, done: state.players.map(() => false) };
}

function checkWon(ctx: Ctx, fight: TowerFight): boolean {
  if (!fight.foes.every((_, i) => foeCheered(fight, i))) return false;
  winFight(ctx, fight);
  return true;
}

function endRound(ctx: Ctx, fight: TowerFight): void {
  const { state } = ctx;
  fight.foes.forEach((foe, i) => {
    if (foeCheered(fight, i)) return;
    const fighter = fight.fighters[foe.seat]!;
    const player = state.players[foe.seat]!;
    if (fighter.out) return;
    const blocked = Math.min(fighter.calm, foe.noise);
    fighter.calm -= blocked;
    const lost = Math.min(player.courage, Math.ceil(foe.noise - blocked));
    player.courage -= lost;
    ctx.events.push({ type: 'loss', seat: foe.seat, amount: lost, blocked });
    if (player.courage === 0) {
      fighter.out = true;
      ctx.events.push({ type: 'out', seat: foe.seat });
    }
  });
  if (fight.fighters.every((f) => f.out) || fight.round >= TOWER_MAX_ROUNDS) return end(ctx, 'lost');
  if (!checkWon(ctx, fight)) startRound(ctx, fight);
}

function calculate(ctx: Ctx, fight: TowerFight, seat: number, move: Extract<TowerMove, { type: 'calc' | 'feather' }>): void {
  const fighter = fight.fighters[seat]!;
  const grade = ctx.state.players[seat]!.grade;
  const foeIndex = move.foe;
  const foe = foeIndex === undefined ? undefined : fight.foes[foeIndex]!;
  let def: TowerCard;
  if (move.type === 'feather') def = card('feather', grade, 'sub', `− ${towerNumber(move.amount)}`, move.amount);
  else {
    const index = fighter.hand.findIndex((c) => c.uid === move.uid);
    const instance = fighter.hand[index]!;
    def = towerCard(instance.card);
    fighter.hand.splice(index, 1);
    fighter.discard.push(instance);
  }
  fighter.energy -= costAgainst(def, foe);
  const before = foe?.numbers[seat];
  const expected = def.op === 'calm' ? def.value : applyOp(before!, def.op, def.value, grade)!;
  const ok = answerMatches(move.answer, expected);
  const solution = def.op === 'calm' ? `${def.text} = ${towerNumber(expected)}` : `${towerNumber(before!)} ${def.text} = ${towerNumber(expected)}`;
  fighter.last = { solution, ok };
  if (!ok) {
    if (foe?.id === 'pelican') foe.anger++;
    ctx.events.push({ type: 'calc-wrong', seat, solution });
    return;
  }
  ctx.events.push({ type: 'calc-right', seat });
  if (def.op === 'calm') fighter.calm += fromText(expected).n / fromText(expected).d;
  else {
    foe!.numbers[seat] = expected;
    if (def.term && foe!.id === 'chameleon') fighter.calm += 3;
    if (foeCheered(fight, foeIndex!)) ctx.events.push({ type: 'cheered', foe: foeIndex! });
  }
}

/** Führt einen Zug auf einer Kopie aus; unerlaubte Züge werfen. */
export function towerApplyMove(previous: TowerState, seat: number, move: TowerMove): { state: TowerState; events: TowerEvent[] } {
  if (!isTowerMoveLegal(previous, seat, move)) throw new Error(`Unerlaubter Zug für Platz ${seat}.`);
  const state = structuredClone(previous);
  const ctx: Ctx = { state, rng: new Rng(state.rng), events: [] };
  const { phase } = state;
  if (phase.kind === 'grade' && move.type === 'grade') {
    state.players[seat]!.grade = move.grade;
    state.players[seat]!.deck = [...STARTER_DECKS[move.grade]];
    phase.done[seat] = true;
    ctx.events.push({ type: 'picked', seat, grade: move.grade });
    if (phase.done.every(Boolean)) startFight(ctx);
  } else if (phase.kind === 'reward') {
    if (move.type === 'take-card') {
      const id = phase.cards[seat]![move.index]!;
      state.players[seat]!.deck.push(id);
      ctx.events.push({ type: 'gained', seat, card: id });
    }
    phase.done[seat] = true;
    if (phase.done.every(Boolean)) {
      state.floor++;
      startFight(ctx);
    }
  } else if (phase.kind === 'fight') {
    const { fight } = phase;
    if (move.type === 'ready') {
      fight.fighters[seat]!.ready = true;
      if (fight.fighters.every((f) => f.out || f.ready)) endRound(ctx, fight);
    } else if (move.type === 'calc' || move.type === 'feather') {
      calculate(ctx, fight, seat, move);
      checkWon(ctx, fight);
    }
  }
  state.rng = ctx.rng.state;
  return { state, events: ctx.events };
}

export function towerCurrentSeats(state: Pick<TowerState, 'phase' | 'players' | 'outcome'>): number[] {
  return state.players.map((_, seat) => seat).filter((seat) => towerLegalMoves(state, seat).length > 0);
}

export function towerPlayerView(state: TowerState, seat: number): TowerView {
  const { rng: _rng, ...rest } = state;
  const view = structuredClone({ ...rest, seat });
  // Die Reihenfolge der Nachziehstapel bleibt geheim.
  if (view.phase.kind === 'fight') for (const fighter of view.phase.fight.fighters) fighter.draw.sort((a, b) => a.uid - b.uid);
  return view;
}

export function sampleTowerHidden(view: TowerView, rng: Rng): TowerState {
  const { seat: _seat, ...rest } = structuredClone(view);
  if (rest.phase.kind === 'fight') for (const fighter of rest.phase.fight.fighters) fighter.draw = rng.shuffle(fighter.draw);
  return { ...rest, rng: Rng.fromSeed(String(rng.next()), 'tower-sample').state };
}

export function describeTowerMove(view: Pick<TowerView, 'phase'>, seat: number, move: TowerMove): string {
  const { phase } = view;
  const foeName = (i: number) => (phase.kind === 'fight' ? TOWER_FOES[phase.fight.foes[i]!.id].name : '');
  switch (move.type) {
    case 'grade':
      return `Klasse ${move.grade}`;
    case 'ready':
      return 'Fertig';
    case 'skip':
      return 'Keine Karte nehmen';
    case 'take-card':
      return phase.kind === 'reward' ? `Karte ${towerCard(phase.cards[seat]![move.index]!).text} nehmen` : 'Karte nehmen';
    case 'feather':
      return `Eulenfeder − ${towerNumber(move.amount)} auf ${foeName(move.foe)}`;
    case 'calc': {
      const id = phase.kind === 'fight' ? phase.fight.fighters[seat]!.hand.find((c) => c.uid === move.uid)?.card : undefined;
      const text = id ? towerCard(id).text : 'Karte';
      return move.foe === undefined ? `Schutz: ${text}` : `${text} auf ${foeName(move.foe)}`;
    }
  }
}

/** Mitspielender Bot: rechnet mit der Wahrscheinlichkeit `skill` richtig. */
export function towerBotMove(view: TowerView, skill: number, rng: Rng): TowerMove {
  const seat = view.seat;
  const moves = towerLegalMoves(view, seat);
  const { phase } = view;
  // Ohne eigene Klasse rechnet der Mitspieler wie in Klasse 5.
  if (phase.kind === 'grade') return moves.find((m) => m.type === 'grade' && m.grade === 5) ?? moves[0]!;
  if (phase.kind !== 'fight') return moves.find((m) => m.type === 'take-card') ?? moves[0]!;
  const { fight } = phase;
  const fighter = fight.fighters[seat]!;
  const grade = view.players[seat]!.grade;
  const solved = (move: TowerMove, expected: string): TowerMove => ({ ...(move as Extract<TowerMove, { type: 'calc' }>), answer: rng.chance(skill) ? expected : '?' });

  const incoming = fight.foes.reduce((sum, foe, i) => sum + (foe.seat === seat && !foeCheered(fight, i) ? foe.noise : 0), 0);
  let best: { move: TowerMove; expected: string; gain: number } | null = null;
  for (const move of moves) {
    if (move.type !== 'calc' && move.type !== 'feather') continue;
    let def: { op: TowerCard['op']; value: string; cost: number };
    if (move.type === 'feather') def = { op: 'sub', value: move.amount, cost: 1 };
    else def = towerCard(fighter.hand.find((c) => c.uid === move.uid)!.card);
    let expected = def.value;
    let gain: number;
    if (def.op === 'calm') gain = Math.min(fromText(def.value).n / fromText(def.value).d, Math.max(0, incoming - fighter.calm)) * 1.5;
    else {
      const foe = fight.foes[move.foe!]!;
      expected = applyOp(foe.numbers[seat]!, def.op, def.value, grade)!;
      const share = (text: string) => fromText(text).n / fromText(text).d / Math.max(1, fromText(foe.starts[seat]!).n / fromText(foe.starts[seat]!).d);
      gain = (share(foe.numbers[seat]!) - share(expected)) * 100 + (expected === '0' ? 30 : 0);
    }
    if (gain > 0 && (!best || gain > best.gain)) best = { move, expected, gain };
  }
  return best ? solved(best.move, best.expected) : { type: 'ready' };
}
