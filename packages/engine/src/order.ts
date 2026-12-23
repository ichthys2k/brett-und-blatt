import { mathToPlain } from './anki/math';
import type { Rng } from './random';
import { sentenceDigest } from './sentence/tool';

/*
 * Frageform „Reihenfolge legen“ (Sortieren, #2297): 3 bis 6 Teile in die richtige Reihenfolge bringen. Reine Logik für Spiele und
 * Lernschicht. Die Lösung ist der Text `A → B → C`; das Antwort-Werkzeug `reihenfolge([…])` trägt nur die **gemischten** Teile,
 * keine Lösung und keine Prüfsumme davon. Die Abgabe besteht aus dem lesbaren Anfang der gelegten Reihenfolge und ihrer Prüfsumme
 * (höchstens 40 Zeichen, wie beim Werkzeug `satz`); `checkTypedAnswer` vergleicht die Prüfsumme mit der Lösung.
 */

export const ORDER_MIN = 3;
export const ORDER_MAX = 6;
/** So lang darf ein Teil sein, und so lang dürfen alle zusammen (samt Pfeilen) sein – eine Antwort der Lernschicht fasst 200 Zeichen. */
export const ORDER_PART_MAX = 60;
export const ORDER_ANSWER_MAX = 200;
export const ORDER_SEPARATOR = ' → ';
const SHOWN = 28;

export const orderAnswer = (parts: readonly string[]): string => parts.join(ORDER_SEPARATOR);

/** Deutsche Meldung, warum sich die Teile (in richtiger Reihenfolge) nicht legen lassen; null, wenn sie taugen. */
export function orderProblem(parts: readonly string[]): string | null {
  if (parts.length < ORDER_MIN || parts.length > ORDER_MAX) return `Reihenfolge: ${ORDER_MIN} bis ${ORDER_MAX} Teile.`;
  if (parts.some((p) => !p.trim() || p !== p.trim())) return 'Reihenfolge: Kein Teil darf leer sein.';
  if (parts.some((p) => p.length > ORDER_PART_MAX)) return `Reihenfolge: höchstens ${ORDER_PART_MAX} Zeichen je Teil.`;
  if (parts.some((p) => p.includes('→') || p.includes(' / '))) return 'Reihenfolge: „→“ und „ / “ dürfen in den Teilen nicht vorkommen.';
  if (new Set(parts).size !== parts.length) return 'Reihenfolge: Jeder Teil darf nur einmal vorkommen.';
  if (orderAnswer(parts).length > ORDER_ANSWER_MAX) return `Reihenfolge: zusammen höchstens ${ORDER_ANSWER_MAX} Zeichen.`;
  return null;
}

/** Alle Reihenfolgen; die erste ist die gegebene. */
function permutations<T>(list: readonly T[]): T[][] {
  if (list.length <= 1) return [[...list]];
  return list.flatMap((head, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [head, ...rest]));
}

/** Gemischte Teile; nie in der richtigen Reihenfolge. */
export function shuffleOrder(parts: readonly string[], rng: Rng): string[] {
  return rng.pick(permutations(parts).slice(1));
}

/** Falsche Reihenfolgen als Auswahlantworten. */
export function wrongOrders(parts: readonly string[], rng: Rng, count = 3): string[] {
  return rng.shuffle(permutations(parts).slice(1)).slice(0, count).map(orderAnswer);
}

/** Der Werkzeug-Aufruf mit den schon gemischten Teilen. */
export const orderToolCode = (mixed: readonly string[]): string => `reihenfolge(${JSON.stringify(mixed)})`;

export const isOrderTool = (spec: string | undefined): boolean => /^reihenfolge\(/.test((spec ?? '').trim());

export interface OrderTask {
  /** Die Teile in gemischter Reihenfolge, wie sie angezeigt werden. */
  parts: string[];
}

/** Liest einen Aufruf `reihenfolge([…])`; eine deutsche Meldung, wenn er nicht taugt. */
export function buildOrderTask(spec: string): OrderTask | string {
  const bad = 'Werkzeug reihenfolge: keine lesbare Liste.';
  const m = /^reihenfolge\((\[[\s\S]*\])\)$/.exec(spec.trim());
  if (!m) return bad;
  let parts: unknown;
  try {
    parts = JSON.parse(m[1]!);
  } catch {
    return bad;
  }
  if (!Array.isArray(parts) || !parts.every((p): p is string => typeof p === 'string')) return bad;
  return orderProblem(parts) ?? { parts };
}

/** Was das Werkzeug abgibt: die gelegte Reihenfolge, lesbar angefangen, mit Prüfsumme des Ganzen. */
export function orderSubmit(chosen: readonly string[]): string {
  const answer = orderAnswer(chosen);
  const plain = mathToPlain(answer);
  const shown = plain.length > SHOWN ? `${plain.slice(0, SHOWN - 1).trimEnd()}…` : plain;
  return `${shown} ⟨${sentenceDigest(answer)}⟩`;
}

/** Die ganze gelegte Reihenfolge zu einer Abgabe (etwa für die Anzeige bei der Leitung); null, wenn der Text keine ist. */
export function orderOfSubmission(mixed: readonly string[], submitted: string): string[] | null {
  if (mixed.length > ORDER_MAX) return null;
  return permutations(mixed).find((order) => orderSubmit(order) === submitted) ?? null;
}
