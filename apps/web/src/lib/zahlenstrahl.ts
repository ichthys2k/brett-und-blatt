import type { Rng } from '@brett-und-blatt/engine';
import type { Level } from './faltAufgaben';

/*
 * Zahlenstrahl-Lupe (Module „Dezimalzahlen“): Alle Werte sind ganze Zahlen in Tausendsteln (2,35 = 2350). So wird nie mit
 * Gleitkommazahlen gerechnet oder verglichen.
 */

/** Wert in Tausendsteln. */
export type Milli = number;

/** Nachkommastellen, die ein Schritt braucht: 1000 → 0, 100 → 1, 10 → 2, 1 → 3. */
export const placesOf = (step: Milli): number => (step >= 1000 ? 0 : step >= 100 ? 1 : step >= 10 ? 2 : 3);

/** Deutsche Schreibweise mit Komma. Ohne `places` so kurz wie möglich; `places` schneidet nie Stellen ab. */
export function format(value: Milli, places = 0): string {
  const abs = Math.abs(value);
  const digits = String(abs % 1000).padStart(3, '0').replace(/0+$/, '');
  const fraction = digits.padEnd(places, '0');
  return `${value < 0 ? '-' : ''}${Math.floor(abs / 1000)}${fraction ? `,${fraction}` : ''}`;
}

/** Liest „2,5“, „2.5“ oder „ 2,50 “. `null`, wenn es keine Zahl mit höchstens drei Nachkommastellen ist. */
export function parseDecimal(text: string): Milli | null {
  const match = /^(\d{1,6})(?:[,.](\d+))?$/.exec(text.trim());
  if (!match) return null;
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (fraction.length > 3) return null;
  return Number(match[1]) * 1000 + Number(fraction.padEnd(3, '0'));
}

export const INPUT_HINT = 'Schreib eine Zahl mit Komma und höchstens drei Nachkommastellen, zum Beispiel 2,35.';

/* ---------- Zahlenstrahl: ablesen und setzen ---------- */

/** Zehn Schritte der Größe `step` ab `start`; gesucht ist der Strich `index` (1 bis 9). */
export interface LineTask {
  start: Milli;
  step: Milli;
  index: number;
  target: Milli;
}

export function lineTask(rng: Rng, level: Level): LineTask {
  const step = level === 'leicht' ? 100 : rng.pick([10, 10, 1]);
  // Der Anfang liegt immer auf einem Strich der nächstgröberen Stelle (bis etwa 10).
  const start = rng.int(10000 / (step * 10)) * step * 10;
  const index = 1 + rng.int(9);
  return { start, step, index, target: start + index * step };
}

export const tickValue = (task: Pick<LineTask, 'start' | 'step'>, index: number): Milli => task.start + index * task.step;

/** Hilfe zu einer falschen Zahl am Strahl; `null`, wenn sie stimmt. */
export function lineHint(task: LineTask, answer: Milli): string | null {
  if (answer === task.target) return null;
  const step = format(task.step);
  const offset = task.target - task.start;
  if (offset !== 0 && (answer - task.start === offset * 10 || (answer - task.start) * 10 === offset)) return `Achte auf die Stelle: Von Strich zu Strich sind es ${step}.`;
  const side = answer > task.target ? 'zu groß' : 'zu klein';
  return `Deine Zahl ist ${side}. Zähle ab ${format(task.start, placesOf(task.step))} die Striche: Jeder Schritt ist ${step}.`;
}

/* ---------- Lupe ---------- */

export interface LupeTask {
  target: Milli;
  /** Schrittweiten nacheinander; auf jeder Stufe wird ein Abschnitt gewählt, auf der letzten der Punkt. */
  steps: Milli[];
}

export function lupeTask(rng: Rng, level: Level): LupeTask {
  const places = level === 'leicht' ? 1 : 2 + rng.int(2);
  const steps = [1000, 100, 10, 1].slice(0, places + 1);
  let target = rng.int(10) * 1000;
  for (let i = 1; i <= places; i++) {
    // Die letzte Ziffer ist nie 0, sonst läge die Zahl auf einer Abschnittsgrenze.
    const digit = i === places ? 1 + rng.int(9) : rng.int(10);
    target += digit * steps[i]!;
  }
  return { target, steps };
}

/** Anfang des Zahlenstrahls auf Stufe `stage` (0 = von 0 bis 10). */
export function lupeStart(task: LupeTask, stage: number): Milli {
  if (stage === 0) return 0;
  const width = task.steps[stage - 1]!;
  return Math.floor(task.target / width) * width;
}

export const isLastStage = (task: LupeTask, stage: number) => stage === task.steps.length - 1;

