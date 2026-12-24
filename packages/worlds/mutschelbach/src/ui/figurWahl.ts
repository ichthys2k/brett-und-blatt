/*
 * Fremde Figur antippen: Aus den Bildschirmpunkten von Kopf und Füßen wird die Figur unter dem Finger bzw. Zeiger
 * gewählt. Reine Rechnung; die Projektion liefert die Bühne.
 */

export interface FigurAufSchirm {
  id: string;
  kopf: readonly [number, number];
  fuss: readonly [number, number];
  /** Abstand zur Kamera; bei Überdeckung gewinnt die nähere Figur. */
  tiefe: number;
}

/** Mindestens so weit um die Figur herum zählt ein Tipp (Pixel, halbe Zielgröße). */
export const FIGUR_TOLERANZ = 24;
/** Weiter entfernte Figuren lassen sich nicht antippen (Blöcke). */
export const FIGUR_REICHWEITE = 25;

function abstandZurStrecke(x: number, y: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

export function figurUnter(x: number, y: number, figuren: readonly FigurAufSchirm[]): string | null {
  let beste: FigurAufSchirm | null = null;
  for (const f of figuren) {
    const breite = Math.max(FIGUR_TOLERANZ, Math.hypot(f.kopf[0] - f.fuss[0], f.kopf[1] - f.fuss[1]) * 0.35);
    if (abstandZurStrecke(x, y, f.kopf, f.fuss) <= breite && (!beste || f.tiefe < beste.tiefe)) beste = f;
  }
  return beste?.id ?? null;
}
