/*
 * Dezimalzahlen und Prozente (Lernmodule, Klasse 6): reine Logik mit genauen Brüchen aus ganzen Zahlen, deutsches
 * Komma, Periode in Klammern (0,(3)). Aufgaben entstehen aus dem Seed-Rng.
 */
import type { Rng } from '@brett-und-blatt/engine';
import type { Level } from './faltAufgaben';

export interface Frac {
  readonly n: number;
  readonly d: number;
}
export type Form = 'bruch' | 'dezimal' | 'prozent';
export const FORMS: readonly Form[] = ['bruch', 'dezimal', 'prozent'];
export const FORM_LABELS: Record<Form, string> = { bruch: 'Bruch', dezimal: 'Dezimalzahl', prozent: 'Prozent' };

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
/** Gekürzter Bruch mit positivem Nenner. */
export function frac(n: number, d: number): Frac {
  if (d === 0) throw new Error('Nenner 0');
  const g = gcd(n, d) * Math.sign(d);
  return { n: n / g || 0, d: d / g };
}
export const same = (a: Frac, b: Frac): boolean => a.n * b.d === b.n * a.d;
export const compare = (a: Frac, b: Frac): -1 | 0 | 1 => Math.sign(a.n * b.d - b.n * a.d) as -1 | 0 | 1;
export const times = (a: Frac, k: number, m = 1): Frac => frac(a.n * k, a.d * m);

export interface Division {
  whole: number;
  /** Nachkommaziffern bis zum Ende oder bis zur ersten Wiederholung eines Rests. */
  digits: number[];
  /** `rests[i]` ist der Rest vor der Ziffer `digits[i]`. */
  rests: number[];
  /** Ab dieser Nachkommastelle wiederholt sich alles; `null`: die Division geht auf. */
  repeat: number | null;
}

/** Schriftliche Division `n : d` (n ≥ 0, d > 0). */
export function divide(n: number, d: number): Division {
  const digits: number[] = [];
  const rests: number[] = [];
  let rest = n % d;
  while (rest !== 0 && !rests.includes(rest)) {
    rests.push(rest);
    digits.push(Math.floor((rest * 10) / d));
    rest = (rest * 10) % d;
  }
  return { whole: Math.floor(n / d), digits, rests, repeat: rest === 0 ? null : rests.indexOf(rest) };
}

export function decimalText(value: Frac): string {
  const { whole, digits, repeat } = divide(Math.abs(value.n), value.d);
  const sign = value.n < 0 ? '−' : '';
  if (digits.length === 0) return `${sign}${whole}`;
  const tail = repeat === null ? digits.join('') : `${digits.slice(0, repeat).join('')}(${digits.slice(repeat).join('')})`;
  return `${sign}${whole},${tail}`;
}
export const isPeriodic = (value: Frac): boolean => divide(Math.abs(value.n), value.d).repeat !== null;
export const percentText = (value: Frac): string => `${decimalText(times(value, 100))} %`;
export const fracText = (value: Frac): string => (value.d === 1 ? `${value.n}` : `${value.n}/${value.d}`);
export const formText = (value: Frac, form: Form): string => (form === 'bruch' ? fracText(value) : form === 'dezimal' ? decimalText(value) : percentText(value));

export interface Parsed {
  value: Frac;
  /** So, wie geschrieben: bei `2/8` ist das nicht gekürzt. */
  reduced: boolean;
}

/** Liest `3/4`, `0,75`, `0.75`, `0,(3)` oder `75` (auch mit `%`, das nicht mitrechnet). `null`: nicht lesbar. */
export function parseNumber(input: string): Parsed | null {
  const text = input.replace(/[\s%]/g, '');
  const ratio = /^(\d{1,6})\/(\d{1,6})$/.exec(text);
  if (ratio) {
    const [n, d] = [Number(ratio[1]), Number(ratio[2])];
    return d === 0 ? null : { value: frac(n, d), reduced: gcd(n, d) === 1 };
  }
  const dec = /^(\d{1,6})(?:[,.](\d{0,6})(?:\((\d{1,6})\))?)?$/.exec(text);
  if (!dec) return null;
  const [, whole = '0', fixed = '', period] = dec;
  const scale = 10 ** fixed.length;
  const head = Number(whole) * scale + Number(fixed || 0);
  if (!period) return { value: frac(head, scale), reduced: true };
  const nines = 10 ** period.length - 1;
  return { value: frac(head * nines + Number(period), scale * nines), reduced: true };
}

