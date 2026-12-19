/*
 * Algebra-Kacheln (#1972): das Antwort-Werkzeug `kacheln(…)`. Eine Ablage mit drei Kachelarten – x² (großes Quadrat), x (Streifen) und 1
 * (kleines Quadrat), jede positiv oder negativ (Farbe, Zeichen und Muster). Man legt Kacheln, dreht sie um, entfernt Nullpaare (eine positive
 * und eine negative Kachel gleicher Art heben sich auf) und liest den Term ab. Diese Datei liest und prüft die Aufgaben, führt die Schritte
 * auf der Ablage aus (reine Funktionen, ohne Oberfläche), rechnet die Antwort und schreibt die Hinweise; die Oberfläche liegt in
 * `packages/ui/src/answerTools/kacheln`.
 *
 *   kacheln(zusammenfassen; a; b; c; d; was)   Der Term a·x + b + c·x + d wird mit Kacheln gelegt (die Ablage ist leer) und zusammengefasst.
 *                                              Ergebnis k·x + t mit k = a + c, t = b + d. `was` sagt, welche Zahl abgegeben wird: 1 = k, 0 = t.
 *   kacheln(ausmultiplizieren; a; b; was)      Das Produkt (x + a)(x + b) als Rechteck: Die Faktoren stehen an den Seiten, die Fläche ist das
 *                                              Produkt. Ergebnis x² + (a + b)·x + a·b; `was` ist die Hochzahl von x, deren Zahl abgegeben wird (2, 1 oder 0).
 *   kacheln(ausmultiplizieren; p; a; q; b; was) Mit Vorzahlen: (p·x + a)(q·x + b) mit p, q von 1 bis 3 (auch negativ), a, b ≠ 0. Ergebnis
 *                                              p·q·x² + (p·b + q·a)·x + a·b; ein Faktor p·x + a hat |p| x-Streifen und |a| Einer an der Seite.
 *   kacheln(quadratisch; p; a; b; q; c; d; was) Der Term p·x² + a·x + b + q·x² + c·x + d wird gelegt und zusammengefasst (mit x²-Kacheln).
 *                                              `was` ist die Hochzahl von x (2, 1 oder 0), deren Zahl abgegeben wird.
 *   kacheln(gleichung; a; b; c; d)             Die Gleichung a·x + b = c·x + d liegt auf zwei Seiten; man legt auf beiden Seiten gleich viel dazu,
 *                                              entfernt Nullpaare und teilt in Gruppen. Die Antwort ist die Lösung x (ganz oder Bruch).
 * Alle Zahlen sind ganze Zahlen (auch negativ); Grenzen stehen bei `buildTiles`.
 */
import { formatRational, rat, type Rational } from './rational';

export const TILE_WORDS = ['zusammenfassen', 'ausmultiplizieren', 'gleichung', 'quadratisch'] as const;
export type TileMode = (typeof TILE_WORDS)[number];

export const TILE_KINDS = ['xx', 'x', 'one'] as const;
export type TileKind = (typeof TILE_KINDS)[number];

/** So viele Zahlen folgen nach dem Wort. */
export const TILE_ARITY: Readonly<Record<TileMode, number>> = { zusammenfassen: 5, ausmultiplizieren: 3, gleichung: 4, quadratisch: 7 };

/** Wie viele Zahlen nach dem Wort folgen dürfen: [kleinste, größte] (das Rechteck gibt es mit und ohne Vorzahlen). */
export const tileArity = (mode: TileMode): [number, number] => (mode === 'ausmultiplizieren' ? [3, 5] : [TILE_ARITY[mode], TILE_ARITY[mode]]);

/** Höchstens so viele Kacheln liegen auf der Ablage (Platz auf dem Handy). */
export const MAX_TILES = 40;

export interface TileTask {
  mode: TileMode;
  a: number;
  b: number;
  /** Nur zusammenfassen und Gleichung. */
  c: number;
  d: number;
  /** Welche Zahl abgegeben wird (zusammenfassen: 1 = vor x, 0 = ohne x; ausmultiplizieren und quadratisch: Hochzahl 2, 1, 0); bei der Gleichung 0. */
  ask: number;
  /** Ausmultiplizieren mit Vorzahlen: p·x + a (Faktor links, `a` ist dann der Einer-Teil) und q·x + b; fehlt: 1. */
  p?: number;
  q?: number;
}

