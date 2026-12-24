/*
 * Auflade-Baustein: Ein Spiel mit einem Vorrat je Runde (Tatendrang, Mana …) lässt ihn durch Lernaufgaben auffüllen.
 * Je Runde und Platz höchstens `RECHARGE_PER_ROUND` Aufgaben, die man selbst anfordert: leicht (wählen, +1) oder knifflig
 * (mit Antwort-Werkzeug bzw. tippen, +2) oder gezeichnet
 * (frei zeichnen, Lösung ansehen, selbst bewerten, +2). Falsch kostet nichts, die Lösung wird gezeigt und die Aufgabe kommt später wieder.
 * Lösungen stehen nur im Spielstand, nie in der Sicht. Rein und deterministisch.
 */
import { fitsAnswerMode } from './anki/learnItems';
import { drawingTasks } from './drawing-tasks';
import type { TextTolerance } from './math/textAnswer';
import { questionsFromOption, type QuizQuestion } from './quiz-hull';
import { Rng, type RngState } from './random';
import {
  QUIZ_BOT_KNOWS,
  canTypeAnswer,
  checkTyped,
  isTypedText,
  MIXED_ANSWERS,
  redactTypedQuestion,
} from './typed-answers';
import type { BotLevel, Options, SeatId } from './types';

export const RECHARGE_PER_ROUND = 2;
/** So viele Aufgaben braucht der Stoff mindestens. */
export const RECHARGE_MIN_ITEMS = 8;
export const CHARGE_LEVELS = ['leicht', 'knifflig', 'zeichnen'] as const;
export type ChargeLevel = (typeof CHARGE_LEVELS)[number];
export const CHARGE_GAIN: Readonly<Record<ChargeLevel, number>> = { leicht: 1, knifflig: 2, zeichnen: 2 };
/** Eine falsch gelöste Aufgabe kommt nach so vielen weiteren wieder. */
const REPEAT_AFTER = 3;
/** Bots wissen knifflige Aufgaben seltener. */
const KNIFFLIG_PENALTY = 0.15;
/** So lange darf ein einzelner Lernbogen höchstens werden (Ergebnisse im Spielstand). */
const MAX_RESULTS = 400;

export interface RechargeLast {
  level: ChargeLevel;
  question: QuizQuestion;
  chosen: number;
  right: boolean;
}

export interface RechargeSeat {
  /** Noch erlaubte Aufgaben in dieser Runde. */
  left: number;
  open: { level: ChargeLevel; index: number } | null;
  /** Nächste frische Aufgabe je Stufe. */
  next: Record<ChargeLevel, number>;
  /** Falsch gelöste, die wiederkommen. */
  redo: { level: ChargeLevel; index: number; after: number }[];
  asked: number;
  last: RechargeLast | null;
}

export interface RechargeResult {
  row: string;
  seat: SeatId;
  right: boolean;
  trap?: string;
}

export interface RechargePart {
  /** Name des Stoffs. */
  name: string;
  pools: Record<ChargeLevel, QuizQuestion[]>;
  seats: RechargeSeat[];
  results: RechargeResult[];
  textLevel?: TextTolerance;
  rng: RngState;
}

export interface RechargeSeatView {
  left: number;
  /** Offene Aufgabe ohne Lösung. */
  current: (QuizQuestion & { level: ChargeLevel }) | null;
  last: RechargeLast | null;
}

/** Zusammen gespielt wird offen: Die Sicht zeigt alle Plätze, aber nie die Lösung einer offenen Aufgabe. */
export interface RechargeView {
  name: string;
  levels: ChargeLevel[];
  seats: RechargeSeatView[];
  results: RechargeResult[];
  textLevel?: TextTolerance;
}

export type ChargeMove =
  | { type: 'charge'; level: ChargeLevel }
  | { type: 'chargeAnswer'; option: number }
  | { type: 'chargeTyped'; text: string }
  | { type: 'chargeBot'; skill: BotLevel };