/** `null`: richtig. Sonst ein kurzer Hinweis. `value` ist der gesuchte Anteil (bei Prozent vor dem Mal 100), `given` die vorgegebene Darstellung (`null`: eine Figur). */
export function checkAnswer(value: Frac, form: Form, input: string, needReduced = false, given: Form | null = null): string | null {
  const parsed = parseNumber(input);
  if (!parsed) return form === 'bruch' ? 'Schreibe den Bruch als Zähler/Nenner, z. B. 3/4.' : 'Schreibe eine Zahl mit Komma, z. B. 0,25.';
  const target = form === 'prozent' ? times(value, 100) : value;
  if (form === 'bruch' && !input.includes('/') && value.d !== 1) return 'Gesucht ist ein Bruch: Zähler/Nenner.';
  if (form !== 'bruch' && input.includes('/')) return `Gesucht ist ${form === 'prozent' ? 'eine Prozentzahl' : 'eine Dezimalzahl'}, kein Bruch.`;
  if (same(parsed.value, target)) return form === 'bruch' && needReduced && !parsed.reduced ? 'Der Wert stimmt. Kürze noch vollständig.' : null;
  if (isPeriodic(target) && !input.includes('(') && form !== 'bruch') return 'Die Ziffern hören nicht auf. Setze die Periode in Klammern, z. B. 0,(3).';
  if (form === 'bruch') {
    if (parsed.value.n !== 0 && same(parsed.value, frac(value.d, value.n || 1))) return 'Zähler und Nenner sind vertauscht.';
    if (given === 'prozent') return 'Prozent heißt Hundertstel: Schreibe die Prozentzahl über den Nenner 100 und kürze. Bei einem Komma erweitere vorher.';
    if (given === 'dezimal') return 'Lies die Dezimalzahl als Zehntel, Hundertstel oder Tausendstel. Schreibe das als Bruch und kürze.';
    return 'Oben stehen die gefärbten Teile, unten alle Teile. Dann kürzen.';
  }
  if (same(parsed.value, times(target, 10)) || same(parsed.value, times(target, 1, 10))) return 'Fast. Das Komma steht um eine Stelle falsch.';
  if (form === 'prozent' && same(parsed.value, value)) return 'Prozent heißt Hundertstel: Multipliziere noch mit 100.';
  if (form === 'dezimal' && same(parsed.value, times(value, 100))) return 'Das ist die Prozentzahl. Teile noch durch 100.';
  if (given === 'prozent') return 'Teile die Prozentzahl durch 100: Das Komma rückt zwei Stellen nach links.';
  if (given === 'dezimal') return 'Multipliziere mit 100: Das Komma rückt zwei Stellen nach rechts.';
  return form === 'prozent' ? 'Erweitere auf den Nenner 100 oder teile den Zähler durch den Nenner und multipliziere mit 100.' : 'Teile den Zähler durch den Nenner oder erweitere auf Zehntel oder Hundertstel.';
}

const EASY_DENOMS = [2, 4, 5, 10, 20, 25, 50, 100];
const HARD_DENOMS = [8, 20, 25, 40, 50, 125, 200];
const PERIOD_DENOMS = [3, 6, 9, 11, 12, 15];

/** Echter Anteil zwischen 0 und 1 mit einem der Nenner (gekürzt). */
export function randomShare(rng: Rng, denoms: readonly number[]): Frac {
  const d = rng.pick(denoms);
  const tops = Array.from({ length: d - 1 }, (_, i) => i + 1).filter((n) => gcd(n, d) === 1);
  return frac(rng.pick(tops), d);
}

/**
 * Falsche Werte, die typischen Fehlern ähneln; zusammen mit `value` genau `count` verschiedene, gemischt. Hat `value`
 * höchstens drei Nachkommastellen, gilt das auch für die falschen; nur Brüche dürfen „gefärbt zu nicht gefärbt“ zeigen.
 */
