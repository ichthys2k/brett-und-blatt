import { mathToPlain } from '../anki/math';

/*
 * Exakte Bruchrechnung für Mathe-Aufgaben (#1127). Ein Bruch ist `{ n, d }` mit ganzzahligem Zähler, positivem Nenner und
 * vollständig gekürzt. Grenzen: Zähler und Nenner bleiben unter 2^53 (Schulaufgaben kommen nie in die Nähe); wird eine Rechnung zu
 * groß oder teilt durch null, wirft sie `MathError`.
 */

export interface Rational {
  n: number;
  d: number;
}

export class MathError extends Error {}

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export const lcm = (a: number, b: number): number => Math.abs((a / gcd(a, b)) * b);

const safe = (x: number): number => {
  if (!Number.isSafeInteger(x)) throw new MathError('Zahl zu groß');
  return x;
};

/** Bruch `n/d`, gekürzt, Nenner positiv. */
export function rat(n: number, d = 1): Rational {
  if (d === 0) throw new MathError('Division durch null');
  if (!Number.isInteger(n) || !Number.isInteger(d)) throw new MathError('Zähler und Nenner müssen ganz sein');
  const g = gcd(n, d);
  const s = d < 0 ? -1 : 1;
  return { n: safe((s * n) / g) || 0, d: safe((s * d) / g) };
}

export const ZERO = rat(0);
export const ONE = rat(1);

export const add = (a: Rational, b: Rational): Rational => rat(safe(a.n * b.d + b.n * a.d), safe(a.d * b.d));
export const sub = (a: Rational, b: Rational): Rational => rat(safe(a.n * b.d - b.n * a.d), safe(a.d * b.d));
export const mul = (a: Rational, b: Rational): Rational => rat(safe(a.n * b.n), safe(a.d * b.d));
export function div(a: Rational, b: Rational): Rational {
  if (b.n === 0) throw new MathError('Division durch null');
  return rat(safe(a.n * b.d), safe(a.d * b.n));
}
export const neg = (a: Rational): Rational => ({ n: -a.n || 0, d: a.d });
export const abs = (a: Rational): Rational => ({ n: Math.abs(a.n), d: a.d });
export function pow(a: Rational, e: Rational): Rational {
  if (e.d !== 1 || Math.abs(e.n) > 12) throw new MathError('Nur ganze Hochzahlen bis 12');
  let out = ONE;
  for (let i = 0; i < Math.abs(e.n); i++) out = mul(out, a);
  return e.n < 0 ? div(ONE, out) : out;
}
export const cmp = (a: Rational, b: Rational): number => Math.sign(a.n * b.d - b.n * a.d);
export const eq = (a: Rational, b: Rational): boolean => a.n === b.n && a.d === b.d;
export const isInt = (a: Rational): boolean => a.d === 1;
export const toNumber = (a: Rational): number => a.n / a.d;

/** Endet die Dezimalzahl (Nenner nur aus 2 und 5)? Mit `maxDigits` höchstens so viele Nachkommastellen. */
export function isTerminating(a: Rational, maxDigits = 12): boolean {
  let d = a.d;
  let twos = 0;
  let fives = 0;
  while (d % 2 === 0) [d, twos] = [d / 2, twos + 1];
  while (d % 5 === 0) [d, fives] = [d / 5, fives + 1];
  return d === 1 && Math.max(twos, fives) <= maxDigits;
}

/** Bruch aus einer Gleitkommazahl mit höchstens `digits` Nachkommastellen (für Dezimal-Literale). */
export function fromDecimal(text: string): Rational {
  const m = /^([-+]?)(\d*)(?:[.,](\d+))?$/.exec(text.trim());
  if (!m || (!m[2] && !m[3])) throw new MathError(`Keine Zahl: ${text}`);
  const frac = m[3] ?? '';
  const n = Number(`${m[2] || '0'}${frac}`);
  return rat(m[1] === '-' ? -n : n, 10 ** frac.length);
}

// ---------------------------------------------------------------- Lesen

