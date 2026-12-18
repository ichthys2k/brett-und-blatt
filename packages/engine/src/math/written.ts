/*
 * Schriftliche Verfahren als reine Funktion (#1774): Aus einer Aufgabe (Addition, Subtraktion, Multiplikation, Division) entsteht ein
 * Karopapier-Raster in deutscher Schreibweise, die geordneten Rechenschritte mit Frage („Geführt“) und Sprechtext („Zuschauen“) und eine
 * Prüfung der Eingabe je Schritt mit Fehlerkennung (siehe `ERROR_RULES`). Keine Oberfläche, kein DOM, kein Zufall: gleiche Aufgabe, gleiches Ergebnis.
 *
 * Das Raster
 * - Zeilen und Spalten zählen von 0 (oben links); `rows`/`cols` sind so knapp wie möglich. Jede Zelle hat genau eine Position, die Kennung
 *   ist `r<Zeile>c<Spalte>` (stabil, eindeutig).
 * - `given: true`: steht von Anfang an da (Aufgabe). `given: false`: wird erst im Lauf geschrieben; `text` ist dann der erwartete
 *   Inhalt (die Lösung – die Oberfläche zeigt ihn erst nach dem zugehörigen Schritt). Eine solche Zelle gehört entweder zu genau einem
 *   Schritt (`step` = Index in `steps`, `auto` fehlt) oder ist ein Zeichen, das mit einem Schritt von selbst erscheint (`auto: true`,
 *   `step` = Index des Schritts, nach dem sie sichtbar wird, z. B. das „−“ vor einem Produkt der Division).
 * - `lines`: Striche, gezeichnet über der Zeile `row` von `fromCol` bis `toCol`; mit `step` erst nach diesem Schritt, sonst von Anfang an.
 *
 * Deutsche Schreibweise (Kern)
 * - Addition: Übertrag klein in eigener Zeile unter den Summanden, über dem Strich.
 * - Subtraktion: vier Verfahren. Beim Entbündeln stehen die Notizen (verminderte Ziffer, „10“, „9“) in Zeilen über dem Minuenden – die „10“
 *   steht über der Stelle, die 12 (usw.) rechnet das Kind im Kopf. Beim Erweitern steht der Übertrag klein unter der nächsten Ziffer des
 *   Subtrahenden.
 * - Multiplikation: „352 · 23“ in einer Zeile, Teilprodukte beginnen mit der höchsten Stelle des zweiten Faktors, ohne Platzhalter-Null.
 * - Division: „844 : 8 = 105“ in einer Zeile, darunter Produkt mit „−“, Strich, Differenz, nächste Ziffer herunterholen; Rest als „ R 4“.
 */

export type WrittenOp = 'add' | 'sub' | 'mul' | 'div';

/** Subtraktionsverfahren: abziehen/ergänzen (Sprechweise) × entbündeln/erweitern (Übertrag). Standard: `abziehen-entbuendeln`. */
export type SubtractionMethod = 'abziehen-entbuendeln' | 'ergaenzen-erweitern' | 'abziehen-erweitern' | 'ergaenzen-entbuendeln';

export const SUBTRACTION_METHODS: readonly SubtractionMethod[] = ['abziehen-entbuendeln', 'ergaenzen-erweitern', 'abziehen-erweitern', 'ergaenzen-entbuendeln'];

/** Eine Aufgabe: nicht-negative ganze Zahlen. add: 2–4 Summanden; sub/mul/div: genau zwei (Minuend, Subtrahend / Faktoren / Dividend, Divisor). */
export interface WrittenTask {
  op: WrittenOp;
  operands: number[];
  /** Nur für `sub`. */
  method?: SubtractionMethod;
}

/** Stellenwert, E = Einer bis HM = Hundertmillionen. */
export type WrittenPlace = 'E' | 'Z' | 'H' | 'T' | 'ZT' | 'HT' | 'M' | 'ZM' | 'HM';

export type WrittenRole =
  | 'digit' // Ziffer der Aufgabe
  | 'operator' // + − · : R
  | 'equals'
  | 'carry' // Übertrag (klein)
  | 'regroup' // Entbündelungs-Notiz (klein)
  | 'result' // Ergebnisziffer unter dem Strich
  | 'partial' // Teilprodukt der Multiplikation
  | 'quotient' // Ziffer des Ergebnisses der Division
  | 'product' // Produkt in der Division
  | 'difference' // Differenz in der Division
  | 'bring-down' // heruntergeholte Ziffer
  | 'remainder'; // Ziffer des Rests