export function choices(rng: Rng, value: Frac, count = 4, form: Form = 'dezimal'): Frac[] {
  const out = [value];
  const short = (c: Frac) => 1000 % c.d === 0;
  const add = (c: Frac, any = false) => {
    if (out.length < count && c.n > 0 && c.n < c.d && (any || !short(value) || short(c)) && !out.some((o) => same(o, c))) out.push(c);
  };
  if (form === 'bruch') add(frac(value.n, value.d - value.n), true);
  for (const c of rng.shuffle([times(value, 1, 10), times(value, 10), frac(value.d - value.n, value.d), frac(value.n, 10), frac(value.n, 100), frac(value.d, 100)])) add(c);
  for (let k = 1; out.length < count; k++) {
    add(frac(value.n * 20 + k * value.d, value.d * 20));
    add(frac(value.n * 20 - k * value.d, value.d * 20));
  }
  return rng.shuffle(out);
}

/** Hunderterfeld: Zielzahl an Kästchen und die Darstellung, in der sie verlangt wird. */
export function gridTask(rng: Rng, level: Level): { cells: number; form: Form; value: Frac } {
  const cells = level === 'leicht' ? 5 * (1 + rng.int(19)) : 1 + rng.int(99);
  const form = level === 'leicht' ? rng.pick(['prozent', 'prozent', 'dezimal', 'bruch'] as const) : rng.pick(['dezimal', 'bruch', 'bruch'] as const);
  if (form !== 'bruch') return { cells, form, value: frac(cells, 100) };
  const value = randomShare(rng, level === 'leicht' ? [2, 4, 5, 10] : [4, 5, 20, 25, 50]);
  return { cells: (value.n * 100) / value.d, form, value };
}

export const FIGURE_COLUMNS: Record<number, number> = { 10: 5, 20: 5, 25: 5, 50: 10 };

/** Gefärbte Figur aus 10, 20, 25 oder 50 Teilen; schwer: verstreut gefärbt. */
export function figureTask(rng: Rng, level: Level): { parts: number; filled: boolean[]; value: Frac } {
  const parts = rng.pick(level === 'leicht' ? [10, 20] : [20, 25, 50]);
  const count = 1 + rng.int(parts - 1);
  const filled = Array.from({ length: parts }, (_, i) => i < count);
  return { parts, filled: level === 'leicht' ? filled : rng.shuffle(filled), value: frac(count, parts) };
}

/** Umwandeln: eine Darstellung ist gegeben, die beiden anderen fehlen. Periodische Werte gibt es nur vom Bruch aus. */
export function convertTask(rng: Rng, level: Level): { value: Frac; given: Form; periodic: boolean } {
  const periodic = level === 'schwer' && rng.chance(0.4);
  const value = randomShare(rng, level === 'leicht' ? EASY_DENOMS : periodic ? PERIOD_DENOMS : HARD_DENOMS);
  const repeats = isPeriodic(value);
  // Nenner wie 12 oder 15 können auch aufgehen (3/12 kürzt sich weg); entscheidend ist der Wert.
  return { value, given: repeats ? 'bruch' : rng.pick(FORMS), periodic: repeats };
}

export interface Slice {
  name: string;
  percent: number;
}
export type CompareTask =
  | { kind: 'anteile'; question: string; options: string[]; right: number; explain: string }
  | { kind: 'rabatt'; question: string; options: string[]; right: number; explain: string }
  | { kind: 'kreis'; question: string; options: string[]; right: number; explain: string; slices: Slice[] };
export type CompareKind = CompareTask['kind'];
export const COMPARE_KINDS: readonly CompareKind[] = ['anteile', 'rabatt', 'kreis'];

export const euro = (cents: number): string => `${(cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',')} €`;

