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
 *
 * Dezimalzahlen (#1780): `task.decimals` nennt je Zahl die Nachkommastellen, `operands` sind die Zahlen ohne Komma (3,75 → 375, Stellen 2).
 * Das Komma ist nie eine eigene Spalte, sondern ein Zeichen rechts unten an einer Zelle (`layout.commas`); so bleiben alle Spalten stellengerecht.
 * - Addition/Subtraktion: Komma unter Komma. Alle Zahlen werden auf gleich viele Nachkommastellen gebracht; die fehlenden Endnullen stehen
 *   als graue, vorgegebene Ziffern da (`pad`), das Kind muss sie nicht schreiben. Das Komma im Ergebnis erscheint, sobald die letzte
 *   Nachkommastelle geschrieben ist. Alle vier Subtraktionsverfahren gelten unverändert.
 * - Multiplikation: erst ohne Komma rechnen; dann schreibt das Kind, wie viele Nachkommastellen beide Faktoren zusammen haben (Schritt
 *   `places`), und das Komma springt an diese Stelle. Fehlen im Produkt Ziffern („0,3 · 0,2 = 0,06“), schreibt das Kind vorne Nullen.
 * - Division: durch eine ganze Zahl; beim Erreichen des Kommas im Dividenden schreibt das Kind das Komma ins Ergebnis. Bleibt ein Rest,
 *   hängt es Nullen an (bis zu vier; sonst ist die Aufgabe nicht erlaubt). Ist der Teiler eine Dezimalzahl, steht zuerst die Aufgabe als
 *   gegeben da und das Kind schreibt, um wie viele Stellen das Komma in beiden Zahlen nach rechts wandert (Schritt `places`); darunter
 *   erscheint die umgeformte Aufgabe, die dann wie eine Division durch eine ganze Zahl gerechnet wird.
 */

export type WrittenOp = 'add' | 'sub' | 'mul' | 'div';

/** Subtraktionsverfahren: abziehen/ergänzen (Sprechweise) × entbündeln/erweitern (Übertrag). Standard: `abziehen-entbuendeln`. */
export type SubtractionMethod = 'abziehen-entbuendeln' | 'ergaenzen-erweitern' | 'abziehen-erweitern' | 'ergaenzen-entbuendeln';

export const SUBTRACTION_METHODS: readonly SubtractionMethod[] = ['abziehen-entbuendeln', 'ergaenzen-erweitern', 'abziehen-erweitern', 'ergaenzen-entbuendeln'];

/** Eine Aufgabe: nicht-negative ganze Zahlen. add: 2–4 Summanden; sub/mul/div: genau zwei (Minuend, Subtrahend / Faktoren / Dividend, Divisor). */
export interface WrittenTask {
  op: WrittenOp;
  /** Bei Dezimalzahlen die Zahlen ohne Komma (3,75 → 375). */
  operands: number[];
  /** Nur für `sub`. */
  method?: SubtractionMethod;
  /** Dezimalzahlen (#1780): Zahl der Nachkommastellen je Zahl (gleiche Länge wie `operands`, 0 bis 4); fehlt sie, sind alle Zahlen ganz. */
  decimals?: number[];
  /** Nur für `div`: bis zum Ende rechnen (Nullen anhängen) statt mit Rest; gilt von selbst, sobald eine Zahl Nachkommastellen hat. */
  exact?: boolean;
}

/** Stellenwert, E = Einer bis HM = Hundertmillionen. */
export type WrittenPlace = 'E' | 'Z' | 'H' | 'T' | 'ZT' | 'HT' | 'M' | 'ZM' | 'HM' | 'd1' | 'd2' | 'd3' | 'd4'; // d1 = Zehntel … d4 = Zehntausendstel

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
  | 'remainder' // Ziffer des Rests
  | 'comma' // Komma im Ergebnis der Division (eigenes Kästchen)
  | 'places'; // Zahl der Nachkommastellen bzw. um wie viele Stellen das Komma wandert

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
  /** Graue, ergänzte Endnull einer Dezimalzahl (#1780): vorgegeben, nicht zu schreiben. */
  pad?: boolean;
}

export type WrittenStepKind = 'result' | 'carry' | 'regroup' | 'partial' | 'quotient' | 'product' | 'difference' | 'bring-down' | 'remainder' | 'comma' | 'places';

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

/** Ein Komma rechts unten an der Zelle (`row`, `col`), von Anfang an oder erst nach dem Schritt `step` (#1780). `result`: gehört zur Ergebniszeile. */
export interface WrittenComma {
  row: number;
  col: number;
  step?: number;
  result?: boolean;
}

export interface WrittenLayout {
  task: WrittenTask;
  rows: number;
  cols: number;
  cells: WrittenCell[];
  lines: WrittenLine[];
  /** Kommas der Dezimalzahlen (leer bei ganzen Zahlen). */
  commas: WrittenComma[];
  steps: WrittenStep[];
  /** Das richtige Ergebnis, z. B. „163“ oder „105 R 4“. */
  result: string;
}

