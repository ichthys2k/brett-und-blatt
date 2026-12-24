/*
 * Wurzelzahlen für Klasse 8–10 (#1728/#1729): Eine Zahl `a·√b` mit rationalem `a` und quadratfreiem natürlichem `b` (normalisiert),
 * dazu exakte Potenzen mit rationalen Hochzahlen und Logarithmen. Summen verschiedener Wurzeln (√2 + √3) sind keine solche Zahl und
 * werfen `MathError` – die Vorlage versucht dann eine neue Belegung. Kein `eval`, keine Fließkommazahl im exakten Teil.
 */
import { add, cmp, div, eq, formatRational, isInt, MathError, mul, neg, numberTextToTex, ONE, pow, rat, toNumber, ZERO, type Rational } from './rational';

/** `a·√b`; `b` ist quadratfrei und mindestens 1, bei `a = 0` ist `b = 1`. */
export interface Surd {
  a: Rational;
  b: number;
}

const MAX_RADICAND = 1e12;

let primes: number[] | null = null;
/** Die Primzahlen bis zur dritten Wurzel des größten Wurzelinhalts (10 000), einmal berechnet. */
function smallPrimes(): number[] {
  if (primes) return primes;
  const limit = Math.ceil(Math.cbrt(MAX_RADICAND)) + 1;
  const composite = new Uint8Array(limit + 1);
  primes = [];
  for (let p = 2; p <= limit; p++) {
    if (composite[p]) continue;
    primes.push(p);
    for (let q = p * p; q <= limit; q += p) composite[q] = 1;
  }
  return primes;
}

/** Zerlegt `n = s²·rest` mit quadratfreiem `rest`. */
function squareFactor(n: number): { s: number; rest: number } {
  const known = factored.get(n);
  if (known) return known;
  const out = factorSquare(n);
  // Kleiner Merker: Vorlagen ziehen bei jedem Versuch dieselbe Wurzel.
  if (factored.size >= 256) factored.clear();
  factored.set(n, out);
  return out;
}
const factored = new Map<number, { s: number; rest: number }>();

function factorSquare(n: number): { s: number; rest: number } {
  let s = 1;
  let free = 1;
  let left = n;
  // Probedivision nur durch Primzahlen bis zur dritten Wurzel (beim größten Wurzelinhalt gut 1200 Schritte): Was dann bleibt, hat
  // höchstens zwei Primfaktoren – es ist 1, eine Primzahl, ein Produkt zweier verschiedener Primzahlen oder ein Primzahlquadrat.
  for (const p of smallPrimes()) {
    if (p * p * p > left) break;
    let count = 0;
    while (left % p === 0) {
      left /= p;
      count++;
    }
    s *= p ** Math.floor(count / 2);
    if (count % 2) free *= p;
  }
  const root = Math.round(Math.sqrt(left));
  if (root > 1 && root * root === left) return { s: s * root, rest: free };
  return { s, rest: free * left };
}

/** Normalisierte Wurzelzahl `a·√b`. */
export function surd(a: Rational, b = 1): Surd {
  if (!Number.isInteger(b) || b < 0) throw new MathError('Wurzelinhalt muss eine natürliche Zahl sein');
  if (b > MAX_RADICAND) throw new MathError('Wurzelinhalt zu groß');
  if (a.n === 0 || b === 0) return { a: ZERO, b: 1 };
  const { s, rest } = squareFactor(b);
  return { a: mul(a, rat(s)), b: rest };
}

export const surdOf = (a: Rational): Surd => surd(a, 1);
export const surdToNumber = (s: Surd): number => toNumber(s.a) * Math.sqrt(s.b);
export const surdEq = (x: Surd, y: Surd): boolean => eq(x.a, y.a) && x.b === y.b;
export const surdNeg = (x: Surd): Surd => ({ a: neg(x.a), b: x.b });

export function surdAdd(x: Surd, y: Surd): Surd {
  if (x.a.n === 0) return y;
  if (y.a.n === 0) return x;
  if (x.b !== y.b) throw new MathError('Summe verschiedener Wurzeln lässt sich nicht als eine Wurzelzahl schreiben');
  return surd(add(x.a, y.a), x.b);
}
export const surdSub = (x: Surd, y: Surd): Surd => surdAdd(x, surdNeg(y));
export const surdMul = (x: Surd, y: Surd): Surd => surd(mul(x.a, y.a), x.b * y.b);
export function surdDiv(x: Surd, y: Surd): Surd {
  if (y.a.n === 0) throw new MathError('Division durch null');
  // (a√b)/(c√d) = (a/c) · √(bd) / d
  return surd(div(div(x.a, y.a), rat(y.b)), x.b * y.b);
}

export function surdPowInt(x: Surd, n: number): Surd {
  if (!Number.isInteger(n) || Math.abs(n) > 12) throw new MathError('Nur ganze Hochzahlen bis 12');
  let out = surdOf(ONE);
  for (let i = 0; i < Math.abs(n); i++) out = surdMul(out, x);
  return n < 0 ? surdDiv(surdOf(ONE), out) : out;
}

