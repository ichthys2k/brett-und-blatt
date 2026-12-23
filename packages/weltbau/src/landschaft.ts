/*
 * Landschaften als Daten (#2252, Etappe 4 der Tier-Biome, #2248): Jede Landschaft beschreibt ihr Gebiet, wie breit ihr
 * Rand sich mischt, und wie sie Himmel, Licht und Sicht färbt. Gezeichnet wird mit der Atmosphäre des Welt-Editors
 * (`atmosphaere.ts`, `welt3d/atmosphaere`); hier entsteht kein zweites Licht. Pflanzen, Gelände, Klang und Tiere kommen
 * mit den ersten echten Landschaften dazu. Rein, ohne three und DOM; nichts davon wird gespeichert.
 *
 * Vorrang hat, was Spielende im Welt-Editor setzen: Licht und Himmelsfarbe gelten nur am „Tag“ der Stimmung, und jedes
 * Wetter (der Stadt oder einer Wirkung) drängt die Landschaft in dem Maß zurück, in dem es wirkt. Ein ausdrücklich
 * gewähltes „Tag, klar“ wird nicht gespeichert und gilt deshalb wie „nichts gesetzt“.
 */
import { STIMMUNG_STANDARD, type Himmel, type Stimmung, type WetterStaerke } from './atmosphaere';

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
export function mitLandschaften(h: Himmel, landschaften: readonly Landschaft[], x: number, z: number, stimmung: Stimmung | undefined, wetter: WetterStaerke): Himmel {
  const frei = 1 - Math.max(wetter.wolken, wetter.regen, wetter.schnee, wetter.nebel);
  if (frei <= 0) return h;
  const teile = landschaften.map((l) => [l, landschaftsAnteil(l, x, z)] as const).filter(([, a]) => a > 0);
  if (teile.length === 0) return h;
  // Überlappen sich Landschaften, teilen sie sich den Platz.
  const teiler = Math.max(1, teile.reduce((s, [, a]) => s + a, 0));
  const licht = (stimmung ?? STIMMUNG_STANDARD).zeit === 'tag';
  const farbe: Himmel['farbe'] = [...h.farbe];
  let { hemi, sonne, sicht } = h;
  for (const [l, a] of teile) {
    const w = (a / teiler) * frei;
    const faktor = (v: number | undefined) => ((v ?? 1) - 1) * w;
    sicht += h.sicht * faktor(l.sicht);
    if (!licht) continue;
    hemi += h.hemi * faktor(l.hemi);
    sonne += h.sonne * faktor(l.sonne);
    if (l.farbe) for (const i of [0, 1, 2] as const) farbe[i] += (l.farbe[i] - h.farbe[i]) * w;
  }
  return { farbe: farbe.map(Math.round) as Himmel['farbe'], hemi, sonne, sicht };
}