export const isChargeMove = (move: unknown): move is ChargeMove => {
  const type = (move as { type?: unknown } | null)?.type;
  return type === 'charge' || type === 'chargeAnswer' || type === 'chargeTyped' || type === 'chargeBot';
};

const freshSeat = (seat: number): RechargeSeat => ({ left: RECHARGE_PER_ROUND, open: null, next: { leicht: seat, knifflig: seat, zeichnen: seat }, redo: [], asked: 0, last: null });

/** Baut den Lernteil aus der Option `optionId`; ohne brauchbaren Stoff `undefined`. */
export function buildRecharge(options: Options, optionId: string, seats: number, seed: string): RechargePart | undefined {
  const rng = Rng.fromSeed(seed, 'aufladen');
  const own = questionsFromOption({ [optionId]: options[optionId]!, antworten: MIXED_ANSWERS, ...(options.tippfehler ? { tippfehler: options.tippfehler } : {}) }, rng, optionId);
  if (!own) return undefined;
  const easy = own.questions.filter((q) => fitsAnswerMode(q, false)).map(({ typed: _typed, ...q }) => q);
  const tools: QuizQuestion[] = own.questions.filter((q) => q.typed);
  // Zu wenige mit Werkzeug: Dann ist „knifflig“ das Eintippen.
  const hard = tools.length >= 4 ? tools : own.questions.filter((q) => canTypeAnswer({ correct: q.options[q.correct]!, ...(q.tool ? { tool: q.tool } : {}), ...(q.aliases ? { aliases: q.aliases } : {}) })).map((q) => ({ ...q, typed: true }));
  const knifflig = hard.length >= 4 ? hard : [];
  if (easy.length + knifflig.length === 0) return undefined;
  const pools = { leicht: easy, knifflig, zeichnen: drawingTasks(rng) };
  return {
    name: own.name,
    pools,
    seats: Array.from({ length: seats }, (_, s) => freshSeat(s)),
    results: [],
    textLevel: options.tippfehler === undefined ? undefined : (options.tippfehler as TextTolerance),
    rng: rng.state,
  };
}

/** Eine neue Runde: Jeder Platz darf wieder laden. Eine offene Aufgabe bleibt stehen. */
export function newChargeRound(part: RechargePart): void {
  for (const seat of part.seats) seat.left = RECHARGE_PER_ROUND;
}

export const chargeLevels = (part: RechargePart): ChargeLevel[] => CHARGE_LEVELS.filter((level) => part.pools[level].length > 0);

const openQuestion = (part: RechargePart, seat: SeatId): QuizQuestion | null => {
  const open = part.seats[seat]?.open;
  return open ? (part.pools[open.level][open.index % part.pools[open.level].length] ?? null) : null;
};

/** Die Züge dieses Platzes rund ums Laden. Bei getippten Aufgaben steht ein Beispielzug da (`isChargeLegal` prüft). */
export function chargeMoves(part: RechargePart, seat: SeatId): ChargeMove[] {
  const state = part.seats[seat];
  if (!state) return [];
  const q = openQuestion(part, seat);
  if (q) return q.typed ? [{ type: 'chargeTyped', text: '?' }] : q.options.map((_, option): ChargeMove => ({ type: 'chargeAnswer', option }));
  return state.left > 0 ? chargeLevels(part).map((level): ChargeMove => ({ type: 'charge', level })) : [];
}

export function isChargeLegal(part: RechargePart, seat: SeatId, move: ChargeMove): boolean {
  const state = part.seats[seat];
  if (!state) return false;
  const q = openQuestion(part, seat);
  switch (move.type) {
    case 'charge':
      return !q && state.left > 0 && chargeLevels(part).includes(move.level);
    case 'chargeAnswer':
      return !!q && !q.typed && Number.isInteger(move.option) && move.option >= -1 && move.option < q.options.length;
    case 'chargeTyped':
      return !!q?.typed && isTypedText(move.text);
    case 'chargeBot':
      return !!q && ['easy', 'medium', 'hard'].includes(move.skill);
  }
}

