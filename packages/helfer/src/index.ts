/*
 * Spielhelfer im Spielstand: Würfel, Sanduhr, Punktezettel, Lebenspunkte, Münze, Startspieler, Glücksrad und Reihenfolge als Züge, damit alle am Tisch dasselbe sehen (online und an
 * einem Gerät). Reine Regeln ohne Browser; Oberfläche und 3D-Tisch unter `@brett-und-blatt/helfer/ui`.
 *
 * So bindet ein Spiel sie ein: `helperOptions` in die Optionen, `helpers?: HelperState` in den Spielstand (`createHelpers`
 * liefert `undefined`, wenn alle aus sind – dann bleibt alles wie ohne Helfer), `isHelperMove`/`helperLegal`/
 * `applyHelperMove` in die Regeln, `helperNeedsSystem` in `currentPlayers`, `helperDelayMs` in `systemDelayMs`,
 * `helperTimerKey` in `systemTimerKey` (dazu `publicSystemTimer` und `clockOption: 'hourglass'`).
 */
import { Rng, hashSeed, type GameEvent, type OptionSpec, type Options } from '@brett-und-blatt/engine';

export interface DiceState {
  sides: number;
  count: number;
  /** Letzter Wurf; null, solange noch nicht gewürfelt wurde. */
  values: number[] | null;
  rolls: number;
}

export interface GlassState {
  seconds: number;
  running: boolean;
  /** Zählt jedes Umdrehen, damit ein Neustart die Frist neu stellt. */
  run: number;
  /** Zuletzt ganz durchgelaufen (nicht angehalten). */
  finished: boolean;
}

export interface SheetState {
  /** Welche Summe führt: die höchste oder die niedrigste. */
  goal: 'high' | 'low';
  /** Je Runde ein Wert je Platz. */
  rounds: number[][];
}

export interface LifeState {
  start: number;
  /** Je Platz; 0 wird nur markiert, niemand scheidet dadurch aus. */
  points: number[];
}

export interface CoinState {
  flips: number;
  /** Letzter Wurf: Kopf (true) oder Zahl; null, solange nicht geworfen wurde. */
  heads: boolean | null;
}

export interface StarterState {
  picks: number;
  /** Ausgeloster Platz; null, solange nicht gelost wurde. */
  seat: number | null;
}

export interface WheelState {
  /** Kennung einer mitgelieferten Tabelle (`WHEEL_TABLES`); frei getippte Einträge gibt es nicht (`docs/jugendschutz.md`). */
  table: string;
  spins: number;
  /** Getroffenes Feld; null, solange nicht gedreht wurde. */
  index: number | null;
}

export interface TurnsState {
  /** Reihenfolge der Plätze; wer nicht mehr dabei ist, wird übersprungen. */
  order: number[];
  at: number;
  round: number;
  shuffles: number;
}

export interface HelperState {
  dice?: DiceState;
  glass?: GlassState;
  sheet?: SheetState;
  life?: LifeState;
  coin?: CoinState;
  starter?: StarterState;
  wheel?: WheelState;
  turns?: TurnsState;
}

export type HelperMove =
  | { type: 'roll' }
  | { type: 'glass'; action: 'start' | 'stop' }
  | { type: 'glassEnd' }
  | { type: 'round'; points: number[] }
  | { type: 'dropRound' }
  | { type: 'life'; seat: number; by: number }
  | { type: 'flip' }
  | { type: 'starter' }
  | { type: 'spin' }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'shuffle' };

export const MAX_ROUNDS = 50;
export const MAX_POINTS = 999;
export const LIFE_STEPS = [-5, -1, 1, 5];
const LIFE_STARTS = [5, 10, 20, 30, 40, 100];

