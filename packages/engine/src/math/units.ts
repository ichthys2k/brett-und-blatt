/*
 * Einheiten und Größen (#1857, Phase P1): kleine SI-Einheitenalgebra für Physik-Aufgabenvorlagen, ohne Fremdbibliothek und exakt auf
 * `Rational`. Eine Einheit ist ein Dimensionsvektor (m, kg, s, A, K, mol, cd) mit einem exakten Umrechnungsfaktor zur SI-Basis.
 *
 *  - Einheiten: m, g, s, A, K, mol, cd, N, J, W, Pa, Hz, V, Ω, C, F, T, H, Wh, bar, l, t, min, h, d, °C; dazu beliebige Produkte,
 *    Quotienten und Potenzen („km/h“, „m·s⁻¹“, „kg/m^3“, „J/(kg·K)“, „cm²“). Vorsätze n, µ (auch u, μ), m, c, d, k, M, G, p.
 *  - Lesen (`parseUnit`): „m/s“, „m·s⁻¹“, „m*s^-1“, „m s-1“, „kg/m^3“, „m3“, „Ω“/„Ohm“. Strikt von links nach rechts wie in der
 *    Norm: „J/kg·K“ ist (J/kg)·K – wer J/(kg·K) meint, setzt Klammern. Groß- und Kleinschreibung zählt; nur mit `ignoreCase` darf
 *    „KM/H“ oder „kwh“ gelesen werden, wenn das eindeutig ist.
 *  - °C ist nur eine Skala, hier aber wie K behandelt: Als Einheit rechnet °C mit dem Faktor 1 (Temperaturdifferenz, ΔT in K = in °C).
 *    Absolute Temperaturen wandeln `celsiusToKelvin` und `kelvinToCelsius` (mit 273,15) – die Einheitenalgebra tut das nie von selbst.
 *    Beim Prüfen getippter Antworten zählt „20 K“ deshalb nicht für „20 °C“ (und umgekehrt), damit Skala und Differenz nicht vermischt werden.
 *  - Grenzen: Rational arbeitet mit Zählern und Nennern unter 2^53. Winzige Konstanten wie e = 1,602 · 10⁻¹⁹ C oder das Elektronvolt
 *    (eV) passen nicht hinein und fehlen; Zahlen mit großen Zehnerpotenzen liest `parseQuantity` deshalb auch als Näherung (`approx`).
 *  - Größe = Zahl + Einheit (`Quantity`), getippt „12 m/s“, „3,0·10⁸ m/s“, „3e8 m/s“, „3*10^8 m/s“; geschrieben `formatQuantity`
 *    (Dezimalkomma, Leerzeichen zwischen Zahl und Einheit, Normdarstellung unter 0,001 und ab 10 000 000).
 */
import { formatNormal, formatQuantityNumber, toSuperscript, MathError, mul, div, abs, sub, parseRational, pow, rat, toNumber, cmp, eq, ONE, type Rational } from './rational';

/** Exponenten der sieben SI-Basisgrößen: m, kg, s, A, K, mol, cd. */
export type Dim = readonly [number, number, number, number, number, number, number];

const NO_DIM: Dim = [0, 0, 0, 0, 0, 0, 0];
const dimOf = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dim => [m, kg, s, A, K, mol, cd];
const dimScale = (d: Dim, e: number): Dim => d.map((x) => x * e || 0) as unknown as Dim;
const dimAdd = (a: Dim, b: Dim): Dim => a.map((x, i) => x + b[i]!) as unknown as Dim;
const dimEq = (a: Dim, b: Dim): boolean => a.every((x, i) => x === b[i]);

interface UnitDef {
  symbol: string;
  factor: Rational;
  dim: Dim;
  /** Darf einen Vorsatz tragen (nicht min, h, d, °C, cd). */
  prefixes: boolean;
}

