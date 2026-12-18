/*
 * Zahlenraum-Werkzeuge (#1778): Stellenwert-Material (`stellenwert`) und Zahlenstrahl (`zahlenstrahl`). Diese Datei liest und prüft nur die
 * Aufgaben und rechnet das Ergebnis; Aufruf, Schreibweise und Anmeldung stehen in `tools.ts`.
 *
 *   stellenwert(legen; zahl)             Das Kind legt die Zahl mit Plättchen in der Stellenwerttafel (Tafel erst leer, Spalten nach der Zahl).
 *   stellenwert(buendeln; T; H; Z; E)    Vorgelegte, noch nicht gebündelte Plättchen (z. B. 0; 0; 3; 14): Das Kind bündelt, bis in jeder Spalte
 *                                        höchstens 9 liegen. Die Antwort ist die dargestellte Zahl.
 *   zahlenstrahl(einordnen; von; bis; schritt; zahl[; raster])
 *                                        Das Kind setzt einen Marker auf den Platz der Zahl. `schritt` ist der Abstand der beschrifteten Marken,
 *                                        `raster` (Standard: schritt) die Schrittweite des Markers; die Antwort ist die gewählte Zahl.
 *   zahlenstrahl(runden; von; bis; schritt; zahl)
 *                                        Die Zahl ist als Punkt markiert; das Kind zieht den Marker zur nächsten Marke (Rundungsregel: ab der
 *                                        Mitte wird aufgerundet). Antwort ist die Marke.
 * Die Zahl steht im Aufruf (die Aufgabe braucht sie fürs Ergebnis), die Oberfläche verrät sie beim Einordnen und Legen nicht.
 */

export const STELLENWERT_MODES = ['legen', 'buendeln'] as const;
export type StellenwertMode = (typeof STELLENWERT_MODES)[number];
export const ZAHLENSTRAHL_MODES = ['einordnen', 'runden'] as const;
export type ZahlenstrahlMode = (typeof ZAHLENSTRAHL_MODES)[number];

/** Spaltennamen von rechts nach links: Einer, Zehner, Hunderter, Tausender. */
export const PLACE_LETTERS = ['E', 'Z', 'H', 'T'] as const;
export const PLACE_NAMES = ['Einer', 'Zehner', 'Hunderter', 'Tausender'] as const;
/** Höchstens so viele Plättchen je Spalte (Platz auf dem Handy). */
export const MAX_TILES = 40;
export const MAX_PLACE_VALUE = 9999;
export const MAX_STRIP_MARKS = 20;
export const MAX_STRIP_RASTER_POSITIONS = 1000;

export interface PlaceValueTask {
  mode: StellenwertMode;
  /** Zahl der Spalten (2 bis 4: E, Z, H, T). */
  columns: number;
  /** Vorgelegte Plättchen je Spalte, Index 0 = Einer (bei `legen` alles 0). */
  start: number[];
  /** Die Zahl, die am Ende dargestellt sein soll (Wert der Aufgabe). */
  value: number;
}

export interface NumberLineTask {
  mode: ZahlenstrahlMode;
  from: number;
  to: number;
  /** Abstand der beschrifteten Marken. */
  step: number;
  /** Schrittweite des Markers (bei `runden` gleich `step`). */
  raster: number;
  /** Beim Einordnen die gesuchte Zahl, beim Runden die zu rundende (als Punkt gezeigt). */
  number: number;
}

const digitsOf = (n: number): number => String(n).length;

/** Anzahl der Zahlen im Aufruf; null: beliebig innerhalb von [min, max]. */
export function stellenwertArity(mode: StellenwertMode): [number, number] {
  return mode === 'legen' ? [1, 1] : [4, 4];
}
export function zahlenstrahlArity(mode: ZahlenstrahlMode): [number, number] {
  return mode === 'einordnen' ? [4, 5] : [4, 4];
}

