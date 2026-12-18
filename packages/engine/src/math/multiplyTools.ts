/*
 * Malkreuz (#1779): das Antwort-Werkzeug `malkreuz(a; b)` für die halbschriftliche Multiplikation (Klasse 3 und 4). Die Faktoren werden in
 * Stellenwerte zerlegt (23 · 14: oben 20 und 3, links 10 und 4); das Kind füllt die Teilprodukte in den Feldern des Kreuzes und zählt sie
 * dann zusammen. Die Antwort ist das Produkt `a · b`. Diese Datei zerlegt, prüft die Felder und schreibt die Hinweise; die Oberfläche
 * liegt in `packages/ui/src/answerTools/malkreuz`.
 *
 *   malkreuz(a; b)   a und b ganze Zahlen von 2 bis 999; das Kreuz hat mindestens zwei Felder (nicht Null-Stellen: 205 hat nur 200 und 5).
 *                    a steht oben (Spalten), b links (Zeilen).
 */

export const MAX_CROSS_FACTOR = 999;

export interface CrossTask {
  a: number;
  b: number;
  /** Stellenwert-Teile von `a` (oben, Spalten), groß nach klein, ohne Nullen. */
  cols: number[];
  /** Stellenwert-Teile von `b` (links, Zeilen). */
  rows: number[];
}

/** Zerlegt in Teile mit Stellenwert: 305 → [300, 5]; Nullstellen fallen weg. */
export function placeParts(n: number): number[] {
  const text = String(n);
  const parts: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const digit = Number(text[i]);
    if (digit > 0) parts.push(digit * 10 ** (text.length - 1 - i));
  }
  return parts;
}

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildCross(numbers: readonly number[]): CrossTask | string {
  const [a = 0, b = 0] = numbers;
  if (![a, b].every((n) => Number.isInteger(n) && n >= 2 && n <= MAX_CROSS_FACTOR)) return `Werkzeug malkreuz: zwei ganze Zahlen von 2 bis ${MAX_CROSS_FACTOR} erwartet.`;
  const cols = placeParts(a);
  const rows = placeParts(b);
  if (cols.length * rows.length < 2) return 'Werkzeug malkreuz: Das Kreuz braucht mindestens zwei Felder (ein Faktor mit zwei von Null verschiedenen Ziffern).';
  return { a, b, cols, rows };
}

/** Das Produkt als Antwort. */
export const crossResult = (task: CrossTask): string => String(task.a * task.b);

/** Das richtige Teilprodukt eines Feldes. */
export const crossCell = (task: CrossTask, row: number, col: number): number => task.rows[row]! * task.cols[col]!;

/** Die Summe aller Felder (das Produkt). */
export const crossCellSum = (task: CrossTask): number => task.rows.reduce((sum, r) => sum + task.cols.reduce((s, c) => s + r * c, 0), 0);

/** Wie viele Nullen am Ende stehen (0 bei 0). */
const zeros = (n: number): number => (n === 0 ? 0 : String(n).length - String(n).replace(/0+$/, '').length);
const core = (n: number): number => (n === 0 ? 0 : Number(String(n).replace(/0+$/, '')));
const zeroWord = (k: number): string => (k === 1 ? 'eine Null' : k === 0 ? 'keine Null' : `${k} Nullen`);

/** Liest die Eingabe eines Feldes: ganze Zahl ab 0 (Leerzeichen und Gliederung erlaubt); null, wenn leer oder ungültig. */
export function readCrossNumber(text: string): number | null {
  const t = text.replace(/[\s\u202f.]/g, '');
  return /^\d{1,9}$/.test(t) ? Number(t) : null;
}

/** Ergebnis der Prüfung eines Feldes: richtig oder ein Hinweis (ohne die Lösung zu verraten). */
export type CrossCheck = { ok: true } | { ok: false; hint: string };

/** Prüft ein Teilprodukt im Feld `(row, col)` und gibt bei einem Fehler einen Hinweis auf den wahrscheinlichen Denkfehler. */
export function checkCrossCell(task: CrossTask, row: number, col: number, text: string): CrossCheck {
  const p = task.rows[row]!;
  const q = task.cols[col]!;
  const want = p * q;
  const got = readCrossNumber(text);
  if (got === null) return { ok: false, hint: 'Trage eine ganze Zahl ein.' };
  if (got === want) return { ok: true };
  const z = zeros(p) + zeros(q);
  const cores = `${core(p)} · ${core(q)}`;
  if (got === core(p) * core(q)) {
    return { ok: false, hint: `${cores} stimmt – aber ${p} und ${q} haben zusammen ${zeroWord(z)}. Hänge sie an.` };
  }
  if (core(got) === core(want)) {
    return { ok: false, hint: `Die Ziffern passen, die Nullen nicht: ${p} hat ${zeroWord(zeros(p))}, ${q} hat ${zeroWord(zeros(q))} – zusammen ${zeroWord(z)}.` };
  }
  if (got === p + q) return { ok: false, hint: `Du hast ${p} + ${q} gerechnet. Im Malkreuz wird malgenommen: ${p} · ${q}.` };
  return { ok: false, hint: z > 0 ? `Rechne ${p} · ${q} noch einmal: erst ${cores}, dann ${zeroWord(z)} anhängen.` : `Rechne ${p} · ${q} noch einmal.` };
}

/** Prüft die Summe; bei einem Fehler ein Hinweis. Die Summe ist die Antwort (sie ist endgültig, die Felder sind es nicht). */
export function checkCrossSum(task: CrossTask, text: string): CrossCheck {
  const got = readCrossNumber(text);
  if (got === null) return { ok: false, hint: 'Trage eine ganze Zahl ein.' };
  const want = crossCellSum(task);
  if (got === want) return { ok: true };
  const cells = task.rows.flatMap((r) => task.cols.map((c) => r * c));
  if (cells.some((c) => got === want - c)) return { ok: false, hint: 'Hast du alle Felder mitgezählt?' };
  return { ok: false, hint: `Zähle alle ${cells.length} Teilprodukte zusammen, Stelle für Stelle.` };
}

/** Der Hinweis über dem Kreuz. */
export const crossIntro = (task: CrossTask): string => `Rechne ${task.a} · ${task.b}: Multipliziere in jedem Feld die Zahl oben mit der Zahl links, dann zähle alle Felder zusammen.`;