const isInts = (...n: number[]): boolean => n.every((v) => Number.isInteger(v));

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildTiles(word: string, numbers: readonly number[]): TileTask | string {
  if (!(TILE_WORDS as readonly string[]).includes(word)) return `Werkzeug kacheln: erwartet ${TILE_WORDS.join(', ')} oder gleichung, nicht „${word}“.`;
  const mode = word as TileMode;
  const [minN, maxN] = tileArity(mode);
  if (numbers.length < minN || numbers.length > maxN) return `Werkzeug kacheln(${mode}; …): ${minN === maxN ? `genau ${minN}` : `${minN} oder ${maxN}`} Zahlen erwartet.`;
  if (mode === 'ausmultiplizieren' && numbers.length === 4) return 'Werkzeug kacheln(ausmultiplizieren; …): 3 oder 5 Zahlen erwartet.';
  if (!isInts(...numbers)) return 'Werkzeug kacheln: nur ganze Zahlen.';
  if (mode === 'zusammenfassen') {
    const [a, b, c, d, ask] = numbers as [number, number, number, number, number];
    if (!a || !c || Math.abs(a) > 6 || Math.abs(c) > 6) return 'Werkzeug kacheln(zusammenfassen): Die Zahlen vor x sind ganz, ungleich 0 und höchstens 6 (betragsmäßig).';
    if (Math.abs(b) > 9 || Math.abs(d) > 9) return 'Werkzeug kacheln(zusammenfassen): Die Zahlen ohne x gehen höchstens bis 9 (betragsmäßig).';
    if (Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d) > 24) return 'Werkzeug kacheln(zusammenfassen): Es kämen mehr als 24 Kacheln zusammen.';
    if (ask !== 0 && ask !== 1) return 'Werkzeug kacheln(zusammenfassen): Die letzte Zahl ist 1 (Zahl vor x) oder 0 (Zahl ohne x).';
    return { mode, a, b, c, d, ask };
  }
  if (mode === 'quadratisch') {
    const [p, a, b, q, c, d, ask] = numbers as [number, number, number, number, number, number, number];
    if (!p || !q || Math.abs(p) > 3 || Math.abs(q) > 3) return 'Werkzeug kacheln(quadratisch): Die Zahlen vor x² sind ganz, ungleich 0 und höchstens 3 (betragsmäßig).';
    if (Math.abs(a) > 5 || Math.abs(c) > 5 || Math.abs(b) > 6 || Math.abs(d) > 6) return 'Werkzeug kacheln(quadratisch): Die Zahlen vor x gehen höchstens bis 5, die Zahlen ohne x bis 6 (betragsmäßig).';
    if (Math.abs(p) + Math.abs(a) + Math.abs(b) + Math.abs(q) + Math.abs(c) + Math.abs(d) > 22) return 'Werkzeug kacheln(quadratisch): Es kämen mehr als 22 Kacheln zusammen.';
    if (ask !== 0 && ask !== 1 && ask !== 2) return 'Werkzeug kacheln(quadratisch): Die letzte Zahl ist die Hochzahl 2, 1 oder 0.';
    return { mode, a, b, c, d, ask, p, q } as TileTask;
  }
  if (mode === 'ausmultiplizieren' && numbers.length === 5) {
    const [p, a, q, b, ask] = numbers as [number, number, number, number, number];
    if (!p || !q || Math.abs(p) > 3 || Math.abs(q) > 3) return 'Werkzeug kacheln(ausmultiplizieren): Die Zahlen vor x sind ganz, ungleich 0 und höchstens 3 (betragsmäßig).';
    if (!a || !b || Math.abs(a) > 4 || Math.abs(b) > 4) return 'Werkzeug kacheln(ausmultiplizieren): Die Zahlen ohne x sind ganz, ungleich 0 und höchstens 4 (betragsmäßig).';
    if ((Math.abs(p) + Math.abs(a)) * (Math.abs(q) + Math.abs(b)) > 30) return 'Werkzeug kacheln(ausmultiplizieren): Das Rechteck wäre größer als 30 Felder.';
    if (ask !== 0 && ask !== 1 && ask !== 2) return 'Werkzeug kacheln(ausmultiplizieren): Die letzte Zahl ist die Hochzahl 2, 1 oder 0.';
    return { mode, a, b, c: 0, d: 0, ask, p, q };
  }
  if (mode === 'ausmultiplizieren') {
    const [a, b, ask] = numbers as [number, number, number];
    if (!a || !b || Math.abs(a) > 4 || Math.abs(b) > 4) return 'Werkzeug kacheln(ausmultiplizieren): a und b sind ganz, ungleich 0 und höchstens 4 (betragsmäßig).';
    if (ask !== 0 && ask !== 1 && ask !== 2) return 'Werkzeug kacheln(ausmultiplizieren): Die letzte Zahl ist die Hochzahl 2, 1 oder 0.';
    return { mode, a, b, c: 0, d: 0, ask };
  }
  const [a, b, c, d] = numbers as [number, number, number, number];
  if (Math.abs(a) > 5 || Math.abs(c) > 5 || Math.abs(b) > 9 || Math.abs(d) > 9) return 'Werkzeug kacheln(gleichung): Zahlen vor x höchstens 5, übrige höchstens 9 (betragsmäßig).';
  if (a === c) return 'Werkzeug kacheln(gleichung): Die Zahlen vor x müssen verschieden sein.';
  if (Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d) > 28) return 'Werkzeug kacheln(gleichung): Es kämen mehr als 28 Kacheln zusammen.';
  if (a === 1 && b === 0 && c === 0) return 'Werkzeug kacheln(gleichung): Die Gleichung steht schon gelöst da.';
  return { mode, a, b, c, d, ask: 0 };
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Ablage

