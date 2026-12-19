/*
 * Übungen zum schriftlichen Rechnen (#1777): Eine Lehrkraft oder ein Elternteil beschreibt eine Übung (Rechenart, Zahlenbereiche,
 * Bedingungen, Anzahl, Modus); daraus entstehen deterministisch aus einem Seed die Aufgaben. Die ganze Übung passt in einen kurzen Text
 * (`encodePractice`), der als Link geteilt wird – kein Server, keine Konten. Reine Funktionen ohne Oberfläche.
 *
 * Schreibweise des Texts: Teile mit „.“ getrennt – `1.<Rechenart>.<Summanden>.<von-bis>.<von-bis>.<Bedingung>.<Anzahl>.<Modus>.<Verfahren>.<je Kind>.<Seed>`,
 * z. B. `1.p.2.100-999.100-999.e.10.g.-.0.k3x9a2`. Beim Teilen steht nie eine Lösung darin, die Aufgaben entstehen auf dem Gerät.
 *
 * Dezimalzahlen (#1780): Ein zwölfter Teil `<Stellen><e|v>` (z. B. `2e`, `3v`) schaltet Dezimalzahlen mit bis zu so vielen Nachkommastellen ein;
 * `e` heißt alle Zahlen haben genau so viele, `v` jede zufällig 0 bis so viele (verschieden viele, wie bei „3,75 + 12,4“). Fehlt der Teil, sind es
 * ganze Zahlen (alte Links bleiben gültig). Die Zahlenbereiche zählen dann die Ziffern ohne Komma (3-stellig und 2 Stellen: 1,00 bis 9,99).
 * Division mit Dezimalzahlen geht immer bis zum Ende auf (Nullen anhängen, kein Rest); ein Dezimal-Teiler kommt nur bei `v` vor (0,2 bis 0,9).
 */
import { Rng } from '../random';
import { decimalText, scaleToCommon, SUBTRACTION_METHODS, validateWrittenTask, writtenDecimals, type SubtractionMethod, type WrittenOp, type WrittenTask } from './written';

export type PracticeMode = 'watch' | 'guided' | 'free';
/** Addition/Subtraktion: Übertrag bzw. Entbündeln in keiner, genau einer oder mehreren Spalten (oder egal). */
export type PracticeCarry = 'any' | 'none' | 'one' | 'many';
/** Division: mit oder ohne Rest (oder egal). */
export type PracticeRemainder = 'any' | 'none' | 'yes';

export interface PracticeRange {
  min: number;
  max: number;
}

export interface PracticeSpec {
  op: WrittenOp;
  /** Nur Addition: Zahl der Summanden (2–4); sonst 2. */
  terms: number;
  /** Erste Zahl (Dividend, Minuend, erster Faktor, Summand). */
  a: PracticeRange;
  /** Zweite Zahl (Divisor, Subtrahend, zweiter Faktor, weitere Summanden). */
  b: PracticeRange;
  carry: PracticeCarry;
  remainder: PracticeRemainder;
  count: number;
  mode: PracticeMode;
  /** Von der Lehrkraft festgelegtes Subtraktionsverfahren; fehlt es, gilt die persönliche Einstellung. */
  method?: SubtractionMethod;
  /** Jedes Kind bekommt andere Zahlen (der Seed wird auf dem Gerät mit einer Kennung des Geräts gemischt). */
  perChild: boolean;
  seed: string;
  /** Dezimalzahlen (#1780): höchstens so viele Nachkommastellen (0 = ganze Zahlen). */
  decimals: number;
  /** Bei Dezimalzahlen: jede Zahl hat zufällig 0 bis `decimals` Stellen statt genau `decimals`. */
  mixedDecimals: boolean;
}

export const PRACTICE_MAX_NUMBER = 999_999;
export const PRACTICE_MAX_COUNT = 30;
export const PRACTICE_MAX_DECIMALS = 3;
export const DEFAULT_SUBTRACTION_METHOD: SubtractionMethod = 'abziehen-entbuendeln';

export const SUBTRACTION_METHOD_LABELS: Readonly<Record<SubtractionMethod, string>> = {
  'abziehen-entbuendeln': 'Abziehen mit Entbündeln',
  'ergaenzen-erweitern': 'Ergänzen mit Erweitern',
  'abziehen-erweitern': 'Abziehen mit Erweitern',
  'ergaenzen-entbuendeln': 'Ergänzen mit Entbündeln',
};

export const PRACTICE_OP_LABELS: Readonly<Record<WrittenOp, string>> = { add: 'Plus', sub: 'Minus', mul: 'Mal', div: 'Geteilt' };
export const PRACTICE_MODE_LABELS: Readonly<Record<PracticeMode, string>> = { watch: 'Zuschauen', guided: 'Geführt', free: 'Allein' };

