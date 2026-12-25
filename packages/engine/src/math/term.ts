/*
 * Terme vergleichen (#1728/#1729): liest Terme mit Buchstaben (auch mehrere Variablen, Malpunkt weggelassen: `2x`, `(a+b)(a-b)`, `x²`),
 * bringt Polynome in eine Normalform (ausmultipliziert, zusammengefasst, geordnet) und prüft, ob zwei Terme gleichwertig sind. Was
 * kein Polynom ist (Division durch Variablen, Wurzeln aus Variablen, Beträge), vergleicht ein Stichprobentest an festen Werten.
 * Kein `eval`; Beiträge von Schülerinnen und Schülern laufen auch auf dem Server.
 */
import { add, div, eq, formatRational, fromDecimal, MathError, mul, neg, ONE, rat, toNumber, ZERO, type Rational } from './rational';

// ---------------------------------------------------------------- Lesen

type Tok = { t: 'num'; v: string } | { t: 'var'; v: string } | { t: 'fn'; v: string } | { t: 'op'; v: string };

export type TermAst =
  | { t: 'num'; v: Rational }
  | { t: 'var'; n: string }
  | { t: 'neg'; a: TermAst }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: TermAst; b: TermAst }
  | { t: 'fn'; name: 'sqrt' | 'abs' | 'ln'; a: TermAst };

const SUPERSCRIPT: Record<string, string> = { '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6' };

/** Grenzen des Lesers: Längere oder tiefer verschachtelte Terme gelten als nicht lesbar (`MathError`, nie ein Stapelüberlauf). */
const MAX_TERM_LENGTH = 2000;
const MAX_TERM_TOKENS = 600;
const MAX_TERM_DEPTH = 120;

function tokenize(source: string): Tok[] {
  if (source.length > MAX_TERM_LENGTH) throw new MathError('Term zu lang');
  const out: Tok[] = [];
  const text = source.replace(/[−–]/g, '-');
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^\d+(?:[.,]\d+)?/.exec(text.slice(i));
    if (num) {
      out.push({ t: 'num', v: num[0] });
      i += num[0].length;
      continue;
    }
    const fn = /^(sqrt|wurzel|abs|ln)(?=\s*\()/i.exec(text.slice(i));
    if (fn) {
      out.push({ t: 'fn', v: fn[1]!.toLowerCase() });
      i += fn[0].length;
      continue;
    }
    if (/[A-Za-z]/.test(c)) {
      out.push({ t: 'var', v: c });
      i++;
      continue;
    }
    if (SUPERSCRIPT[c]) {
      out.push({ t: 'op', v: '^' }, { t: 'num', v: SUPERSCRIPT[c]! });
      i++;
      continue;
    }
    if ('+-*/^()'.includes(c)) out.push({ t: 'op', v: c });
    else if ('·⋅×'.includes(c)) out.push({ t: 'op', v: '*' });
    else if (c === ':') out.push({ t: 'op', v: '/' });
    else if (c === '√') out.push({ t: 'fn', v: 'sqrt' });
    else throw new MathError(`Unbekanntes Zeichen „${c}“`);
    i++;
  }
  return out;
}

class TermParser {
  private i = 0;
  private depth = 0;
  constructor(private readonly tokens: Tok[]) {}
  /** Zählt die Verschachtelung (Klammern, Vorzeichen, Hochzahlen, Funktionen) und bricht bei zu tiefen Termen ab. */
  private nested<T>(read: () => T): T {
    if (++this.depth > MAX_TERM_DEPTH) throw new MathError('Term zu tief verschachtelt');
    try {
      return read();
    } finally {
      this.depth--;
    }
  }
  private peek = (): Tok | undefined => this.tokens[this.i];
  private isOp = (...ops: string[]): boolean => {
    const t = this.peek();
    return t?.t === 'op' && ops.includes(t.v);
  };
  done = (): boolean => this.i >= this.tokens.length;

