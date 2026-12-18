import { applyScaleOp, formatRational, isSolvedScale, MathError, MAX_SCALE_STEPS, scaleHint, scaleOpLabel, solvedScaleValue, type ScaleOp, type ScaleOpKind, type ScaleState } from '@brett-und-blatt/engine';

/*
 * Waage (#1779): Verlauf der Umformungen ohne Oberfläche. `lines[0]` ist die Ausgangsgleichung, jede weitere Zeile trägt den Schritt, der zu ihr führte.
 */

export interface ScaleLine {
  state: ScaleState;
  /** Der Schritt, der zu dieser Zeile führte (bei der ersten fehlt er). */
  op?: ScaleOp;
}

export type ScaleLines = readonly ScaleLine[];

export const MIN_STEP = 1;
export const MAX_STEP = 20;

export const currentState = (lines: ScaleLines): ScaleState => lines[lines.length - 1]!.state;

/** Steht noch eine Klammer da? Dann geht nur „Klammer ausmultiplizieren“ (und Seiten tauschen). */
export const hasParen = (state: ScaleState): boolean => Boolean(state.left.paren || state.right.paren);

/** Darf dieser Schritt mit der gewählten Zahl gewählt werden? (Mal und Teilen mit 1 ändern nichts; mit Klammer erst ausmultiplizieren.) */
export function opAllowed(kind: ScaleOpKind, n: number, state?: ScaleState): boolean {
  const open = state ? hasParen(state) : false;
  if (kind === 'expand') return open;
  if (open) return kind === 'swap';
  if (kind === 'mul' || kind === 'div') return n >= 2;
  return true;
}

export const makeOp = (kind: ScaleOpKind, n: number): ScaleOp => ({ kind, n });

/** Wendet einen Schritt an; null, wenn er nicht geht (zu viele Schritte, Zahlen zu groß). */
export function pushOp(lines: ScaleLines, op: ScaleOp): ScaleLines | null {
  if (lines.length > MAX_SCALE_STEPS) return null;
  try {
    return [...lines, { state: applyScaleOp(currentState(lines), op), op }];
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

/** Nimmt den letzten Schritt zurück (die Ausgangsgleichung bleibt). */
export const popOp = (lines: ScaleLines): ScaleLines => (lines.length > 1 ? lines.slice(0, -1) : lines);

export const isSolved = (lines: ScaleLines): boolean => isSolvedScale(currentState(lines));

/** Der Text, den das Werkzeug abgibt: die Lösung. */
export const submitText = (lines: ScaleLines): string => formatRational(solvedScaleValue(currentState(lines)));

/** Der Hinweis unter der Waage. */
export function scaleMessage(lines: ScaleLines, note: string): string {
  return note || scaleHint(currentState(lines));
}

export { scaleOpLabel };