/**
 * Welches Verfahren gilt? Vorrang (#1839): der Link der Übung vor der Vorgabe der Klasse bzw. des Familienrats (`fromClass`, gilt für alle
 * Mitglieder) vor der persönlichen Einstellung vor dem Standard. Unbrauchbare Werte zählen als nicht gesetzt.
 */
export function effectiveSubtractionMethod(fromLink?: SubtractionMethod | null, personal?: SubtractionMethod | null, fromClass?: SubtractionMethod | null): SubtractionMethod {
  const valid = (m: unknown): m is SubtractionMethod => (SUBTRACTION_METHODS as readonly unknown[]).includes(m);
  if (valid(fromLink)) return fromLink;
  if (valid(fromClass)) return fromClass;
  if (valid(personal)) return personal;
  return DEFAULT_SUBTRACTION_METHOD;
}

const clampInt = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.floor(Number.isFinite(n) ? n : min)));

function normRange(r: PracticeRange): PracticeRange {
  const min = clampInt(r.min, 0, PRACTICE_MAX_NUMBER);
  const max = clampInt(r.max, 0, PRACTICE_MAX_NUMBER);
  return min <= max ? { min, max } : { min: max, max: min };
}

/** Bringt eine Beschreibung in gültige Grenzen (Rechenart-abhängige Felder bleiben neutral). */
export function normalizePractice(spec: PracticeSpec): PracticeSpec {
  const op = spec.op;
  const a = normRange(spec.a);
  let b = normRange(spec.b);
  if (op === 'div') b = { min: Math.max(2, b.min), max: Math.max(2, b.max) };
  const method = op === 'sub' && spec.method && SUBTRACTION_METHODS.includes(spec.method) ? spec.method : undefined;
  const decimals = clampInt(spec.decimals ?? 0, 0, PRACTICE_MAX_DECIMALS);
  return {
    op,
    terms: op === 'add' ? clampInt(spec.terms, 2, 4) : 2,
    a,
    b,
    carry: op === 'add' || op === 'sub' ? spec.carry : 'any',
    remainder: op === 'div' && decimals === 0 ? spec.remainder : 'any',
    count: clampInt(spec.count, 1, PRACTICE_MAX_COUNT),
    mode: spec.mode,
    ...(method ? { method } : {}),
    perChild: spec.perChild === true,
    seed: spec.seed,
    decimals,
    mixedDecimals: decimals > 0 && spec.mixedDecimals === true,
  };
}

/** Die Spalten, in denen beim Addieren ein Übertrag entsteht bzw. beim Subtrahieren entbündelt wird. */
export function carryColumns(task: WrittenTask): number {
  const ops = task.op === 'add' || task.op === 'sub' ? scaleToCommon(task).scaled : task.operands;
  if (task.op === 'add') {
    let carry = 0;
    let cols = 0;
    for (let p = 0; p < 10; p++) {
      const total = ops.reduce((s, n) => s + (Math.floor(n / 10 ** p) % 10), carry);
      carry = Math.floor(total / 10);
      if (carry > 0) cols++;
    }
    return cols;
  }
  if (task.op === 'sub') {
    let borrow = 0;
    let cols = 0;
    const [a, b] = ops as [number, number];
    for (let p = 0; p < 10; p++) {
      const d = (Math.floor(a / 10 ** p) % 10) - (Math.floor(b / 10 ** p) % 10) - borrow;
      borrow = d < 0 ? 1 : 0;
      if (borrow) cols++;
    }
    return cols;
  }
  return 0;
}

const carryOk = (carry: PracticeCarry, cols: number): boolean => carry === 'any' || (carry === 'none' ? cols === 0 : carry === 'one' ? cols === 1 : cols >= 2);

const between = (rng: Rng, r: PracticeRange): number => r.min + rng.int(r.max - r.min + 1);

/** Aufgabe mit Dezimalzahlen: `places` je Zahl; ohne Stellen bleibt `decimals` weg. */
const withDecimals = (op: WrittenOp, operands: number[], places: number[]): WrittenTask => ({ op, operands, ...(places.some((p) => p > 0) ? { decimals: places } : {}) });