  expr(): TermAst {
    let a = this.term();
    while (this.isOp('+', '-')) {
      const op = (this.tokens[this.i++] as { v: string }).v === '+' ? '+' : '-';
      a = { t: 'bin', op, a, b: this.term() };
    }
    return a;
  }
  term(): TermAst {
    let a = this.unary();
    for (;;) {
      if (this.isOp('*', '/')) {
        const op = (this.tokens[this.i++] as { v: string }).v === '*' ? '*' : '/';
        a = { t: 'bin', op, a, b: this.unary() };
      } else if (this.startsFactor()) a = { t: 'bin', op: '*', a, b: this.power() };
      else return a;
    }
  }
  /** Weggelassener Malpunkt: „2x“, „x(y+1)“, „(a+b)(a−b)“, „3√2“. */
  private startsFactor(): boolean {
    const t = this.peek();
    return !!t && (t.t === 'num' || t.t === 'var' || t.t === 'fn' || (t.t === 'op' && t.v === '('));
  }
  unary(): TermAst {
    if (this.isOp('-')) {
      this.i++;
      return { t: 'neg', a: this.nested(() => this.unary()) };
    }
    if (this.isOp('+')) {
      this.i++;
      return this.nested(() => this.unary());
    }
    return this.power();
  }
  power(): TermAst {
    const a = this.atom();
    if (this.isOp('^')) {
      this.i++;
      return { t: 'bin', op: '^', a, b: this.nested(() => this.exponent()) };
    }
    return a;
  }
  private exponent(): TermAst {
    if (this.isOp('-')) {
      this.i++;
      return { t: 'neg', a: this.nested(() => this.exponent()) };
    }
    if (this.isOp('+')) this.i++;
    return this.power();
  }
  atom(): TermAst {
    const t = this.tokens[this.i++];
    if (!t) throw new MathError('Term endet zu früh');
    if (t.t === 'num') return { t: 'num', v: fromDecimal(t.v) };
    if (t.t === 'var') return { t: 'var', n: t.v };
    if (t.t === 'fn') {
      const name = t.v === 'wurzel' ? 'sqrt' : (t.v as 'sqrt' | 'abs' | 'ln');
      // „√2“ ohne Klammer gilt für die nächste Zahl oder den nächsten Buchstaben.
      return { t: 'fn', name, a: this.nested(() => this.atom()) };
    }
    if (t.v === '(') {
      const e = this.nested(() => this.expr());
      if (!this.isOp(')')) throw new MathError('„)“ erwartet');
      this.i++;
      return e;
    }
    throw new MathError(`„${t.v}“ steht an falscher Stelle`);
  }
}

/** Liest einen Term; wirft `MathError`. */
export function parseTerm(source: string): TermAst {
  const tokens = tokenize(source);
  if (tokens.length > MAX_TERM_TOKENS) throw new MathError('Term zu lang');
  const p = new TermParser(tokens);
  const e = p.expr();
  if (!p.done()) throw new MathError('Term nicht vollständig lesbar');
  return e;
}

// ---------------------------------------------------------------- Polynome

/** Ein Polynom: Einzelglieder (Monom → Beiwert); Monom als sortierte Hochzahlen je Variable, z. B. `a2b1`. */
export type Poly = Map<string, Rational>;

export class NotPolynomial extends MathError {}

/**
 * Der Term ist zu groß zum Ausmultiplizieren: zu viele Glieder, zu hoher Grad oder zu viele Rechenschritte. Kein `NotPolynomial`:
 * Ein solcher Term wird nicht ersatzweise an Stichproben verglichen, er gilt als nicht gleichwertig.
 */
export class PolyTooLarge extends MathError {}

/**
 * Rechenbudget fürs Ausmultiplizieren. Terme aus der Schule (Binome, drei Klammern, Hochzahlen bis 12 mit zwei, drei Variablen)
 * brauchen einen Bruchteil davon; die Grenzen halten die Rechenzeit auch bei eigens gebauten Eingaben bei wenigen Millisekunden.
 */
