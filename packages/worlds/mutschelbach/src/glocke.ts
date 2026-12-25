/*
 * „Wer hat die Glocke versteckt?“ (#2452, drittes Kapitel): Stellen im Süden des Kirchviertels, westlich und östlich des
 * Fachwerkhauses, und eine am Fuß des Kirchturms. Alle liegen außerhalb der Bahnen des Glockenlaufs. Wie beim Markttag wird
 * nichts Festes gebaut: Figuren und Werkschuppen stehen nicht in `Welt.teile` und werden nirgends gespeichert. Was Spielende
 * bauen, setzen oder formen, hat Vorrang: Berührt das eine Stelle, gilt die nächste freie, sonst fehlt die Geschichte in der
 * Welt (im Quest-Buch bleibt sie spielbar). Rein, ohne three und DOM.
 */
import { belegt } from './auen';
import { standHoehe } from './bruecke';
import { naechsteStelle, type Stelle } from './geschichtsort';
import type { Welt } from './welt';

export type GlockeStation = 'eule' | 'turm' | 'gans' | 'igel' | 'emmi' | 'biber';

export const GLOCKE_STATIONEN: readonly GlockeStation[] = ['eule', 'turm', 'gans', 'igel', 'emmi', 'biber'];

export const GLOCKE_NAMEN: Readonly<Record<GlockeStation, string>> = { eule: 'Küsterin Eule', turm: 'Turmtür', gans: 'Bäckerin Gans', igel: 'Herr Igel', emmi: 'Emmi Eichhorn', biber: 'Bibers Werkschuppen' };

export const GLOCKE_REICHWEITE = 1.6;

/** Ankunfts-Kennung der Bühne (`arrival`). */
export const GLOCKE_ANKUNFT = 'glocke';

/** Ankunft südlich von Frau Eule, mit Blick nach Norden. */
export const GLOCKE_START: readonly [number, number, number] = [13, -3, 0];

/** Wunschplätze je Stelle, danach die Ausweichplätze (x, z). */
export const GLOCKE_PLAETZE: Readonly<Record<GlockeStation, readonly (readonly [number, number])[]>> = {
  eule: [[13, -6.5], [11, -6], [13, -2.5]],
  turm: [[18.4, -36], [18.4, -39], [18.4, -42]],
  gans: [[16, -6.5], [16.5, -2.5], [11, -2.5]],
  igel: [[27.5, -10], [27, -12.5], [27.5, -2.5]],
  emmi: [[12.5, -10.5], [11, -12.5], [8.5, -13]],
  biber: [[15.5, -12.8], [15.5, -15], [12.5, -14.5]],
};

export interface GlockenOrt {
  stationen: Readonly<Record<GlockeStation, Stelle>>;
}

export function glockenOrt(welt: Welt): GlockenOrt | null {
  const { relief } = welt;
  // Nur, was Spielende gebaut oder gesetzt haben; dazu alle festen Körper.
  const gebaut = belegt({ ...welt, teile: welt.teile.filter((t) => t.from === 'bau' || t.from === 'streu'), blocker: [] }, { x0: 0, z0: -48, x1: 36, z1: 0 });
  const stationen: Partial<Record<GlockeStation, Stelle>> = {};
  for (const id of GLOCKE_STATIONEN) {
    const platz = GLOCKE_PLAETZE[id].find(([x, z]) => {
      const y = standHoehe(relief, x, z);
      return (
        !welt.kollision.blockedAt(x, z, 0.45, y) &&
        !gebaut.blocked(x, z, 0.6) &&
        !relief.boden?.(x, z) &&
        !relief.bearbeitet?.(x - 0.6, z - 0.6, x + 0.6, z + 0.6) &&
        Object.values(stationen).every((s) => Math.hypot(s.x - x, s.z - z) > GLOCKE_REICHWEITE)
      );
    });
    if (!platz) return null;
    const [x, z] = platz;
    stationen[id] = { x, y: standHoehe(relief, x, z), z };
  }
  return { stationen: stationen as Record<GlockeStation, Stelle> };
}

/** Die Stelle in Reichweite von `(x, z)`; den Werkschuppen gibt es erst, wenn die Geschichte dorthin führt (`schuppen`). */
export const glockeStationAn = (g: GlockenOrt | null, x: number, z: number, schuppen: boolean): GlockeStation | null =>
  g ? naechsteStelle(schuppen ? GLOCKE_STATIONEN : GLOCKE_STATIONEN.filter((id) => id !== 'biber'), g.stationen, x, z, GLOCKE_REICHWEITE) : null;
