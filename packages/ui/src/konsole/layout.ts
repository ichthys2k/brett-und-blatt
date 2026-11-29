/*
 * Hoch- oder Querformat der Konsole (#637, U2). Rein, damit es ohne DOM getestet werden kann; den Zustand
 * im Browser setzt `useKnsLayout` (apps/web) als `data-kns-layout` an <html>.
 */

export type KnsLayout = 'portrait' | 'landscape';

/** Unter dieser Breite gilt immer das Hochformat (Handy quer bleibt bei 844 × 390 Querformat). */
export const KNS_PORTRAIT_MAX_WIDTH = 700;

/**
 * Hochformat, wenn das Fenster höher als breit oder schmaler als 700 px ist. `fontScale` ist die Grundschrift des
 * Browsers geteilt durch 16 px (#654): bei 200 % Schrift zählt ein 1280 px breites Fenster wie 640 px.
 */
export function knsLayout(width: number, height: number, fontScale = 1): KnsLayout {
  return height > width || width / Math.max(1, fontScale) < KNS_PORTRAIT_MAX_WIDTH ? 'portrait' : 'landscape';
}

/** Maßeinheit `--kns-u` im Querformat ohne Maus: clamp(6px, 0.625vw, 12px); mit Maus wächst sie ab 1280 px langsamer (konsole.css). */
export function knsUnit(width: number): number {
  return Math.min(12, Math.max(6, width * 0.00625));
}

/** Spalten des Kachelrasters: Hochformat 2 (ab 600 px Breite 3); Querformat so viele Kacheln von 28 u passen. */
export function knsColumns(width: number, height: number): number {
  if (knsLayout(width, height) === 'portrait') return width >= 600 ? 3 : 2;
  const u = knsUnit(width);
  const inner = width - 2 * 5 * u - 2 * 1.5 * u;
  return Math.max(1, Math.floor((inner + 2 * u) / (28 * u + 2 * u)));
}

/** Ab dieser Breite (bei 16 px Grundschrift) stehen die Filter der Bibliothek als Spalte rechts neben den Kacheln. */
export const KNS_LIBRARY_SIDE_MIN_WIDTH = 1000;
/** … und ab dieser Höhe, damit Suche, Rubriken und Spielerzahl in die Spalte passen. */
export const KNS_LIBRARY_SIDE_MIN_HEIGHT = 560;

/**
 * Bibliothek auf Breitbildschirmen: Filter rechts statt oben, damit die Kachelliste die volle Höhe bekommt.
 * Nur im Querformat und mit genug Platz in beide Richtungen; `fontScale` wie bei `knsLayout`.
 */
export function knsLibrarySide(width: number, height: number, fontScale = 1): boolean {
  const scale = Math.max(1, fontScale);
  return knsLayout(width, height, fontScale) === 'landscape' && width / scale >= KNS_LIBRARY_SIDE_MIN_WIDTH && height / scale >= KNS_LIBRARY_SIDE_MIN_HEIGHT;
}
