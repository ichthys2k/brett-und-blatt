/** Stufen der Kartenvergrößerung (#2381); 1 zeigt die ganze Karte. */
export const ZOOM_LEVELS = [1, 1.5, 2, 2.5, 3];

export function stepZoom(zoom: number, direction: 1 | -1): number {
  const index = ZOOM_LEVELS.indexOf(zoom) + direction;
  return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, index))]!;
}