const def = (symbol: string, factor: Rational, dim: Dim, prefixes = true): UnitDef => ({ symbol, factor, dim, prefixes });
const NEWTON = dimOf(1, 1, -2);
const JOULE = dimOf(2, 1, -2);
const WATT = dimOf(2, 1, -3);
const VOLT = dimOf(2, 1, -3, -1);

const UNIT_DEFS: readonly UnitDef[] = [
  def('m', ONE, dimOf(1)),
  def('g', rat(1, 1000), dimOf(0, 1)),
  def('s', ONE, dimOf(0, 0, 1)),
  def('A', ONE, dimOf(0, 0, 0, 1)),
  def('K', ONE, dimOf(0, 0, 0, 0, 1)),
  def('mol', ONE, dimOf(0, 0, 0, 0, 0, 1)),
  def('cd', ONE, dimOf(0, 0, 0, 0, 0, 0, 1), false),
  def('N', ONE, NEWTON),
  def('J', ONE, JOULE),
  def('W', ONE, WATT),
  def('Pa', ONE, dimOf(-1, 1, -2)),
  def('Hz', ONE, dimOf(0, 0, -1)),
  def('V', ONE, VOLT),
  def('Ω', ONE, dimOf(2, 1, -3, -2)),
  def('C', ONE, dimOf(0, 0, 1, 1)),
  def('F', ONE, dimOf(-2, -1, 4, 2)),
  def('T', ONE, dimOf(0, 1, -2, -1)),
  def('H', ONE, dimOf(2, 1, -2, -2)),
  def('Wh', rat(3600), JOULE),
  def('bar', rat(100000), dimOf(-1, 1, -2)),
  def('l', rat(1, 1000), dimOf(3)),
  def('t', rat(1000), dimOf(0, 1)),
  def('min', rat(60), dimOf(0, 0, 1), false),
  def('h', rat(3600), dimOf(0, 0, 1), false),
  def('d', rat(86400), dimOf(0, 0, 1), false),
  // Siehe Kopf: nur Skala, als Einheit wie K (Temperaturdifferenz).
  def('°C', ONE, dimOf(0, 0, 0, 0, 1), false),
];

const BY_SYMBOL = new Map(UNIT_DEFS.map((u) => [u.symbol, u]));

/** Vorsätze mit Potenz von zehn. */
const PREFIXES: readonly { symbol: string; exp: number }[] = [
  { symbol: 'p', exp: -12 },
  { symbol: 'n', exp: -9 },
  { symbol: 'µ', exp: -6 },
  { symbol: 'm', exp: -3 },
  { symbol: 'c', exp: -2 },
  { symbol: 'd', exp: -1 },
  { symbol: 'k', exp: 3 },
  { symbol: 'M', exp: 6 },
  { symbol: 'G', exp: 9 },
];
const BY_PREFIX = new Map(PREFIXES.map((p) => [p.symbol, p]));

const tenPow = (e: number): Rational => (e >= 0 ? rat(10 ** e) : rat(1, 10 ** -e));

/** Schreibweisen, die zu einem Zeichen vereinheitlicht werden. */
function canonicalToken(token: string): string {
  const t = token.replace(/[μ]/g, 'µ').replace(/\u2126/g, 'Ω');
  if (/^ohm$/i.test(t)) return 'Ω';
  if (/^L$/.test(t)) return 'l';
  if (/^(?:°|º)\s*C$/i.test(t) || /^grad\s*c$/i.test(t) || /^celsius$/i.test(t)) return '°C';
  return t.replace(/^[uµ](?=[A-Za-zΩ])/, 'µ');
}

interface Resolved {
  prefix: string;
  symbol: string;
}