/** Ein Versuch, eine Aufgabe zu ziehen; null, wenn die Bedingungen verfehlt wurden. */
function draw(spec: PracticeSpec, rng: Rng): WrittenTask | null {
  const dec = spec.decimals > 0;
  const placesOf = (): number => (!dec ? 0 : spec.mixedDecimals ? rng.int(spec.decimals + 1) : spec.decimals);
  let task: WrittenTask;
  switch (spec.op) {
    case 'add': {
      const operands = [between(rng, spec.a), ...Array.from({ length: spec.terms - 1 }, () => between(rng, spec.b))];
      const places = operands.map(placesOf);
      if (dec && places.every((p) => p === 0)) return null;
      task = dec ? withDecimals('add', operands, places) : { op: 'add', operands };
      break;
    }
    case 'sub': {
      const x = between(rng, spec.a);
      const y = between(rng, spec.b);
      if (!dec) {
        task = { op: 'sub', operands: [Math.max(x, y), Math.min(x, y)] };
        break;
      }
      const dx = placesOf();
      const dy = placesOf();
      if (dx === 0 && dy === 0) return null;
      const P = Math.max(dx, dy);
      const [big, small] = x * 10 ** (P - dx) >= y * 10 ** (P - dy) ? [[x, dx], [y, dy]] : [[y, dy], [x, dx]];
      task = withDecimals('sub', [big![0]!, small![0]!], [big![1]!, small![1]!]);
      break;
    }
    case 'mul': {
      const operands = [between(rng, spec.a), between(rng, spec.b)];
      const places = [placesOf(), placesOf()];
      if (dec && places.every((p) => p === 0)) return null;
      task = dec ? withDecimals('mul', operands, places) : { op: 'mul', operands };
      break;
    }
    default: {
      const divisor = between(rng, spec.b);
      let dividend: number;
      if (dec) {
        // Mit Dezimalzahlen geht die Division immer ganz auf; bei der Hälfte der Aufgaben ist der Dividend ein Vielfaches des Teilers.
        const dd = placesOf();
        const dv = spec.mixedDecimals ? rng.int(2) : 0;
        if (rng.int(2) === 0) {
          const lo = Math.ceil(Math.max(spec.a.min, divisor) / divisor);
          const hi = Math.floor(spec.a.max / divisor);
          if (hi < lo) return null;
          dividend = divisor * (lo + rng.int(hi - lo + 1));
        } else dividend = between(rng, spec.a);
        task = withDecimals('div', [dividend, divisor], [dd, dv]);
        if (dd === 0 && dv === 0) task = { op: 'div', operands: [dividend, divisor], exact: true };
        break;
      }
      if (spec.remainder === 'none') {
        const lo = Math.ceil(Math.max(spec.a.min, divisor) / divisor);
        const hi = Math.floor(spec.a.max / divisor);
        if (hi < lo) return null;
        dividend = divisor * (lo + rng.int(hi - lo + 1));
      } else {
        dividend = between(rng, spec.a);
        if (spec.remainder === 'yes' && dividend % divisor === 0) return null;
        if (dividend < divisor) return null;
      }
      task = { op: 'div', operands: [dividend, divisor] };
    }
  }
  if (validateWrittenTask(task) !== null) return null;
  if ((spec.op === 'add' || spec.op === 'sub') && !carryOk(spec.carry, carryColumns(task))) return null;
  return task;
}

export interface PracticeTasks {
  tasks: WrittenTask[];
  /** Wie viele der gewünschten Aufgaben sich mit diesen Bedingungen nicht finden ließen. */
  shortfall: number;
}

/**
 * Die Aufgaben einer Übung: deterministisch aus Seed und `personal` (leer, wenn alle Kinder dieselben Zahlen bekommen). Es kommen nur
 * Aufgaben vor, die `validateWrittenTask` annimmt und die die Bedingungen einhalten, keine doppelt. Lassen sich nicht alle finden
 * (zu enge Bereiche), fehlen die übrigen (`shortfall`).
 */