export function compareTask(rng: Rng, level: Level, kind: CompareKind): CompareTask {
  if (kind === 'anteile') {
    const denoms = level === 'leicht' ? [10, 20, 25, 50] : [4, 5, 8, 20, 25, 40, 50];
    const share = () => {
      const of = rng.pick(denoms);
      return { of, got: 1 + rng.int(of - 1) };
    };
    const a = share();
    let b = share();
    // Damit der Vergleich lohnt, liegen die Anteile nah beieinander.
    for (let i = 0; i < 200 && (b.of === a.of || Math.abs(a.got / a.of - b.got / b.of) > 0.15); i++) b = share();
    const side = compare(frac(a.got, a.of), frac(b.got, b.of));
    return {
      kind,
      question: 'Mia und Ben werfen auf den Korb. Wer hat anteilig öfter getroffen?',
      options: [`Mia: ${a.got} von ${a.of}`, `Ben: ${b.got} von ${b.of}`, 'Beide Anteile sind gleich'],
      right: side > 0 ? 0 : side < 0 ? 1 : 2,
      explain: `Mia: ${percentText(frac(a.got, a.of))}, Ben: ${percentText(frac(b.got, b.of))}.`,
    };
  }
  if (kind === 'rabatt') {
    const price = rng.pick([20, 40, 60, 80, 120]);
    const percent = rng.pick(level === 'leicht' ? [10, 25, 50] : [5, 15, 20, 30, 35]);
    const saveA = price * percent; // in Cent
    let saveB = saveA;
    while (saveB === saveA || saveB <= 0) saveB = saveA + 100 * (rng.int(9) - 4);
    return {
      kind,
      question: `Ein Artikel kostet ${euro(price * 100)}. Bei welchem Angebot zahlst du weniger?`,
      options: [`${percent} % Rabatt`, `${euro(saveB)} Rabatt`],
      right: saveA > saveB ? 0 : 1,
      explain: `${percent} % von ${euro(price * 100)} sind ${euro(saveA)}. Das andere Angebot spart ${euro(saveB)}.`,
    };
  }
  const names = rng.shuffle(['Fußball', 'Schwimmen', 'Tanzen', 'Radfahren', 'Turnen']).slice(0, level === 'leicht' ? 3 : 4);
  const unit = level === 'leicht' ? 25 : 5;
  const percents = names.map(() => unit);
  for (let left = 100 - unit * names.length; left > 0; left -= unit) percents[rng.int(percents.length)]! += unit;
  const slices = names.map((name, i) => ({ name, percent: percents[i]! }));
  const asked = rng.pick(slices);
  // Falsche Antworten: andere Stücke, der Rest des Kreises, knapp daneben. Alle auf 5 % genau wie die Striche am Rand.
  const near = [...percents, 100 - asked.percent, asked.percent + 10, asked.percent - 10, asked.percent + 5, asked.percent - 5, asked.percent + 15];
  const wrong = [...new Set(near)].filter((p) => p !== asked.percent && p > 0 && p < 100);
  const values = rng.shuffle([asked.percent, ...rng.shuffle(wrong).slice(0, 3)]).map((p) => frac(p, 100));
  const label = level === 'leicht' ? percentText : fracText;
  return {
    kind,
    question: `Welcher Anteil gehört zu „${asked.name}“?`,
    options: values.map(label),
    right: values.findIndex((v) => same(v, frac(asked.percent, 100))),
    explain: `${asked.name}: ${asked.percent} % = ${fracText(frac(asked.percent, 100))} des Kreises.`,
    slices,
  };
}

export type CardForm = Form | 'bild';
export interface Card {
  id: number;
  value: Frac;
  form: CardForm;
}
const CARD_FORMS: readonly CardForm[] = ['bruch', 'bild', 'dezimal', 'prozent'];

/** `count` verschiedene Werte, deren Nenner in 100 aufgeht (damit das Bild stimmt). */
export function cardValues(rng: Rng, level: Level, count: number): Frac[] {
  const denoms = level === 'leicht' ? [2, 4, 5, 10] : [4, 5, 10, 20, 25, 50];
  const pool: Frac[] = [];
  for (const d of denoms) for (let n = 1; n < d; n++) if (gcd(n, d) === 1) pool.push(frac(n, d));
  return rng.shuffle(pool).slice(0, count);
}

/** Memory: je Wert zwei verschiedene Darstellungen. */
export function memoryDeck(rng: Rng, level: Level): Card[] {
  const cards = cardValues(rng, level, level === 'leicht' ? 6 : 8).flatMap((value) =>
    rng
      .shuffle(CARD_FORMS)
      .slice(0, 2)
      .map((form) => ({ value, form })),
  );
  return rng.shuffle(cards).map((card, id) => ({ ...card, id }));
}

/** Quartett: je Wert alle vier Darstellungen, gemischt. */
export function quartetDeck(rng: Rng, level: Level): Card[] {
  const cards = cardValues(rng, level, level === 'leicht' ? 3 : 5).flatMap((value) => CARD_FORMS.map((form) => ({ value, form })));
  return rng.shuffle(cards).map((card, id) => ({ ...card, id }));
}

export const isQuartet = (cards: readonly Card[]): boolean =>
  cards.length === 4 && cards.every((c) => same(c.value, cards[0]!.value)) && new Set(cards.map((c) => c.form)).size === 4;
