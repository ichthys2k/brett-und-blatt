/**
 * Das Sternbrett von Sechser-Schach (235 Felder), genau wie in der Vorlage: ein Sechseck mit Radius 5 und sechs
 * Startarme mit je 3 Reihen zu 8 Feldern, leicht versetzt angeordnet („Windrad“). Sechsecke mit Spitze oben,
 * Koordinaten axial (q, r). Die Eigenheiten der Vorlage (versetzte Arme, schräge Bauern, gleichfarbige Läufer,
 * Schlagmöglichkeiten schon in der Grundstellung) sind gewollt.
 */

export const CORE_RADIUS = 5;
export const SEATS = 6;

export interface Cell {
  q: number;
  r: number;
  /** Arm (= Platz) oder -1 im Kern, Reihe 1 (innen) bis 3 (außen), 0 im Kern. */
  arm: number;
  row: number;
}

export type Dir = readonly [number, number];

export const ORTHO: readonly Dir[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const DIAG: readonly Dir[] = [[2, -1], [1, -2], [-1, -1], [-2, 1], [-1, 2], [1, 1]];
export const KNIGHT: readonly Dir[] = [[3, -1], [3, -2], [2, -3], [1, -3], [-1, -2], [-2, -1], [-3, 1], [-3, 2], [-2, 3], [-1, 3], [1, 2], [2, 1]];

/** Drehung um 60° im Uhrzeigersinn (auf dem Bildschirm), `steps`-mal. */
export function rot60(q: number, r: number, steps: number): [number, number] {
  let cq = q;
  let cr = r;
  const n = ((steps % 6) + 6) % 6;
  for (let i = 0; i < n; i++) [cq, cr] = [-cr || 0, cq + cr];
  return [cq, cr];
}

function buildCells(): Cell[] {
  const cells: Cell[] = [];
  for (let q = -CORE_RADIUS; q <= CORE_RADIUS; q++)
    for (let r = -CORE_RADIUS; r <= CORE_RADIUS; r++)
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= CORE_RADIUS) cells.push({ q, r, arm: -1, row: 0 });
  for (let arm = 0; arm < SEATS; arm++)
    for (let row = 1; row <= 3; row++)
      for (let k = -2; k <= 5; k++) {
        const [q, r] = rot60(k, CORE_RADIUS + row - k, arm);
        cells.push({ q, r, arm, row });
      }
  return cells;
}

export const CELLS: readonly Cell[] = buildCells();

const INDEX = new Map(CELLS.map((c, i) => [`${c.q},${c.r}`, i]));

/** Feldnummer zu den Koordinaten oder -1 außerhalb des Bretts. */
export const cellAt = (q: number, r: number): number => INDEX.get(`${q},${r}`) ?? -1;

const step = (i: number, [dq, dr]: Dir, n = 1): number => cellAt(CELLS[i]!.q + dq * n, CELLS[i]!.r + dr * n);

/** Strahl ab einem Feld: alle Felder in Richtung `d` bis zum Brettrand oder zur ersten Lücke. */
function ray(i: number, d: Dir): number[] {
  const out: number[] = [];
  for (let n = 1; ; n++) {
    const j = step(i, d, n);
    if (j < 0) return out;
    out.push(j);
  }
}

/** Je Feld sechs gerade und sechs schräge Strahlen (Turm bzw. Läufer). */
export const ORTHO_RAYS: readonly number[][][] = CELLS.map((_, i) => ORTHO.map((d) => ray(i, d)));
export const DIAG_RAYS: readonly number[][][] = CELLS.map((_, i) => DIAG.map((d) => ray(i, d)));
export const KNIGHT_TARGETS: readonly number[][] = CELLS.map((_, i) => KNIGHT.map((d) => step(i, d)).filter((j) => j >= 0));
/** Die zwölf Nachbarfelder des Königs. */
export const KING_TARGETS: readonly number[][] = CELLS.map((_, i) => [...ORTHO, ...DIAG].map((d) => step(i, d)).filter((j) => j >= 0));

const turned = (seat: number, [q, r]: Dir): Dir => rot60(q, r, seat);
const FORWARD = Array.from({ length: SEATS }, (_, s) => turned(s, [0, -1]));
const CAPTURES = Array.from({ length: SEATS }, (_, s) => ([[-1, -1], [1, -2], [1, -1]] as const).map((d) => turned(s, d)));

/** [Platz][Feld]: Feld geradeaus (-1 außerhalb). */
export const PAWN_FORWARD: readonly number[][] = FORWARD.map((d) => CELLS.map((_, i) => step(i, d)));
/** [Platz][Feld]: Schlagfelder eines Bauern. */
export const PAWN_CAPTURES: readonly number[][][] = CAPTURES.map((ds) => CELLS.map((_, i) => ds.map((d) => step(i, d)).filter((j) => j >= 0)));
/** [Platz][Feld]: Felder, von denen ein Bauer dieses Platzes auf das Feld schlagen würde. */
export const PAWN_SOURCES: readonly number[][][] = CAPTURES.map((ds) =>
  CELLS.map((_, i) => ds.map(([q, r]) => step(i, [-q, -r])).filter((j) => j >= 0)),
);

/** Umwandlungsfeld: im gegenüberliegenden Arm oder am fernen Rand (aus Sicht des Platzes r ≤ -5). */
export function isPromotionCell(seat: number, i: number): boolean {
  const c = CELLS[i]!;
  if (c.arm === (seat + 3) % SEATS) return true;
  return rot60(c.q, c.r, -seat)[1] <= -5;
}

/** Index des Felds nach `steps` Drehungen um 60° – das Brett ist sechsfach drehsymmetrisch. */
export const ROTATED: readonly number[][] = Array.from({ length: SEATS }, (_, steps) =>
  CELLS.map((c) => cellAt(...rot60(c.q, c.r, steps))),
);

/** Abstand zur Brettmitte in Feldschritten. */
export const DISTANCE: readonly number[] = CELLS.map(({ q, r }) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)));

/** Feldname für Zugtexte: Buchstabe für die Spalte (q), Zahl für die Reihe (r, unten 1). */
export function cellName(i: number): string {
  const c = CELLS[i]!;
  return `${String.fromCharCode(97 + c.q + 11)}${11 - c.r}`;
}
