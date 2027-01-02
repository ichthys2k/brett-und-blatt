import type { Rng } from '@brett-und-blatt/engine';
import type { Level } from './faltAufgaben';

/*
 * Stellenwert-Werkstatt (Dezimalzahlen, Klasse 6). Alle Werte sind ganze Tausendstel, damit nichts gerundet wird.
 * Spalten der Stellenwerttafel von links: H Z E , z h t.
 */

export const PLACES = [
  { short: 'H', name: 'Hunderter', value: 100_000 },
  { short: 'Z', name: 'Zehner', value: 10_000 },
  { short: 'E', name: 'Einer', value: 1_000 },
  { short: 'z', name: 'Zehntel', value: 100 },
  { short: 'h', name: 'Hundertstel', value: 10 },
  { short: 't', name: 'Tausendstel', value: 1 },
] as const;

export type Counts = number[];
export const COUNT_MAX = 19;

export const valueOfCounts = (counts: readonly number[]) => counts.reduce((sum, n, i) => sum + n * PLACES[i]!.value, 0);

/** Die Ziffern einer Zahl unter 1000, Spalte für Spalte. */
export const countsOf = (value: number): Counts => PLACES.map((p) => Math.floor(value / p.value) % 10);

/** Deutsche Schreibweise mit Komma; ohne `decimals` fallen Endnullen weg. */
export function formatValue(value: number, decimals = 0): string {
  const whole = Math.floor(value / 1000);
  let frac = String(value % 1000).padStart(3, '0').replace(/0+$/, '');
  frac = frac.padEnd(decimals, '0');
  return frac ? `${whole},${frac}` : String(whole);
}

/** Liest „12,50“ als 12500 Tausendstel. Mehr als drei Nachkommastellen nur, wenn sie Nullen sind. */
export function parseValue(text: string): number | null {
  const match = /^(\d{1,9})(?:,(\d+))?$/.exec(text.replace(/\s/g, ''));
  if (!match) return null;
  const frac = match[2] ?? '';
  if (/[1-9]/.test(frac.slice(3))) return null;
  return Number(match[1]) * 1000 + Number(frac.slice(0, 3).padEnd(3, '0'));
}

const FORMAT_HINT = 'Schreibe nur eine Zahl, Kommazahlen mit Komma statt Punkt, zum Beispiel 3,5.';
const pick = <T>(rng: Rng, list: readonly T[]): T => list[rng.int(list.length)]!;
const between = (rng: Rng, low: number, high: number) => low + rng.int(high - low + 1);

function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = rng.int(i + 1);
    [out[i], out[k]] = [out[k]!, out[i]!];
  }
  return out;
}

/* 1: Plättchen legen */

export interface LayTask {
  target: number;
  text: string;
  /** So viele Spalten von links zeigt die Tafel (5: bis Hundertstel, 6: bis Tausendstel). */
  columns: number;
}

export function layTask(rng: Rng, level: Level): LayTask {
  if (level === 'leicht') {
    // Höchstens Hundertstel, gern mit Platzhalternull.
    const digits = [0, rng.int(2) ? between(rng, 1, 9) : 0, rng.int(10), rng.int(10), rng.int(2) ? between(rng, 1, 9) : 0];
    if (digits[3] === 0 && digits[4] === 0) digits[3] = between(rng, 1, 9);
    const target = valueOfCounts(digits);
    return { target, text: formatValue(target), columns: 5 };
  }
  if (rng.int(2)) {
    // Beschreibung in Worten, eine Anzahl ist größer als 9.
    const big = pick(rng, [2, 3, 4]);
    const small = pick(rng, [2, 3, 4, 5].filter((i) => i !== big && (i > big || big === 4)));
    const parts = [
      { i: big, n: between(rng, 11, 19) },
      { i: small, n: between(rng, 2, 9) },
    ].sort((a, b) => a.i - b.i);
    const target = parts.reduce((sum, p) => sum + p.n * PLACES[p.i]!.value, 0);
    return { target, text: parts.map((p) => `${p.n} ${PLACES[p.i]!.name}`).join(' und '), columns: 6 };
  }
  const digits = [rng.int(3) === 0 ? between(rng, 1, 9) : 0, rng.int(10), rng.int(10), rng.int(10), rng.int(10), between(rng, 1, 9)];
  digits[pick(rng, [2, 3, 4])] = 0;
  const target = valueOfCounts(digits);
  return { target, text: formatValue(target), columns: 6 };
}