export interface Tile {
  id: number;
  kind: TileKind;
  neg: boolean;
  /** Gleichung: 0 = links, 1 = rechts; sonst 0. */
  side: 0 | 1;
  /** Rechteck: Zeile und Spalte des Felds. */
  cell?: readonly [number, number];
}

export interface TileBoard {
  tiles: readonly Tile[];
  nextId: number;
  /** Gleichung: nach dem Teilen in Gruppen steht hier x. */
  quotient?: Rational;
  /** Rechteck: Felder, deren Kachel ein Nullpaar aufgelöst hat (sie zählen als belegt). */
  done?: readonly string[];
}

export interface TileCounts {
  xx: number;
  x: number;
  one: number;
}

const sideTiles = (board: TileBoard, side: 0 | 1): Tile[] => board.tiles.filter((t) => t.side === side);

/** Der Wert je Art (positive minus negative Kacheln) auf einer Seite. */
export function tileNet(board: TileBoard, side: 0 | 1 = 0): TileCounts {
  const out: TileCounts = { xx: 0, x: 0, one: 0 };
  for (const t of sideTiles(board, side)) out[t.kind] += t.neg ? -1 : 1;
  return out;
}

const sup = (n: number): string => (n === 2 ? '²' : '');
const SYMBOL: Readonly<Record<TileKind, string>> = { xx: `x${sup(2)}`, x: 'x', one: '' };

/** Der Term zu Zahlen vor x², x und ohne x: „x² + 5x + 6“, „−x + 4“, „0“. */
export function termText(counts: TileCounts): string {
  let out = '';
  for (const kind of TILE_KINDS) {
    const n = counts[kind];
    if (n === 0) continue;
    const abs = Math.abs(n);
    const piece = kind === 'one' ? String(abs) : `${abs === 1 ? '' : abs}${SYMBOL[kind]}`;
    out += out ? (n < 0 ? ' − ' : ' + ') : n < 0 ? '−' : '';
    out += piece;
  }
  return out || '0';
}

/** Der Term einer Seite. */
export const boardTerm = (board: TileBoard, side: 0 | 1 = 0): string => termText(tileNet(board, side));

/** Wie viele Nullpaare liegen noch auf der Seite (Paare gleicher Art mit verschiedenem Vorzeichen)? */
export function zeroPairCount(board: TileBoard): number {
  let n = 0;
  for (const side of [0, 1] as const) {
    for (const kind of TILE_KINDS) {
      const ts = sideTiles(board, side).filter((t) => t.kind === kind);
      n += Math.min(ts.filter((t) => t.neg).length, ts.filter((t) => !t.neg).length);
    }
  }
  return n;
}

