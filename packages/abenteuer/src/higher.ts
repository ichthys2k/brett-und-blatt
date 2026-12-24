/**
 * Aufgaben für den Turm der Eule ab Klasse 9, je Klasse eine Kette von Rechenschritten:
 * 9 löst x² + 2px = r über die quadratische Ergänzung, 10 löst k · bˣ⁺ᶜ = m mit Teilen und Logarithmus,
 * 11 sucht die waagrechte Stelle einer Parabel (ableiten, dann die Gleichung lösen), 12 rechnet ein bestimmtes Integral
 * (aufleiten, Grenzen einsetzen), 13 die Länge eines Vielfachen eines Vektors. Reine Logik; der Stand ist ein Text mit „|“.
 */
import type { Rng } from '@brett-und-blatt/engine';

/**
 * `square` ergänzt zum Quadrat, `root` zieht die Wurzel, `log` holt den Exponenten herunter, `derive` leitet ab,
 * `integrate` leitet auf, `upper` und `lower` setzen die Grenzen ein, `squares` addiert die Quadrate, `times` vervielfacht.
 */
export type HigherOp = 'square' | 'root' | 'log' | 'div' | 'add' | 'derive' | 'integrate' | 'upper' | 'lower' | 'squares' | 'times';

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
/** Ableiten: f(x) = px² + qx + r mit f′(x) = 0 bei x = x0. Stufe 0 f, 1 „2px + q = 0“, 2 „2px = −q“. */
interface Slope {
  kind: 'd';
  stage: number;
  p: number;
  x0: number;
  r: number;
}
/** Integral von a bis b über c(m+1)·xᵐ. Stufe 0 Integral, 1 Stammfunktion, 2 noch „− F(a)“. */
interface Area {
  kind: 'i';
  stage: number;
  c: number;
  m: number;
  a: number;
  b: number;
}
/** Länge von k · (x|y|z) mit ganzzahligem Betrag. Stufe 0 Vektor, 1 Summe der Quadrate, 2 Betrag von (x|y|z). */
interface Length {
  kind: 'v';
  stage: number;
  k: number;
  x: number;
  y: number;
  z: number;
}
export type Higher = Square | Power | Slope | Area | Length;

const FIELDS = { q: ['p', 's'], e: ['k', 'b', 'c', 'n'], d: ['p', 'x0', 'r'], i: ['c', 'm', 'a', 'b'], v: ['k', 'x', 'y', 'z'] } as const;

export const writeHigher = (h: Higher): string => [h.kind, h.stage, ...FIELDS[h.kind].map((name) => (h as unknown as Record<string, number>)[name])].join('|');
export const readHigher = (text: string): Higher => {
  const [kind, ...rest] = text.split('|');
  const [stage, ...v] = rest.map(Number);
  const names = FIELDS[kind as Higher['kind']];
  return { kind, stage, ...Object.fromEntries(names.map((name, i) => [name, v[i]])) } as unknown as Higher;
};

const signed = (n: number): string => (n < 0 ? `−${-n}` : String(n));
const plus = (n: number): string => (n === 0 ? '' : n < 0 ? ` − ${-n}` : ` + ${n}`);
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const up = (text: string): string => [...text].map((ch) => (ch === '+' ? '⁺' : ch === '−' ? '⁻' : ch === 'x' ? 'ˣ' : (SUPER[Number(ch)] ?? ch))).join('');

/** „x²“, „6x“, „−x“ … je nach Beiwert und Hochzahl. */
const term = (c: number, m: number): string => `${c === 1 && m > 0 ? '' : c === -1 && m > 0 ? '−' : signed(c)}${m === 0 ? '' : m === 1 ? 'x' : `x${up(String(m))}`}`;
/** Ein weiterer Summand mit Vorzeichen. */
const more = (c: number, m: number): string => (c === 0 ? '' : `${c < 0 ? ' − ' : ' + '}${term(Math.abs(c), m)}`);
const vector = (h: Length): string => `(${signed(h.x)}|${signed(h.y)}|${signed(h.z)})`;
const sumOfSquares = (h: Length): number => h.x ** 2 + h.y ** 2 + h.z ** 2;

const power = (b: number, c: number): string => `${b}${up(`x${plus(c).replace(/ /g, '')}`)}`;

export function higherText(h: Higher): string {
  if (h.kind === 'q') {
    const square = `(x${plus(h.p)})²`;
    if (h.stage === 0) return `x²${plus(2 * h.p).replace(/(\d+)$/, '$1x')} = ${signed(h.s * h.s - h.p * h.p)}`;
    return h.stage === 1 ? `${square} = ${h.s * h.s}` : `x${plus(h.p)} = ±${h.s}`;
  }
  if (h.kind === 'd') {
    const q = -2 * h.p * h.x0;
    if (h.stage === 0) return `f(x) = ${term(h.p, 2)}${more(q, 1)}${more(h.r, 0)}`;
    return h.stage === 1 ? `${term(2 * h.p, 1)}${more(q, 0)} = 0` : `${term(2 * h.p, 1)} = ${signed(-q)}`;
  }
  if (h.kind === 'i') {
    const primitive = term(h.c, h.m + 1);
    if (h.stage === 0) return `∫ von ${h.a} bis ${h.b}: ${term(h.c * (h.m + 1), h.m)} dx`;
    return h.stage === 1 ? `F(x) = ${primitive}, von ${h.a} bis ${h.b}` : `${h.c * h.b ** (h.m + 1)} − F(${h.a})`;
  }
  if (h.kind === 'v') {
    const length = Math.sqrt(sumOfSquares(h));
    if (h.stage === 0) return `|${h.k === 1 ? '' : `${h.k} · `}${vector(h)}|`;
    return h.stage === 1 ? `${h.k === 1 ? '' : `${h.k} · `}√${sumOfSquares(h)}` : `${h.k} · ${length}`;
  }
  const value = h.b ** h.n;
  if (h.stage === 0) return `${h.k} · ${power(h.b, h.c)} = ${h.k * value}`;
  return h.stage === 1 ? `${power(h.b, h.c)} = ${value}` : `x${plus(h.c)} = ${h.n}`;
}

