/**
 * Gleichungen für den Turm der Eule ab Klasse 7: a·x + b = c·x + d mit ganzen Zahlen.
 * Eine Karte formt beide Seiten um; gelöst ist, wenn x allein steht. Reine Logik, als Text „a|b|c|d“ gespeichert.
 */
import type { Rng } from '@brett-und-blatt/engine';

export interface Equation {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** `add` zählt eine Zahl auf beiden Seiten dazu, `addx` ein Vielfaches von x, `div` teilt beide Seiten. */
export type EquationOp = 'add' | 'addx' | 'div';

export const writeEquation = ({ a, b, c, d }: Equation): string => `${a}|${b}|${c}|${d}`;
export const readEquation = (text: string): Equation => {
  const [a, b, c, d] = text.split('|').map(Number);
  return { a: a!, b: b!, c: c!, d: d! };
};

const signed = (n: number): string => (n < 0 ? `−${-n}` : String(n));
const xTerm = (a: number): string => (a === 1 ? 'x' : a === -1 ? '−x' : `${signed(a)}x`);
const side = (x: string, n: number, hasX: boolean): string => {
  if (!hasX) return signed(n);
  if (n === 0 && x !== '') return x;
  return `${x} ${n < 0 ? '−' : '+'} ${Math.abs(n)}`;
};

export const equationText = ({ a, b, c, d }: Equation): string => `${side(xTerm(a), b, a !== 0)} = ${side(xTerm(c), d, c !== 0)}`;

/** Wie die Umformung auf der Karte steht, z. B. „− 4“, „+ 2x“, „÷ 3“. */
export const operationText = (op: EquationOp, k: number): string =>
  op === 'div' ? `÷ ${k}` : `${k < 0 ? '−' : '+'} ${op === 'add' ? Math.abs(k) : Math.abs(k) === 1 ? 'x' : `${Math.abs(k)}x`}`;

export const isSolved = ({ a, b, c }: Equation): boolean => a === 1 && b === 0 && c === 0;

/** Wie viele Arten von Schritten noch fehlen; für den Balken. */
export const equationSteps = ({ a, b, c }: Equation): number => Number(c !== 0) + Number(b !== 0) + Number(a !== 1);

export interface Transformation {
  next: Equation;
  /** Die Zahl, die man selbst ausrechnet. */
  expected: number;
  /** Die neue Gleichung mit „?“ an der Stelle dieser Zahl. */
  question: string;
}

/** Die Umformung, wenn sie näher ans Ziel führt; sonst `null`. */
export function transform(eq: Equation, op: EquationOp, k: number): Transformation | null {
  const { a, b, c, d } = eq;
  if (op === 'add') {
    if (b === 0 || Math.abs(b + k) >= Math.abs(b)) return null;
    const next = { a, b: b + k, c, d: d + k };
    const text = equationText({ ...next, d: 0 });
    const right = c === 0 ? '?' : `${xTerm(c)} + ?`;
    return { next, expected: next.d, question: `${text.slice(0, text.indexOf(' = '))} = ${right}` };
  }
  if (op === 'addx') {
    // x bleibt nur links übrig.
    if (c === 0 || k >= 0 || c + k < 0 || a + k < 1) return null;
    const next = { a: a + k, b, c: c + k, d };
    const text = equationText({ ...next, a: 1 });
    return { next, expected: next.a, question: `?${text}` };
  }
  if (b !== 0 || c !== 0 || k < 2 || a % k !== 0 || d % k !== 0) return null;
  const next = { a: a / k, b: 0, c: 0, d: d / k };
  return { next, expected: next.d, question: `${xTerm(next.a)} = ?` };
}

/** Eine neue Gleichung. `solution` und `size` begrenzen die Lösung und die Zahlen; `both`: x auf beiden Seiten. */
export function randomEquation(rng: Rng, [solution, size]: [number, number], both: boolean): Equation {
  const nonZero = (limit: number): number => (rng.int(limit) + 1) * (rng.chance(0.5) ? 1 : -1);
  const x = nonZero(solution);
  const b = nonZero(size);
  const left = rng.pick([2, 3, 4, 5]);
  const c = both ? rng.pick([1, 2, 3]) : 0;
  const a = left + c;
  return { a, b, c, d: (a - c) * x + b };
}