const MINUS = '−';
const PLACES: readonly WrittenPlace[] = ['E', 'Z', 'H', 'T', 'ZT', 'HT', 'M', 'ZM', 'HM'];
const PLACE_NAMES = ['Einer', 'Zehner', 'Hunderter', 'Tausender', 'Zehntausender', 'Hunderttausender', 'Millionen', 'Zehnmillionen', 'Hundertmillionen'];
const FRACTION_PLACES: readonly WrittenPlace[] = ['d1', 'd2', 'd3', 'd4'];
const FRACTION_NAMES = ['Zehntel', 'Hundertstel', 'Tausendstel', 'Zehntausendstel'];
const FRACTION_ABBR = ['z', 'h', 't', 'zt'];
const MAX_DIGITS = 9;
/** Höchstens so viele Nachkommastellen je Zahl. */
export const MAX_DECIMALS = 4;
/** Division: höchstens so viele Nullen werden angehängt, bis die Rechnung aufgeht. */
const MAX_APPENDED_ZEROS = 4;

const dig = (n: number, p: number): number => Math.floor(n / 10 ** p) % 10;
const len = (n: number): number => String(n).length;
const cellId = (row: number, col: number): string => `r${row}c${col}`;
const abbr = (p: number): string => PLACES[p] ?? String(p);
const placeName = (p: number): string => PLACE_NAMES[p] ?? String(p);
/** „bei den Zehnern“ (Dativ Plural). */
const dativeOf = (name: string): string => (/(er|el)$/.test(name) ? `${name}n` : name);

/** Namen der Stellen: bei Dezimalzahlen zählt `p` von der letzten Nachkommastelle (p = 0) aus, die Einer liegen bei p = `decimals`. */
interface Names {
  name(p: number): string;
  abbr(p: number): string;
  dative(p: number): string;
  place(p: number): WrittenPlace | undefined;
}
function namesFor(decimals: number): Names {
  const name = (p: number): string => (p < decimals ? (FRACTION_NAMES[decimals - 1 - p] ?? String(p)) : placeName(p - decimals));
  return {
    name,
    abbr: (p) => (p < decimals ? (FRACTION_ABBR[decimals - 1 - p] ?? String(p)) : abbr(p - decimals)),
    dative: (p) => dativeOf(name(p)),
    place: (p) => (p < decimals ? FRACTION_PLACES[decimals - 1 - p] : PLACES[p - decimals]),
  };
}
const PLAIN_NAMES: Names = namesFor(0);

const isNat = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** Nachkommastellen je Zahl (leer = alle ganz). */
export function writtenDecimals(task: WrittenTask): number[] {
  return task.operands.map((_, i) => task.decimals?.[i] ?? 0);
}
/** Hat die Aufgabe Dezimalzahlen? */
export const isDecimalTask = (task: WrittenTask): boolean => (task.decimals ?? []).some((d) => d > 0);

/** Die Zahl mit Komma als Text, z. B. 375 mit 2 Stellen → „3,75“ (mit Nullen vor dem Komma, wenn nötig: 5 mit 2 Stellen → „0,05“). */
export function decimalText(value: number, decimals: number): string {
  if (decimals <= 0) return String(value);
  const digits = String(value).padStart(decimals + 1, '0');
  return `${digits.slice(0, digits.length - decimals)},${digits.slice(digits.length - decimals)}`;
}

/** Die Aufgabe als Text, z. B. „3,75 + 12,4“. */
export function writtenTaskText(task: WrittenTask): string {
  const sign = { add: '+', sub: '−', mul: '·', div: ':' }[task.op];
  const dec = writtenDecimals(task);
  return task.operands.map((n, i) => decimalText(n, dec[i]!)).join(` ${sign} `);
}

/** Zahlen auf gleich viele Nachkommastellen bringen (Addition, Subtraktion): `scaled` sind die Ganzzahlen, `places` die gemeinsame Stellenzahl. */
export function scaleToCommon(task: WrittenTask): { scaled: number[]; places: number; pads: number[] } {
  const dec = writtenDecimals(task);
  const places = Math.max(0, ...dec);
  return { scaled: task.operands.map((n, i) => n * 10 ** (places - dec[i]!)), places, pads: dec.map((d) => places - d) };
}

/** Rundenplan der Division (Quotientenziffern, Produkte, Reste); null, wenn die Rechnung in der erlaubten Länge nicht aufgeht. */
interface DivRound {
  p: number;
  q: number;
  prod: number;
  rem: number;
  /** Spalte (ab 1) der letzten Dividendenziffer dieser Runde. */
  end: number;
  /** Index der Dividendenziffer. */
  idx: number;
}
interface DivPlan {
  digits: number[];
  /** Zahl der Ziffern, mit denen die erste Runde beginnt. */
  t: number;
  rounds: DivRound[];
  /** Ziffern vor dem Komma im Dividenden. */
  intLen: number;
  /** Angehängte Nullen. */
  appended: number;
  exact: boolean;
}
function planDivision(D: number, V: number, decimals: number, exact: boolean): DivPlan | null {
  const digits = [...String(D).padStart(decimals + 1, '0')].map(Number);
  const intLen = digits.length - decimals;
  const plan: DivPlan = { digits, t: 0, rounds: [], intLen, appended: 0, exact };
  const num = (k: number): number => Number(digits.slice(0, k).join(''));
  if (!exact) {
    if (D < V) return plan;
    let t = 1;
    while (num(t) < V) t++;
    plan.t = t;
    let rem = 0;
    for (let idx = t - 1; idx < digits.length; idx++) {
      const p = idx === t - 1 ? num(t) : rem * 10 + digits[idx]!;
      const q = Math.floor(p / V);
      rem = p - q * V;
      plan.rounds.push({ p, q, prod: q * V, rem, end: idx + 1, idx });
    }
    return plan;
  }
  if (D === 0) return plan;
  let t = 1;
  for (; ; t++) {
    while (t > digits.length) {
      if (plan.appended >= MAX_APPENDED_ZEROS) return null;
      digits.push(0);
      plan.appended++;
    }
    if (num(t) >= V) break;
  }
  plan.t = t;
  let rem = 0;
  for (let idx = t - 1; ; idx++) {
    if (idx >= digits.length) {
      if (rem === 0) break;
      if (plan.appended >= MAX_APPENDED_ZEROS) return null;
      digits.push(0);
      plan.appended++;
    }
    const p = idx === t - 1 ? num(t) : rem * 10 + digits[idx]!;
    const q = Math.floor(p / V);
    rem = p - q * V;
    plan.rounds.push({ p, q, prod: q * V, rem, end: idx + 1, idx });
  }
  return plan;
}

