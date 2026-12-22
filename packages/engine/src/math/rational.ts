import { mathToPlain } from '../anki/math';

/*
 * Exakte Bruchrechnung für Mathe-Aufgaben (#1127). Ein Bruch ist `{ n, d }` mit ganzzahligem Zähler, positivem Nenner und
 * vollständig gekürzt. Grenzen: Zähler und Nenner bleiben unter 2^53 (Schulaufgaben kommen nie in die Nähe); wird eine Rechnung zu
 * groß oder teilt durch null, wirft sie `MathError`.
 */
import { CHEM_FORMATS, isChemFormat, type ChemFormat } from '../chem/formatNames';
import { isMusicFormat, MUSIC_FORMATS, musicText, type MusicFormat } from '../music/formats';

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
 * Zahl ohne Gliederung und ohne Vorzeichen-Leerzeichen, z. B. „1 250 000“ → „1250000“, „1.250.000“ → „1250000“, „1.250,5“ → „1250,5“;
 * null, wenn der Text keine (Dezimal-)Zahl ist oder die Gliederung nicht stimmt. Gruppen trennen gewöhnliche, schmale und geschützte
 * Leerzeichen (#1387). Der Punkt als Tausendertrenner gilt nur, wo er nicht der Dezimalpunkt sein kann: mit mindestens zwei Gruppen
 * („1.250.000“) oder vor einem Dezimalkomma („1.250,5“); „1.250“ bleibt mehrdeutig (null).
 */
function plainNumber(text: string): string | null {
  const m = /^([-+]?)\s*(.+)$/.exec(text.replace(MINUS, '-').trim());
  if (!m) return null;
  const sign = m[1]!;
  const body = m[2]!;
  if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(body) || /^\d{1,3}(?:\.\d{3})+,\d+$/.test(body)) return sign + body.replace(/\./g, '');
  if (/^\d{1,3}\.\d{3}$/.test(body)) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(body)) return sign + body;
  if (/^\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?$/.test(body)) return sign + body.replace(/\s/g, '');
  return null;
}

/**
 * Liest eine Zahl, wie sie Schülerinnen und Schüler schreiben: „12“, „−3“, „3/4“, „1 1/2“ (gemischt), „0,75“, „0.75“, „75 %“,
 * „-2/3“, gegliedert „12 500“ bzw. „1.250.000“ (#1387). Null bei allem anderen.
 */