export interface WrittenCell {
  id: string;
  row: number;
  col: number;
  role: WrittenRole;
  /** Inhalt; bei `given: false` der erwartete Inhalt. */
  text: string;
  /** Klein zu zeichnen (Überträge, Notizen). */
  small?: boolean;
  given: boolean;
  /** Erscheint von selbst mit dem Schritt `step` (kein eigener Schritt). */
  auto?: boolean;
  /** Der Schritt, der diese Zelle füllt (bzw. nach dem sie bei `auto` sichtbar wird). */
  step?: number;
}

export type WrittenStepKind = 'result' | 'carry' | 'regroup' | 'partial' | 'quotient' | 'product' | 'difference' | 'bring-down' | 'remainder';

/** Eine bekannte Fehleingabe mit Fehlerkennung aus `ERROR_RULES`. */
export interface WrittenTrap {
  answer: string;
  error: string;
}

export interface WrittenStep {
  cellId: string;
  /** Erwartete Eingabe (meist eine Ziffer, bei „R“ der Buchstabe). */
  expected: string;
  kind: WrittenStepKind;
  /** Frage für den Modus „Geführt“ (verrät das Ergebnis nicht). */
  prompt: string;
  /** Satz für den Modus „Zuschauen“. Der erste Schritt einer Spalte spricht den ganzen Satz, Folgeschritte (Übertrag, Notizen) kurze Sätze. */
  speech: string;
  place?: WrittenPlace;
  /** Zellen, die dieser Schritt durchstreicht. */
  strikes?: string[];
  /** Typische Fehleingaben, erkannt von `checkWrittenStep`. */
  traps: WrittenTrap[];
}

export interface WrittenLine {
  /** Der Strich liegt über dieser Zeile. */
  row: number;
  fromCol: number;
  toCol: number;
  step?: number;
}

export interface WrittenLayout {
  task: WrittenTask;
  rows: number;
  cols: number;
  cells: WrittenCell[];
  lines: WrittenLine[];
  steps: WrittenStep[];
  /** Das richtige Ergebnis, z. B. „163“ oder „105 R 4“. */
  result: string;
}

const MINUS = '−';
const PLACES: readonly WrittenPlace[] = ['E', 'Z', 'H', 'T', 'ZT', 'HT', 'M', 'ZM', 'HM'];
const PLACE_NAMES = ['Einer', 'Zehner', 'Hunderter', 'Tausender', 'Zehntausender', 'Hunderttausender', 'Millionen', 'Zehnmillionen', 'Hundertmillionen'];
const MAX_DIGITS = 9;

const dig = (n: number, p: number): number => Math.floor(n / 10 ** p) % 10;
const len = (n: number): number => String(n).length;
const cellId = (row: number, col: number): string => `r${row}c${col}`;
const abbr = (p: number): string => PLACES[p] ?? String(p);
const placeName = (p: number): string => PLACE_NAMES[p] ?? String(p);
/** „bei den Zehnern“ (Dativ Plural). */
const placeDative = (p: number): string => (placeName(p).endsWith('er') ? `${placeName(p)}n` : placeName(p));

const isNat = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** Prüft eine Aufgabe; gibt eine deutsche Fehlermeldung zurück oder `null`, wenn sie gerechnet werden kann. */
export function validateWrittenTask(task: WrittenTask): string | null {
  const ops = task?.operands;
  if (!task || !Array.isArray(ops)) return 'Die Aufgabe hat keine Zahlen.';
  if (!ops.every(isNat)) return 'Es sind nur ganze Zahlen ab 0 erlaubt.';
  if (ops.some((n) => len(n) > MAX_DIGITS)) return `Die Zahlen dürfen höchstens ${MAX_DIGITS} Stellen haben.`;
  switch (task.op) {
    case 'add': {
      if (ops.length < 2 || ops.length > 4) return 'Addiert werden zwei bis vier Zahlen.';
      if (len(ops.reduce((a, b) => a + b, 0)) > MAX_DIGITS) return `Die Summe darf höchstens ${MAX_DIGITS} Stellen haben.`;
      return null;
    }
    case 'sub': {
      if (ops.length !== 2) return 'Subtrahiert wird eine Zahl von einer anderen.';
      if (ops[0] < ops[1]) return 'Das Ergebnis wäre negativ: Der Minuend muss mindestens so groß wie der Subtrahend sein.';
      if (task.method !== undefined && !SUBTRACTION_METHODS.includes(task.method)) return 'Dieses Subtraktionsverfahren gibt es nicht.';
      return null;
    }
    case 'mul': {
      if (ops.length !== 2) return 'Multipliziert werden zwei Zahlen.';
      if (len(ops[0]) > 6) return 'Der erste Faktor darf höchstens sechs Stellen haben.';
      if (len(ops[1]) > 3) return 'Der zweite Faktor darf höchstens drei Stellen haben.';
      return null;
    }
    case 'div': {
      if (ops.length !== 2) return 'Dividiert wird eine Zahl durch eine andere.';
      if (ops[1] === 0) return 'Durch 0 kann man nicht teilen.';
      if (ops[1] > 99) return 'Der Teiler darf höchstens zweistellig sein.';
      if (len(ops[0]) > 7) return 'Der Dividend darf höchstens sieben Stellen haben.';
      return null;
    }
    default:
      return 'Diese Rechenart gibt es nicht.';
  }
}