const MINUS = /[−–]/g;

/**
 * Liest eine Zahl, wie sie Schülerinnen und Schüler schreiben: „12“, „−3“, „3/4“, „1 1/2“ (gemischt), „0,75“, „0.75“, „75 %“,
 * „-2/3“. Null bei allem anderen.
 */
export function parseRational(input: string): Rational | null {
  const t = input.replace(MINUS, '-').replace(/[  ]/g, ' ').trim();
  if (!t) return null;
  try {
    let m = /^([-+]?\d+(?:[.,]\d+)?)\s*%$/.exec(t);
    if (m) return div(fromDecimal(m[1]!), rat(100));
    m = /^([-+]?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(t);
    if (m) {
      const whole = add(rat(Number(m[2])), rat(Number(m[3]), Number(m[4])));
      return m[1] === '-' ? neg(whole) : whole;
    }
    m = /^([-+]?)\s*(\d+)\s*\/\s*(\d+)$/.exec(t);
    if (m) return rat(m[1] === '-' ? -Number(m[2]) : Number(m[2]), Number(m[3]));
    m = /^[-+]?\d+(?:[.,]\d+)?$/.exec(t.replace(/\s/g, ''));
    if (m && !/^[-+]?\d{1,3}(\.\d{3})+$/.test(t)) return fromDecimal(t.replace(/\s/g, ''));
    return null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Schreiben

/** So wird eine Zahl gezeigt: ganz/Bruch (`auto`), immer als Bruch, gemischte Zahl, Dezimalzahl oder Prozent. */
export type NumberFormat = 'auto' | 'bruch' | 'gemischt' | 'dezimal' | 'prozent';
export const NUMBER_FORMATS: readonly NumberFormat[] = ['auto', 'bruch', 'gemischt', 'dezimal', 'prozent'];

const minus = (s: string): string => s.replace(/^-/, '−');

/** Dezimalzahl mit Komma; nicht endende Zahlen gerundet auf `digits` Stellen mit „≈“. */
export function formatDecimal(a: Rational, digits = 3): string {
  if (isTerminating(a, 12)) {
    // Exakt: lange Division.
    const sign = a.n < 0 ? '-' : '';
    let n = Math.abs(a.n);
    const whole = Math.floor(n / a.d);
    n = n % a.d;
    let frac = '';
    while (n && frac.length < 12) {
      n *= 10;
      frac += String(Math.floor(n / a.d));
      n %= a.d;
    }
    return minus(`${sign}${whole}${frac ? `,${frac}` : ''}`);
  }
  const r = Math.round(toNumber(a) * 10 ** digits) / 10 ** digits;
  return `≈ ${minus(String(r).replace('.', ','))}`;
}

export function formatRational(a: Rational, format: NumberFormat = 'auto'): string {
  switch (format) {
    case 'dezimal':
      return formatDecimal(a);
    case 'prozent':
      return `${formatDecimal(mul(a, rat(100))).replace(/^≈ /, '≈ ')} %`;
    case 'gemischt': {
      if (a.d === 1 || Math.abs(a.n) < a.d) return formatRational(a, 'bruch');
      const whole = Math.trunc(a.n / a.d);
      const rest = Math.abs(a.n % a.d);
      return minus(`${whole} ${rest}/${a.d}`);
    }
    case 'bruch':
    case 'auto':
    default:
      return minus(a.d === 1 ? String(a.n) : `${a.n}/${a.d}`);
  }
}

/**
 * Zahlentext als Formel (#1181): „3/4“ → `\(\frac{3}{4}\)`, „2 1/3“ → `\(2\frac{1}{3}\)`, „−3/4“ mit Minus davor. Alles andere
 * (ganze Zahlen, Dezimalzahlen, Prozent, Text) bleibt, wie es ist. Damit setzen Spiele Brüche aus Aufgabenvorlagen gestapelt.
 */
export function fractionToTex(text: string): string {
  const t = text.trim().replace(MINUS, '-');
  let m = /^(-?)(\d+) (\d+)\/(\d+)$/.exec(t);
  if (m) return `\\(${m[1]}${m[2]}\\frac{${m[3]}}{${m[4]}}\\)`;
  m = /^(-?)(\d+)\/(\d+)$/.exec(t);
  if (m) return `\\(${m[1]}\\frac{${m[2]}}{${m[3]}}\\)`;
  return text;
}

/** Eine Zahl als LaTeX ohne `\(…\)` – für Platzhalter, die schon in einer Formel stehen. */
export function rationalToTex(a: Rational, format: NumberFormat = 'auto'): string {
  const text = formatRational(a, format).replace(MINUS, '-');
  const inner = fractionToTex(text);
  if (inner !== text) return inner.slice(2, -2);
  return text.replace(/,/g, '{,}').replace(/\s*%$/, '\\,\\%').replace(/^≈\s*/, '\\approx ');
}

// ---------------------------------------------------------------- Getippte Antworten (#1129)

/** In welcher Form eine Zahl geschrieben ist. */
export function writtenForm(input: string): 'ganz' | 'bruch' | 'gemischt' | 'dezimal' | 'prozent' | null {
  const t = input.replace(MINUS, '-').replace(/[  ]/g, ' ').trim();
  if (/%$/.test(t)) return 'prozent';
  if (/^[-+]?\d+\s+\d+\s*\/\s*\d+$/.test(t)) return 'gemischt';
  if (/\//.test(t)) return 'bruch';
  if (/[.,]/.test(t)) return 'dezimal';
  return /^[-+]?\d+$/.test(t.replace(/\s/g, '')) ? 'ganz' : null;
}

const plainText = (s: string): string =>
  s
    .replace(MINUS, '-')
    .replace(/[  ]+/g, ' ')
    .trim()
    .toLocaleLowerCase('de-DE');

/**
 * Stimmt eine getippte Antwort? Zahlen zählen, wenn sie gleich viel wert sind (0,75 = 3/4 = 6/8 = 75 %). Mit `strict` muss die Antwort
 * zusätzlich so geschrieben sein wie die Lösung: Bruch vollständig gekürzt, gemischte Zahl als gemischte Zahl, Dezimalzahl als
 * Dezimalzahl, Prozent als Prozent. Nicht endende Dezimalzahlen („≈ 0,667“) zählen, wenn sie auf die gezeigten Stellen stimmen.
 * Alles andere vergleicht den Text ohne Groß- und Kleinschreibung und doppelte Leerzeichen.
 */
export function checkTypedAnswer(input: string, correctText: string, strict = false): boolean {
  if (!input.trim()) return false;
  // Lösungen dürfen als Formel vorliegen (`\(\frac{3}{4}\)`, #1181); getippt wird „3/4“.
  const correct = mathToPlain(correctText);
  const approx = /^≈\s*/.test(correct.trim());
  const want = parseRational(correct.replace(/^≈\s*/, '').replace(/\s*%$/, '') + (/%\s*$/.test(correct) ? ' %' : ''));
  const got = parseRational(input);
  if (want && got) {
    if (approx) {
      const digits = (correct.split(/[.,]/)[1] ?? '').replace(/\D/g, '').length;
      const f = 10 ** digits;
      return Math.round(toNumber(got) * f) === Math.round(toNumber(want) * f) && (!strict || writtenForm(input) === 'dezimal');
    }
    if (!eq(want, got)) return false;
    if (!strict) return true;
    const form = writtenForm(correct);
    const mine = writtenForm(input);
    if (form === 'bruch') {
      // vollständig gekürzt: „6/8“ zählt nicht, „3/4“ schon
      const m = /^\s*[-+−]?\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(input.replace(MINUS, '-'));
      return mine === 'bruch' && !!m && gcd(Number(m[1]), Number(m[2])) === 1;
    }
    if (form === 'ganz') return mine === 'ganz';
    return mine === form;
  }
  return plainText(input) === plainText(correct);
}