/** Die festen Tabellen des Glücksrads. */
export const WHEEL_TABLES: Record<string, { label: string; entries: readonly string[] }> = {
  zahlen: { label: 'Zahlen 1 bis 10', entries: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
  farben: { label: 'Farben', entries: ['Rot', 'Orange', 'Gelb', 'Grün', 'Blau', 'Lila'] },
  buchstaben: { label: 'Buchstaben', entries: [...'ABDEFGHIKLMNOPRSTW'] },
  aufgaben: { label: 'Ratespiel-Aufgaben', entries: ['Erklären', 'Zeichnen', 'Vormachen', 'Summen', 'Ein Wort', 'Freie Wahl'] },
  wetter: { label: 'Wetter', entries: ['Sonne', 'Wolken', 'Regen', 'Gewitter', 'Nebel', 'Schnee'] },
};

const DICE_CHOICES: Record<string, { count: number; sides: number; label: string }> = {
  '1w6': { count: 1, sides: 6, label: '1 Würfel' },
  '2w6': { count: 2, sides: 6, label: '2 Würfel' },
  '3w6': { count: 3, sides: 6, label: '3 Würfel' },
  '5w6': { count: 5, sides: 6, label: '5 Würfel' },
  '1w20': { count: 1, sides: 20, label: 'Zwanziger-Würfel' },
};

const GLASS_SECONDS = [30, 60, 120, 180, 300];
const secondsLabel = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

/** Die Auswahlen beim Einrichten, je Helfer eine; alle stehen zuerst auf „aus“. */
export const helperOptions: OptionSpec[] = [
  {
    id: 'dice',
    label: 'Würfel',
    description: 'Für Spiele am Tisch, denen die Würfel fehlen: Alle sehen denselben Wurf.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, ...Object.entries(DICE_CHOICES).map(([value, { label }]) => ({ value, label }))],
  },
  {
    id: 'hourglass',
    label: 'Sanduhr',
    description: 'Begrenzt die Bedenkzeit, etwa beim Raten oder Erklären.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, ...GLASS_SECONDS.map((s) => ({ value: String(s), label: secondsLabel(s) }))],
  },
  {
    id: 'sheet',
    label: 'Punktezettel',
    description: 'Runden je Platz eintragen; am Ende schlägt ein Knopf den Sieger vor.',
    default: 'off',
    choices: [
      { value: 'off', label: 'Aus' },
      { value: 'high', label: 'Viele Punkte gewinnen' },
      { value: 'low', label: 'Wenige Punkte gewinnen' },
    ],
  },
  {
    id: 'life',
    label: 'Lebenspunkte',
    description: 'Je Platz ein Zähler, den alle sehen.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, ...LIFE_STARTS.map((n) => ({ value: String(n), label: `Start ${n}` }))],
  },
  {
    id: 'coin',
    label: 'Münze',
    description: 'Kopf oder Zahl, so oft ihr wollt.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, { value: 'on', label: 'Dabei' }],
  },
  {
    id: 'starter',
    label: 'Startspieler',
    description: 'Lost aus, wer anfängt.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, { value: 'on', label: 'Dabei' }],
  },
  {
    id: 'wheel',
    label: 'Glücksrad',
    description: 'Dreht und trifft ein Feld einer festen Tabelle.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, ...Object.entries(WHEEL_TABLES).map(([value, { label }]) => ({ value, label }))],
  },
  {
    id: 'turns',
    label: 'Reihenfolge',
    description: 'Wer ist dran? Mit Rundenzähler und „Weiter“.',
    default: 'off',
    choices: [{ value: 'off', label: 'Aus' }, { value: 'on', label: 'Dabei' }],
  },
];

/** Helfer nach den gewählten Optionen; `undefined`, wenn keiner gewählt ist. */
export function createHelpers(options: Options, seats: number): HelperState | undefined {
  const state: HelperState = {};
  const dice = DICE_CHOICES[String(options.dice)];
  if (dice) state.dice = { count: dice.count, sides: dice.sides, values: null, rolls: 0 };
  const seconds = Number(options.hourglass);
  if (GLASS_SECONDS.includes(seconds)) state.glass = { seconds, running: false, run: 0, finished: false };
  if (options.sheet === 'high' || options.sheet === 'low') state.sheet = { goal: options.sheet, rounds: [] };
  const life = Number(options.life);
  if (LIFE_STARTS.includes(life)) state.life = { start: life, points: Array<number>(seats).fill(life) };
  if (options.coin === 'on') state.coin = { flips: 0, heads: null };
  if (options.starter === 'on') state.starter = { picks: 0, seat: null };
  if (Object.hasOwn(WHEEL_TABLES, String(options.wheel))) state.wheel = { table: String(options.wheel), spins: 0, index: null };
  if (options.turns === 'on') state.turns = { order: Array.from({ length: seats }, (_, seat) => seat), at: 0, round: 1, shuffles: 0 };
  return Object.keys(state).length ? state : undefined;
}

export const isHelperMove = (move: { type: string }): move is HelperMove => ['roll', 'glass', 'glassEnd', 'round', 'dropRound', 'life', 'flip', 'starter', 'spin', 'next', 'back', 'shuffle'].includes(move.type);

/**
 * Züge für einen Platz, der mitspielt. Beim Punktezettel steht nur ein Beispiel (lauter Nullen) in der Liste; jede andere
 * Runde prüft `helperLegal`.
 */
export function helperMoves(helpers: HelperState | undefined, active: readonly boolean[]): HelperMove[] {
  const seats = active.length;
  const moves: HelperMove[] = [];
  if (helpers?.dice) moves.push({ type: 'roll' });
  if (helpers?.glass) {
    moves.push({ type: 'glass', action: 'start' });
    if (helpers.glass.running) moves.push({ type: 'glass', action: 'stop' });
  }
  if (helpers?.sheet) {
    if (helpers.sheet.rounds.length < MAX_ROUNDS) moves.push({ type: 'round', points: Array<number>(seats).fill(0) });
    if (helpers.sheet.rounds.length > 0) moves.push({ type: 'dropRound' });
  }
  helpers?.life?.points.forEach((points, seat) => {
    for (const by of LIFE_STEPS) if (lifeAfter(points, by) !== points) moves.push({ type: 'life', seat, by });
  });
  if (helpers?.coin) moves.push({ type: 'flip' });
  if (helpers?.starter) moves.push({ type: 'starter' });
  if (helpers?.wheel) moves.push({ type: 'spin' });
  if (helpers?.turns) {
    moves.push({ type: 'next' }, { type: 'shuffle' });
    if (stepTurn(helpers.turns, active, -1)) moves.push({ type: 'back' });
  }
  return moves;
}

export function helperLegal(helpers: HelperState | undefined, active: readonly boolean[], move: HelperMove): boolean {
  const seats = active.length;
  if (move.type === 'spin') return !!helpers?.wheel;
  if (move.type === 'next' || move.type === 'shuffle') return !!helpers?.turns;
  if (move.type === 'back') return !!helpers?.turns && !!stepTurn(helpers.turns, active, -1);
  if (move.type === 'roll') return !!helpers?.dice;
  if (move.type === 'glass') return !!helpers?.glass && (move.action === 'start' || (move.action === 'stop' && helpers.glass.running));
  if (move.type === 'glassEnd') return false;
  if (move.type === 'flip') return !!helpers?.coin;
  if (move.type === 'starter') return !!helpers?.starter;
  if (move.type === 'life') {
    const points = helpers?.life?.points[move.seat];
    return points !== undefined && LIFE_STEPS.includes(move.by) && lifeAfter(points, move.by) !== points;
  }
  const sheet = helpers?.sheet;
  if (!sheet) return false;
  if (move.type === 'dropRound') return sheet.rounds.length > 0;
  return (
    sheet.rounds.length < MAX_ROUNDS &&
    Array.isArray(move.points) &&
    move.points.length === seats &&
    move.points.every((p) => Number.isInteger(p) && Math.abs(p) <= MAX_POINTS)
  );
}

const lifeAfter = (points: number, by: number) => Math.max(0, Math.min(MAX_POINTS, points + by));

/** Stelle in der Reihenfolge, die gerade dran ist: ab `at` der erste Platz, der noch dabei ist. */
function currentAt({ order, at }: TurnsState, active: readonly boolean[]): number {
  for (let i = 0; i < order.length; i++) if (active[order[(at + i) % order.length]!]) return (at + i) % order.length;
  return at;
}

export const turnSeat = (turns: TurnsState, active: readonly boolean[]): number => turns.order[currentAt(turns, active)]!;

/** Ein Schritt vor oder zurück samt Rundenzähler; null, wenn es vor den Anfang der ersten Runde ginge. */
function stepTurn(turns: TurnsState, active: readonly boolean[], by: 1 | -1): TurnsState | null {
  const n = turns.order.length;
  const from = currentAt(turns, active);
  let at = from;
  do at = (at + by + n) % n;
  while (!active[turns.order[at]!] && at !== from);
  const round = turns.round + (by > 0 ? (at <= from ? 1 : 0) : at >= from ? -1 : 0);
  return round < 1 ? null : { ...turns, at, round };
}

export const helperNeedsSystem = (helpers: HelperState | undefined): boolean => !!helpers?.glass?.running;
export const helperDelayMs = (helpers: HelperState | undefined): number => (helpers?.glass?.running ? helpers.glass.seconds * 1000 : 0);
export const helperTimerKey = (helpers: HelperState | undefined): string => (helpers?.glass ? `glass-${helpers.glass.run}-${helpers.glass.running}` : '');

/** Führt einen erlaubten Helferzug aus. Gewürfelt wird nur aus dem Startwert der Partie. */
export function applyHelperMove(
  helpers: HelperState,
  move: HelperMove,
  seed: string,
  active: readonly boolean[],
): { helpers: HelperState; events: GameEvent[] } {
  if (move.type === 'life') {
    const life = helpers.life!;
    const points = life.points.map((p, seat) => (seat === move.seat ? lifeAfter(p, move.by) : p));
    return { helpers: { ...helpers, life: { ...life, points } }, events: [] };
  }
  if (move.type === 'flip') {
    const coin = helpers.coin!;
    const heads = new Rng(hashSeed(`${seed}/kopfzahl/${coin.flips}`)).int(2) === 0;
    return { helpers: { ...helpers, coin: { flips: coin.flips + 1, heads } }, events: [{ type: 'flip' }] };
  }
  if (move.type === 'starter') {
    const starter = helpers.starter!;
    const seats = active.flatMap((on, seat) => (on ? [seat] : []));
    const seat = seats[new Rng(hashSeed(`${seed}/start/${starter.picks}`)).int(seats.length)]!;
    // Solange die Reihenfolge noch am Anfang steht, beginnt sie beim ausgelosten Platz.
    const turns = helpers.turns && helpers.turns.round === 1 && currentAt(helpers.turns, active) === helpers.turns.at && helpers.turns.order.slice(0, helpers.turns.at).every((s) => !active[s]) ? helpers.turns : undefined;
    const begin = turns ? { turns: { ...turns, order: [...turns.order.slice(turns.order.indexOf(seat)), ...turns.order.slice(0, turns.order.indexOf(seat))], at: 0 } } : {};
    return { helpers: { ...helpers, ...begin, starter: { picks: starter.picks + 1, seat } }, events: [{ type: 'starter', seat }] };
  }
  if (move.type === 'spin') {
    const wheel = helpers.wheel!;
    const index = new Rng(hashSeed(`${seed}/rad/${wheel.spins}`)).int(WHEEL_TABLES[wheel.table]!.entries.length);
    return { helpers: { ...helpers, wheel: { ...wheel, spins: wheel.spins + 1, index } }, events: [{ type: 'spin' }] };
  }
  if (move.type === 'next' || move.type === 'back') {
    return { helpers: { ...helpers, turns: stepTurn(helpers.turns!, active, move.type === 'next' ? 1 : -1)! }, events: [] };
  }
  if (move.type === 'shuffle') {
    const turns = helpers.turns!;
    const order = new Rng(hashSeed(`${seed}/reihe/${turns.shuffles}`)).shuffle([...turns.order]);
    return { helpers: { ...helpers, turns: { order, at: 0, round: 1, shuffles: turns.shuffles + 1 } }, events: [] };
  }
  if (move.type === 'roll') {
    const dice = helpers.dice!;
    const rng = new Rng(hashSeed(`${seed}/wuerfel/${dice.rolls}`));
    const values = Array.from({ length: dice.count }, () => rng.int(dice.sides) + 1);
    return { helpers: { ...helpers, dice: { ...dice, values, rolls: dice.rolls + 1 } }, events: [{ type: 'roll' }] };
  }
  if (move.type === 'glass' || move.type === 'glassEnd') {
    const glass = helpers.glass!;
    const start = move.type === 'glass' && move.action === 'start';
    const next = { ...glass, running: start, run: start ? glass.run + 1 : glass.run, finished: move.type === 'glassEnd' };
    return { helpers: { ...helpers, glass: next }, events: move.type === 'glassEnd' ? [{ type: 'glassEnd' }] : [] };
  }
  const sheet = helpers.sheet!;
  const rounds = move.type === 'round' ? [...sheet.rounds, [...move.points]] : sheet.rounds.slice(0, -1);
  return { helpers: { ...helpers, sheet: { ...sheet, rounds } }, events: [] };
}

export function sheetTotals(sheet: SheetState, seats: number): number[] {
  return Array.from({ length: seats }, (_, seat) => sheet.rounds.reduce((sum, round) => sum + (round[seat] ?? 0), 0));
}

/** Wer nach dem Zettel vorn liegt (unter den Plätzen, die noch dabei sind); null ohne Runden oder bei Gleichstand. */
export function sheetLeader(sheet: SheetState, active: readonly boolean[]): number | null {
  if (sheet.rounds.length === 0) return null;
  const totals = sheetTotals(sheet, active.length);
  const seats = active.flatMap((on, seat) => (on ? [seat] : []));
  const best = (sheet.goal === 'high' ? Math.max : Math.min)(...seats.map((seat) => totals[seat]!));
  const leaders = seats.filter((seat) => totals[seat] === best);
  return leaders.length === 1 ? leaders[0]! : null;
}

export function describeHelperMove(helpers: HelperState | undefined, move: HelperMove): string {
  switch (move.type) {
    case 'roll':
      return 'Würfeln';
    case 'glass':
      return move.action === 'stop' ? 'Sanduhr anhalten' : helpers?.glass?.running ? 'Sanduhr neu umdrehen' : 'Sanduhr starten';
    case 'glassEnd':
      return 'Sanduhr abgelaufen';
    case 'round':
      return `Runde eintragen: ${move.points.join(', ')}`;
    case 'dropRound':
      return 'Letzte Runde streichen';
    case 'life':
      return `Lebenspunkte Platz ${move.seat + 1}: ${move.by > 0 ? '+' : '−'}${Math.abs(move.by)}`;
    case 'flip':
      return 'Kopf oder Zahl werfen';
    case 'starter':
      return 'Startspieler auslosen';
    case 'spin':
      return 'Glücksrad drehen';
    case 'next':
      return 'Weiter zum nächsten Platz';
    case 'back':
      return 'Einen Platz zurück';
    case 'shuffle':
      return 'Reihenfolge neu auslosen';
  }
}