/** Richtiger Strich auf der Stufe: linker Rand des Abschnitts, auf der letzten Stufe der Punkt selbst. */
export const lupeAnswer = (task: LupeTask, stage: number): number => Math.floor((task.target - lupeStart(task, stage)) / task.steps[stage]!);

export function lupeHint(task: LupeTask, stage: number, index: number): string | null {
  if (index === lupeAnswer(task, stage)) return null;
  const step = task.steps[stage]!;
  const from = lupeStart(task, stage) + index * step;
  const places = placesOf(step);
  const name = ['Ganzen', 'Zehntel', 'Hundertstel', 'Tausendstel'][places]!;
  const chosen = isLastStage(task, stage) ? `Dieser Strich ist ${format(from, places)}.` : `${format(task.target)} liegt nicht zwischen ${format(from, places)} und ${format(from + step, places)}.`;
  return `${chosen} Vergleiche die ${name}.`;
}

/* ---------- Vergleichen und ordnen ---------- */

export type Sign = '<' | '=' | '>';
export const signOf = (a: Milli, b: Milli): Sign => (a < b ? '<' : a > b ? '>' : '=');

export interface CompareValue {
  value: Milli;
  /** So steht die Zahl da, auch mit Endnullen wie „2,50“. */
  text: string;
}

const written = (value: Milli, places = 0): CompareValue => ({ value, text: format(value, places) });

export type OrderTask = { kind: 'vergleich'; left: CompareValue; right: CompareValue } | { kind: 'ordnen'; values: CompareValue[] };

export function orderTask(rng: Rng, level: Level): OrderTask {
  const whole = rng.int(9) * 1000;
  const a = 1 + rng.int(8);
  let b = 1 + rng.int(8);
  if (b === a) b = a === 8 ? 1 : a + 1;
  if (rng.chance(0.5)) {
    if (level === 'leicht') {
      const equal = rng.chance(0.2);
      const left = written(whole + a * 100);
      return { kind: 'vergleich', left, right: equal ? written(left.value, 2) : written(whole + b * 100) };
    }
    const left = written(whole + a * 100);
    const right = rng.pick([
      written(whole + a * 100, 2 + rng.int(2)),
      written(whole + (a - 1) * 100 + (1 + rng.int(9)) * 10),
      written(whole + a * 100 + 1 + rng.int(9)),
      written(whole + a * 10),
    ]);
    return rng.chance(0.5) ? { kind: 'vergleich', left, right } : { kind: 'vergleich', left: right, right: left };
  }
  const pool =
    level === 'leicht'
      ? [whole + a * 100, whole + b * 100, whole + 1000 + a * 100, whole + 1000 + b * 100]
      : [whole + a * 100, whole + a * 10, whole + a * 100 + b * 10, whole + a * 100 + b];
  const values = [...new Set(pool)];
  const shuffled: Milli[] = [];
  while (values.length > 0) shuffled.push(...values.splice(rng.int(values.length), 1));
  // Nie schon fertig geordnet vorlegen.
  if (shuffled.every((v, i) => i === 0 || shuffled[i - 1]! < v)) shuffled.reverse();
  return { kind: 'ordnen', values: shuffled.map((v) => written(v)) };
}

export function compareHint(task: { left: CompareValue; right: CompareValue }, sign: Sign): string | null {
  if (sign === signOf(task.left.value, task.right.value)) return null;
  return 'Schreib beide Zahlen mit gleich vielen Nachkommastellen (Nullen anhängen) und vergleiche Stelle für Stelle von links.';
}

/* ---------- Zahl dazwischen und Mitte ---------- */

export interface BetweenTask {
  kind: 'dazwischen' | 'mitte';
  low: Milli;
  high: Milli;
}

export function betweenTask(rng: Rng, level: Level): BetweenTask {
  const kind = rng.chance(0.5) ? 'mitte' : 'dazwischen';
  const unit = level === 'leicht' ? 100 : rng.pick([100, 10]);
  const low = rng.int(level === 'leicht' ? 80 : 9000 / unit) * unit;
  // leicht: gerade Anzahl Zehntel, damit die Mitte wieder ein Zehntel ist; schwer: benachbarte Striche.
  const width = level === 'leicht' ? rng.pick([2, 4, 6, 10]) : 1;
  return { kind, low, high: low + width * unit };
}

export const middleOf = (task: BetweenTask): Milli => (task.low + task.high) / 2;