export interface PolyBudget {
  /** Verbleibende Produkte einzelner Glieder, über alle Terme eines Vergleichs zusammen. */
  steps: number;
}
const POLY_MAX_STEPS = 6000;
const POLY_MAX_TERMS = 400;
const POLY_MAX_DEGREE = 60;
export const polyBudget = (): PolyBudget => ({ steps: POLY_MAX_STEPS });

const CONST = '';
const monoOf = (m: string): Record<string, number> => {
  const out: Record<string, number> = Object.create(null) as Record<string, number>;
  for (const [, v, e] of m.matchAll(/([A-Za-z])(\d+)/g)) out[v!] = Number(e);
  return out;
};
const monoKey = (m: Record<string, number>): string =>
  Object.keys(m)
    .filter((v) => m[v]! > 0)
    .sort()
    .map((v) => `${v}${m[v]}`)
    .join('');

function polyAdd(a: Poly, b: Poly, sign: 1 | -1 = 1): Poly {
  const out = new Map(a);
  for (const [k, c] of b) {
    const v = add(out.get(k) ?? ZERO, sign === 1 ? c : neg(c));
    if (v.n === 0) out.delete(k);
    else out.set(k, v);
  }
  return out;
}

function polyMul(a: Poly, b: Poly, budget: PolyBudget = polyBudget()): Poly {
  const out: Poly = new Map();
  budget.steps -= a.size * b.size;
  if (budget.steps < 0) throw new PolyTooLarge('Term zu groß zum Ausmultiplizieren');
  const right = [...b].map(([kb, cb]) => [Object.entries(monoOf(kb)), cb] as const);
  for (const [ka, ca] of a) {
    const left = monoOf(ka);
    for (const [mb, cb] of right) {
      const m = { ...left };
      let degree = 0;
      for (const [v, e] of mb) m[v] = (m[v] ?? 0) + e;
      for (const v in m) degree += m[v]!;
      if (degree > POLY_MAX_DEGREE) throw new PolyTooLarge('Hochzahlen zu groß');
      const key = monoKey(m);
      const v = add(out.get(key) ?? ZERO, mul(ca, cb));
      if (v.n === 0) out.delete(key);
      else out.set(key, v);
    }
    if (out.size > POLY_MAX_TERMS) throw new PolyTooLarge('Term hat zu viele Glieder');
  }
  return out;
}

const constPoly = (c: Rational): Poly => (c.n === 0 ? new Map() : new Map([[CONST, c]]));
const asConstant = (p: Poly): Rational | null => (p.size === 0 ? ZERO : p.size === 1 && p.has(CONST) ? p.get(CONST)! : null);

/** Normalform eines Terms als Polynom; `NotPolynomial`, wenn er keines ist. */
export function toPoly(e: TermAst, budget: PolyBudget = polyBudget()): Poly {
  switch (e.t) {
    case 'num':
      return constPoly(e.v);
    case 'var':
      return new Map([[`${e.n}1`, ONE]]);
    case 'neg':
      return polyAdd(new Map(), toPoly(e.a, budget), -1);
    case 'fn':
      throw new NotPolynomial('Funktion im Term');
    case 'bin': {
      if (e.op === '+') return polyAdd(toPoly(e.a, budget), toPoly(e.b, budget));
      if (e.op === '-') return polyAdd(toPoly(e.a, budget), toPoly(e.b, budget), -1);
      if (e.op === '*') return polyMul(toPoly(e.a, budget), toPoly(e.b, budget), budget);
      if (e.op === '/') {
        const d = asConstant(toPoly(e.b, budget));
        if (!d || d.n === 0) throw new NotPolynomial('Division durch einen Term mit Variablen');
        return polyMul(toPoly(e.a, budget), constPoly(div(ONE, d)), budget);
      }
      const x = asConstant(toPoly(e.b, budget));
      if (!x || x.d !== 1 || x.n < 0 || x.n > 12) throw new NotPolynomial('Hochzahl kein kleiner natürlicher Wert');
      let out: Poly = constPoly(ONE);
      const base = toPoly(e.a, budget);
      for (let i = 0; i < x.n; i++) out = polyMul(out, base, budget);
      return out;
    }
  }
}