/** Wendet einen erlaubten Zug auf `part` an (verändert ihn) und sagt, wie viel Vorrat er bringt. */
export function applyCharge(part: RechargePart, seat: SeatId, move: ChargeMove): { gain: number; right: boolean | null } {
  const state = part.seats[seat]!;
  if (move.type === 'charge') {
    const due = state.redo.findIndex((r) => r.level === move.level && state.asked >= r.after);
    let index: number;
    if (due >= 0) index = state.redo.splice(due, 1)[0]!.index;
    else {
      index = state.next[move.level];
      state.next[move.level] += part.seats.length;
    }
    state.open = { level: move.level, index };
    state.left--;
    state.asked++;
    state.last = null;
    return { gain: 0, right: null };
  }
  const { level, index } = state.open!;
  const q = openQuestion(part, seat)!;
  let right: boolean;
  let chosen: number;
  if (move.type === 'chargeAnswer') {
    chosen = move.option;
    right = chosen === q.correct;
  } else if (move.type === 'chargeTyped') {
    ({ right, option: chosen } = checkTyped(move.text, q, part.textLevel));
  } else {
    const rng = new Rng(part.rng);
    right = rng.chance(QUIZ_BOT_KNOWS[move.skill] - (level === 'knifflig' ? KNIFFLIG_PENALTY : 0));
    chosen = right ? q.correct : -1;
    part.rng = rng.state;
  }
  state.open = null;
  state.last = { level, question: q, chosen, right };
  if (!right) state.redo.push({ level, index, after: state.asked + REPEAT_AFTER });
  const trap = !right && q.traps?.[chosen] && q.traps[chosen] !== '-' ? q.traps[chosen] : undefined;
  // Selbst bewertete Zeichnungen sind kein Lernergebnis zum Stoff.
  if (!q.drawing && part.results.length < MAX_RESULTS) part.results.push({ row: q.id, seat, right, ...(trap ? { trap } : {}) });
  return { gain: right ? CHARGE_GAIN[level] : 0, right };
}

export function chargeView(part: RechargePart): RechargeView {
  return {
    name: part.name,
    levels: chargeLevels(part),
    seats: part.seats.map((state, seat) => {
      const q = openQuestion(part, seat);
      let current: RechargeSeatView['current'] = null;
      if (q && state.open) {
        if (q.typed) current = { ...redactTypedQuestion(q), level: state.open.level };
        else {
          const { info: _info, traps: _traps, aliases: _aliases, ...rest } = q;
          current = { ...rest, correct: -1, level: state.open.level };
        }
      }
      return { left: state.left, current, last: state.last };
    }),
    results: part.results,
    ...(part.textLevel ? { textLevel: part.textLevel } : {}),
  };
}

/** Ein möglicher Lernteil zu einer Sicht (für Bots): Lösungen geraten, der Rest Platzhalter. */
export function sampleCharge(view: RechargeView, rng: Rng): RechargePart {
  const probe: QuizQuestion = { id: 'probe', question: '?', options: ['?', '¿'], correct: 0 };
  const pools: Record<ChargeLevel, QuizQuestion[]> = { leicht: view.levels.includes('leicht') ? [probe] : [], knifflig: view.levels.includes('knifflig') ? [{ ...probe, typed: true }] : [], zeichnen: view.levels.includes('zeichnen') ? [{ ...probe, drawing: 'figur:rechteck(2; 1)' }] : [] };
  const seats = view.seats.map((seen, seat) => {
    const state: RechargeSeat = { ...freshSeat(seat), left: seen.left, last: seen.last };
    if (seen.current) {
      const { level, ...question } = seen.current;
      state.open = { level, index: pools[level].length };
      pools[level].push({ ...question, correct: rng.int(Math.max(1, question.options.length)) });
    }
    return state;
  });
  return { name: view.name, pools, seats, results: view.results, ...(view.textLevel ? { textLevel: view.textLevel } : {}), rng: rng.state };
}
