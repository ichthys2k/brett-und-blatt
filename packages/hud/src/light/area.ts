/*
 * Flächen (Strategie-UI S3 #2129): Rechteck aus zwei Ziehpunkten auf Rasterzellen, Zonen mit Art, Treffer und Zellenliste.
 * Zonen sind Daten der Welt; das Werkzeug liefert nur das Rechteck. Rein.
 */
export interface Cell {
  x: number;
  y: number;
}
export interface AreaRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Zone extends AreaRect {
  kind: string;
}

/** Kleinste Fläche in Zellen (ein Antippen ohne Ziehen malt nichts). */
export const AREA_MIN_DRAG = 0.4;
export const AREA_MAX_CELLS = 4096;

/** Rechteck, das beide Ziehpunkte (Weltkoordinaten in Zellen) einschließt; auf ganze Zellen erweitert, in der Welt begrenzt. */
export function areaFromDrag(a: Cell, b: Cell, world: { w: number; h: number }): AreaRect | null {
  if (Math.abs(a.x - b.x) < AREA_MIN_DRAG && Math.abs(a.y - b.y) < AREA_MIN_DRAG) return null;
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x)));
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y)));
  const x1 = Math.min(world.w, Math.ceil(Math.max(a.x, b.x)));
  const y1 = Math.min(world.h, Math.ceil(Math.max(a.y, b.y)));
  if (x1 <= x0 || y1 <= y0) return null;
  const r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  return r.w * r.h > AREA_MAX_CELLS ? null : r;
}

export const inArea = (r: AreaRect, p: Cell): boolean => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

/** Zelle für einen Punkt (rundet nach unten). */
export const cellOf = (p: { x: number; y: number }): Cell => ({ x: Math.floor(p.x), y: Math.floor(p.y) });

/** Erste Zone der Art, die den Punkt enthält. */
export function zoneAt(zones: readonly Zone[], p: { x: number; y: number }, kind?: string): Zone | undefined {
  const c = cellOf(p);
  return zones.find((z) => (!kind || z.kind === kind) && inArea(z, c));
}

export function areaCells(r: AreaRect): Cell[] {
  const out: Cell[] = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push({ x, y });
  return out;
}

export const areaSpeech = (kind: string, r: AreaRect): string => `${kind}: ${r.w} mal ${r.h} Felder`;