/** Wird bei Division gerechnet: Dividend und Divisor nach dem Verschieben des Kommas (Divisor ganz). */
function divisionOperands(task: WrittenTask): { dividend: number; divisor: number; decimals: number; shift: number; exact: boolean } {
  const [dd = 0, dv = 0] = writtenDecimals(task);
  const [D, V] = task.operands as [number, number];
  const exact = task.exact === true || dd > 0 || dv > 0;
  return { dividend: dv > dd ? D * 10 ** (dv - dd) : D, divisor: V, decimals: Math.max(0, dd - dv), shift: dv, exact };
}

/** Prüft eine Aufgabe; gibt eine deutsche Fehlermeldung zurück oder `null`, wenn sie gerechnet werden kann. */
export function validateWrittenTask(task: WrittenTask): string | null {
  const ops = task?.operands;
  if (!task || !Array.isArray(ops)) return 'Die Aufgabe hat keine Zahlen.';
  if (!ops.every(isNat)) return 'Es sind nur ganze Zahlen ab 0 erlaubt.';
  if (ops.some((n) => len(n) > MAX_DIGITS)) return `Die Zahlen dürfen höchstens ${MAX_DIGITS} Stellen haben.`;
  if (task.decimals !== undefined) {
    if (!Array.isArray(task.decimals) || task.decimals.length !== ops.length || !task.decimals.every((d) => Number.isInteger(d) && d >= 0 && d <= MAX_DECIMALS)) return `Die Nachkommastellen müssen zu jeder Zahl angegeben sein (0 bis ${MAX_DECIMALS}).`;
  }
  const decimal = isDecimalTask(task);
  if (task.exact !== undefined && task.op !== 'div') return 'Nur bei der Division gibt es „bis zum Ende rechnen“.';
  switch (task.op) {
    case 'add': {
      if (ops.length < 2 || ops.length > 4) return 'Addiert werden zwei bis vier Zahlen.';
      const { scaled, places } = scaleToCommon(task);
      if (scaled.some((n) => len(n) > MAX_DIGITS)) return `Die Zahlen dürfen mit angehängten Nullen höchstens ${MAX_DIGITS} Stellen haben.`;
      if (len(scaled.reduce((a, b) => a + b, 0)) > MAX_DIGITS || places + 1 > MAX_DIGITS) return `Die Summe darf höchstens ${MAX_DIGITS} Stellen haben.`;
      return null;
    }
    case 'sub': {
      if (ops.length !== 2) return 'Subtrahiert wird eine Zahl von einer anderen.';
      const { scaled } = scaleToCommon(task);
      if (scaled.some((n) => len(n) > MAX_DIGITS)) return `Die Zahlen dürfen mit angehängten Nullen höchstens ${MAX_DIGITS} Stellen haben.`;
      if (scaled[0]! < scaled[1]!) return 'Das Ergebnis wäre negativ: Der Minuend muss mindestens so groß wie der Subtrahend sein.';
      if (task.method !== undefined && !SUBTRACTION_METHODS.includes(task.method)) return 'Dieses Subtraktionsverfahren gibt es nicht.';
      return null;
    }
    case 'mul': {
      if (ops.length !== 2) return 'Multipliziert werden zwei Zahlen.';
      if (len(ops[0]) > 6) return 'Der erste Faktor darf höchstens sechs Stellen haben.';
      if (len(ops[1]) > 3) return 'Der zweite Faktor darf höchstens drei Stellen haben.';
      if (writtenDecimals(task).reduce((a, b) => a + b, 0) > 6) return 'Die Faktoren dürfen zusammen höchstens sechs Nachkommastellen haben.';
      return null;
    }
    case 'div': {
      if (ops.length !== 2) return 'Dividiert wird eine Zahl durch eine andere.';
      if (ops[1] === 0) return 'Durch 0 kann man nicht teilen.';
      if (ops[1] > 99) return 'Der Teiler darf höchstens zweistellig sein.';
      if (len(ops[0]) > 7) return 'Der Dividend darf höchstens sieben Stellen haben.';
      const d = divisionOperands(task);
      if (len(d.dividend) > 7) return 'Der Dividend darf nach dem Verschieben des Kommas höchstens sieben Stellen haben.';
      if (d.exact) {
        if (d.dividend === 0) return 'Der Dividend darf bei Dezimalzahlen nicht 0 sein.';
        if (!planDivision(d.dividend, d.divisor, d.decimals, true)) return `Die Division geht nicht nach höchstens ${MAX_APPENDED_ZEROS} angehängten Nullen auf.`;
      } else if (decimal) return 'Diese Aufgabe ist nicht rechenbar.';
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
  const given = String(input ?? '').replace(/\s+/g, '').replace('.', ',').toUpperCase();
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
  commas: WrittenComma[] = [];
  private used = new Set<string>();

  private put(row: number, col: number, role: WrittenRole, text: string, rest: Partial<WrittenCell>): WrittenCell {
    const id = cellId(row, col);
    if (this.used.has(id)) throw new Error(`Zelle ${id} doppelt belegt`);
    this.used.add(id);
    const cell: WrittenCell = { id, row, col, role, text, given: false, ...rest };
    this.cells.push(cell);
    return cell;
  }

  given(row: number, col: number, role: WrittenRole, text: string, pad = false): void {
    this.put(row, col, role, text, { given: true, ...(pad ? { pad: true } : {}) });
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

  /** Komma rechts unten an der Zelle (`row`, `col`); mit `step` erst nach diesem Schritt. */
  comma(row: number, col: number, step?: number, result = false): void {
    this.commas.push({ row, col, ...(step !== undefined ? { step } : {}), ...(result ? { result: true } : {}) });
  }

  finish(task: WrittenTask, result: string): WrittenLayout {
    const rows = Math.max(0, ...this.cells.map((c) => c.row)) + 1;
    const cols = Math.max(0, ...this.cells.map((c) => c.col), ...this.lines.map((l) => l.toCol)) + 1;
    return { task, rows, cols, cells: this.cells, lines: this.lines, commas: this.commas, steps: this.steps, result };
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

function emitSum(b: Builder, columns: SumColumn[], carryRow: number, resultRow: number, nm: Names = PLAIN_NAMES): Map<number, number> {
  const stepOfCol = new Map<number, number>();
  for (const c of columns) {
    const parts = c.terms.map(String);
    if (c.carryIn > 0) parts.push(String(c.carryIn));
    const sum = c.digit + 10 * c.carryOut;
    let speech: string;
    if (parts.length === 0) {
      speech = 'Hier steht nichts mehr: schreibe 0.';
    } else if (parts.length === 1) {
      speech = c.terms.length === 0 ? `Hier steht nur der Übertrag ${c.carryIn}: schreibe ${c.digit}.` : `Hier steht nur die ${c.digit}: schreibe ${c.digit}.`;
    } else {
      speech = `${parts.join(' + ')} = ${sum}, schreibe ${c.digit}${c.carryOut > 0 ? `, übertrage ${c.carryOut}` : ''}.`;
    }
    const traps: WrittenTrap[] = [];
    if (c.carryIn > 0) traps.push(trap((sum - c.carryIn) % 10, 'uebertrag-vergessen'));
    const resultStep = b.fill(resultRow, c.col, 'result', String(c.digit), {
      kind: 'result',
      prompt: parts.length === 0 ? `${nm.name(c.p)}: Hier steht nichts mehr. Welche Ziffer kommt unter den Strich?` : parts.length === 1 ? `${nm.name(c.p)}: Welche Ziffer kommt unter den Strich?` : `${nm.name(c.p)}: ${parts.join(' + ')} = ? Welche Ziffer kommt unter den Strich?`,
      speech,
      place: nm.place(c.p),
      traps,
    });
    stepOfCol.set(c.col, resultStep);
    if (c.carryOut > 0) {
      b.fill(carryRow, c.col - 1, 'carry', String(c.carryOut), {
        kind: 'carry',
        small: true,
        prompt: `Welchen Übertrag schreibst du klein in die ${nm.name(c.p + 1)}-Spalte?`,
        speech: `Die ${c.carryOut} schreibe ich klein in die ${nm.name(c.p + 1)}-Spalte.`,
        place: nm.place(c.p + 1),
        traps: [trap('0', 'uebertrag-vergessen'), trap('', 'uebertrag-vergessen')],
      });
    }
  }
  return stepOfCol;
}

/** Die Ziffern einer Zahl in der Aufgabenzeile: mindestens bis zur Einerstelle (bei Dezimalzahlen steht vor dem Komma mindestens eine 0); `pads` graue Endnullen. */
function operandDigits(x: number, places: number, pads: number): number {
  return Math.max(len(x), places > 0 ? places + 1 : 0, pads);
}

/** Schreibt eine Zahl in Zeile `row`, Einer in Spalte `unitCol` + `places` ... letzte Stelle in Spalte `right`; die ersten `pads` Stellen (von rechts) sind graue Endnullen. */
function putOperand(b: Builder, row: number, right: number, x: number, places: number, pads: number): void {
  for (let p = 0; p < operandDigits(x, places, pads); p++) b.given(row, right - p, 'digit', String(dig(x, p)), p < pads);
}

function buildAdd(b: Builder, nums: number[], places = 0, pads: number[] = []): string {
  const nm = namesFor(places);
  const total = nums.reduce((a, c) => a + c, 0);
  const L = Math.max(len(total), places > 0 ? places + 1 : 0);
  const right = L;
  const n = nums.length;
  const maps = nums.map((x, i) => {
    const m = new Map<number, number>();
    for (let p = 0; p < operandDigits(x, places, pads[i] ?? 0); p++) m.set(right - p, dig(x, p));
    return m;
  });
  const columns = sumColumns(maps, right, right - L + 1);
  const hasCarry = columns.some((c) => c.carryOut > 0);
  const carryRow = n;
  const resultRow = hasCarry ? n + 1 : n;
  nums.forEach((x, i) => putOperand(b, i, right, x, places, pads[i] ?? 0));
  b.given(n - 1, 0, 'operator', '+');
  b.line(resultRow, 0, right);
  const steps = emitSum(b, columns, carryRow, resultRow, nm);
  if (places > 0) {
    for (let i = 0; i < n; i++) b.comma(i, right - places);
    // Das Komma im Ergebnis erscheint, sobald die letzte Nachkommastelle geschrieben ist.
    const last = steps.get(right - places + 1)!;
    b.comma(resultRow, right - places, last, true);
    b.steps[last]!.speech += ' Jetzt setze ich das Komma: genau unter die Kommas der Summanden.';
  }
  return decimalText(total, places);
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

function buildSubEntbuendeln(b: Builder, M: number, S: number, ergaenzen: boolean, places = 0, pads: [number, number] = [0, 0]): string {
  const nm = namesFor(places);
  const L = operandDigits(M, places, pads[0]);
  const R = M - S;
  const rl = Math.max(len(R), places > 0 ? places + 1 : 0);
  const resultStep: number[] = [];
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
  putOperand(b, mRow, L, M, places, pads[0]);
  putOperand(b, mRow + 1, L, S, places, pads[1]);
  b.given(mRow + 1, 0, 'operator', MINUS);
  b.line(mRow + 2, 0, L);
  const placed: number[] = Array(L).fill(0);
  const tenId: string[] = [];
  const notePos = (p: number): [number, number] => [k - 1 - placed[p]++, colOf(p)];
  for (const e of events) {
    if (e.t === 'replace') {
      const [row, col] = notePos(e.col);
      const nextName = nm.name(e.p);
      const speech = e.chain
        ? `${e.before} ${nm.abbr(e.p)} − ${e.s} ${nm.abbr(e.p)} geht nicht. Bei den ${nm.dative(e.p + 1)} steht eine 0, also gehe ich weiter nach links: Ich wechsle 1 ${nm.abbr(e.col)} in 10 ${nm.abbr(e.col - 1)}. Jetzt sind es nur noch ${e.text} ${nm.abbr(e.col)}.`
        : `${e.before} ${nm.abbr(e.p)} − ${e.s} ${nm.abbr(e.p)} geht nicht, deshalb wechsle ich 1 ${nm.abbr(e.col)} in 10 ${nm.abbr(e.p)}. Jetzt sind es nur noch ${e.text} ${nm.abbr(e.col)}.`;
      b.fill(row, col, 'regroup', e.text, {
        kind: 'regroup',
        small: true,
        prompt: `${nextName}: ${e.before} − ${e.s} geht nicht. Streiche die ${Number(e.text) + 1} bei den ${nm.dative(e.col)} durch. Welche Zahl schreibst du darüber?`,
        speech,
        place: nm.place(e.col),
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
        prompt: `Wie viele ${nm.name(e.col)} ist 1 ${nm.name(e.col + 1)} wert? Schreibe die Zahl klein über die ${nm.name(e.col)}.`,
        speech: `Über die ${nm.name(e.col)} schreibe ich klein 10.`,
        place: nm.place(e.col),
        traps: [trap(1, 'entbuendelung-vergessen')],
      });
    } else if (e.t === 'nine') {
      const [row, col] = notePos(e.col);
      b.fill(row, col, 'regroup', '9', {
        kind: 'regroup',
        small: true,
        prompt: `Streiche die 10 bei den ${nm.dative(e.col)} durch. Wie viele ${nm.name(e.col)} bleiben, wenn du 1 weitergibst?`,
        speech: `Davon wechsle ich 1 ${nm.abbr(e.col)} in 10 ${nm.abbr(e.col - 1)}. Jetzt sind es nur noch 9 ${nm.abbr(e.col)}.`,
        place: nm.place(e.col),
        strikes: [tenId[e.col]],
        traps: [trap(10, 'entbuendelung-vergessen')],
      });
    } else {
      const P = nm.abbr(e.p);
      const traps: WrittenTrap[] = [];
      if (e.borrowed) traps.push(trap(e.s - e.before, 'kleine-von-grosser'));
      if (e.lent && e.r + 1 <= 9) traps.push(trap(e.r + 1, 'entbuendelung-vergessen'));
      resultStep[e.p] = b.fill(mRow + 2, colOf(e.p), 'result', String(e.r), {
        kind: 'result',
        prompt: ergaenzen
          ? `${nm.name(e.p)}: ${e.s} + ? = ${e.cur}. Welche Ziffer kommt unter den Strich?`
          : `${nm.name(e.p)}: ${e.cur} − ${e.s} = ? Welche Ziffer kommt unter den Strich?`,
        speech: ergaenzen ? `${e.s} + ${e.r} = ${e.cur}, schreibe ${e.r}.` : `${e.cur} ${P} − ${e.s} ${P} = ${e.r} ${P}, schreibe ${e.r}.`,
        place: nm.place(e.p),
        traps,
      });
    }
  }
  if (places > 0) subCommas(b, mRow, mRow + 2, colOf(places), resultStep[places - 1]!);
  return decimalText(R, places);
}

/** Kommas bei der Subtraktion: in beiden Zahlen unter der Einerstelle, im Ergebnis, sobald die letzte Nachkommastelle geschrieben ist. */
function subCommas(b: Builder, mRow: number, resultRow: number, unitCol: number, lastFractionStep: number): void {
  b.comma(mRow, unitCol);
  b.comma(mRow + 1, unitCol);
  b.comma(resultRow, unitCol, lastFractionStep, true);
  b.steps[lastFractionStep]!.speech += ' Jetzt setze ich das Komma: genau unter die Kommas.';
}

function buildSubErweitern(b: Builder, M: number, S: number, ergaenzen: boolean, places = 0, pads: [number, number] = [0, 0]): string {
  const nm = namesFor(places);
  const L = operandDigits(M, places, pads[0]);
  const R = M - S;
  const rl = Math.max(len(R), places > 0 ? places + 1 : 0);
  const resultStep: number[] = [];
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
  putOperand(b, 0, L, M, places, pads[0]);
  putOperand(b, 1, L, S, places, pads[1]);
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
      prompt = `${nm.name(x.p)}: ${x.c > 0 ? `${x.s} + ${x.c} = ${se}, dann ` : ''}${se} + ? = ${x.borrow ? `${x.m} geht nicht, ergänze bis ${x.m + 10}` : x.m}. Welche Ziffer kommt unter den Strich?`;
    } else {
      speech = subSpeechAbziehen(x.m, x.s, x.c, x.r, x.borrow);
      prompt = `${nm.name(x.p)}: ${x.borrow ? x.m + 10 : x.m} − ${se} = ? Welche Ziffer kommt unter den Strich?`;
    }
    resultStep[x.p] = b.fill(resultRow, colOf(x.p), 'result', String(x.r), { kind: 'result', prompt, speech, place: nm.place(x.p), traps: subColumnTraps(x.m, x.s, x.c, x.r) });
    if (x.borrow) {
      b.fill(carryRow, colOf(x.p + 1), 'carry', '1', {
        kind: 'carry',
        small: true,
        prompt: `Schreibe den Übertrag klein unter die ${nm.name(x.p + 1)}-Ziffer des Subtrahenden. Welche Zahl?`,
        speech: `Die 1 schreibe ich klein unter die ${nm.name(x.p + 1)}-Ziffer der unteren Zahl.`,
        place: nm.place(x.p + 1),
        traps: [trap('0', 'uebertrag-vergessen'), trap('', 'uebertrag-vergessen')],
      });
    }
  }
  if (places > 0) subCommas(b, 0, resultRow, colOf(places), resultStep[places - 1]!);
  return decimalText(R, places);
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

const stellenText = (n: number): string => (n === 1 ? '1 Nachkommastelle' : `${n} Nachkommastellen`);

function buildMul(b: Builder, A: number, B: number, dA = 0, dB = 0): string {
  const places = dA + dB;
  const total = A * B;
  const la = Math.max(len(A), dA > 0 ? dA + 1 : 0);
  const bs = String(B);
  const k = bs.length;
  const bLen = Math.max(k, dB > 0 ? dB + 1 : 0);
  const zeros = bLen - k;
  const resLen = Math.max(len(total), places > 0 ? places + 1 : 0);
  // Braucht das Ergebnis vorne Nullen („0,3 · 0,2 = 0,06“) und ist die Aufgabe schmaler, wird alles nach rechts geschoben.
  const o = Math.max(0, resLen - 1 - (la + bLen));
  const bStart = o + la + 1;
  const bEdge = bStart + bLen - 1;
  for (let p = 0; p < la; p++) b.given(0, o + la - 1 - p, 'digit', String(dig(A, p)));
  b.given(0, o + la, 'operator', '·');
  const bShown = bs.padStart(bLen, '0');
  for (let i = 0; i < bLen; i++) b.given(0, bStart + i, 'digit', bShown[i]!);
  if (dA > 0) b.comma(0, o + la - 1 - dA);
  if (dB > 0) b.comma(0, bEdge - dB);
  b.line(1, 0, bEdge);
  const maps: Map<number, number>[] = [];
  for (let i = 0; i < k; i++) {
    const d = Number(bs[i]);
    const right = bStart + zeros + i;
    const r = mulRow(b, 1 + i, right, A, d, k === 1 ? 'result' : 'partial', 'partial');
    const m = new Map<number, number>();
    for (let j = 0; j < r.text.length; j++) m.set(right - j, Number(r.text[r.text.length - 1 - j]));
    maps.push(m);
  }
  let resultRow = 1;
  if (k >= 2) {
    const columns = sumColumns(maps, bEdge, bEdge - resLen + 1);
    const hasCarry = columns.some((c) => c.carryOut > 0);
    const carryRow = k + 1;
    resultRow = hasCarry ? k + 2 : k + 1;
    b.line(resultRow, 0, bEdge);
    emitSum(b, columns, carryRow, resultRow);
  } else {
    for (let z = 0; z < resLen - len(total); z++) {
      b.fill(resultRow, bEdge - len(total) - z, 'result', '0', {
        kind: 'result',
        prompt: 'Vor dem Komma fehlt noch eine Ziffer. Welche Ziffer schreibst du ganz vorne?',
        speech: 'Es fehlen Ziffern vor dem Komma: ich schreibe vorne eine 0.',
        traps: [],
      });
    }
  }
  if (places > 0) {
    const txtA = decimalText(A, dA);
    const txtB = decimalText(B, dB);
    const countStep = b.fill(resultRow + 1, bEdge, 'places', String(places), {
      kind: 'places',
      prompt: `Wie viele Nachkommastellen haben ${txtA} und ${txtB} zusammen? Das Komma im Ergebnis steht so viele Ziffern vor dem Ende.`,
      speech: `${txtA} hat ${stellenText(dA)}, ${txtB} hat ${stellenText(dB)}: zusammen ${stellenText(places)}. Ich setze das Komma so, dass hinter ihm ${places} ${places === 1 ? 'Ziffer steht' : 'Ziffern stehen'}.`,
      traps: [
        trap(0, 'komma-vergessen'),
        trap(Math.max(dA, dB), 'nachkommastellen-gezaehlt'),
        trap(dA, 'nachkommastellen-gezaehlt'),
        trap(dB, 'nachkommastellen-gezaehlt'),
        trap(places + 1, 'nachkommastellen-gezaehlt'),
        trap(places - 1, 'nachkommastellen-gezaehlt'),
      ],
    });
    b.comma(resultRow, bEdge - places, countStep, true);
  }
  return decimalText(total, places);
}

// --- Division -------------------------------------------------------------------------------------------------------------------------

function buildDiv(b: Builder, task: WrittenTask): string {
  const [dd = 0, dv = 0] = writtenDecimals(task);
  const [D0, V] = task.operands as [number, number];
  const { dividend: D, divisor, decimals, shift, exact } = divisionOperands(task);
  const plan = planDivision(D, divisor, decimals, exact);
  if (!plan) throw new Error('Die Division geht nicht auf.');
  const { digits, t, rounds, intLen, appended } = plan;
  const n = digits.length - appended;
  const vs = String(V);
  const lv = vs.length;
  const qs = n + 3 + lv;
  const hasComma = digits.length > intLen;
  // Teiler mit Komma: erst die Aufgabe, darunter (nach dem Verschieben) die umgeformte Aufgabe.
  let r0 = 0;
  let shiftStep: number | undefined;
  if (shift > 0) {
    const origDividend = String(D0).padStart(dd + 1, '0');
    const origDivisor = vs.padStart(dv + 1, '0');
    const nO = origDividend.length;
    for (let i = 0; i < nO; i++) b.given(0, 1 + i, 'digit', origDividend[i]!);
    b.given(0, nO + 1, 'operator', ':');
    for (let i = 0; i < origDivisor.length; i++) b.given(0, nO + 2 + i, 'digit', origDivisor[i]!);
    if (dd > 0) b.comma(0, nO - dd);
    b.comma(0, nO + 1 + origDivisor.length - dv);
    b.given(0, nO + 2 + origDivisor.length, 'operator', '→');
    const txt = `${decimalText(D0, dd)} : ${decimalText(V, dv)}`;
    shiftStep = b.fill(0, nO + 3 + origDivisor.length, 'places', String(shift), {
      kind: 'places',
      prompt: `${txt}: Um wie viele Stellen musst du das Komma in beiden Zahlen nach rechts schieben, damit der Teiler eine ganze Zahl ist?`,
      speech: `Der Teiler ${decimalText(V, dv)} hat ${stellenText(dv)}. Ich schiebe das Komma in beiden Zahlen um ${dv} ${dv === 1 ? 'Stelle' : 'Stellen'} nach rechts${dv > dd ? ' und hänge dem Dividenden Nullen an' : ''}.`,
      traps: [trap('', 'komma-nicht-verschoben'), trap(0, 'komma-nicht-verschoben'), ...(shift >= 2 ? [trap(shift - 1, 'komma-nur-einmal-verschoben')] : [])],
    });
    r0 = 1;
  }
  const taskCell = (row: number, col: number, role: WrittenRole, text: string): void => {
    if (shiftStep !== undefined) b.auto(row, col, role, text, shiftStep);
    else b.given(row, col, role, text);
  };
  // Aufgabenzeile: Spalte 0 bleibt für die Minuszeichen frei.
  for (let i = 0; i < n; i++) taskCell(r0, 1 + i, 'digit', String(digits[i]));
  taskCell(r0, n + 1, 'operator', ':');
  for (let i = 0; i < lv; i++) taskCell(r0, n + 2 + i, 'digit', vs[i]!);
  taskCell(r0, n + 2 + lv, 'equals', '=');
  if (decimals > 0) b.comma(r0, intLen, shiftStep);
  const qTraps = (q: number): WrittenTrap[] => {
    const tr: WrittenTrap[] = [];
    if (q === 0) tr.push(trap('', 'null-im-quotienten'));
    for (const x of [q + 1, q - 1]) if (x >= 0 && x <= 9) tr.push(trap(x, 'einmaleins-fehler'));
    return tr;
  };
  const num = (k: number): number => Number(digits.slice(0, k).join(''));
  // Die Stellen des Ergebnisses: bei Dezimalzahlen vorne Nullen bis zum Komma, dann die Runden.
  interface Item {
    idx: number;
    q: number;
    p: number;
    round?: { r: DivRound; i: number };
  }
  const items: Item[] = [];
  if (rounds.length > 0) {
    if (hasComma) for (let idx = intLen - 1; idx < t - 1; idx++) items.push({ idx, q: 0, p: num(idx + 1) });
    rounds.forEach((r, i) => items.push({ idx: r.idx, q: r.q, p: r.p, round: { r, i } }));
  }
  const quotient: string[] = [];
  const colOf = (j: number, idx: number): number => qs + j + (hasComma && idx >= intLen ? 1 : 0);
  if (items.length === 0) {
    b.fill(r0, qs, 'quotient', '0', {
      kind: 'quotient',
      prompt: `Wie oft passt ${V} in ${D}?`,
      speech: `${D} : ${V} = 0, schreibe 0.`,
      traps: [trap('', 'null-im-quotienten'), trap(1, 'einmaleins-fehler')],
    });
    quotient.push('0');
  }
  items.forEach((item, j) => {
    if (hasComma && item.idx === intLen) {
      b.fill(r0, qs + j, 'comma', ',', {
        kind: 'comma',
        prompt: 'Du hast das Komma im Dividenden überschritten. Was schreibst du ins Ergebnis?',
        speech: 'Ich habe das Komma im Dividenden überschritten, also setze ich im Ergebnis ein Komma.',
        traps: [],
      });
      quotient.push(',');
    }
    const col = colOf(j, item.idx);
    if (!item.round) {
      b.fill(r0, col, 'quotient', '0', {
        kind: 'quotient',
        prompt: `Wie oft passt ${V} in ${item.p}?`,
        speech: `${item.p} : ${V} = 0, schreibe 0.`,
        traps: [trap('', 'null-im-quotienten')],
      });
      quotient.push('0');
      return;
    }
    const { r, i } = item.round;
    const prodRow = r0 + 1 + 2 * i;
    const diffRow = prodRow + 1;
    b.fill(r0, col, 'quotient', String(r.q), {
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
    for (let jj = 0; jj < ds2.length; jj++) {
      const mm = dig(r.p, jj);
      const sub = dig(r.prod, jj);
      const borrow = mm < sub + c;
      const digit = borrow ? mm + 10 - sub - c : mm - sub - c;
      b.fill(diffRow, r.end - jj, 'difference', String(digit), {
        kind: 'difference',
        prompt: `Rechne ${mm} − ${sub}${c > 0 ? ` − ${c}` : ''}. Welche Ziffer schreibst du?`,
        speech: subSpeechAbziehen(mm, sub, c, digit, borrow),
        traps: subColumnTraps(mm, sub, c, digit),
      });
      c = borrow ? 1 : 0;
    }
    if (i < rounds.length - 1) {
      const nextIdx = t + i;
      const next = String(digits[nextIdx]);
      const extra = nextIdx >= n;
      b.fill(diffRow, r.end + 1, 'bring-down', next, {
        kind: 'bring-down',
        prompt: extra ? 'Es bleibt ein Rest. Hänge eine 0 an und hole sie herunter. Welche Ziffer kommt herunter?' : 'Hole die nächste Ziffer herunter.',
        speech: extra ? 'Es bleibt ein Rest, also hänge ich eine 0 an und hole sie herunter.' : `Ich hole die nächste Ziffer herunter: die ${next}.${hasComma && nextIdx === intLen ? ' Jetzt kommt das Komma ins Ergebnis.' : ''}`,
        traps: [],
      });
    }
  });
  const rest = exact ? 0 : rounds.length > 0 ? rounds[rounds.length - 1]!.rem : D;
  if (rest > 0) {
    const rCol = qs + Math.max(1, items.length) + 1;
    b.fill(r0, rCol, 'operator', 'R', { kind: 'remainder', prompt: 'Es bleibt ein Rest. Was schreibst du hinter das Ergebnis?', speech: `Es bleibt ein Rest: ich schreibe R.`, traps: [] });
    const rs = String(rest);
    for (let j = 0; j < rs.length; j++) {
      b.fill(r0, rCol + 1 + j, 'remainder', rs[j]!, {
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
  const dec = writtenDecimals(task);
  let result: string;
  switch (task.op) {
    case 'add': {
      const { scaled, places, pads } = scaleToCommon(task);
      result = buildAdd(b, scaled, places, pads);
      break;
    }
    case 'sub': {
      const { scaled, places, pads } = scaleToCommon(task);
      const method = task.method ?? 'abziehen-entbuendeln';
      const padPair: [number, number] = [pads[0]!, pads[1]!];
      result = method.endsWith('entbuendeln')
        ? buildSubEntbuendeln(b, scaled[0]!, scaled[1]!, method === 'ergaenzen-entbuendeln', places, padPair)
        : buildSubErweitern(b, scaled[0]!, scaled[1]!, method === 'ergaenzen-erweitern', places, padPair);
      break;
    }
    case 'mul':
      result = buildMul(b, ops[0]!, ops[1]!, dec[0], dec[1]);
      break;
    default:
      result = buildDiv(b, task);
  }
  return b.finish(task, result);
}
