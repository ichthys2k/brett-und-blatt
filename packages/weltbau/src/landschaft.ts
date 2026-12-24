/*
 * Landschaften als Daten (#2252, Etappe 4 der Tier-Biome, #2248): Jede Landschaft beschreibt ihr Gebiet, wie breit ihr
 * Rand sich mischt, und wie sie Himmel, Licht und Sicht färbt. Gezeichnet wird mit der Atmosphäre des Welt-Editors
 * (`atmosphaere.ts`, `welt3d/atmosphaere`); hier entsteht kein zweites Licht. Pflanzen, Gelände, Klang und Tiere kommen
 * mit den ersten echten Landschaften dazu. Rein, ohne three und DOM; nichts davon wird gespeichert.
 *
 * Licht und Himmelsfarbe gelten nur bei Tag (`Himmel.tag`), und jedes Wetter (der Stadt oder einer Wirkung) drängt die
 * Landschaft in dem Maß zurück, in dem es wirkt.
 */
import { type Himmel, type WetterStaerke } from './atmosphaere';

export interface Landschaft {
  id: string;
  name: string;
  /** Gebiet als Rechteck in Metern (x nach Osten, z nach Süden). */
  gebiet: { x0: number; z0: number; x1: number; z1: number };
  /** Breite der Mischzone in Metern, je zur Hälfte innerhalb und außerhalb der Kante. */
  rand: number;
  /** Himmels- und Nebelfarbe als RGB 0..255. */
  farbe?: readonly [number, number, number];
  /** Faktoren auf Himmelslicht, Sonne und Nebelweite (fehlt = 1). */
  hemi?: number;
  sonne?: number;
  sicht?: number;
}

/** Wie stark die Landschaft am Ort wirkt (0 bis 1), an der Kante weich überblendet. */
export function landschaftsAnteil(l: Landschaft, x: number, z: number): number {
  const { x0, z0, x1, z1 } = l.gebiet;
  const dx = Math.max(x0 - x, x - x1);
  const dz = Math.max(z0 - z, z - z1);
  // Abstand zur Kante, innen negativ.
  const d = dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
  const k = Math.min(1, Math.max(0, 0.5 - d / Math.max(l.rand, 1e-6)));
  return k * k * (3 - 2 * k);
}

/** Himmel und Licht am Ort mit den Landschaften; ohne Landschaft in der Nähe bleibt `h`, wie es ist. */
export function mitLandschaften(h: Himmel, landschaften: readonly Landschaft[], x: number, z: number, wetter: WetterStaerke): Himmel {
  const frei = 1 - Math.max(wetter.wolken, wetter.regen, wetter.schnee, wetter.nebel);
  if (frei <= 0) return h;
  const teile = landschaften.map((l) => [l, landschaftsAnteil(l, x, z)] as const).filter(([, a]) => a > 0);
  if (teile.length === 0) return h;
  // Überlappen sich Landschaften, teilen sie sich den Platz.
  const teiler = Math.max(1, teile.reduce((s, [, a]) => s + a, 0));
  const farbe: Himmel['farbe'] = [...h.farbe];
  let { hemi, sonne, sicht } = h;
  for (const [l, a] of teile) {
    const w = (a / teiler) * frei;
    const faktor = (v: number | undefined) => ((v ?? 1) - 1) * w;
    sicht += h.sicht * faktor(l.sicht);
    // Licht und Farbe nur bei Tag, in der Dämmerung auslaufend.
    hemi += h.hemi * faktor(l.hemi) * h.tag;
    sonne += h.sonne * faktor(l.sonne) * h.tag;
    if (l.farbe) for (const i of [0, 1, 2] as const) farbe[i] += (l.farbe[i] - h.farbe[i]) * w * h.tag;
  }
  return { ...h, farbe: farbe.map(Math.round) as Himmel['farbe'], hemi, sonne, sicht };
}