/** Quadratwurzel einer Wurzelzahl; nur für rationale Radikanden exakt (√(a√b) wäre eine vierte Wurzel). */
export function surdSqrt(x: Surd): Surd {
  if (x.a.n < 0) throw new MathError('Wurzel aus einer negativen Zahl');
  if (x.a.n === 0) return surdOf(ZERO);
  if (x.b !== 1) throw new MathError('Wurzel aus einer Wurzelzahl ist nicht exakt darstellbar');
  // √(p/q) = √(pq) / q
  return surd(rat(1, x.a.d), x.a.n * x.a.d);
}

/** Exakte q-te Wurzel einer natürlichen Zahl oder null. */
function intRoot(n: number, q: number): number | null {
  const k = Math.round(n ** (1 / q));
  for (const c of [k - 1, k, k + 1]) if (c >= 0 && c ** q === n) return c;
  return null;
}

/** Exakte Potenz `base^e` (Hochzahl ganz oder Bruch): rational oder `a√b`; sonst `MathError`. */
export function powExact(base: Rational, e: Rational): Surd {
  if (isInt(e)) return surdOf(pow(base, e));
  if (base.n < 0) throw new MathError('Gebrochene Hochzahl nur bei nicht negativer Basis');
  if (base.n === 0) {
    if (e.n < 0) throw new MathError('Division durch null');
    return surdOf(ZERO);
  }
  const x = pow(base, rat(Math.abs(e.n)));
  const rn = intRoot(x.n, e.d);
  const rd = intRoot(x.d, e.d);
  let out: Surd;
  if (rn !== null && rd !== null) out = surdOf(rat(rn, rd));
  else if (e.d === 2) out = surdSqrt(surdOf(x));
  else throw new MathError('Potenz nicht exakt darstellbar');
  return e.n < 0 ? surdDiv(surdOf(ONE), out) : out;
}

/** Dezimalnäherung (sechs Stellen) als Bruch, wenn ein Wert nicht exakt darstellbar ist. */
export function approxRational(v: number): Rational {
  if (!Number.isFinite(v)) throw new MathError('Wert nicht berechenbar');
  return rat(Math.round(v * 1e6), 1e6);
}

/** Potenz als Bruch: exakt, wo rational, sonst Dezimalnäherung. */
export function powRational(base: Rational, e: Rational): Rational {
  try {
    const s = powExact(base, e);
    if (s.b === 1) return s.a;
  } catch (err) {
    if (!(err instanceof MathError) || isInt(e)) throw err;
  }
  if (base.n < 0) throw new MathError('Gebrochene Hochzahl nur bei nicht negativer Basis');
  return approxRational(toNumber(base) ** toNumber(e));
}

/** Quadratwurzel als Bruch: exakt bei Quadratzahlen (auch Brüchen), sonst Dezimalnäherung. */
export function sqrtRational(x: Rational): Rational {
  if (x.n < 0) throw new MathError('Wurzel aus einer negativen Zahl');
  const s = surdSqrt(surdOf(x));
  return s.b === 1 ? s.a : approxRational(surdToNumber(s));
}

/** `log_basis(wert)`: exakt, wo es ein einfacher Bruch ist (log₂ 8 = 3, log₄ 8 = 3/2), sonst Dezimalnäherung. */
export function logRational(base: Rational, value: Rational): Rational {
  if (base.n <= 0 || cmp(base, ONE) === 0 || value.n <= 0) throw new MathError('Logarithmus nicht definiert');
  const r = Math.log(toNumber(value)) / Math.log(toNumber(base));
  for (let q = 1; q <= 6; q++) {
    const p = Math.round(r * q);
    if (Math.abs(r * q - p) > 1e-9) continue;
    try {
      // base^(p/q) = value  ⇔  base^p = value^q (exakt)
      if (eq(pow(base, rat(p)), pow(value, rat(q)))) return rat(p, q);
    } catch (e) {
      if (!(e instanceof MathError)) throw e;
    }
  }
  return approxRational(r);
}

// ---------------------------------------------------------------- Schreiben

/** `3√2`, `√2/2`, `−3√2/2`; rationale Zahlen als Bruch. */
export function formatSurd(s: Surd): string {
  if (s.b === 1) return formatRational(s.a, 'bruch');
  const n = Math.abs(s.a.n);
  const body = `${n === 1 ? '' : n}√${s.b}${s.a.d === 1 ? '' : `/${s.a.d}`}`;
  return s.a.n < 0 ? `−${body}` : body;
}

/** Wie `formatSurd`, aber als LaTeX ohne `\(…\)`: `3\sqrt{2}`, `\frac{\sqrt{2}}{2}`. */
export function surdToTex(s: Surd): string {
  if (s.b === 1) return numberTextToTex(formatRational(s.a, 'bruch'));
  const n = Math.abs(s.a.n);
  const root = `${n === 1 ? '' : n}\\sqrt{${s.b}}`;
  const body = s.a.d === 1 ? root : `\\frac{${root}}{${s.a.d}}`;
  return s.a.n < 0 ? `-${body}` : body;
}

/** Ob in einem getippten Text ein Wurzelradikand (ganze Zahl) nicht quadratfrei ist („√18“). */
export function hasUnsimplifiedRoot(text: string): boolean {
  for (const m of text.matchAll(/(?:√|sqrt|wurzel)\s*\(?\s*(\d+)/gi)) {
    const n = Number(m[1]);
    if (n > 1 && squareFactor(n).s > 1) return true;
  }
  return false;
}