/** `null`, wenn die Zahl richtig liegt (richtiger Wert, höchstens 9 je Spalte). */
export function layHint(counts: readonly number[], target: number): string | null {
  const value = valueOfCounts(counts);
  if (value === target) return counts.some((n) => n > 9) ? 'Der Wert stimmt. In eine Spalte gehören aber höchstens 9 Plättchen: 10 werden zu 1 in der Spalte links.' : null;
  if (value === 0) return 'Die Tafel ist noch leer. Lege mit + Plättchen in die Spalten.';
  const figures = (list: readonly number[]) => list.filter((n) => n > 0).join();
  const wanted = countsOf(target);
  if (figures(counts) === figures(wanted)) return 'Die Ziffern passen, liegen aber in den falschen Spalten. Links vom Komma stehen H, Z, E, rechts davon z, h, t.';
  const size = value > target ? 'zu groß' : 'zu klein';
  const first = PLACES.findIndex((_, i) => (counts[i] ?? 0) !== wanted[i]);
  return `Du hast ${formatValue(value)} gelegt, das ist ${size}. Schau dir die Spalte ${PLACES[first]!.name} an.`;
}

/* 2: Bündeln und Entbündeln */

export type BundleTask = { kind: 'bundle'; counts: Counts } | { kind: 'unbundle'; counts: Counts; column: number; need: number };

/** 10 Plättchen der Spalte werden zu 1 in der Spalte links. */
export function bundle(counts: readonly number[], column: number): Counts | null {
  if (column < 1 || (counts[column] ?? 0) < 10) return null;
  const next = [...counts];
  next[column]! -= 10;
  next[column - 1]! += 1;
  return next;
}

/** 1 Plättchen wird zu 10 in der Spalte rechts. */
export function unbundle(counts: readonly number[], column: number): Counts | null {
  if (column >= PLACES.length - 1 || (counts[column] ?? 0) < 1) return null;
  const next = [...counts];
  next[column]! -= 1;
  next[column + 1]! += 10;
  return next;
}

export const bundleDone = (task: BundleTask, counts: readonly number[]) => (task.kind === 'bundle' ? counts.every((n) => n <= 9) : counts[task.column]! >= task.need);

export function bundleTask(rng: Rng, level: Level): BundleTask {
  const counts: Counts = [0, 0, between(rng, 1, 8), rng.int(9), rng.int(9), 0];
  if (rng.int(2)) {
    if (level === 'leicht') {
      counts[pick(rng, [3, 4])] = between(rng, 10, 18);
    } else {
      // Kette: Nach dem ersten Bündeln sind links daneben wieder 10.
      counts[5] = between(rng, 10, 18);
      counts[4] = 9;
      counts[3] = rng.int(2) ? 9 : between(rng, 10, 15);
    }
    return { kind: 'bundle', counts };
  }
  const column = level === 'leicht' ? pick(rng, [3, 4]) : pick(rng, [4, 5]);
  counts[column] = rng.int(8);
  counts[column - 1] = between(rng, 1, 8);
  // Schwer: Die Spalte direkt links ist leer, man muss zweimal entbündeln.
  if (level === 'schwer') {
    counts[column - 2] = between(rng, 1, 8);
    counts[column - 1] = 0;
  }
  return { kind: 'unbundle', counts, column, need: counts[column]! + 10 };
}

/* 3: Nullen-Fallen */

export type ZeroTask =
  | { kind: 'equal'; base: string; options: string[] }
  | { kind: 'strip'; shown: string; value: number }
  | { kind: 'compare'; left: string; right: string };

export function zeroTask(rng: Rng, level: Level): ZeroTask {
  const whole = rng.int(level === 'leicht' ? 3 : 10);
  const d = between(rng, 1, 9);
  const kind = pick(rng, ['equal', 'strip', 'compare'] as const);
  if (kind === 'equal') {
    // Vor 0,5 sähe eine weitere Null (00,5) seltsam aus: Dann gibt es nur Endnullen.
    const right = [`${whole},${d}0`, whole ? `0${whole},${d}` : `${whole},${d}000`];
    const wrong = [`${whole},0${d}`, `${whole || ''}${d},0`];
    if (level === 'schwer') {
      right.push(`${whole},${d}00`);
      wrong.push(`${whole},00${d}`);
    }
    return { kind, base: `${whole},${d}`, options: shuffled(rng, [...right, ...wrong]) };
  }
  if (kind === 'strip') {
    const head = level === 'leicht' ? between(rng, 1, 9) * pick(rng, [1, 10]) : pick(rng, [0, between(rng, 1, 9) * 100 + between(rng, 1, 9), between(rng, 1, 9) * 10]);
    const frac = level === 'leicht' ? pick(rng, [`${d}`, `0${d}`]) : pick(rng, [`${d}`, `0${d}`, `00${d}`, `${d}0${between(rng, 1, 9)}`]);
    const value = parseValue(`${head},${frac}`)!;
    const lead = rng.int(2) ? '0' : '';
    const trail = lead ? rng.int(3) : between(rng, 1, 2);
    return { kind, shown: `${lead}${head},${frac}${'0'.repeat(trail)}`, value };
  }
  const other = between(rng, 1, 9);
  const pairs: [string, string][] =
    level === 'leicht'
      ? [
          [`${whole},${d}`, `${whole},0${d}`],
          [`${whole},${d}0`, `${whole},${d}`],
          [`${whole},${d}`, `${whole},${d}${other}`],
        ]
      : [
          [`${whole},${d}0${other}`, `${whole},${d}${other}`],
          [`${whole},0${d}`, `${whole},0${d}0`],
          [`${whole},${d}`, `${whole},0${d}${other}`],
        ];
  const [left, right] = shuffled(rng, pick(rng, pairs));
  return { kind, left: left!, right: right! };
}

