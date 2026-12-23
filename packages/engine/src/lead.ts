import { sameValue } from './canonical';
import type { Actor, SeatId } from './types';

/*
 * Leitung und Nachlese (#2346, Teil 1): gemeinsamer Baustein für Partien, die eine Lehrkraft bzw. die Raumleitung führt.
 *
 * - **Leitung.** Anhalten, Weiter und mehr Zeit macht die Spielleitung selbst. Frage überspringen, sofort auflösen und eine
 *   getippte Antwort gelten lassen oder streichen sind Systemzüge: Das Spiel nennt mit `GameModule.lead`, welche gerade gehen.
 *   So stehen sie in der Zugliste, werden nachgespielt wie jeder Zug, und kein Mensch kann sie als eigenen Zug schicken.
 * - **Nachlese „Das üben wir noch“.** Das Spiel meldet mit `GameModule.review` je aufgelöster Frage, wie es ausging; die
 *   Spielleitung fasst das erst nach Partieende zusammen, nur über die Menschen und ohne Plätze oder Namen. Gespeichert wird
 *   nichts zusätzlich: Alles entsteht aus Seed und Zugliste der Partie.
 */

/** Systemzüge der Leitung; jedes Spiel mit `lead` führt sie in seiner Zugart mit. */
export type LeadMove =
  | { type: 'solve' }
  | { type: 'skip' }
  | { type: 'judge'; seat: SeatId; ok: boolean }
  /** Nur mit `LeadHook.ownTime`: mehr Zeit als Teil des Spielstands. */
  | { type: 'extend' };

/** Was die Leitung der Spielleitung sagt. */
export type LeadCommand =
  | { kind: 'pause' }
  | { kind: 'resume' }
  | { kind: 'more' }
  | { kind: 'skip' }
  | { kind: 'reveal' }
  | { kind: 'judge'; seat: SeatId; ok: boolean };

/** Eine abgegebene Antwort, die die Leitung ändern kann. Nur für die Leitung, nie Teil einer Sicht. */
export interface LeadAnswer {
  seat: SeatId;
  ok: boolean;
  /** Was getippt wurde. */
  said?: string;
  question?: string;
  solution?: string;
}

export interface LeadHook<S> {
  /** Welche Leitungszüge gerade gehen. */
  moves(state: S): LeadMove[];
  /** Antworten, die sich gelten lassen oder streichen lassen (nur schon aufgelöste). */
  answers?(state: S): LeadAnswer[];
  /** Das Spiel rechnet „mehr Zeit“ selbst (`extend`), statt dass die Spielleitung ihre Wecker verschiebt. */
  ownTime?: boolean;
}

/** Was der Leitung gerade zur Wahl steht. */
export interface LeadState {
  paused: boolean;
  more: boolean;
  skip: boolean;
  reveal: boolean;
  answers: LeadAnswer[];
}

/** So viel Zeit gibt „Mehr Zeit“ jedes Mal dazu. */
export const LEAD_MORE_MS = 30_000;

export function isLeadMove(move: unknown): move is LeadMove {
  const type = (move as { type?: unknown } | null)?.type;
  return type === 'solve' || type === 'skip' || type === 'judge' || type === 'extend';
}

/** Für `isLegal` eines Spiels: Leitungszüge macht nur die Spielleitung, und nur, was `lead.moves` nennt. */
export function leadAllowed<S>(hook: LeadHook<S>, state: S, actor: Actor, move: LeadMove): boolean {
  return actor === 'system' && hook.moves(state).some((m) => sameValue(m, move));
}

export function leadMoveOf(command: LeadCommand): LeadMove | null {
  if (command.kind === 'reveal') return { type: 'solve' };
  if (command.kind === 'skip') return { type: 'skip' };
  if (command.kind === 'more') return { type: 'extend' };
  if (command.kind === 'judge') return { type: 'judge', seat: command.seat, ok: command.ok };
  return null;
}

export function describeLeadMove(move: LeadMove): string {
  if (move.type === 'solve') return 'Die Leitung löst auf';
  if (move.type === 'skip') return 'Die Leitung überspringt die Frage';
  if (move.type === 'extend') return 'Die Leitung gibt mehr Zeit';
  return move.ok ? 'Die Leitung lässt die Antwort gelten' : 'Die Leitung streicht die Antwort';
}

/** Die Züge „gelten lassen“ bzw. „streichen“ zu den änderbaren Antworten. */
export const judgeMoves = (answers: readonly LeadAnswer[]): LeadMove[] => answers.map((a) => ({ type: 'judge', seat: a.seat, ok: !a.ok }));

// ---------------------------------------------------------------- Nachlese

export type ReviewOutcome = 'right' | 'wrong' | 'skipped';

/** Eine aufgelöste Antwort auf eine Frage; `seat` null: die Frage als Ganzes (übersprungen, niemand hat geantwortet). */
export interface ReviewMark {
  key: string;
  question: string;
  answer: string;
  image?: string;
  seat: SeatId | null;
  outcome: ReviewOutcome;
}

/** Eine Zeile der Nachlese: zusammengefasst, ohne Plätze und Namen. */
export interface ReviewItem {
  question: string;
  answer: string;
  image?: string;
  wrong: number;
  skipped: number;
  total: number;
}

/** So viele Fragen zeigt die Nachlese höchstens. */
export const REVIEW_MAX = 8;

/** Fasst die Meldungen der Menschen zusammen: am häufigsten falsch oder offen zuerst; ganz Gewusstes fällt weg. */
export function buildReview(marks: readonly ReviewMark[], humans: ReadonlySet<SeatId>, max: number = REVIEW_MAX): ReviewItem[] {
  const byKey = new Map<string, ReviewItem>();
  for (const mark of marks) {
    if (mark.seat !== null && !humans.has(mark.seat)) continue;
    const item = byKey.get(mark.key) ?? { question: mark.question, answer: mark.answer, ...(mark.image ? { image: mark.image } : {}), wrong: 0, skipped: 0, total: 0 };
    item.total++;
    if (mark.outcome === 'wrong') item.wrong++;
    if (mark.outcome === 'skipped') item.skipped++;
    byKey.set(mark.key, item);
  }
  return [...byKey.values()]
    .filter((item) => item.wrong + item.skipped > 0)
    .sort((a, b) => b.wrong + b.skipped - (a.wrong + a.skipped) || b.wrong / b.total - a.wrong / a.total)
    .slice(0, max);
}
