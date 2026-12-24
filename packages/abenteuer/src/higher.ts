/**
 * Gleichungen für den Turm der Eule in Klasse 9 und 10. Klasse 9 löst x² + 2px = r über die quadratische Ergänzung,
 * Klasse 10 löst k · bˣ⁺ᶜ = m mit Teilen und Logarithmus. Reine Logik; der Stand ist ein Text mit „|“.
 */
import type { Rng } from '@brett-und-blatt/engine';

/** `square` ergänzt zum Quadrat, `root` zieht die Wurzel, `log` holt den Exponenten herunter. */
export type HigherOp = 'square' | 'root' | 'log' | 'div' | 'add';

/** Quadratisch: Stufe 0 „x² + 2px = r“, 1 „(x + p)² = s²“, 2 „x + p = ±s“. */
interface Square {
  kind: 'q';
  stage: number;
  p: number;
  s: number;
}
/** Exponentiell: Stufe 0 „k · b^(x+c) = k · bⁿ“, 1 „x + c = n“ folgt aus 0 nach dem Teilen und dem Logarithmus. */
interface Power {
  kind: 'e';
  stage: number;
  k: number;
  b: number;
  c: number;
  n: number;
}
export type Higher = Square | Power;

export const writeHigher = (h: Higher): string => (h.kind === 'q' ? `q|${h.stage}|${h.p}|${h.s}` : `e|${h.stage}|${h.k}|${h.b}|${h.c}|${h.n}`);
export const readHigher = (text: string): Higher => {
  const [kind, ...rest] = text.split('|');
  const [stage, ...v] = rest.map(Number);
  return kind === 'q' ? { kind: 'q', stage: stage!, p: v[0]!, s: v[1]! } : { kind: 'e', stage: stage!, k: v[0]!, b: v[1]!, c: v[2]!, n: v[3]! };
};

const signed = (n: number): string => (n < 0 ? `−${-n}` : String(n));
const plus = (n: number): string => (n === 0 ? '' : n < 0 ? ` − ${-n}` : ` + ${n}`);
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const up = (text: string): string => [...text].map((ch) => (ch === '+' ? '⁺' : ch === '−' ? '⁻' : ch === 'x' ? 'ˣ' : (SUPER[Number(ch)] ?? ch))).join('');

const power = (b: number, c: number): string => `${b}${up(`x${plus(c).replace(/ /g, '')}`)}`;

export function higherText(h: Higher): string {
  if (h.kind === 'q') {
    const square = `(x${plus(h.p)})²`;
    if (h.stage === 0) return `x²${plus(2 * h.p).replace(/(\d+)$/, '$1x')} = ${signed(h.s * h.s - h.p * h.p)}`;
    return h.stage === 1 ? `${square} = ${h.s * h.s}` : `x${plus(h.p)} = ±${h.s}`;
  }
  const value = h.b ** h.n;
  if (h.stage === 0) return `${h.k} · ${power(h.b, h.c)} = ${h.k * value}`;
  return h.stage === 1 ? `${power(h.b, h.c)} = ${value}` : `x${plus(h.c)} = ${h.n}`;
}

/** Wie viele Schritte noch fehlen. */
export function higherSteps(h: Higher): number {
  if (h.kind === 'q') return 3 - h.stage - (h.p === 0 && h.stage === 2 ? 1 : 0);
  return Number(h.stage === 0 && h.k !== 1) + Number(h.stage < 2) + Number(h.c !== 0);
}

export interface HigherTransformation {
  /** `null`: gelöst. */
  next: Higher | null;
  expected: number;
  question: string;
}

/** Die Umformung, wenn sie jetzt dran ist; sonst `null`. `value` ist beim Teilen und Addieren die Zahl der Karte. */
export function higherStep(h: Higher, op: HigherOp, value: number): HigherTransformation | null {
  if (h.kind === 'q') {
    if (op === 'square' && h.stage === 0) return { next: { ...h, stage: 1 }, expected: h.s * h.s, question: `(x${plus(h.p)})² = ?` };
    if (op === 'root' && h.stage === 1) return { next: { ...h, stage: 2 }, expected: h.s, question: `x${plus(h.p)} = ±?` };
    if (op === 'add' && h.stage === 2 && value === -h.p) return { next: null, expected: h.s - h.p, question: 'größere Lösung x = ?' };
    return null;
  }
  if (op === 'div' && h.stage === 0 && value === h.k) return { next: { ...h, stage: 1 }, expected: h.b ** h.n, question: `${power(h.b, h.c)} = ?` };
  if (op === 'log' && h.stage === 1) return { next: h.c === 0 ? null : { ...h, stage: 2 }, expected: h.n, question: h.c === 0 ? 'x = ?' : `x${plus(h.c)} = ?` };
  if (op === 'add' && h.stage === 2 && value === -h.c) return { next: null, expected: h.n - h.c, question: 'x = ?' };
  return null;
}

/** Eine neue Aufgabe; `[size, shift]` begrenzen Wurzel bzw. Exponent und die Verschiebung. */
export function randomHigher(rng: Rng, grade: 9 | 10, [size, shift]: [number, number]): Higher {
  const nonZero = (limit: number): number => (rng.int(limit) + 1) * (rng.chance(0.5) ? 1 : -1);
  if (grade === 9) return { kind: 'q', stage: 0, p: nonZero(shift), s: 2 + rng.int(size - 1) };
  const b = rng.pick([2, 2, 3, 10]);
  // Zehnerpotenzen und Dreierpotenzen bleiben klein genug zum Kopfrechnen.
  const max = Math.min(size, b === 2 ? size : b === 3 ? 4 : 3);
  return { kind: 'e', stage: 0, k: rng.pick([2, 3, 5]), b, c: shift === 0 ? 0 : nonZero(shift), n: 1 + rng.int(max) };
}