/** Prüft die Eingabe zu Schritt `stepIndex`. Bei falscher Eingabe kommt, wenn der Fehler erkennbar ist, eine Kennung aus `ERROR_RULES`. */
export function checkWrittenStep(layout: WrittenLayout, stepIndex: number, input: string): { ok: boolean; error?: string } {
  const step = layout.steps[stepIndex];
  if (!step) throw new RangeError(`Schritt ${stepIndex} gibt es nicht.`);
  const given = String(input ?? '').replace(/\s+/g, '').toUpperCase();
  if (given === step.expected.toUpperCase()) return { ok: true };
  const trap = step.traps.find((t) => t.answer.toUpperCase() === given);
  return trap ? { ok: false, error: trap.error } : { ok: false };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Baukasten

interface StepSpec {
  kind: WrittenStepKind;
  prompt: string;
  speech: string;
  place?: WrittenPlace;
  strikes?: string[];
  traps?: WrittenTrap[];
  small?: boolean;
}

class Builder {
  cells: WrittenCell[] = [];
  steps: WrittenStep[] = [];
  lines: WrittenLine[] = [];
  private used = new Set<string>();

  private put(row: number, col: number, role: WrittenRole, text: string, rest: Partial<WrittenCell>): WrittenCell {
    const id = cellId(row, col);
    if (this.used.has(id)) throw new Error(`Zelle ${id} doppelt belegt`);
    this.used.add(id);
    const cell: WrittenCell = { id, row, col, role, text, given: false, ...rest };
    this.cells.push(cell);
    return cell;
  }

  given(row: number, col: number, role: WrittenRole, text: string): void {
    this.put(row, col, role, text, { given: true });
  }

  /** Zeichen, das mit dem Schritt `step` von selbst erscheint. */
  auto(row: number, col: number, role: WrittenRole, text: string, step: number): void {
    this.put(row, col, role, text, { auto: true, step });
  }

  /** Zelle, die ein eigener Schritt füllt; gibt den Schrittindex zurück. */
  fill(row: number, col: number, role: WrittenRole, text: string, spec: StepSpec): number {
    const index = this.steps.length;
    const cell = this.put(row, col, role, text, { step: index, ...(spec.small ? { small: true } : {}) });
    const seen = new Set<string>([text]);
    const traps: WrittenTrap[] = [];
    for (const t of spec.traps ?? []) {
      if (seen.has(t.answer)) continue;
      seen.add(t.answer);
      traps.push(t);
    }
    this.steps.push({
      cellId: cell.id,
      expected: text,
      kind: spec.kind,
      prompt: spec.prompt,
      speech: spec.speech,
      ...(spec.place ? { place: spec.place } : {}),
      ...(spec.strikes ? { strikes: spec.strikes } : {}),
      traps,
    });
    return index;
  }

  line(row: number, fromCol: number, toCol: number, step?: number): void {
    this.lines.push({ row, fromCol, toCol, ...(step !== undefined ? { step } : {}) });
  }

  finish(task: WrittenTask, result: string): WrittenLayout {
    const rows = Math.max(0, ...this.cells.map((c) => c.row)) + 1;
    const cols = Math.max(0, ...this.cells.map((c) => c.col), ...this.lines.map((l) => l.toCol)) + 1;
    return { task, rows, cols, cells: this.cells, lines: this.lines, steps: this.steps, result };
  }
}

const trap = (answer: string | number, error: string): WrittenTrap => ({ answer: String(answer), error });

// --- Addition (auch für die Teilprodukte der Multiplikation) -----------------------------------------------------------------------

interface SumColumn {
  col: number;
  p: number;
  terms: number[];
  carryIn: number;
  digit: number;
  carryOut: number;
}

/** Rechnet die Spalten von rechts (`right`) bis `left`; jede Zeile ist eine Zuordnung Spalte → Ziffer. */
function sumColumns(rows: Map<number, number>[], right: number, left: number): SumColumn[] {
  const out: SumColumn[] = [];
  let carry = 0;
  for (let col = right; col >= left; col--) {
    const terms = rows.flatMap((m) => (m.has(col) ? [m.get(col)!] : []));
    const sum = terms.reduce((a, b) => a + b, 0) + carry;
    out.push({ col, p: right - col, terms, carryIn: carry, digit: sum % 10, carryOut: Math.floor(sum / 10) });
    carry = Math.floor(sum / 10);
  }
  if (carry > 0) throw new Error('Übertrag über die letzte Spalte hinaus');
  return out;
}

function emitSum(b: Builder, columns: SumColumn[], carryRow: number, resultRow: number): void {
  for (const c of columns) {
    const parts = c.terms.map(String);
    if (c.carryIn > 0) parts.push(String(c.carryIn));
    const sum = c.digit + 10 * c.carryOut;
    let speech: string;
    if (parts.length === 1) {
      speech = c.terms.length === 0 ? `Hier steht nur der Übertrag ${c.carryIn}: schreibe ${c.digit}.` : `Hier steht nur die ${c.digit}: schreibe ${c.digit}.`;
    } else {
      speech = `${parts.join(' + ')} = ${sum}, schreibe ${c.digit}${c.carryOut > 0 ? `, übertrage ${c.carryOut}` : ''}.`;
    }
    const traps: WrittenTrap[] = [];
    if (c.carryIn > 0) traps.push(trap((sum - c.carryIn) % 10, 'uebertrag-vergessen'));
    b.fill(resultRow, c.col, 'result', String(c.digit), {
      kind: 'result',
      prompt: parts.length === 1 ? `${placeName(c.p)}: Welche Ziffer kommt unter den Strich?` : `${placeName(c.p)}: ${parts.join(' + ')} = ? Welche Ziffer kommt unter den Strich?`,
      speech,
      place: PLACES[c.p],
      traps,
    });
    if (c.carryOut > 0) {
      b.fill(carryRow, c.col - 1, 'carry', String(c.carryOut), {
        kind: 'carry',
        small: true,
        prompt: `Welchen Übertrag schreibst du klein in die ${placeName(c.p + 1)}-Spalte?`,
        speech: `Die ${c.carryOut} schreibe ich klein in die ${placeName(c.p + 1)}-Spalte.`,
        place: PLACES[c.p + 1],
        traps: [trap('0', 'uebertrag-vergessen'), trap('', 'uebertrag-vergessen')],
      });
    }
  }
}

function buildAdd(b: Builder, nums: number[]): string {
  const total = nums.reduce((a, c) => a + c, 0);
  const L = len(total);
  const right = L;
  const n = nums.length;
  const maps = nums.map((x) => {
    const m = new Map<number, number>();
    for (let p = 0; p < len(x); p++) m.set(right - p, dig(x, p));
    return m;
  });
  const columns = sumColumns(maps, right, right - L + 1);
  const hasCarry = columns.some((c) => c.carryOut > 0);
  const carryRow = n;
  const resultRow = hasCarry ? n + 1 : n;
  nums.forEach((x, i) => {
    for (let p = 0; p < len(x); p++) b.given(i, right - p, 'digit', String(dig(x, p)));
  });
  b.given(n - 1, 0, 'operator', '+');
  b.line(resultRow, 0, right);
  emitSum(b, columns, carryRow, resultRow);
  return String(total);
}

// --- Subtraktion ----------------------------------------------------------------------------------------------------------------------

/** Sprechtext „abziehend“ mit Übertrag (Verfahren 3 und Differenzen der Division). */
const subSpeechAbziehen = (m: number, s: number, c: number, r: number, borrow: boolean): string => {
  const parts: string[] = [];
  if (c > 0) parts.push(`${s} + ${c} = ${s + c}`);
  parts.push(`${borrow ? m + 10 : m} − ${s + c} = ${r}`);
  return `${parts.join(', ')}, schreibe ${r}${borrow ? ', übertrage 1' : ''}.`;
};

/** Typische Fehler einer Spalte beim Erweitern: Übertrag ignoriert, kleinere von der größeren Ziffer abgezogen. */
function subColumnTraps(m: number, s: number, c: number, r: number): WrittenTrap[] {
  const se = s + c;
  const traps: WrittenTrap[] = [];
  if (c > 0) traps.push(trap(m < s ? m + 10 - s : m - s, 'uebertrag-vergessen'));
  if (m < se) traps.push(trap(se - m, 'kleine-von-grosser'));
  return traps.filter((t) => t.answer !== String(r));
}

type SubEvent =
  | { t: 'replace'; col: number; text: string; p: number; before: number; s: number; chain: boolean }
  | { t: 'ten'; col: number }
  | { t: 'nine'; col: number }
  | { t: 'res'; p: number; cur: number; s: number; r: number; before: number; borrowed: boolean; lent: boolean };

function buildSubEntbuendeln(b: Builder, M: number, S: number, ergaenzen: boolean): string {
  const L = len(M);
  const R = M - S;
  const rl = len(R);
  const val = Array.from({ length: L }, (_, p) => dig(M, p));
  const lent: boolean[] = Array(L).fill(false);
  const notes: number[] = Array(L).fill(0);
  const events: SubEvent[] = [];
  for (let p = 0; p < rl; p++) {
    const s = dig(S, p);
    const before = val[p];
    let borrowed = false;
    if (val[p] < s) {
      let q = p + 1;
      while (q < L && val[q] === 0) q++;
      if (q >= L) throw new Error('Kein Stellenwert zum Entbündeln');
      events.push({ t: 'replace', col: q, text: String(val[q] - 1), p, before: val[p], s, chain: q > p + 1 });
      val[q] -= 1;
      lent[q] = true;
      notes[q]++;
      for (let r = q - 1; r > p; r--) {
        events.push({ t: 'ten', col: r }, { t: 'nine', col: r });
        val[r] = 9;
        lent[r] = true;
        notes[r] += 2;
      }
      events.push({ t: 'ten', col: p });
      val[p] += 10;
      notes[p]++;
      borrowed = true;
    }
    events.push({ t: 'res', p, cur: val[p], s, r: val[p] - s, before, borrowed, lent: lent[p] });
  }
  const k = Math.max(0, ...notes);
  const mRow = k;
  const colOf = (p: number): number => L - p;
  for (let p = 0; p < L; p++) b.given(mRow, colOf(p), 'digit', String(dig(M, p)));
  for (let p = 0; p < len(S); p++) b.given(mRow + 1, colOf(p), 'digit', String(dig(S, p)));
  b.given(mRow + 1, 0, 'operator', MINUS);
  b.line(mRow + 2, 0, L);
  const placed: number[] = Array(L).fill(0);
  const tenId: string[] = [];
  const notePos = (p: number): [number, number] => [k - 1 - placed[p]++, colOf(p)];
  for (const e of events) {
    if (e.t === 'replace') {
      const [row, col] = notePos(e.col);
      const nextName = placeName(e.p);
      const speech = e.chain
        ? `${e.before} ${abbr(e.p)} − ${e.s} ${abbr(e.p)} geht nicht. Bei den ${placeDative(e.p + 1)} steht eine 0, also gehe ich weiter nach links: Ich wechsle 1 ${abbr(e.col)} in 10 ${abbr(e.col - 1)}. Jetzt sind es nur noch ${e.text} ${abbr(e.col)}.`
        : `${e.before} ${abbr(e.p)} − ${e.s} ${abbr(e.p)} geht nicht, deshalb wechsle ich 1 ${abbr(e.col)} in 10 ${abbr(e.p)}. Jetzt sind es nur noch ${e.text} ${abbr(e.col)}.`;
      b.fill(row, col, 'regroup', e.text, {
        kind: 'regroup',
        small: true,
        prompt: `${nextName}: ${e.before} − ${e.s} geht nicht. Streiche die ${Number(e.text) + 1} bei den ${placeDative(e.col)} durch. Welche Zahl schreibst du darüber?`,
        speech,
        place: PLACES[e.col],
        strikes: [cellId(mRow, colOf(e.col))],
        traps: [trap(Number(e.text) + 1, 'entbuendelung-vergessen')],
      });
    } else if (e.t === 'ten') {
      const [row, col] = notePos(e.col);
      const id = cellId(row, col);
      tenId[e.col] = id;
      b.fill(row, col, 'regroup', '10', {
        kind: 'regroup',
        small: true,
        prompt: `Wie viele ${placeName(e.col)} ist 1 ${placeName(e.col + 1)} wert? Schreibe die Zahl klein über die ${placeName(e.col)}.`,
        speech: `Über die ${placeName(e.col)} schreibe ich klein 10.`,
        place: PLACES[e.col],
        traps: [trap(1, 'entbuendelung-vergessen')],
      });
    } else if (e.t === 'nine') {
      const [row, col] = notePos(e.col);
      b.fill(row, col, 'regroup', '9', {
        kind: 'regroup',
        small: true,
        prompt: `Streiche die 10 bei den ${placeDative(e.col)} durch. Wie viele ${placeName(e.col)} bleiben, wenn du 1 weitergibst?`,
        speech: `Davon wechsle ich 1 ${abbr(e.col)} in 10 ${abbr(e.col - 1)}. Jetzt sind es nur noch 9 ${abbr(e.col)}.`,
        place: PLACES[e.col],
        strikes: [tenId[e.col]],
        traps: [trap(10, 'entbuendelung-vergessen')],
      });
    } else {
      const P = abbr(e.p);
      const traps: WrittenTrap[] = [];
      if (e.borrowed) traps.push(trap(e.s - e.before, 'kleine-von-grosser'));
      if (e.lent && e.r + 1 <= 9) traps.push(trap(e.r + 1, 'entbuendelung-vergessen'));
      b.fill(mRow + 2, colOf(e.p), 'result', String(e.r), {
        kind: 'result',
        prompt: ergaenzen
          ? `${placeName(e.p)}: ${e.s} + ? = ${e.cur}. Welche Ziffer kommt unter den Strich?`
          : `${placeName(e.p)}: ${e.cur} − ${e.s} = ? Welche Ziffer kommt unter den Strich?`,
        speech: ergaenzen ? `${e.s} + ${e.r} = ${e.cur}, schreibe ${e.r}.` : `${e.cur} ${P} − ${e.s} ${P} = ${e.r} ${P}, schreibe ${e.r}.`,
        place: PLACES[e.p],
        traps,
      });
    }
  }
  return String(R);
}

function buildSubErweitern(b: Builder, M: number, S: number, ergaenzen: boolean): string {
  const L = len(M);
  const R = M - S;
  const rl = len(R);
  interface Col {
    p: number;
    m: number;
    s: number;
    c: number;
    r: number;
    borrow: boolean;
  }
  const cols: Col[] = [];
  let c = 0;
  for (let p = 0; p < rl; p++) {
    const m = dig(M, p);
    const s = dig(S, p);
    const borrow = m < s + c;
    cols.push({ p, m, s, c, r: borrow ? m + 10 - s - c : m - s - c, borrow });
    c = borrow ? 1 : 0;
  }
  const hasCarry = cols.some((x) => x.borrow);
  const colOf = (p: number): number => L - p;
  const carryRow = 2;
  const resultRow = hasCarry ? 3 : 2;
  for (let p = 0; p < L; p++) b.given(0, colOf(p), 'digit', String(dig(M, p)));
  for (let p = 0; p < len(S); p++) b.given(1, colOf(p), 'digit', String(dig(S, p)));
  b.given(1, 0, 'operator', MINUS);
  b.line(resultRow, 0, L);
  for (const x of cols) {
    const se = x.s + x.c;
    const lead = x.c > 0 ? `${x.s} + ${x.c} = ${se}, ` : '';
    let speech: string;
    let prompt: string;
    if (ergaenzen) {
      speech = x.borrow
        ? `${lead}${se} + ? = ${x.m} geht nicht, ich ergänze bis ${x.m + 10}: ${se} + ${x.r} = ${x.m + 10}, schreibe ${x.r}, übertrage 1.`
        : `${lead}${se} + ${x.r} = ${x.m}, schreibe ${x.r}.`;
      prompt = `${placeName(x.p)}: ${x.c > 0 ? `${x.s} + ${x.c} = ${se}, dann ` : ''}${se} + ? = ${x.borrow ? `${x.m} geht nicht, ergänze bis ${x.m + 10}` : x.m}. Welche Ziffer kommt unter den Strich?`;
    } else {
      speech = subSpeechAbziehen(x.m, x.s, x.c, x.r, x.borrow);
      prompt = `${placeName(x.p)}: ${x.borrow ? x.m + 10 : x.m} − ${se} = ? Welche Ziffer kommt unter den Strich?`;
    }
    b.fill(resultRow, colOf(x.p), 'result', String(x.r), { kind: 'result', prompt, speech, place: PLACES[x.p], traps: subColumnTraps(x.m, x.s, x.c, x.r) });
    if (x.borrow) {
      b.fill(carryRow, colOf(x.p + 1), 'carry', '1', {
        kind: 'carry',
        small: true,
        prompt: `Schreibe den Übertrag klein unter die ${placeName(x.p + 1)}-Ziffer des Subtrahenden. Welche Zahl?`,
        speech: `Die 1 schreibe ich klein unter die ${placeName(x.p + 1)}-Ziffer der unteren Zahl.`,
        place: PLACES[x.p + 1],
        traps: [trap('0', 'uebertrag-vergessen'), trap('', 'uebertrag-vergessen')],
      });
    }
  }
  return String(R);
}

// --- Multiplikation und Produkte ------------------------------------------------------------------------------------------------------

interface MulRowResult {
  text: string;
  first: number;
  last: number;
}

/** Schreibt `faktor · d` mit Teilrechnungen von rechts nach links in `row`, letzte Ziffer in Spalte `right`. */
function mulRow(b: Builder, row: number, right: number, factor: number, d: number, role: WrittenRole, kind: WrittenStepKind): MulRowResult {
  const first = b.steps.length;
  if (d === 0) {
    b.fill(row, right, role, '0', { kind, prompt: `Rechne ${factor} · 0. Was schreibst du?`, speech: `${factor} · 0 = 0, schreibe 0.`, traps: [] });
    return { text: '0', first, last: first };
  }
  let carry = 0;
  const digits: string[] = [];
  const fl = len(factor);
  for (let j = 0; j < fl; j++) {
    const a = dig(factor, j);
    const full = a * d + carry;
    const digit = full % 10;
    const out = Math.floor(full / 10);
    const base = carry > 0 ? `${a} · ${d} = ${a * d} und ${carry} = ${full}` : `${a} · ${d} = ${full}`;
    const traps: WrittenTrap[] = [];
    if (carry > 0) traps.push(trap((full - carry) % 10, 'uebertrag-vergessen'));
    for (const delta of [d, a]) for (const x of [full + delta, full - delta]) if (x >= 0) traps.push(trap(x % 10, 'einmaleins-fehler'));
    b.fill(row, right - j, role, String(digit), {
      kind,
      prompt: `Rechne ${a} · ${d}${carry > 0 ? ` und addiere den Übertrag ${carry}` : ''}. Welche Ziffer schreibst du?`,
      speech: `${base}, schreibe ${digit}${out > 0 ? `, merke ${out}` : ''}.`,
      traps,
    });
    digits.unshift(String(digit));
    carry = out;
  }
  if (carry > 0) {
    b.fill(row, right - fl, role, String(carry), {
      kind,
      prompt: 'Was kommt ganz vorne dazu?',
      speech: `Dazu kommt der gemerkte Übertrag: schreibe ${carry}.`,
      traps: [],
    });
    digits.unshift(String(carry));
  }
  return { text: digits.join(''), first, last: b.steps.length - 1 };
}

function buildMul(b: Builder, A: number, B: number): string {
  const la = len(A);
  const bs = String(B);
  const k = bs.length;
  const bStart = la + 1;
  const bEdge = bStart + k - 1;
  for (let p = 0; p < la; p++) b.given(0, la - 1 - p, 'digit', String(dig(A, p)));
  b.given(0, la, 'operator', '·');
  for (let i = 0; i < k; i++) b.given(0, bStart + i, 'digit', bs[i]);
  b.line(1, 0, bEdge);
  const total = A * B;
  const maps: Map<number, number>[] = [];
  for (let i = 0; i < k; i++) {
    const d = Number(bs[i]);
    const right = bStart + i;
    const r = mulRow(b, 1 + i, right, A, d, k === 1 ? 'result' : 'partial', 'partial');
    const m = new Map<number, number>();
    for (let j = 0; j < r.text.length; j++) m.set(right - j, Number(r.text[r.text.length - 1 - j]));
    maps.push(m);
  }
  if (k >= 2) {
    const columns = sumColumns(maps, bEdge, bEdge - len(total) + 1);
    const hasCarry = columns.some((c) => c.carryOut > 0);
    const carryRow = k + 1;
    const resultRow = hasCarry ? k + 2 : k + 1;
    b.line(resultRow, 0, bEdge);
    emitSum(b, columns, carryRow, resultRow);
  }
  return String(total);
}

// --- Division -------------------------------------------------------------------------------------------------------------------------

function buildDiv(b: Builder, D: number, V: number): string {
  const ds = String(D);
  const n = ds.length;
  const lv = len(V);
  const vs = String(V);
  interface Round {
    p: number;
    q: number;
    prod: number;
    rem: number;
    end: number;
  }
  const rounds: Round[] = [];
  let t = 0;
  if (D >= V) {
    t = 1;
    while (Number(ds.slice(0, t)) < V) t++;
    let rem = 0;
    for (let i = 0; i <= n - t; i++) {
      const p = i === 0 ? Number(ds.slice(0, t)) : rem * 10 + Number(ds[t + i - 1]);
      const q = Math.floor(p / V);
      rem = p - q * V;
      rounds.push({ p, q, prod: q * V, rem, end: t + i });
    }
  }
  const m = Math.max(1, rounds.length);
  const rest = rounds.length > 0 ? rounds[rounds.length - 1].rem : D;
  const qs = n + 3 + lv;
  // Aufgabenzeile: Spalte 0 bleibt für die Minuszeichen frei.
  for (let i = 0; i < n; i++) b.given(0, 1 + i, 'digit', ds[i]);
  b.given(0, n + 1, 'operator', ':');
  for (let i = 0; i < lv; i++) b.given(0, n + 2 + i, 'digit', vs[i]);
  b.given(0, n + 2 + lv, 'equals', '=');
  const qTraps = (q: number): WrittenTrap[] => {
    const tr: WrittenTrap[] = [];
    if (q === 0) tr.push(trap('', 'null-im-quotienten'));
    for (const x of [q + 1, q - 1]) if (x >= 0 && x <= 9) tr.push(trap(x, 'einmaleins-fehler'));
    return tr;
  };
  const quotient: string[] = [];
  if (rounds.length === 0) {
    b.fill(0, qs, 'quotient', '0', {
      kind: 'quotient',
      prompt: `Wie oft passt ${V} in ${D}?`,
      speech: `${D} : ${V} = 0, schreibe 0.`,
      traps: [trap('', 'null-im-quotienten'), trap(1, 'einmaleins-fehler')],
    });
    quotient.push('0');
  }
  rounds.forEach((r, i) => {
    const prodRow = 1 + 2 * i;
    const diffRow = prodRow + 1;
    b.fill(0, qs + i, 'quotient', String(r.q), {
      kind: 'quotient',
      prompt: `Wie oft passt ${V} in ${r.p}?`,
      speech: `${r.p} : ${V} = ${r.q}, schreibe ${r.q}.`,
      traps: qTraps(r.q),
    });
    quotient.push(String(r.q));
    // Produkt (Spalte `end` ist die letzte Ziffer), davor das Minuszeichen.
    const pr = mulRow(b, prodRow, r.end, V, r.q, 'product', 'product');
    const left = r.end - pr.text.length;
    b.auto(prodRow, left, 'operator', MINUS, pr.first);
    b.line(diffRow, left, r.end, pr.last);
    // Differenz stellenweise, von rechts nach links (abziehend mit Übertrag).
    const ds2 = String(r.rem);
    let c = 0;
    for (let j = 0; j < ds2.length; j++) {
      const mm = dig(r.p, j);
      const s = dig(r.prod, j);
      const borrow = mm < s + c;
      const digit = borrow ? mm + 10 - s - c : mm - s - c;
      b.fill(diffRow, r.end - j, 'difference', String(digit), {
        kind: 'difference',
        prompt: `Rechne ${mm} − ${s}${c > 0 ? ` − ${c}` : ''}. Welche Ziffer schreibst du?`,
        speech: subSpeechAbziehen(mm, s, c, digit, borrow),
        traps: subColumnTraps(mm, s, c, digit),
      });
      c = borrow ? 1 : 0;
    }
    if (i < rounds.length - 1) {
      const next = ds[t + i];
      b.fill(diffRow, r.end + 1, 'bring-down', next, {
        kind: 'bring-down',
        prompt: 'Hole die nächste Ziffer herunter.',
        speech: `Ich hole die nächste Ziffer herunter: die ${next}.`,
        traps: [],
      });
    }
  });
  if (rest > 0) {
    const rCol = qs + m + 1;
    b.fill(0, rCol, 'operator', 'R', { kind: 'remainder', prompt: 'Es bleibt ein Rest. Was schreibst du hinter das Ergebnis?', speech: `Es bleibt ein Rest: ich schreibe R.`, traps: [] });
    const rs = String(rest);
    for (let j = 0; j < rs.length; j++) {
      b.fill(0, rCol + 1 + j, 'remainder', rs[j], {
        kind: 'remainder',
        prompt: j === 0 ? 'Wie groß ist der Rest? Er steht in der letzten Differenz.' : 'Welche Ziffer des Rests kommt als Nächstes?',
        speech: `Der Rest ist ${rest}: ich schreibe ${rs[j]}.`,
        traps: [],
      });
    }
  }
  return `${quotient.join('')}${rest > 0 ? ` R ${rest}` : ''}`;
}

/**
 * Das Karopapier-Raster mit allen Schritten zu einer Aufgabe. Wirft einen `Error` mit der Meldung von `validateWrittenTask`,
 * wenn die Aufgabe nicht gerechnet werden kann.
 */
export function writtenLayout(task: WrittenTask): WrittenLayout {
  const problem = validateWrittenTask(task);
  if (problem) throw new Error(problem);
  const b = new Builder();
  const ops = task.operands;
  let result: string;
  switch (task.op) {
    case 'add':
      result = buildAdd(b, ops);
      break;
    case 'sub': {
      const method = task.method ?? 'abziehen-entbuendeln';
      result = method.endsWith('entbuendeln')
        ? buildSubEntbuendeln(b, ops[0], ops[1], method === 'ergaenzen-entbuendeln')
        : buildSubErweitern(b, ops[0], ops[1], method === 'ergaenzen-erweitern');
      break;
    }
    case 'mul':
      result = buildMul(b, ops[0], ops[1]);
      break;
    default:
      result = buildDiv(b, ops[0], ops[1]);
  }
  return b.finish(task, result);
}