/** Zerlegt ein Zeichen wie „km“, „µs“, „kWh“, „min“ in Vorsatz und Einheit; null, wenn es keine Einheit ist. */
function resolveSymbol(raw: string, ignoreCase: boolean): Resolved | null {
  const token = canonicalToken(raw);
  const exact = (t: string): Resolved | null => {
    if (BY_SYMBOL.has(t)) return { prefix: '', symbol: t };
    for (const p of PREFIXES) {
      if (!t.startsWith(p.symbol)) continue;
      const rest = t.slice(p.symbol.length);
      if (BY_SYMBOL.get(rest)?.prefixes) return { prefix: p.symbol, symbol: rest };
    }
    return null;
  };
  const hit = exact(token);
  if (hit || !ignoreCase) return hit;
  // Ohne Beachtung der Schreibweise: nur, wenn genau eine Einheit passt („KM“ → km, aber „MW“ bzw. „mw“ bleibt mehrdeutig).
  const lower = token.toLowerCase();
  const found = new Map<string, Resolved>();
  const consider = (prefix: string, def: UnitDef) => {
    if ((prefix + def.symbol).toLowerCase() === lower) found.set(`${prefix}|${def.symbol}`, { prefix, symbol: def.symbol });
  };
  for (const d of UNIT_DEFS) {
    consider('', d);
    if (d.prefixes) for (const p of PREFIXES) consider(p.symbol, d);
  }
  const distinct = new Map<string, Resolved>();
  for (const r of found.values()) {
    const f = factorOf(r);
    distinct.set(`${f.n}/${f.d}|${BY_SYMBOL.get(r.symbol)!.dim.join(',')}`, r);
  }
  if (distinct.size === 1) return [...distinct.values()][0]!;
  // „KM/H“: h (Stunde) und H (Henry) passen beide; im Alltag ist es die Stunde. Nur die gewöhnlichen Einheiten dürfen so den Ausschlag geben.
  const common = [...distinct.values()].filter((r) => ['h', 'm', 's', 'g', 'l', 'min', 'd', 't'].includes(r.symbol) && !r.prefix.startsWith('M'));
  return common.length === 1 && distinct.size === 2 ? common[0]! : null;
}

function factorOf(r: Resolved): Rational {
  const base = BY_SYMBOL.get(r.symbol)!.factor;
  return r.prefix ? mul(base, tenPow(BY_PREFIX.get(r.prefix)!.exp)) : base;
}

/** Ein Faktor einer Einheit: Vorsatz, Zeichen und Hochzahl (negativ im Nenner). */
export interface UnitFactor {
  prefix: string;
  symbol: string;
  exp: number;
}

/** Eine Einheit: ihre Faktoren (für die Schreibweise), der Faktor zur SI-Basis und die Dimension. */
export interface Unit {
  factors: readonly UnitFactor[];
  /** Wie viele SI-Basiseinheiten (kg, m, s, …) eine dieser Einheit sind, z. B. km/h → 5/18. */
  factor: Rational;
  dim: Dim;
}

/** Eine Größe: Zahl in der Einheit (`value` exakt oder null, wenn zu groß; `approx` immer als Näherung) – Einheit null ohne Einheit. */
export interface Quantity {
  value: Rational | null;
  approx: number;
  unit: Unit | null;
}

function buildUnit(factors: readonly UnitFactor[]): Unit {
  const merged: UnitFactor[] = [];
  for (const f of factors) {
    const same = merged.find((m) => m.prefix === f.prefix && m.symbol === f.symbol);
    if (same) same.exp += f.exp;
    else merged.push({ ...f });
  }
  const kept = merged.filter((f) => f.exp !== 0);
  let factor = ONE;
  let dim = NO_DIM;
  for (const f of kept) {
    const r = { prefix: f.prefix, symbol: f.symbol };
    factor = mul(factor, pow(factorOf(r), rat(f.exp)));
    dim = dimAdd(dim, dimScale(BY_SYMBOL.get(f.symbol)!.dim, f.exp));
  }
  return { factors: kept, factor, dim };
}

// ---------------------------------------------------------------- Lesen

const SUPER_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const SUB_CHARS: Record<string, string> = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

type Tok = { t: 'sym' | 'num' | 'sup' | 'op'; v: string; space: boolean };