/** Wie viele Schritte noch fehlen. */
export function higherSteps(h: Higher): number {
  if (h.kind === 'q') return 3 - h.stage - (h.p === 0 && h.stage === 2 ? 1 : 0);
  if (h.kind === 'd') return 3 - h.stage;
  if (h.kind === 'i') return (h.a === 0 ? 2 : 3) - h.stage;
  if (h.kind === 'v') return (h.k === 1 ? 2 : 3) - h.stage;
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
  if (h.kind === 'd') {
    const q = -2 * h.p * h.x0;
    if (op === 'derive' && h.stage === 0) return { next: { ...h, stage: 1 }, expected: 2 * h.p, question: `f′(x) = ?x${more(q, 0)}` };
    if (op === 'add' && h.stage === 1 && value === -q) return { next: { ...h, stage: 2 }, expected: -q, question: `${term(2 * h.p, 1)} = ?` };
    if (op === 'div' && h.stage === 2 && value === 2 * h.p) return { next: null, expected: h.x0, question: 'x = ?' };
    return null;
  }
  if (h.kind === 'i') {
    const top = h.c * h.b ** (h.m + 1);
    if (op === 'integrate' && h.stage === 0) return { next: { ...h, stage: 1 }, expected: h.c, question: `F(x) = ?x${up(String(h.m + 1))}` };
    if (op === 'upper' && h.stage === 1) return { next: h.a === 0 ? null : { ...h, stage: 2 }, expected: top, question: `F(${h.b}) = ?` };
    if (op === 'lower' && h.stage === 2) return { next: null, expected: top - h.c * h.a ** (h.m + 1), question: 'Integral = ?' };
    return null;
  }
  if (h.kind === 'v') {
    const length = Math.sqrt(sumOfSquares(h));
    if (op === 'squares' && h.stage === 0) return { next: { ...h, stage: 1 }, expected: sumOfSquares(h), question: 'x² + y² + z² = ?' };
    if (op === 'root' && h.stage === 1) return { next: h.k === 1 ? null : { ...h, stage: 2 }, expected: length, question: `√${sumOfSquares(h)} = ?` };
    if (op === 'times' && h.stage === 2 && value === h.k) return { next: null, expected: h.k * length, question: `${h.k} · ${length} = ?` };
    return null;
  }
  if (op === 'div' && h.stage === 0 && value === h.k) return { next: { ...h, stage: 1 }, expected: h.b ** h.n, question: `${power(h.b, h.c)} = ?` };
  if (op === 'log' && h.stage === 1) return { next: h.c === 0 ? null : { ...h, stage: 2 }, expected: h.n, question: h.c === 0 ? 'x = ?' : `x${plus(h.c)} = ?` };
  if (op === 'add' && h.stage === 2 && value === -h.c) return { next: null, expected: h.n - h.c, question: 'x = ?' };
  return null;
}

/** Drei Zahlen, deren Quadratsumme eine Quadratzahl ist (Beträge 3, 7, 9, 9, 11, 11, 13). */
const QUADRUPLES: readonly (readonly [number, number, number])[] = [[1, 2, 2], [2, 3, 6], [1, 4, 8], [4, 4, 7], [2, 6, 9], [6, 6, 7], [3, 4, 12]];

/**
 * Eine neue Aufgabe. Die zwei Zahlen begrenzen je Klasse: 9 Wurzel und Verschiebung, 10 Hochzahl und Verschiebung,
 * 11 Streckfaktor und Stelle, 12 Beiwert und obere Grenze, 13 Vektorauswahl und Vielfaches.
 */
export function randomHigher(rng: Rng, grade: 9 | 10 | 11 | 12 | 13, [size, shift]: [number, number]): Higher {
  const nonZero = (limit: number): number => (rng.int(limit) + 1) * (rng.chance(0.5) ? 1 : -1);
  if (grade === 9) return { kind: 'q', stage: 0, p: nonZero(shift), s: 2 + rng.int(size - 1) };
  if (grade === 11) return { kind: 'd', stage: 0, p: 1 + rng.int(size), x0: nonZero(shift), r: rng.int(11) - 5 };
  if (grade === 12) {
    const b = 2 + rng.int(shift - 1);
    // Auf dem untersten Stockwerk beginnt das Integral bei 0.
    return { kind: 'i', stage: 0, c: 1 + rng.int(size), m: 1 + rng.int(2), a: size === 2 ? 0 : rng.int(b - 1), b };
  }
  if (grade === 13) {
    const [x, y, z] = rng.shuffle(rng.pick(QUADRUPLES.slice(0, size)).map((n) => (rng.chance(0.4) ? -n : n)));
    return { kind: 'v', stage: 0, k: 1 + rng.int(shift), x: x!, y: y!, z: z! };
  }
  const b = rng.pick([2, 2, 3, 10]);
  // Zehnerpotenzen und Dreierpotenzen bleiben klein genug zum Kopfrechnen.
  const max = Math.min(size, b === 2 ? size : b === 3 ? 4 : 3);
  return { kind: 'e', stage: 0, k: rng.pick([2, 3, 5]), b, c: shift === 0 ? 0 : nonZero(shift), n: 1 + rng.int(max) };
}