export function betweenHint(task: BetweenTask, answer: Milli): string | null {
  const inside = answer > task.low && answer < task.high;
  if (task.kind === 'dazwischen') {
    if (inside) return null;
    // Mit einer Stelle mehr sieht man die Zahlen dazwischen; „häng eine Stelle an 3 an“ ergäbe 31.
    const places = task.low % 100 || task.high % 100 ? 3 : 2;
    return `Deine Zahl muss größer als ${format(task.low)} und kleiner als ${format(task.high)} sein. Tipp: Denk dir die Zahlen als ${format(task.low, places)} und ${format(task.high, places)}.`;
  }
  if (answer === middleOf(task)) return null;
  if (!inside) return `Die Mitte liegt zwischen ${format(task.low)} und ${format(task.high)}.`;
  return 'Die Zahl liegt dazwischen, aber nicht in der Mitte. Der Abstand nach links und nach rechts muss gleich sein.';
}

/* ---------- Runden ---------- */

/** `unit` ist die Stelle, auf die gerundet wird: 1000, 100 oder 10. */
export const roundTo = (value: Milli, unit: Milli): Milli => Math.floor((value + unit / 2) / unit) * unit;

export const UNIT_NAMES: Record<number, string> = { 1000: 'Ganze', 100: 'Zehntel', 10: 'Hundertstel' };

const UNIT_DATIVE: Record<number, string> = { 1000: 'Einern', 100: 'Zehnteln', 10: 'Hundertsteln' };

export interface RoundTask {
  value: Milli;
  unit: Milli;
}

export function roundTask(rng: Rng, level: Level): RoundTask {
  const unit = level === 'leicht' ? 1000 : rng.pick([100, 10]);
  const fine = unit / 10;
  // Manchmal mit Übertrag, wie 2,96 → 3,0.
  if (rng.chance(0.25)) {
    const top = (1 + rng.int(9)) * (unit === 1000 ? 10000 : unit * 10);
    return { value: top - (1 + rng.int(5)) * fine, unit };
  }
  const base = level === 'leicht' ? rng.int(20) * unit : rng.int(900) * unit;
  return { value: base + (1 + rng.int(9)) * fine, unit };
}

export function roundHint(task: RoundTask, answer: Milli): string | null {
  const right = roundTo(task.value, task.unit);
  if (answer === right) return null;
  const down = Math.floor(task.value / task.unit) * task.unit;
  const places = placesOf(task.unit);
  if (answer % task.unit !== 0) return `Runde auf ${UNIT_NAMES[task.unit]}: Deine Antwort darf ${places === 0 ? 'keine Nachkommastelle' : places === 1 ? 'nur eine Nachkommastelle' : 'nur zwei Nachkommastellen'} haben.`;
  return `${format(task.value)} liegt zwischen ${format(down, places)} und ${format(down + task.unit, places)}. Schau auf die Ziffer rechts neben den ${UNIT_DATIVE[task.unit]}: Bei 0 bis 4 abrunden, bei 5 bis 9 aufrunden.`;
}

/* ---------- Welche Zahlen ergeben gerundet …? ---------- */

export interface PreimageTask {
  rounded: Milli;
  unit: Milli;
  /** Sechs verschiedene Zahlen, mindestens zwei passen und mindestens zwei nicht. */
  options: Milli[];
}

export function preimageTask(rng: Rng, level: Level): PreimageTask {
  const unit = level === 'leicht' ? 1000 : rng.pick([100, 100, 10]);
  const rounded = (2 + rng.int(level === 'leicht' ? 18 : 90)) * unit;
  const half = unit / 2;
  const fine = unit / 10;
  // Die Grenzfälle: gerade noch dabei und gerade nicht mehr.
  const inside = [rounded - half, rounded + half - fine, rounded - fine * (1 + rng.int(3)), rounded + fine * (1 + rng.int(3))];
  const outside = [rounded + half, rounded - half - fine, rounded + half + fine * (1 + rng.int(3)), rounded - unit];
  const take = (from: Milli[], count: number) => {
    const rest = [...new Set(from)];
    return Array.from({ length: count }, () => rest.splice(rng.int(rest.length), 1)[0]!);
  };
  const good = 2 + rng.int(2);
  const options = [...take(inside, good), ...take(outside, 6 - good)];
  return { rounded, unit, options: take(options, options.length) };
}

export const matches = (task: PreimageTask, value: Milli) => roundTo(value, task.unit) === task.rounded;

export function preimageHint(task: PreimageTask, chosen: readonly Milli[]): string | null {
  const wrong = chosen.filter((v) => !matches(task, v));
  const missing = task.options.filter((v) => matches(task, v) && !chosen.includes(v));
  if (wrong.length === 0 && missing.length === 0) return null;
  if (wrong.length > 0) return `${format(wrong[0]!)} gerundet ist ${format(roundTo(wrong[0]!, task.unit), placesOf(task.unit))}. Nimm diese Zahl wieder weg.`;
  return `Es fehlt noch mindestens eine Zahl. Auch etwas kleinere Zahlen als ${format(task.rounded, placesOf(task.unit))} können passen, und bei einer 5 wird aufgerundet.`;
}