/** Die ids aller Nullpaare, die ein Druck auf „Nullpaare entfernen“ auflöst (je ein positives mit einem negativen Stück). */
export function zeroPairs(board: TileBoard): [number, number][] {
  const pairs: [number, number][] = [];
  for (const side of [0, 1] as const) {
    for (const kind of TILE_KINDS) {
      const ts = sideTiles(board, side).filter((t) => t.kind === kind);
      const pos = ts.filter((t) => !t.neg);
      const negs = ts.filter((t) => t.neg);
      for (let i = 0; i < Math.min(pos.length, negs.length); i++) pairs.push([pos[i]!.id, negs[i]!.id]);
    }
  }
  return pairs;
}

const withTiles = (board: TileBoard, tiles: readonly Tile[], extra: Partial<TileBoard> = {}): TileBoard => ({ ...board, ...extra, tiles });

/** Die Ablage am Anfang: leer (zusammenfassen und ausmultiplizieren) oder die beiden Seiten der Gleichung. */
export function tileStart(task: TileTask): TileBoard {
  if (task.mode !== 'gleichung') return { tiles: [], nextId: 1 };
  const tiles: Tile[] = [];
  let id = 1;
  const put = (kind: TileKind, count: number, side: 0 | 1) => {
    for (let i = 0; i < Math.abs(count); i++) tiles.push({ id: id++, kind, neg: count < 0, side });
  };
  put('x', task.a, 0);
  put('one', task.b, 0);
  put('x', task.c, 1);
  put('one', task.d, 1);
  return { tiles, nextId: id };
}

/** Legt eine Kachel dazu; null, wenn die Ablage voll ist. */
export function addTile(board: TileBoard, kind: TileKind, neg: boolean, side: 0 | 1 = 0, cell?: readonly [number, number]): TileBoard | null {
  if (board.tiles.length >= MAX_TILES) return null;
  return withTiles(board, [...board.tiles, { id: board.nextId, kind, neg, side, ...(cell ? { cell } : {}) }], { nextId: board.nextId + 1 });
}

/** Legt dieselbe Kachel auf beide Seiten (Gleichung); null, wenn kein Platz ist. */
export function addBoth(board: TileBoard, kind: TileKind, neg: boolean): TileBoard | null {
  if (board.tiles.length + 2 > MAX_TILES) return null;
  const left = addTile(board, kind, neg, 0)!;
  return addTile(left, kind, neg, 1);
}

export const removeTile = (board: TileBoard, id: number): TileBoard => withTiles(board, board.tiles.filter((t) => t.id !== id));

/** Dreht eine Kachel um (positiv ↔ negativ); Kacheln im Rechteck bleiben, wie sie sind. */
export const flipTile = (board: TileBoard, id: number): TileBoard => withTiles(board, board.tiles.map((t) => (t.id === id && !t.cell ? { ...t, neg: !t.neg } : t)));

/** Dreht alle Kacheln beider Seiten um (Gleichung: beide Seiten mal −1). */
export const flipAll = (board: TileBoard): TileBoard => withTiles(board, board.tiles.map((t) => ({ ...t, neg: !t.neg })));

/** Sind das ein Nullpaar (gleiche Art, gleiche Seite, verschiedenes Vorzeichen)? */
export function isZeroPair(board: TileBoard, idA: number, idB: number): boolean {
  const a = board.tiles.find((t) => t.id === idA);
  const b = board.tiles.find((t) => t.id === idB);
  return !!a && !!b && a.id !== b.id && a.kind === b.kind && a.side === b.side && a.neg !== b.neg;
}

/** Entfernt ein Nullpaar; null, wenn es keines ist. */
export const cancelPair = (board: TileBoard, idA: number, idB: number): TileBoard | null => (isZeroPair(board, idA, idB) ? dropTiles(board, new Set([idA, idB])) : null);

/** Nimmt Kacheln durch ein Nullpaar weg; ihre Rechteck-Felder zählen weiter als belegt. */
function dropTiles(board: TileBoard, gone: ReadonlySet<number>): TileBoard {
  const cells = board.tiles.filter((t) => gone.has(t.id) && t.cell).map((t) => `${t.cell![0]},${t.cell![1]}`);
  return withTiles(board, board.tiles.filter((t) => !gone.has(t.id)), cells.length ? { done: [...(board.done ?? []), ...cells] } : {});
}