export function parseRational(input: string): Rational | null {
  const t = input.replace(MINUS, '-').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  try {
    let m = /^(.+?)\s*%$/.exec(t);
    if (m) {
      const plain = plainNumber(m[1]!);
      return plain === null ? null : div(fromDecimal(plain), rat(100));
    }
    m = /^([-+]?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(t);
    if (m) {
      const whole = add(rat(Number(m[2])), rat(Number(m[3]), Number(m[4])));
      return m[1] === '-' ? neg(whole) : whole;
    }
    m = /^([-+]?)\s*(\d+)\s*\/\s*(\d+)$/.exec(t);
    if (m) return rat(m[1] === '-' ? -Number(m[2]) : Number(m[2]), Number(m[3]));
    const plain = plainNumber(t);
    return plain === null ? null : fromDecimal(plain);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Schreiben

/**
 * So wird eine Zahl gezeigt: ganz/Bruch (`auto`), immer als Bruch, gemischte Zahl, Dezimalzahl, Prozent, Geldbetrag mit zwei
 * Nachkommastellen (`geld`), ganze Zahl in Dreiergruppen (`gegliedert`) oder Vergleichszeichen (`zeichen`: „<“, „=“, „>“ nach dem
 * Vorzeichen des Werts, #1387) oder `wurzel` (a·√b, exakt über `evalSurd`; als reiner Bruch wie `auto`, #1728) oder `rest` (Division mit Rest, „105 R 4"; der Wert ist der
 * Quotient, den Rest trägt die Aufgabe, #1776) oder `groesse` (Zahl einer Größe mit Einheit; hier nur der Zahlenteil, die Einheit trägt die
 * Aufgabe, `units.ts`, #1857) oder `musik:<art>` (Tonname, Intervall, Tonart, Notenwert …, `music/formats.ts`, #2006)
 * oder `chemie:<art>` (Formel, Stoffname, Reaktionsgleichung …, `chem/formats.ts`, #2006).
 */
export type NumberFormat = 'auto' | 'bruch' | 'gemischt' | 'dezimal' | 'prozent' | 'geld' | 'gegliedert' | 'zeichen' | 'wurzel' | 'rest' | 'groesse' | MusicFormat | ChemFormat;
export const NUMBER_FORMATS: readonly NumberFormat[] = ['auto', 'bruch', 'gemischt', 'dezimal', 'prozent', 'geld', 'gegliedert', 'zeichen', 'wurzel', 'rest', 'groesse', ...MUSIC_FORMATS, ...CHEM_FORMATS];

const minus = (s: string): string => s.replace(/^-/, '−');

/**
 * Trennzeichen der Dreiergruppen (#1387): schmales geschütztes Leerzeichen U+202F, wie der Duden empfiehlt. Es bricht nicht um und
 * verwechselt sich nicht mit dem gewöhnlichen Leerzeichen der gemischten Zahl („2 1/3“). Getippt zählt jedes Leerzeichen.
 */
export const GROUP_SEPARATOR = '\u202f';

/** Ziffernfolge in Dreiergruppen, erst ab fünf Stellen (Duden: „1000“, aber „10 000“). */
export function groupDigits(digits: string): string {
  return digits.length < 5 ? digits : digits.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
}

/**
 * Geldbetrag (#1387): genau zwei Nachkommastellen mit Komma, ganzer Teil ab fünf Stellen in Dreiergruppen („40,30“, „5,00“, „−2,50“,
 * „12 345,00“). Was nicht in Cent aufgeht, wird kaufmännisch gerundet (ab einem halben Cent auf, vom Betrag her), ohne „≈“ – so wie
 * Preise geschrieben werden; wer exakte Beträge will, schließt den Rest mit einer Bedingung aus, z. B. `ganz(100 * x) = 1`.
 */
export function formatMoney(a: Rational): string {
  const scaled = safe(Math.abs(a.n) * 100);
  let cents = Math.floor(scaled / a.d);
  if (2 * (scaled % a.d) >= a.d) cents++;
  const sign = a.n < 0 && cents > 0 ? '-' : '';
  return minus(`${sign}${groupDigits(String(Math.floor(cents / 100)))},${String(cents % 100).padStart(2, '0')}`);
}

/** Vergleichszeichen zum Vorzeichen eines Werts (#1387): negativ „<“, null „=“, positiv „>“ – passend zu `vergleich(a; b)`. */
export const COMPARISON_SIGNS = ['<', '=', '>'] as const;
export type ComparisonSign = (typeof COMPARISON_SIGNS)[number];
export const comparisonSignOf = (a: Rational): ComparisonSign => COMPARISON_SIGNS[Math.sign(a.n) + 1]!;

/**
 * Ob alle Antworten einer Auswahlfrage Vergleichszeichen sind (#1392): Aufgaben im Format `zeichen` haben immer genau diese drei
 * Antworten. Verrät nicht, welches davon richtig ist – der Ziffernblock zeigt dann eigene Tasten für „<“, „=“ und „>“ statt Ziffern.
 */
export const isComparisonOptions = (options: readonly string[]): boolean => options.length > 0 && options.every((o) => (COMPARISON_SIGNS as readonly string[]).includes(o));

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


// ---------------------------------------------------------------- Größen (#1857)

const SUPER_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Ganze Zahl mit hochgestellten Ziffern: 8 → „⁸“, −2 → „⁻²“. */
export const toSuperscript = (n: number): string => [...String(n).replace('-', '⁻')].map((c) => (c === '⁻' ? c : SUPER_DIGITS[Number(c)]!)).join('');

const tenPow = (e: number): Rational => (e >= 0 ? rat(10 ** e) : rat(1, 10 ** -e));

/** Wie viele Größenordnungen: Normdarstellung unter 0,001 und ab 10 000 000. */
const NORM_LOW = rat(1, 1000);
const NORM_HIGH = rat(10_000_000);

/**
 * Zahl in Normdarstellung „3·10⁸“ (Mantisse ab 1, unter 10): `digits` erzwingt Nachkommastellen („3,0·10⁸“). Nicht endende Mantissen
 * werden auf drei Stellen gerundet und mit „≈ “ davor geschrieben.
 */
export function formatNormal(value: Rational, digits?: number): string {
  if (value.n === 0) return digits ? `0,${'0'.repeat(digits)}` : '0';
  const sign = value.n < 0 ? '−' : '';
  const a = { n: Math.abs(value.n), d: value.d };
  let e = Math.floor(Math.log10(a.n / a.d));
  let m = mul(a, tenPow(-e));
  // Rundungsfehler von log10 korrigieren
  if (cmp(m, rat(10)) >= 0) [m, e] = [mul(m, rat(1, 10)), e + 1];
  else if (cmp(m, ONE) < 0) [m, e] = [mul(m, rat(10)), e - 1];
  let text = formatDecimal(m, Math.max(3, digits ?? 0));
  const approx = text.startsWith('≈');
  if (digits !== undefined && !approx) {
    const [whole = '', frac = ''] = text.split(',');
    text = digits > 0 ? `${whole},${frac.padEnd(digits, '0').slice(0, digits)}` : whole;
  }
  const out = `${approx ? '≈ ' : ''}${sign}${text.replace(/^≈ /, '')}·10${toSuperscript(e)}`;
  return out;
}

/** Zahlenteil einer Größe: Dezimalkomma, ganze Zahlen ab fünf Stellen gegliedert, Normdarstellung bei sehr großen und kleinen Werten. */
export function formatQuantityNumber(value: Rational): string {
  const a = { n: Math.abs(value.n), d: value.d };
  if (a.n !== 0 && (cmp(a, NORM_LOW) < 0 || cmp(a, NORM_HIGH) >= 0)) return formatNormal(value);
  if (value.d === 1) return `${value.n < 0 ? '−' : ''}${groupDigits(String(Math.abs(value.n)))}`;
  return formatDecimal(value, 3);
}


let chemText: ((value: number, format: ChemFormat) => string) | null = null;
/** Anmeldung durch `chem/formats.ts` (#2006), damit hier kein Importkreis entsteht. */
export const setChemText = (f: (value: number, format: ChemFormat) => string): void => void (chemText = f);

export function formatRational(a: Rational, format: NumberFormat = 'auto'): string {
  if (isChemFormat(format)) {
    if (!chemText) throw new MathError('Chemie-Formate sind nicht geladen');
    return chemText(toNumber(a), format);
  }
  if (isMusicFormat(format)) {
    const text = musicText(toNumber(a), format);
    if (text === null) throw new MathError(`Kein Name für ${toNumber(a)} im Format ${format}`);
    return text;
  }
  switch (format) {
    case 'dezimal':
      return formatDecimal(a);
    case 'prozent':
      return `${formatDecimal(mul(a, rat(100))).replace(/^≈ /, '≈ ')} %`;
    case 'geld':
      return formatMoney(a);
    case 'zeichen':
      return comparisonSignOf(a);
    case 'groesse':
      return formatQuantityNumber(a);
    case 'gegliedert':
      return a.d === 1 ? minus(`${a.n < 0 ? '-' : ''}${groupDigits(String(Math.abs(a.n)))}`) : formatRational(a, 'bruch');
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
  return numberTextToTex(formatRational(a, format));
}

/**
 * Zahlentext aus `formatRational` als LaTeX ohne `\(…\)`: Bruch als `\frac`, Dezimalkomma als `{,}`, Dreiergruppen mit `\,` (#1387),
 * Prozent mit `\,\%`, „≈“ als `\approx`. Vergleichszeichen bleiben, wie sie sind.
 */
export function numberTextToTex(formatted: string): string {
  const text = formatted.replace(MINUS, '-');
  const inner = fractionToTex(text);
  if (inner !== text) return inner.slice(2, -2);
  return text
    .replace(/,/g, '{,}')
    .replace(/\s*%$/, '\\,\\%')
    .replace(/^≈\s*/, '\\approx ')
    .replace(/\u202f/g, '\\,');
}

// ---------------------------------------------------------------- Getippte Antworten (#1129)

/** In welcher Form eine Zahl geschrieben ist. */
export function writtenForm(input: string): 'ganz' | 'bruch' | 'gemischt' | 'dezimal' | 'prozent' | null {
  const t = input.replace(MINUS, '-').replace(/\s+/g, ' ').trim();
  if (/%$/.test(t)) return 'prozent';
  if (/^[-+]?\d+\s+\d+\s*\/\s*\d+$/.test(t)) return 'gemischt';
  if (/\//.test(t)) return 'bruch';
  // Gegliederte Zahlen („12 500“, „1.250.000“) sind ganz; ein Komma bzw. Dezimalpunkt bleibt dezimal.
  const plain = plainNumber(t);
  if (plain !== null) return /[.,]/.test(plain) ? 'dezimal' : 'ganz';
  return /[.,]/.test(t) ? 'dezimal' : null;
}

/** Nachkommastellen einer Dezimalzahl, wie sie geschrieben ist („40,30“ → 2), und ob sie ein Komma trägt; null ohne Dezimalteil. */
function decimalPart(input: string): { digits: number; comma: boolean } | null {
  const plain = plainNumber(input.replace(/\s*%$/, ''));
  const m = plain ? /([.,])(\d+)$/.exec(plain) : null;
  return m ? { digits: m[2]!.length, comma: m[1] === ',' } : null;
}

/** Währung am Ende einer getippten Antwort („40,30 €“, „5 Euro“) zählt nicht mit (#1387). */
const withoutCurrency = (s: string): string => s.replace(/\s*(?:€|eur|euro)\s*$/i, '');

/**
 * Vergleichszeichen aus einer getippten Antwort (#1387): „<“, „>“, „=“, auch als Wort („kleiner“, „ist größer als“, „gleich“) und als
 * HTML-Verweis (`&lt;`, `&gt;`). „≤“, „≥“ und „≠“ sind keine Antwort auf „<, = oder >?“ und ergeben null. Mit `symbolOnly` nur die Zeichen.
 */
export function parseComparisonSign(input: string, symbolOnly = false): ComparisonSign | null {
  const t = input.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/\s+/g, ' ').trim().toLocaleLowerCase('de-DE');
  if ((COMPARISON_SIGNS as readonly string[]).includes(t)) return t as ComparisonSign;
  if (symbolOnly) return null;
  const word = t.replace(/[.!]$/, '').replace(/^ist /, '').replace(/ (?:als|wie)$/, '').trim();
  if (word === 'kleiner') return '<';
  if (word === 'größer' || word === 'groesser' || word === 'grösser') return '>';
  if (word === 'gleich' || word === 'gleich groß' || word === 'gleich gross') return '=';
  return null;
}

const plainText = (s: string): string =>
  s
    .replace(MINUS, '-')
    .replace(/[  ]+/g, ' ')
    .trim()
    .toLocaleLowerCase('de-DE');

/**
 * Stimmt eine getippte Zahl-Antwort? (Die vollständige Prüfung mit Punkten, Lösungsmengen, Wurzeln und Termen ist `checkTypedAnswer` in
 * `answer.ts`; sie ruft diese hier für Zahlen und Text.) Zahlen zählen, wenn sie gleich viel wert sind (0,75 = 3/4 = 6/8 = 75 %). Mit `strict` muss die Antwort
 * zusätzlich so geschrieben sein wie die Lösung: Bruch vollständig gekürzt, gemischte Zahl als gemischte Zahl, Dezimalzahl als
 * Dezimalzahl mit Komma und so vielen Nachkommastellen wie die Lösung (#1387), Prozent als Prozent. Nicht endende Dezimalzahlen
 * („≈ 0,667“) zählen, wenn sie auf die gezeigten Stellen stimmen. Gruppenleerzeichen („12 500“) und ein Euro-Zeichen am Ende zählen nie
 * mit. Vergleichszeichen („<“, „=“, „>“) zählen auch als Wort („kleiner“), mit `strict` nur als Zeichen. Alles andere vergleicht den
 * Text ohne Groß- und Kleinschreibung und doppelte Leerzeichen.
 */
export function checkNumberAnswer(input: string, correctText: string, strict = false): boolean {
  if (!input.trim()) return false;
  // Lösungen dürfen als Formel vorliegen (`\(\frac{3}{4}\)`, #1181); getippt wird „3/4“.
  const correct = mathToPlain(correctText);
  // Vergleichszeichen (#1387): Zeichen oder Wort; mit „zeichen!“ nur das Zeichen.
  const sign = parseComparisonSign(correct, true);
  if (sign) return parseComparisonSign(input, strict) === sign;
  const approx = /^≈\s*/.test(correct.trim());
  const want = parseRational(withoutCurrency(correct).replace(/^≈\s*/, '').replace(/\s*%$/, '') + (/%\s*$/.test(correct) ? ' %' : ''));
  const got = parseRational(input) ?? parseRational(withoutCurrency(input));
  if (want && got) {
    if (approx) {
      const digits = (correct.split(/[.,]/)[1] ?? '').replace(/\D/g, '').length;
      const f = 10 ** digits;
      return Math.round(toNumber(got) * f) === Math.round(toNumber(want) * f) && (!strict || writtenForm(withoutCurrency(input)) === 'dezimal');
    }
    if (!eq(want, got)) return false;
    if (!strict) return true;
    const form = writtenForm(withoutCurrency(correct));
    const mine = writtenForm(withoutCurrency(input));
    if (form === 'bruch') {
      // vollständig gekürzt: „6/8“ zählt nicht, „3/4“ schon
      const m = /^\s*[-+−]?\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(input.replace(MINUS, '-'));
      return mine === 'bruch' && !!m && gcd(Number(m[1]), Number(m[2])) === 1;
    }
    if (form === 'ganz') return mine === 'ganz';
    if (form === 'dezimal') {
      if (mine !== 'dezimal') return false;
      // Geldbeträge (#1387): Endet die Lösung auf eine Null („40,30“, „5,00“), stammt sie aus „geld“ (dezimal schreibt keine
      // Endnullen); dann zählt nur die Schreibweise mit Komma und gleich vielen Nachkommastellen. Sonst wie bisher jede Dezimalschreibweise.
      const wantDec = decimalPart(withoutCurrency(correct));
      if (!wantDec || !/0\s*$/.test(withoutCurrency(correct).split(/[.,]/)[1] ?? '')) return true;
      const mineDec = decimalPart(withoutCurrency(input));
      return !!mineDec && mineDec.comma && mineDec.digits === wantDec.digits;
    }
    return mine === form;
  }
  return plainText(input) === plainText(correct);
}
