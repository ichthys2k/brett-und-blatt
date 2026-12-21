import { figureAlt, figureSvg, zoneAnchors, zoneAt, zoneBoard, zoneInDirection, zoneLeaders, zonePlace, zoneShapes, type OcclusionShape, type ZoneDirection } from '@brett-und-blatt/engine';

/*
 * Rechnung des Werkzeugs „Bildzonen antippen“ (#2012) ohne Oberfläche: Zonen und Anker der Tafel, Treffertest für einen Punkt im Bild, Lage in
 * Worten und die Meldung. Die Beschriftung einer Zone kommt hier nie vor (sie ist die Lösung).
 */

export interface ZoneLayout {
  board: string;
  /** Seitenverhältnis des Bildes (Breite : Höhe). */
  aspect: number;
  shapes: readonly OcclusionShape[];
  /** Ankerpunkt je Nummer (Anteile der Bildgröße): hier sitzt die Plakette. */
  anchors: Record<number, [number, number]>;
  /** Das Bild ohne Markierung, mit Führungslinien zu den Plaketten neben dem Bild, als fertiges SVG (nur aus Zahlen, ohne fremden Text). */
  svg: string;
  alt: string;
  /** Viele kleine Felder dicht an dicht (Periodensystem, #2006): kleinere Plaketten. */
  dense?: boolean;
}

/** Layout einer Tafel; null, wenn es sie nicht gibt. */
export function zoneLayout(board: string): ZoneLayout | null {
  const def = zoneBoard(board);
  if (!def) return null;
  const code = `figur:${board}()`;
  const svg = figureSvg(code);
  if (!svg) return null;
  return { board, aspect: def.w / def.h, shapes: zoneShapes(board), anchors: zoneAnchors(board), svg: svg.replace(/<\/svg>$/, `${zoneLeaders(board)}</svg>`), alt: figureAlt(code), ...(def.dense ? { dense: true } : {}) };
}

/** So weit (in Pixeln) darf ein Tippen neben eine Zone fallen und trifft trotzdem die nächste. */
export const ZONE_TAP_TOLERANCE_PX = 22;

/** Die Zone unter einem Punkt im Bild (`x`, `y` in Pixeln, `width`, `height` die Bildgröße in Pixeln); null, wenn weit und breit keine liegt. */
export function zoneAtPixel(layout: ZoneLayout, x: number, y: number, width: number, height: number): number | null {
  if (width <= 0 || height <= 0) return null;
  return zoneAt(layout.shapes, x / width, y / height, ZONE_TAP_TOLERANCE_PX / height, width / height);
}

/** Lage der Plakette in Worten („Teil 3, oben links“); verrät nie die Beschriftung. */
export function zoneLabel(layout: ZoneLayout, n: number): string {
  const at = layout.anchors[n];
  return at ? `Teil ${n}, ${zonePlace(at)}` : `Teil ${n}`;
}

/** Die nächste Zone in einer Richtung (Steuerkreuz, Pfeiltasten); null, wenn dort keine liegt. */
export const nextZone = (layout: ZoneLayout, from: number, dir: ZoneDirection): number | null => zoneInDirection(layout.anchors, from, dir);

/** Meldung unter dem Bild. */
export function zoneMessage(layout: ZoneLayout, selected: number | null): string {
  if (selected === null) return 'Tippe den gesuchten Teil im Bild an.';
  return `${zoneLabel(layout, selected)} ist gewählt. Tippe ihn noch einmal an oder wähle „Abgeben“.`;
}
