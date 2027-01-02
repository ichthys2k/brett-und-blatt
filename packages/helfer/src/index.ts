/*
 * Spielhelfer im Spielstand: Würfel, Sanduhr und Punktezettel als Züge, damit alle am Tisch dasselbe sehen (online und an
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

export interface HelperState {
  dice?: DiceState;
  glass?: GlassState;
  sheet?: SheetState;
}

export type HelperMove =
  | { type: 'roll' }
  | { type: 'glass'; action: 'start' | 'stop' }
  | { type: 'glassEnd' }
  | { type: 'round'; points: number[] }
  | { type: 'dropRound' };

export const MAX_ROUNDS = 50;
export const MAX_POINTS = 999;

const DICE_CHOICES: Record<string, { count: number; sides: number; label: string }> = {
  '1w6': { count: 1, sides: 6, label: '1 Würfel' },
  '2w6': { count: 2, sides: 6, label: '2 Würfel' },
  '3w6': { count: 3, sides: 6, label: '3 Würfel' },
  '5w6': { count: 5, sides: 6, label: '5 Würfel' },
  '1w20': { count: 1, sides: 20, label: 'Zwanziger-Würfel' },
};

const GLASS_SECONDS = [30, 60, 120, 180, 300];
const secondsLabel = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

/** Die drei Auswahlen beim Einrichten; alle stehen zuerst auf „aus“. */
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
];

/** Helfer nach den gewählten Optionen; `undefined`, wenn keiner gewählt ist. */
export function createHelpers(options: Options): HelperState | undefined {
  const state: HelperState = {};
  const dice = DICE_CHOICES[String(options.dice)];
  if (dice) state.dice = { count: dice.count, sides: dice.sides, values: null, rolls: 0 };
  const seconds = Number(options.hourglass);
  if (GLASS_SECONDS.includes(seconds)) state.glass = { seconds, running: false, run: 0, finished: false };
  if (options.sheet === 'high' || options.sheet === 'low') state.sheet = { goal: options.sheet, rounds: [] };
  return Object.keys(state).length ? state : undefined;
}

export const isHelperMove = (move: { type: string }): move is HelperMove => ['roll', 'glass', 'glassEnd', 'round', 'dropRound'].includes(move.type);

/**
 * Züge für einen Platz, der mitspielt. Beim Punktezettel steht nur ein Beispiel (lauter Nullen) in der Liste; jede andere
 * Runde prüft `helperLegal`.
 */
export function helperMoves(helpers: HelperState | undefined, seats: number): HelperMove[] {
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
  return moves;
}

export function helperLegal(helpers: HelperState | undefined, seats: number, move: HelperMove): boolean {
  if (move.type === 'roll') return !!helpers?.dice;
  if (move.type === 'glass') return !!helpers?.glass && (move.action === 'start' || (move.action === 'stop' && helpers.glass.running));
  if (move.type === 'glassEnd') return false;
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

export const helperNeedsSystem = (helpers: HelperState | undefined): boolean => !!helpers?.glass?.running;
export const helperDelayMs = (helpers: HelperState | undefined): number => (helpers?.glass?.running ? helpers.glass.seconds * 1000 : 0);
export const helperTimerKey = (helpers: HelperState | undefined): string => (helpers?.glass ? `glass-${helpers.glass.run}-${helpers.glass.running}` : '');

/** Führt einen erlaubten Helferzug aus. Gewürfelt wird nur aus dem Startwert der Partie. */
export function applyHelperMove(helpers: HelperState, move: HelperMove, seed: string): { helpers: HelperState; events: GameEvent[] } {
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
  }
}