function tokenizeUnit(text: string): Tok[] {
  const out: Tok[] = [];
  let space = false;
  let i = 0;
  const s = text.replace(/[−–]/g, '-');
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      space = true;
      i++;
      continue;
    }
    let m = /^(?:[A-Za-zµμΩ\u2126°º]+)/.exec(s.slice(i));
    if (m) {
      out.push({ t: 'sym', v: m[0], space });
    } else if ((m = /^[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/.exec(s.slice(i)))) {
      out.push({ t: 'sup', v: [...m[0]].map((x) => SUB_CHARS[x]!).join(''), space });
    } else if ((m = /^\d+/.exec(s.slice(i)))) {
      out.push({ t: 'num', v: m[0], space });
    } else if ('·⋅*.×/^()-'.includes(c)) {
      m = [c] as unknown as RegExpExecArray;
      out.push({ t: 'op', v: c, space });
    } else throw new MathError(`Unbekanntes Zeichen „${c}“ in der Einheit „${text.trim()}“`);
    space = false;
    i += m[0].length;
  }
  return out;
}

class UnitReader {
  private pos = 0;
  constructor(
    private readonly toks: Tok[],
    private readonly text: string,
    private readonly ignoreCase: boolean,
  ) {}

  private peek(): Tok | undefined {
    return this.toks[this.pos];
  }

  private fail(msg: string): never {
    throw new MathError(`Einheit „${this.text.trim()}“: ${msg}`);
  }

  /** Hochzahl direkt hinter einem Faktor: ², ^2, ^-1, ^(−1), m2, s-1; sonst 1. */
  private exponent(): number {
    const t = this.peek();
    if (!t) return 1;
    if (t.t === 'sup') {
      this.pos++;
      return this.intOf(t.v);
    }
    if (t.t === 'op' && t.v === '^') {
      this.pos++;
      let paren = false;
      if (this.peek()?.t === 'op' && this.peek()!.v === '(') {
        paren = true;
        this.pos++;
      }
      const e = this.signedInt();
      if (paren) {
        if (!(this.peek()?.t === 'op' && this.peek()!.v === ')')) this.fail('Klammer nach der Hochzahl fehlt');
        this.pos++;
      }
      return e;
    }
    if (t.t === 'num' && !t.space) return this.signedInt();
    if (t.t === 'op' && t.v === '-' && !t.space && this.toks[this.pos + 1]?.t === 'num' && !this.toks[this.pos + 1]!.space) return this.signedInt();
    return 1;
  }

  private signedInt(): number {
    let sign = 1;
    if (this.peek()?.t === 'op' && this.peek()!.v === '-') {
      sign = -1;
      this.pos++;
    }
    const t = this.peek();
    if (!t || t.t !== 'num') this.fail('Hochzahl erwartet');
    this.pos++;
    return sign * this.intOf(t.v);
  }

  private intOf(v: string): number {
    const n = Number(v);
    if (!Number.isInteger(n) || Math.abs(n) > 12) this.fail('Hochzahlen nur ganz und bis 12');
    return n;
  }

  private factor(): UnitFactor[] {
    const t = this.peek();
    if (!t) this.fail('Einheit erwartet');
    if (t.t === 'op' && t.v === '(') {
      this.pos++;
      const inner = this.sequence();
      if (!(this.peek()?.t === 'op' && this.peek()!.v === ')')) this.fail('Klammer fehlt');
      this.pos++;
      const e = this.exponent();
      return inner.map((f) => ({ ...f, exp: f.exp * e }));
    }
    if (t.t === 'num' && t.v === '1') {
      this.pos++;
      return [];
    }
    if (t.t === 'sym') {
      this.pos++;
      const r = resolveSymbol(t.v, this.ignoreCase);
      if (!r) this.fail(`„${t.v}“ ist keine bekannte Einheit`);
      return [{ prefix: r.prefix, symbol: r.symbol, exp: this.exponent() }];
    }
    return this.fail(`unerwartet „${t.v}“`);
  }