const degreeOf = (k: string): number => Object.values(monoOf(k)).reduce((s, e) => s + e, 0);

/** Bei gleichem Grad zuerst das Glied mit der höheren Hochzahl der alphabetisch früheren Variable (a² vor ab vor b²). */
function lexOrder(a: string, b: string): number {
  const x = monoOf(a);
  const y = monoOf(b);
  for (const v of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) {
    const d = (y[v] ?? 0) - (x[v] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Glieder von hoch nach niedrig: erst nach Gesamtgrad, dann alphabetisch nach Variablen. */
function orderedTerms(p: Poly): [string, Rational][] {
  return [...p].sort(([a], [b]) => degreeOf(b) - degreeOf(a) || lexOrder(a, b));
}

/** Normalform als Text, z. B. `a^2 + 2ab + b^2`; „0“ für das Nullpolynom. */
export function polyToString(p: Poly): string {
  if (p.size === 0) return '0';
  let out = '';
  for (const [k, c] of orderedTerms(p)) {
    const vars = Object.entries(monoOf(k))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([v, e]) => (e === 1 ? v : `${v}^${e}`))
      .join('');
    const abs = c.n < 0 ? neg(c) : c;
    const coef = vars && eq(abs, ONE) ? '' : formatRational(abs, 'bruch');
    const piece = coef && c.d > 1 && vars ? `(${coef})${vars}` : `${coef}${vars}`;
    out += out ? (c.n < 0 ? ' - ' : ' + ') : c.n < 0 ? '-' : '';
    out += piece;
  }
  return out;
}

/** Normalform eines Polynom-Terms als Text oder null (kein Polynom, nicht lesbar). */
export function normalForm(source: string): string | null {
  try {
    return polyToString(toPoly(parseTerm(source)));
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

const polyEq = (a: Poly, b: Poly): boolean => a.size === b.size && [...a].every(([k, c]) => b.has(k) && eq(c, b.get(k)!));

// ---------------------------------------------------------------- Stichproben

function evalAt(e: TermAst, env: Record<string, number>): number {
  switch (e.t) {
    case 'num':
      return toNumber(e.v);
    case 'var':
      return env[e.n] ?? NaN;
    case 'neg':
      return -evalAt(e.a, env);
    case 'fn': {
      const x = evalAt(e.a, env);
      return e.name === 'sqrt' ? Math.sqrt(x) : e.name === 'abs' ? Math.abs(x) : Math.log(x);
    }
    case 'bin': {
      const a = evalAt(e.a, env);
      const b = evalAt(e.b, env);
      return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : e.op === '/' ? a / b : a ** b;
    }
  }
}

function termVariables(e: TermAst, out = new Set<string>()): Set<string> {
  if (e.t === 'var') out.add(e.n);
  else if (e.t === 'neg' || e.t === 'fn') termVariables(e.a, out);
  else if (e.t === 'bin') {
    termVariables(e.a, out);
    termVariables(e.b, out);
  }
  return out;
}

/** Feste, „krumme“ Werte: dieselben bei jedem Aufruf, damit das Ergebnis nicht schwankt. */
const SAMPLES = [1.7, -2.3, 0.6, 3.1, -0.45, 2.2, 5.3, -1.1, 0.35, 4.6];

/** Gleiche Werte an zehn festen Stichproben (mindestens drei gültige)? */
function sampledEqual(a: TermAst, b: TermAst): boolean {
  const vars = [...new Set([...termVariables(a), ...termVariables(b)])].sort();
  let valid = 0;
  for (let s = 0; s < SAMPLES.length; s++) {
    const env: Record<string, number> = {};
    vars.forEach((v, i) => (env[v] = SAMPLES[(s * 3 + i * 7 + i) % SAMPLES.length]!));
    const x = evalAt(a, env);
    const y = evalAt(b, env);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      // an dieser Stelle nicht definiert: nur gleich, wenn beide es nicht sind
      if (Number.isFinite(x) !== Number.isFinite(y)) return false;
      continue;
    }
    if (Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(x), Math.abs(y))) return false;
    valid++;
  }
  return valid >= 3;
}

/**
 * Sind zwei Terme gleichwertig? Polynome (auch mehrere Variablen) werden ausmultipliziert und in Normalform verglichen, alles andere
 * mit Stichproben. Nicht lesbare Terme sind nie gleichwertig.
 */
export function termsEqual(a: string, b: string): boolean {
  let x: TermAst;
  let y: TermAst;
  try {
    x = parseTerm(a);
    y = parseTerm(b);
  } catch (e) {
    if (e instanceof MathError) return false;
    throw e;
  }
  try {
    const budget = polyBudget();
    return polyEq(toPoly(x, budget), toPoly(y, budget));
  } catch (e) {
    if (e instanceof NotPolynomial) return sampledEqual(x, y);
    // Zu groß zum Ausmultiplizieren oder Zahlen außerhalb des Bereichs: nicht gleichwertig.
    if (e instanceof MathError) return false;
    throw e;
  }
}

/**
 * Gleichwertige Gleichungen `links = rechts` (#1729): Beide Seiten werden zu `links − rechts` als Polynom; die Gleichungen gelten als
 * gleich, wenn diese Polynome bis auf einen Faktor ungleich null übereinstimmen (`y = 2x + 3` und `2y = 4x + 6`). Mit
 * `sameForm` muss die linke Seite die der Lösung sein und nur die rechte Seite gleichwertig (`y = mx + c`).
 */
export function equationsEqual(a: string, b: string, sameForm = false): boolean {
  const sides = (t: string): [string, string] | null => {
    const parts = t.split('=');
    return parts.length === 2 && parts[0]!.trim() && parts[1]!.trim() ? [parts[0]!, parts[1]!] : null;
  };
  const x = sides(a);
  const y = sides(b);
  if (!x || !y) return false;
  if (sameForm) return termsEqual(x[0], y[0]) && termsEqual(x[1], y[1]);
  if (termsEqual(x[0], y[0]) && termsEqual(x[1], y[1])) return true;
  try {
    const budget = polyBudget();
    const pa = polyAdd(toPoly(parseTerm(x[0]), budget), toPoly(parseTerm(x[1]), budget), -1);
    const pb = polyAdd(toPoly(parseTerm(y[0]), budget), toPoly(parseTerm(y[1]), budget), -1);
    if (pa.size === 0 || pb.size === 0) return pa.size === pb.size;
    if (pa.size !== pb.size) return false;
    const [k0, c0] = [...pa][0]!;
    const d0 = pb.get(k0);
    if (!d0) return false;
    const factor = div(d0, c0);
    return polyEq(pb, polyMul(pa, constPoly(factor), budget));
  } catch (e) {
    if (e instanceof MathError) return false;
    throw e;
  }
}

/**
 * Ob ein Text nach Term aussieht: nur Zeichen eines Terms, Buchstaben einzeln (höchstens zwei in Folge, sonst Wörter). Mit
 * `needLetter` (Standard) muss mindestens ein Buchstabe als Variable vorkommen.
 */
export function looksLikeTerm(text: string, needLetter = true): boolean {
  const t = text.replace(/sqrt|wurzel|abs|ln/gi, '');
  return /^[\sA-Za-z\d+\-−–*·⋅×/:^().,²³√]+$/.test(text) && !/[A-Za-z]{3,}/.test(t) && (!needLetter || /[A-Za-z]/.test(t));
}