export function generatePractice(input: PracticeSpec, personal = ''): PracticeTasks {
  const spec = normalizePractice(input);
  const rng = Rng.fromSeed(`${spec.seed}|${spec.perChild ? personal : ''}`, 'rechnen');
  const tasks: WrittenTask[] = [];
  const seen = new Set<string>();
  let attempts = spec.count * 400;
  while (tasks.length < spec.count && attempts-- > 0) {
    const task = draw(spec, rng);
    if (!task) continue;
    const key = `${task.operands.join(',')}|${(task.decimals ?? []).join(',')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tasks.push(task);
  }
  return { tasks, shortfall: spec.count - tasks.length };
}

/** Der Aufruf, wie ihn das Antwort-Werkzeug liest, z. B. `schriftlich(minus; 532; 278)` oder `schriftlich(plus; 3,75; 12,4)`. */
export function practiceToolSpec(task: WrittenTask): string {
  const word = { add: 'plus', sub: 'minus', mul: 'mal', div: task.exact ? 'geteilt-dezimal' : 'geteilt' }[task.op];
  const dec = writtenDecimals(task);
  return `schriftlich(${[word, ...task.operands.map((n, i) => decimalText(n, dec[i]!))].join('; ')})`;
}

// ---------------------------------------------------------------- Link-Text

const OP_CODES: Readonly<Record<WrittenOp, string>> = { add: 'p', sub: 'm', mul: 'x', div: 'd' };
const MODE_CODES: Readonly<Record<PracticeMode, string>> = { watch: 'z', guided: 'g', free: 'a' };
const CARRY_CODES: Readonly<Record<PracticeCarry, string>> = { any: 'a', none: 'n', one: 'e', many: 'm' };
const REMAINDER_CODES: Readonly<Record<PracticeRemainder, string>> = { any: 'a', none: 'n', yes: 'j' };

const invert = <K extends string>(map: Readonly<Record<K, string>>): Map<string, K> => new Map((Object.keys(map) as K[]).map((k) => [map[k], k]));
const OPS = invert(OP_CODES);
const MODES = invert(MODE_CODES);
const CARRIES = invert(CARRY_CODES);
const REMAINDERS = invert(REMAINDER_CODES);

/** Ein Seed für eine neue Übung (kurz, nur Kleinbuchstaben und Ziffern). */
export function newPracticeSeed(random: () => number = Math.random): string {
  let s = '';
  while (s.length < 6) s += Math.floor(random() * 36).toString(36);
  return s;
}

/** Die Übung als kurzer Text für den Link. */
export function encodePractice(input: PracticeSpec): string {
  const s = normalizePractice(input);
  const extra = s.op === 'div' ? REMAINDER_CODES[s.remainder] : CARRY_CODES[s.carry];
  const method = s.method ? String(SUBTRACTION_METHODS.indexOf(s.method)) : '-';
  const parts: (string | number)[] = ['1', OP_CODES[s.op], s.terms, `${s.a.min}-${s.a.max}`, `${s.b.min}-${s.b.max}`, extra, s.count, MODE_CODES[s.mode], method, s.perChild ? '1' : '0', s.seed.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'x'];
  if (s.decimals > 0) parts.push(`${s.decimals}${s.mixedDecimals ? 'v' : 'e'}`);
  return parts.join('.');
}

const RANGE = /^(\d{1,6})-(\d{1,6})$/;

/** Liest den Text aus dem Link; null bei Kaputtem, Unbekanntem oder Unmöglichem. */
export function decodePractice(code: string): PracticeSpec | null {
  if (typeof code !== 'string' || code.length > 120) return null;
  const parts = code.split('.');
  if ((parts.length !== 11 && parts.length !== 12) || parts[0] !== '1') return null;
  const decimalsC = parts[11];
  if (decimalsC !== undefined && !/^[1-3][ev]$/.test(decimalsC)) return null;
  const [, opC, termsC, aC, bC, extraC, countC, modeC, methodC, childC, seed] = parts as [string, string, string, string, string, string, string, string, string, string, string];
  const op = OPS.get(opC);
  const mode = MODES.get(modeC);
  const am = RANGE.exec(aC);
  const bm = RANGE.exec(bC);
  if (!op || !mode || !am || !bm || !/^\d{1,2}$/.test(countC) || !/^[1-4]$/.test(termsC) || !/^[a-z0-9]{1,12}$/.test(seed)) return null;
  if (childC !== '0' && childC !== '1') return null;
  const carry = op === 'div' ? 'any' : CARRIES.get(extraC);
  const remainder = op === 'div' ? REMAINDERS.get(extraC) : 'any';
  if (!carry || !remainder) return null;
  let method: SubtractionMethod | undefined;
  if (methodC !== '-') {
    method = SUBTRACTION_METHODS[Number(methodC)];
    if (!/^\d$/.test(methodC) || !method) return null;
  }
  const count = Number(countC);
  const terms = Number(termsC);
  if (count < 1 || count > PRACTICE_MAX_COUNT || terms < 2 || (op === 'add' ? false : terms !== 2)) return null;
  const spec: PracticeSpec = {
    op,
    terms,
    a: { min: Number(am[1]), max: Number(am[2]) },
    b: { min: Number(bm[1]), max: Number(bm[2]) },
    carry,
    remainder,
    count,
    mode,
    ...(method ? { method } : {}),
    perChild: childC === '1',
    seed,
    decimals: decimalsC ? Number(decimalsC[0]) : 0,
    mixedDecimals: decimalsC?.[1] === 'v',
  };
  // Nur Links annehmen, die genau so entstehen könnten (keine umgedrehten Bereiche, keine Zahlen außerhalb der Grenzen).
  if (spec.a.min > spec.a.max || spec.b.min > spec.b.max || spec.a.max > PRACTICE_MAX_NUMBER || spec.b.max > PRACTICE_MAX_NUMBER) return null;
  if (op === 'div' && spec.b.min < 2) return null;
  if (op !== 'sub' && method) return null;
  return spec;
}

export const PRACTICE_DEFAULT: PracticeSpec = {
  op: 'add',
  terms: 2,
  a: { min: 100, max: 999 },
  b: { min: 100, max: 999 },
  carry: 'any',
  remainder: 'any',
  count: 8,
  mode: 'guided',
  perChild: false,
  seed: 'start1',
  decimals: 0,
  mixedDecimals: false,
};