  /** Strikt von links nach rechts: „/“ teilt nur durch den nächsten Faktor. */
  sequence(): UnitFactor[] {
    let acc: UnitFactor[] = [];
    if (this.peek()?.t === 'op' && this.peek()!.v === '/') {
      this.pos++;
      acc = this.factor().map((f) => ({ ...f, exp: -f.exp }));
    } else acc = this.factor();
    for (;;) {
      const t = this.peek();
      if (!t || (t.t === 'op' && t.v === ')')) break;
      if (t.t === 'op' && t.v === '/') {
        this.pos++;
        acc = [...acc, ...this.factor().map((f) => ({ ...f, exp: -f.exp }))];
      } else if (t.t === 'op' && '·⋅*.×'.includes(t.v)) {
        this.pos++;
        acc = [...acc, ...this.factor()];
      } else if (t.t === 'sym' || (t.t === 'op' && t.v === '(')) acc = [...acc, ...this.factor()];
      else this.fail(`unerwartet „${t.v}“`);
    }
    return acc;
  }

  done(): boolean {
    return this.pos >= this.toks.length;
  }
}

export interface ParseUnitOptions {
  /** „KM/H“ und „kwh“ lesen, wenn eindeutig (für getippte Antworten). */
  ignoreCase?: boolean;
}

/** Liest eine Einheit („m/s“, „km/h“, „J/(kg·K)“, „kg/m^3“); wirft `MathError` mit deutscher Meldung. */
export function parseUnit(text: string, options: ParseUnitOptions = {}): Unit {
  const t = text.trim();
  if (!t) throw new MathError('Einheit fehlt');
  const read = (source: string): Unit => {
    const reader = new UnitReader(tokenizeUnit(source), source, options.ignoreCase ?? false);
    const factors = reader.sequence();
    if (!reader.done()) throw new MathError(`Einheit „${source}“: Klammer ohne Gegenstück`);
    return buildUnit(factors);
  };
  // Alles in Großbuchstaben getippt („KM/H“): erst klein versuchen, denn „H“ wäre sonst das Henry statt der Stunde.
  if (options.ignoreCase && t === t.toUpperCase() && /[A-Z]{2}/.test(t)) {
    const lower = tryRead(read, t.toLowerCase());
    if (lower) return lower;
  }
  return read(t);
}