export const isEqual = (a: string, b: string) => parseValue(a) === parseValue(b);

export const compareSign = (left: string, right: string) => {
  const difference = parseValue(left)! - parseValue(right)!;
  return difference < 0 ? '<' : difference > 0 ? '>' : '=';
};

/** `null`, wenn genau die überflüssigen Nullen gestrichen sind. */
export function stripHint(answer: string, value: number): string | null {
  const parsed = parseValue(answer);
  if (parsed === null) return FORMAT_HINT;
  if (parsed !== value) return 'Der Wert hat sich geändert. Eine Platzhalternull zwischen Komma und Ziffer oder vor dem Komma (wie in 30) darfst du nicht streichen.';
  return answer.replace(/\s/g, '') === formatValue(value) ? null : 'Der Wert stimmt, aber eine Null ist noch überflüssig: ganz vorne oder am Ende hinter dem Komma.';
}

/* 4: Größen mit Komma */

/** Größe mit Einheit; Geld mit Komma immer mit zwei Stellen (3,40 €). */
export const formatSize = (value: number, unit: string) => `${formatValue(value, unit === '€' && value % 1000 ? 2 : 0)} ${unit}`;

export interface Conversion {
  from: string;
  to: string;
  /** Wie viele der kleinen Einheit ergeben eine große. */
  factor: number;
  /** `true`: von der großen zur kleinen Einheit (mal `factor`). */
  down: boolean;
}

export interface SizeTask extends Conversion {
  /** Tausendstel der Einheit `from`. */
  value: number;
  /** Tausendstel der Einheit `to`. */
  result: number;
  /** Behauptung eines Kindes, die man prüfen soll (Tausendstel von `to`); sonst `null`. */
  claim: number | null;
}

const UNITS: readonly { big: string; small: string; factor: number }[] = [
  { big: 'm', small: 'cm', factor: 100 },
  { big: 'cm', small: 'mm', factor: 10 },
  { big: 'km', small: 'm', factor: 1000 },
  { big: 'kg', small: 'g', factor: 1000 },
  { big: '€', small: 'ct', factor: 100 },
];
const TIME = { big: 'h', small: 'min', factor: 60 };

export const unitRule = (c: Conversion) => (c.down ? `1 ${c.from} = ${c.factor} ${c.to}` : `1 ${c.to} = ${c.factor} ${c.from}`);

export function sizeTask(rng: Rng, level: Level): SizeTask {
  const time = level === 'schwer' && rng.int(3) === 0;
  const unit = time ? TIME : pick(rng, UNITS);
  const down = rng.int(2) === 0;
  // Anzahl der kleinen Einheit.
  let n: number;
  if (time) {
    do n = pick(rng, [6, 15]) * between(rng, 1, 16);
    while (n % 60 === 0);
  } else if (level === 'leicht') {
    const step = unit.factor === 1000 ? 100 : unit.factor === 100 ? 10 : 1;
    n = step * between(rng, 1, 99);
  } else {
    n = pick(rng, [between(rng, 1, 9), between(rng, 1, 9) * unit.factor + between(rng, 1, 9), between(rng, 11, 999)]);
  }
  const big = (n * 1000) / unit.factor;
  const small = n * 1000;
  const value = down ? big : small;
  const result = down ? small : big;
  const task = { from: down ? unit.big : unit.small, to: down ? unit.small : unit.big, factor: unit.factor, down, value, result };
  if (rng.int(3) !== 0) return { ...task, claim: null };
  if (rng.int(4) === 0) return { ...task, claim: result };
  // Typische Fehler: mit 100 statt 60 gerechnet, Komma um eine Stelle verrutscht.
  const wrong = time ? [down ? value * 100 : value / 100] : [result * 10, result / 10].filter(Number.isInteger);
  return { ...task, claim: pick(rng, wrong) };
}

export function sizeHint(task: SizeTask, answer: string): string | null {
  const parsed = parseValue(answer.replace(/(cm|mm|km|kg|min|ct|m|g|h|€)\s*$/, ''));
  if (parsed === null) return FORMAT_HINT;
  if (parsed === task.result) return null;
  const how = `${unitRule(task)}. Von ${task.from} nach ${task.to} rechnest du ${task.down ? 'mal' : 'geteilt durch'} ${task.factor}.`;
  if (task.factor === 60) return `Eine Stunde hat 60 Minuten, nicht 100. ${how}`;
  const [low, high] = [Math.min(parsed, task.result), Math.max(parsed, task.result)];
  if (low > 0 && [10, 100, 1000, 10_000, 100_000, 1_000_000].includes(high / low)) return `Das Komma ist verrutscht. ${how}`;
  return how;
}