/** Entfernt alle Nullpaare. */
export function cancelAll(board: TileBoard): TileBoard {
  return dropTiles(board, new Set(zeroPairs(board).flat()));
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Gleichung: in Gruppen teilen

export interface DivideCheck {
  ok: boolean;
  /** Anzahl der Gruppen (Zahl der x-Kacheln links), wenn es geht. */
  groups?: number;
  reason?: string;
}

/** Kann man jetzt in gleiche Gruppen teilen? Links nur positive x-Kacheln, rechts nur Einsen, keine Nullpaare mehr. */
export function canDivide(board: TileBoard): DivideCheck {
  if (board.quotient) return { ok: false, reason: 'Die Gleichung ist schon gelöst.' };
  const left = sideTiles(board, 0);
  const right = sideTiles(board, 1);
  if (zeroPairCount(board) > 0) return { ok: false, reason: 'Entferne zuerst die Nullpaare auf beiden Seiten.' };
  if (left.some((t) => t.kind !== 'x') || right.some((t) => t.kind !== 'one')) return { ok: false, reason: 'Links sollen nur x-Kacheln liegen und rechts nur Einsen.' };
  if (left.length === 0) return { ok: false, reason: 'Links liegt keine x-Kachel mehr.' };
  if (left.some((t) => t.neg)) return { ok: false, reason: 'Links liegen negative x-Kacheln: Drehe beide Seiten um.' };
  return { ok: true, groups: left.length };
}

/** Teilt beide Seiten in gleiche Gruppen: links bleibt ein x, rechts der Anteil (bei Brüchen nur als Zahl). */
export function divideGroups(board: TileBoard): TileBoard | null {
  const check = canDivide(board);
  if (!check.ok || !check.groups) return null;
  const sum = tileNet(board, 1).one;
  const quotient = rat(sum, check.groups);
  const tiles: Tile[] = [{ id: board.nextId, kind: 'x', neg: false, side: 0 }];
  let id = board.nextId + 1;
  if (quotient.d === 1) for (let i = 0; i < Math.abs(quotient.n); i++) tiles.push({ id: id++, kind: 'one', neg: quotient.n < 0, side: 1 });
  return { tiles, nextId: id, quotient };
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Rechteck (ausmultiplizieren)

export interface RectSegment {
  /** Ein Streifen der Länge x oder eine Einheit. */
  unit: boolean;
  neg: boolean;
}

export interface RectLayout {
  /** Faktor links (Zeilen von oben nach unten) und oben (Spalten von links nach rechts): erst x, dann die Einheiten. */
  rows: RectSegment[];
  cols: RectSegment[];
}

/** Ein Faktor p·x + n an der Seite: |p| x-Streifen (negativ bei p < 0), dann |n| Einer. */
const segments = (n: number, lead = 1): RectSegment[] => [
  ...Array.from({ length: Math.abs(lead) }, () => ({ unit: false, neg: lead < 0 })),
  ...Array.from({ length: Math.abs(n) }, () => ({ unit: true, neg: n < 0 })),
];

export const rectLayout = (task: TileTask): RectLayout => ({ rows: segments(task.a, task.p ?? 1), cols: segments(task.b, task.q ?? 1) });

export const segmentLabel = (s: RectSegment): string => (s.unit ? (s.neg ? '−1' : '1') : s.neg ? '−x' : 'x');

/** Die Kachel, die in ein Feld gehört: Fläche = Länge mal Breite. */
export function expectedTile(layout: RectLayout, row: number, col: number): { kind: TileKind; neg: boolean } {
  const r = layout.rows[row]!;
  const c = layout.cols[col]!;
  return { kind: !r.unit && !c.unit ? 'xx' : r.unit && c.unit ? 'one' : 'x', neg: r.neg !== c.neg };
}

export const tileAt = (board: TileBoard, row: number, col: number): Tile | undefined => board.tiles.find((t) => t.cell && t.cell[0] === row && t.cell[1] === col);

/** Name einer Kachel für Texte: „positive x²-Kachel“. */
export const tileName = (kind: TileKind, neg: boolean): string => `${neg ? 'negative' : 'positive'} ${kind === 'xx' ? 'x²' : kind === 'x' ? 'x' : '1'}-Kachel`;

/** Legt eine Kachel in ein Feld des Rechtecks; sonst ein Hinweis, warum sie dort nicht passt (ohne die richtige zu nennen). */
export function fillCell(task: TileTask, board: TileBoard, row: number, col: number, kind: TileKind, neg: boolean): TileBoard | string {
  const layout = rectLayout(task);
  if (tileAt(board, row, col) || board.done?.includes(`${row},${col}`)) return 'Dieses Feld ist schon belegt. Tippe die Kachel an, um sie zu entfernen.';
  const want = expectedTile(layout, row, col);
  if (want.kind !== kind || want.neg !== neg) {
    const r = layout.rows[row]!;
    const c = layout.cols[col]!;
    return `Hier treffen ${segmentLabel(r)} (links) und ${segmentLabel(c)} (oben) aufeinander. Die Fläche ist Länge mal Breite; zwei Minuszeichen ergeben Plus.`;
  }
  return addTile(board, kind, neg, 0, [row, col]) ?? 'Die Ablage ist voll.';
}

/** Sind alle Felder des Rechtecks belegt? */
export const rectFilled = (task: TileTask, board: TileBoard): boolean => {
  const layout = rectLayout(task);
  return layout.rows.every((_, r) => layout.cols.every((__, c) => !!tileAt(board, r, c) || !!board.done?.includes(`${r},${c}`)));
};

// ---------------------------------------------------------------------------------------------------------------------------------------
// Ergebnis, Abgabe, Hinweise

const solution = (task: TileTask): Rational => rat(task.d - task.b, task.a - task.c);

/** Die Zahl, die das Werkzeug am Ende abgibt: Zahl vor x bzw. ohne x, ein Koeffizient des Produkts oder die Lösung x. */
export function tileResult(task: TileTask): string {
  if (task.mode === 'gleichung') return formatRational(solution(task));
  if (task.mode === 'zusammenfassen') return formatRational(rat(task.ask === 1 ? task.a + task.c : task.b + task.d));
  if (task.mode === 'quadratisch') return formatRational(rat(task.ask === 2 ? task.p! + task.q! : task.ask === 1 ? task.a + task.c : task.b + task.d));
  return formatRational(rat(productCoefficient(task, task.ask)));
}

/** Die Zahl vor x^e des Produkts (p·x + a)(q·x + b) (ohne Vorzahlen p = q = 1). */
function productCoefficient(task: TileTask, e: number): number {
  const p = task.p ?? 1;
  const q = task.q ?? 1;
  return e === 2 ? p * q : e === 1 ? p * task.b + q * task.a : task.a * task.b;
}

/** Der Term der Aufgabe als Text (zusammenfassen und ausmultiplizieren). */
export function tileTaskText(task: TileTask): string {
  const lin = (k: number, t: number): string => termText({ xx: 0, x: k, one: t });
  if (task.mode === 'zusammenfassen') return `${lin(task.a, task.b)} ${task.c < 0 ? '−' : '+'} ${lin(Math.abs(task.c), 0)}${task.d === 0 ? '' : ` ${task.d < 0 ? '−' : '+'} ${Math.abs(task.d)}`}`.replace(/\s+/g, ' ');
  if (task.mode === 'ausmultiplizieren') return `(${lin(task.p ?? 1, task.a)})(${lin(task.q ?? 1, task.b)})`;
  if (task.mode === 'quadratisch') {
    const piece = (n: number, kind: TileKind, first: boolean): string => {
      if (n === 0) return '';
      const t = termText({ xx: kind === 'xx' ? Math.abs(n) : 0, x: kind === 'x' ? Math.abs(n) : 0, one: kind === 'one' ? Math.abs(n) : 0 });
      return first ? `${n < 0 ? '−' : ''}${t}` : ` ${n < 0 ? '−' : '+'} ${t}`;
    };
    const parts: [number, TileKind][] = [[task.p!, 'xx'], [task.a, 'x'], [task.b, 'one'], [task.q!, 'xx'], [task.c, 'x'], [task.d, 'one']];
    let out = '';
    for (const [n, kind] of parts) out += piece(n, kind, out === '');
    return out;
  }
  return `${lin(task.a, task.b)} = ${lin(task.c, task.d)}`;
}

export interface TileStatus {
  /** Darf abgegeben werden? */
  ready: boolean;
  /** Der Satz unter der Ablage; nennt den Weg, nie das Ergebnis. */
  message: string;
}

/** Wie weit ist man? Ready, wenn alles zusammengefasst bzw. gelöst ist; die Meldung sagt, was als Nächstes fehlt. */
export function tileStatus(task: TileTask, board: TileBoard): TileStatus {
  const pairs = zeroPairCount(board);
  if (task.mode === 'zusammenfassen' || task.mode === 'quadratisch') {
    const net = tileNet(board);
    const target: TileCounts = { xx: task.mode === 'quadratisch' ? task.p! + task.q! : 0, x: task.a + task.c, one: task.b + task.d };
    if (board.tiles.length === 0) return { ready: false, message: `Lege die Kacheln zum Term ${tileTaskText(task)}: ein Plus-x ist ein Streifen, ein Minus-x ein Gegenstreifen.` };
    if (net.xx !== target.xx || net.x !== target.x || net.one !== target.one) return { ready: false, message: `Auf der Ablage liegt ${boardTerm(board)}. Das ist noch nicht der Term ${tileTaskText(task)}: Prüfe jede Zahl und jedes Vorzeichen.` };
    if (pairs > 0) return { ready: false, message: `Es liegen noch ${pairs} Nullpaare (eine positive und eine negative Kachel gleicher Art). Tippe ein Paar an oder entferne alle.` };
    return { ready: true, message: `Nichts hebt sich mehr auf. Lies den Term ab: ${boardTerm(board)}. Gib dann die gesuchte Zahl ab.` };
  }
  if (task.mode === 'ausmultiplizieren') {
    const layout = rectLayout(task);
    const total = layout.rows.length * layout.cols.length;
    const filled = board.tiles.length + (board.done?.length ?? 0);
    if (!rectFilled(task, board)) return { ready: false, message: `Fülle das Rechteck: Wähle unten eine Kachel und tippe ein Feld an (${filled} von ${total} Feldern belegt). Die Fläche ist Länge mal Breite.` };
    if (pairs > 0) return { ready: false, message: `Das Rechteck ist voll. Es liegen noch ${pairs} Nullpaare: Tippe ein Paar an oder entferne alle.` };
    return { ready: true, message: `Nichts hebt sich mehr auf. Lies den Term ab: ${boardTerm(board)}. Gib dann die gesuchte Zahl ab.` };
  }
  if (board.quotient) return { ready: true, message: `Eine Gruppe bleibt übrig: x = ${formatRational(board.quotient)}. Gib die Lösung ab.` };
  const check = canDivide(board);
  if (check.ok) return { ready: false, message: `Links liegen nur x-Kacheln, rechts nur Einsen. Teile in ${check.groups} gleiche Gruppen.` };
  if (pairs > 0) return { ready: false, message: 'Es liegen Nullpaare auf einer Seite. Entferne sie, bevor du weiterrechnest.' };
  return { ready: false, message: 'Lege auf beiden Seiten gleich viele Kacheln dazu, damit sich auf einer Seite Nullpaare bilden. Ziel: links nur x-Kacheln, rechts nur Einsen.' };
}

/** Der Text, den das Werkzeug abgibt (nur wenn `tileStatus(...).ready`): die Zahl, nach der gefragt ist, aus den Kacheln gelesen. */
export function tileSubmitText(task: TileTask, board: TileBoard): string {
  if (task.mode === 'gleichung') return formatRational(board.quotient ?? rat(0));
  const net = tileNet(board);
  const n = task.mode === 'zusammenfassen' ? (task.ask === 1 ? net.x : net.one) : task.ask === 2 ? net.xx : task.ask === 1 ? net.x : net.one;  // quadratisch, Rechteck: Hochzahl
  return formatRational(rat(n));
}

/** Ein Hinweis nach einer falschen Abgabe (ohne die Lösung zu verraten). */
export function tileWrongHint(task: TileTask): string {
  if (task.mode === 'gleichung') return 'Prüfe, ob du auf beiden Seiten dasselbe dazugelegt hast und ob alle Nullpaare weg sind.';
  return 'Lies die Zahl genau ab: Wie viele Kacheln der gesuchten Art bleiben übrig, und sind es positive oder negative?';
}