function tryRead(read: (source: string) => Unit, source: string): Unit | null {
  try {
    return read(source);
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

/** Wie `parseUnit`, aber null statt Fehler. */
export function tryParseUnit(text: string, options: ParseUnitOptions = {}): Unit | null {
  try {
    return parseUnit(text, options);
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

const asUnit = (u: Unit | string): Unit => (typeof u === 'string' ? parseUnit(u) : u);

/** Haben beide Einheiten dieselbe Dimension (lassen sie sich ineinander umrechnen)? */
export function sameDimension(a: Unit | string, b: Unit | string): boolean {
  return dimEq(asUnit(a).dim, asUnit(b).dim);
}

/** Sind es dieselben Einheiten bis auf die Schreibweise („m·s⁻¹“ = „m/s“, aber „km/h“ ≠ „m/s“)? */
export function sameUnit(a: Unit | string, b: Unit | string): boolean {
  const x = asUnit(a);
  const y = asUnit(b);
  return dimEq(x.dim, y.dim) && eq(x.factor, y.factor);
}

/** Rechnet einen Wert von einer Einheit in eine andere um; wirft `MathError`, wenn die Dimensionen nicht passen. */
export function convert(value: Rational, from: Unit | string, to: Unit | string): Rational {
  const a = asUnit(from);
  const b = asUnit(to);
  if (!dimEq(a.dim, b.dim)) throw new MathError(`„${unitText(a)}“ lässt sich nicht in „${unitText(b)}“ umrechnen`);
  return div(mul(value, a.factor), b.factor);
}

/** Temperatur in °C → K (absolut, mit 273,15). */
export const celsiusToKelvin = (t: Rational): Rational => add(t, rat(27315, 100));
/** Temperatur in K → °C (absolut). */
export const kelvinToCelsius = (t: Rational): Rational => add(t, rat(-27315, 100));
const add = (a: Rational, b: Rational): Rational => rat(a.n * b.d + b.n * a.d, a.d * b.d);

// ---------------------------------------------------------------- Schreiben

const symbolText = (f: UnitFactor): string => f.prefix + f.symbol;
const withExp = (f: UnitFactor, exp: number): string => symbolText(f) + (exp === 1 ? '' : toSuperscript(exp));

/**
 * Schreibweise einer Einheit: Zähler mit „·“, Nenner nach „/“ (mehrere in Klammern), Hochzahlen als ², ³; ohne Zähler „s⁻¹“.
 * `parseUnit(unitText(u))` ergibt dieselbe Einheit.
 */
export function unitText(u: Unit): string {
  const up = u.factors.filter((f) => f.exp > 0);
  const down = u.factors.filter((f) => f.exp < 0);
  if (!up.length) return down.map((f) => withExp(f, f.exp)).join('·') || '1';
  const top = up.map((f) => withExp(f, f.exp)).join('·');
  if (!down.length) return top;
  const bottom = down.map((f) => withExp(f, -f.exp));
  return `${top}/${bottom.length > 1 ? `(${bottom.join('·')})` : bottom[0]}`;
}

function texSymbol(f: UnitFactor): string {
  const base = f.symbol === 'Ω' ? '\\Omega ' : f.symbol === '°C' ? '^{\\circ}C' : f.symbol;
  return (f.prefix === 'µ' ? '\\mu ' : f.prefix) + base;
}
const texWithExp = (f: UnitFactor, exp: number): string => texSymbol(f) + (exp === 1 ? '' : `^{${exp}}`);

/** Einheit als LaTeX ohne `\(…\)`: `\mathrm{kg\cdot m/s^{2}}`. */
export function unitTex(u: Unit): string {
  const up = u.factors.filter((f) => f.exp > 0);
  const down = u.factors.filter((f) => f.exp < 0);
  let body: string;
  if (!up.length) body = down.map((f) => texWithExp(f, f.exp)).join('\\cdot ');
  else {
    body = up.map((f) => texWithExp(f, f.exp)).join('\\cdot ');
    if (down.length) {
      const bottom = down.map((f) => texWithExp(f, -f.exp));
      body += `/${bottom.length > 1 ? `(${bottom.join('\\cdot ')})` : bottom[0]}`;
    }
  }
  return `\\mathrm{${body || '1'}}`;
}

/** Größe als Text: „12 m/s“, „≈ 3,333 m/s“, „3·10⁸ m/s“. */
export function formatQuantity(value: Rational, unit: Unit | string): string {
  return `${formatQuantityNumber(value)} ${unitText(asUnit(unit))}`;
}

/** Zahlenteil als LaTeX ohne `\(…\)`: `3\cdot10^{8}`, sonst wie `numberTextToTex`. */
export function quantityNumberTex(text: string): string {
  const m = /^(≈ )?(−?[\d\u202f]+(?:,\d+)?)·10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(text);
  if (m) {
    const exp = [...m[3]!].map((c) => SUB_CHARS[c]!).join('');
    return `${m[1] ? '\\approx ' : ''}${m[2]!.replace(/^−/, '-').replace(',', '{,}')}\\cdot 10^{${exp}}`;
  }
  return text
    .replace(/−/g, '-')
    .replace(/,/g, '{,}')
    .replace(/^≈\s*/, '\\approx ')
    .replace(/\u202f/g, '\\,');
}

/** Größe als LaTeX ohne `\(…\)`: `12\,\mathrm{m/s}`. */
export function formatQuantityTex(value: Rational, unit: Unit | string): string {
  return `${quantityNumberTex(formatQuantityNumber(value))}\\,${unitTex(asUnit(unit))}`;
}

// ---------------------------------------------------------------- Größen lesen und prüfen

const SIGN = '[-+−–]?';
const EXP_SUP = `[⁻⁺]?[${SUPER_DIGITS}]+`;
const NUMBER =
  `${SIGN}\\s*(?:\\d{1,3}(?:[\\s\\u202f]\\d{3})+(?:[.,]\\d+)?(?![\\d])|\\d{1,3}(?:\\.\\d{3}){2,}(?:,\\d+)?|\\d+(?:[.,]\\d+)?)` +
  `(?:\\s*(?:[·⋅*×xX]|\\\\cdot)\\s*10\\s*(?:\\^\\s*\\(?\\s*${SIGN}\\s*\\d+\\s*\\)?|${EXP_SUP})|[eE]${SIGN}\\d+)?`;
const QUANTITY_START = new RegExp(`^\\s*≈?\\s*(${NUMBER})`);

/** Zahl mit optionaler Zehnerpotenz („3,0·10⁸“, „3e8“, „3*10^8“); null bei allem anderen. */
function parseScientific(text: string): { value: Rational | null; approx: number } | null {
  const m = /^(.+?)(?:\s*(?:[·⋅*×xX]|\\cdot)\s*10\s*(?:\^\s*\(?\s*([-+−–]?\s*\d+)\s*\)?|([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+))|[eE]([-+−–]?\d+))$/.exec(text.trim());
  const mantissa = parseRational(m ? m[1]! : text);
  if (!mantissa) return null;
  if (!m) return { value: mantissa, approx: toNumber(mantissa) };
  const raw = (m[2] ?? m[4] ?? [...(m[3] ?? '')].map((c) => (c === '⁺' ? '+' : SUB_CHARS[c] ?? '')).join('')).replace(/[−–]/g, '-').replace(/\s+/g, '');
  const e = Number(raw);
  if (!Number.isInteger(e) || Math.abs(e) > 300) return null;
  const approx = toNumber(mantissa) * 10 ** e;
  try {
    return { value: mul(mantissa, e >= 0 ? rat(10 ** e) : rat(1, 10 ** -e)), approx };
  } catch (err) {
    if (err instanceof MathError) return { value: null, approx };
    throw err;
  }
}

/**
 * Liest eine getippte Größe: Zahl (auch „3,0·10⁸“, „3e8“, „3*10^8“, gegliedert „12 500“), danach die Einheit; ohne Einheit ist
 * `unit` null. Null, wenn der Text nicht mit einer Zahl beginnt oder die Einheit nicht lesbar ist. Ein vorangestelltes „≈“ zählt nicht.
 */
export function parseQuantity(text: string, options: ParseUnitOptions = {}): Quantity | null {
  const m = QUANTITY_START.exec(text.replace(/&nbsp;/g, ' ').replace(/\u00a0/g, ' '));
  if (!m) return null;
  const number = parseScientific(m[1]!);
  if (!number) return null;
  const rest = text.slice(text.indexOf(m[1]!) + m[1]!.length).trim();
  if (!rest) return { ...number, unit: null };
  const unit = tryParseUnit(rest, options);
  return unit ? { ...number, unit } : null;
}

/** Toleranz eines Messwerts: „2%“ (relativ) oder „0,5“ (absolut, in der verlangten Einheit). */
export type Tolerance = { rel: Rational } | { abs: Rational };

export function parseTolerance(text: string): Tolerance | null {
  const t = text.trim();
  if (!t) return null;
  const pct = /^\s*±?\s*(.+?)\s*%$/.exec(t);
  const value = parseRational(pct ? pct[1]! : t.replace(/^±\s*/, ''));
  if (!value || value.n < 0) return null;
  return pct ? { rel: div(value, rat(100)) } : { abs: value };
}

const scaled = (q: Quantity): { exact: Rational | null; approx: number } => {
  const u = q.unit!;
  let exact: Rational | null = null;
  if (q.value) {
    try {
      exact = mul(q.value, u.factor);
    } catch (e) {
      if (!(e instanceof MathError)) throw e;
    }
  }
  return { exact, approx: q.approx * toNumber(u.factor) };
};

/** Pure Skala °C bzw. K (kein Produkt): Beide zählen nie füreinander, siehe Kopf. */
const pureScale = (u: Unit): '°C' | 'K' | null => (u.factors.length === 1 && u.factors[0]!.exp === 1 && !u.factors[0]!.prefix ? (u.factors[0]!.symbol === '°C' ? '°C' : u.factors[0]!.symbol === 'K' ? 'K' : null) : null);

/**
 * Stimmt eine getippte Größe? Null, wenn `correctText` keine Größe mit Einheit ist (dann gilt die übliche Prüfung).
 * Die Dimension muss stimmen und der Wert gleich viel wert sein, nach Umrechnung: 43,2 km/h zählt für 12 m/s. Mit `strict` muss die
 * Einheit genau die der Lösung sein (m·s⁻¹ = m/s, aber nicht km/h). Ohne Einheit zählt nichts. Mit `tolerance` („2%“, „0,5“) darf der
 * Wert um so viel abweichen (Messwerte); eine Lösung mit „≈“ gilt, wenn die gezeigten Nachkommastellen stimmen.
 */
export function checkQuantityAnswer(input: string, correctText: string, strict = false, tolerance?: string): boolean | null {
  const want = parseQuantity(correctText);
  if (!want || !want.unit) return null;
  const got = parseQuantity(input, { ignoreCase: true });
  if (!got || !got.unit) return false;
  if (!dimEq(got.unit.dim, want.unit.dim)) return false;
  const a = pureScale(got.unit);
  const b = pureScale(want.unit);
  if ((a === '°C' || b === '°C') && a !== b) return false;
  if (strict && !eq(got.unit.factor, want.unit.factor)) return false;
  const g = scaled(got);
  const w = scaled(want);
  const tol = tolerance ? parseTolerance(tolerance) : null;
  const approxWanted = /^\s*≈/.test(correctText);
  if (g.exact && w.exact) {
    try {
      if (tol) {
        const diff = abs(sub(g.exact, w.exact));
        const allowed = 'rel' in tol ? mul(abs(w.exact), tol.rel) : mul(tol.abs, want.unit.factor);
        return cmp(diff, allowed) <= 0;
      }
      if (approxWanted) return approxEqual(g.approx / toNumber(want.unit.factor), w.approx / toNumber(want.unit.factor), correctText);
      return eq(g.exact, w.exact);
    } catch (e) {
      if (!(e instanceof MathError)) throw e;
    }
  }
  // Zu große oder kleine Zahlen: als Näherung vergleichen (relativ 1e-9, mit Toleranz deren Betrag).
  const rel = tol ? ('rel' in tol ? toNumber(tol.rel) : Math.abs(toNumber(tol.abs) * toNumber(want.unit.factor)) / Math.abs(w.approx || 1)) : 1e-9;
  return Math.abs(g.approx - w.approx) <= Math.abs(w.approx) * rel + 1e-300;
}

/** „≈ 3,333 m/s“: gleich, wenn beide auf die Nachkommastellen der Lösung gerundet übereinstimmen (in der Einheit der Lösung). */
function approxEqual(got: number, want: number, correctText: string): boolean {
  const num = /^\s*≈?\s*([^\s]+)/.exec(correctText)?.[1] ?? '';
  const digits = (num.split(/[.,]/)[1] ?? '').replace(/\D/g, '').length;
  return Math.round(got * 10 ** digits) === Math.round(want * 10 ** digits);
}

export { formatNormal, formatQuantityNumber };