/** Baut die Aufgabe aus den Zahlen des Aufrufs; null mit Meldung, wenn sie nicht taugt. */
export function buildPlaceValue(mode: StellenwertMode, numbers: readonly number[]): PlaceValueTask | string {
  if (mode === 'legen') {
    const value = numbers[0]!;
    if (!Number.isInteger(value) || value < 1 || value > MAX_PLACE_VALUE) return `Werkzeug stellenwert(legen): Zahl von 1 bis ${MAX_PLACE_VALUE} erwartet.`;
    const columns = Math.max(2, digitsOf(value));
    return { mode, columns, start: Array<number>(columns).fill(0), value };
  }
  // buendeln: T; H; Z; E
  const [t = 0, h = 0, z = 0, e = 0] = numbers;
  const counts = [e, z, h, t];
  if (counts.some((c) => !Number.isInteger(c) || c < 0 || c > MAX_TILES)) return `Werkzeug stellenwert(buendeln): je Spalte 0 bis ${MAX_TILES} Plättchen.`;
  const value = e + 10 * z + 100 * h + 1000 * t;
  if (value < 1 || value > MAX_PLACE_VALUE) return `Werkzeug stellenwert(buendeln): Zahl von 1 bis ${MAX_PLACE_VALUE} erwartet, nicht ${value}.`;
  const columns = Math.max(2, digitsOf(value));
  if (counts.slice(columns).some((c) => c > 0)) return 'Werkzeug stellenwert(buendeln): Plättchen in einer Spalte, die es für diese Zahl nicht gibt.';
  if (!counts.slice(0, columns - 1).some((c) => c >= 10)) return 'Werkzeug stellenwert(buendeln): Es gibt nichts zu bündeln (in keiner Spalte liegen 10 oder mehr).';
  return { mode, columns, start: counts.slice(0, columns), value };
}

/** Die Zahl, die ein Zustand der Tafel darstellt (Plättchen mal Stellenwert). */
export function placeValueOf(counts: readonly number[]): number {
  return counts.reduce((sum, c, i) => sum + c * 10 ** i, 0);
}

/** Eine Spalte, in der noch gebündelt werden kann (10 oder mehr, und links gibt es eine Spalte); −1, wenn keine. */
export function firstUnbundled(counts: readonly number[]): number {
  return counts.findIndex((c, i) => c >= 10 && i < counts.length - 1);
}

/** Hat der Zustand in jeder Spalte höchstens 9 Plättchen (die Tafel zeigt Ziffern)? */
export const isBundled = (counts: readonly number[]): boolean => counts.every((c) => c <= 9);

export function buildNumberLine(mode: ZahlenstrahlMode, numbers: readonly number[]): NumberLineTask | string {
  const [from = 0, to = 0, step = 0, number = 0, rasterArg] = numbers;
  if (![from, to, step, number].every(Number.isInteger)) return 'Werkzeug zahlenstrahl: nur ganze Zahlen.';
  if (to <= from) return 'Werkzeug zahlenstrahl: „bis“ muss größer sein als „von“.';
  if (step < 1 || (to - from) % step !== 0) return 'Werkzeug zahlenstrahl: Der Abstand der Marken muss in „bis − von“ aufgehen.';
  if ((to - from) / step > MAX_STRIP_MARKS) return `Werkzeug zahlenstrahl: höchstens ${MAX_STRIP_MARKS} Abschnitte.`;
  if (number < from || number > to) return 'Werkzeug zahlenstrahl: Die Zahl liegt nicht auf dem Zahlenstrahl.';
  const raster = mode === 'runden' ? step : (rasterArg ?? step);
  if (!Number.isInteger(raster) || raster < 1 || step % raster !== 0) return 'Werkzeug zahlenstrahl: Der Schritt des Markers muss im Abstand der Marken aufgehen.';
  if ((to - from) / raster > MAX_STRIP_RASTER_POSITIONS) return 'Werkzeug zahlenstrahl: zu feines Raster.';
  if (mode === 'einordnen' && (number - from) % raster !== 0) return 'Werkzeug zahlenstrahl: Die Zahl liegt zwischen zwei Rasterstellen des Markers.';
  if (mode === 'runden' && (from % step !== 0 || to % step !== 0)) return 'Werkzeug zahlenstrahl(runden): „von“ und „bis“ müssen Marken sein (Vielfache des Abstands).';
  return { mode, from, to, step, raster, number };
}

/** Rundet kaufmännisch (ab der Mitte auf) auf ein Vielfaches von `step`. */
export const roundToStep = (n: number, step: number): number => Math.floor(n / step + 0.5) * step;

/** Alle Stellen, auf die der Marker treten kann. */
export function stripPositions(task: NumberLineTask): number[] {
  const out: number[] = [];
  for (let p = task.from; p <= task.to; p += task.raster) out.push(p);
  return out;
}

export function placeValueResult(task: PlaceValueTask): string {
  return String(task.value);
}

export function numberLineResult(task: NumberLineTask): string {
  return String(task.mode === 'runden' ? roundToStep(task.number, task.step) : task.number);
}
