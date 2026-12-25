/*
 * Der Markttag (#2452, zweites Kapitel): vier Stellen vor den Ständen im Süden des Marktplatzes. Gebaut wird nichts Festes,
 * die Figuren und die Preistafel stehen nicht in `Welt.teile` und werden nirgends gespeichert. Was Spielende bauen, setzen
 * oder formen, hat Vorrang: Berührt das eine Stelle, gilt die nächste freie, sonst fehlt der Markttag in der Welt (die
 * Geschichte bleibt im Quest-Buch spielbar). Rein, ohne three und DOM.
 */
import { belegt } from './auen';
import { naechsteStelle, type Stelle } from './geschichtsort';
import { standHoehe } from './bruecke';
import type { Welt } from './welt';

export type MarktStation = 'gans' | 'tafel' | 'emmi' | 'igel';

export const MARKT_STATIONEN: readonly MarktStation[] = ['gans', 'tafel', 'emmi', 'igel'];

export const MARKT_NAMEN: Readonly<Record<MarktStation, string>> = { gans: 'Bäckerin Gans', tafel: 'Preistafel', emmi: 'Emmi Eichhorn', igel: 'Herr Igel' };

export const MARKT_REICHWEITE = 1.6;

/** Ankunfts-Kennung der Bühne (`arrival`). */
export const MARKT_ANKUNFT = 'markt';

/** Ankunft nördlich der Stände, mit Blick nach Süden. */
export const MARKT_START: readonly [number, number, number] = [-2.4, 4.8, Math.PI];

/** Wunschplätze je Stelle, danach die Ausweichplätze (x, z). */
export const MARKT_PLAETZE: Readonly<Record<MarktStation, readonly (readonly [number, number])[]>> = {
  gans: [[-5.2, 7], [-5.2, 4.4], [-4.4, 6.6]],
  tafel: [[-2.8, 6.6], [-2.8, 4.4], [-4, 2.9]],
  emmi: [[4.2, 6.6], [4.2, 4.4], [3, 6.8]],
  igel: [[6.8, 3.8], [6.8, -3.8], [4.6, 3.4]],
};

export interface Markt {
  stationen: Readonly<Record<MarktStation, Stelle>>;
}

export function markt(welt: Welt): Markt | null {
  const { relief } = welt;
  // Nur, was Spielende gebaut oder gesetzt haben; dazu alle festen Körper.
  const gebaut = belegt({ ...welt, teile: welt.teile.filter((t) => t.from === 'bau' || t.from === 'streu'), blocker: [] }, { x0: -12, z0: -12, x1: 12, z1: 12 });
  const stationen: Partial<Record<MarktStation, Stelle>> = {};
  for (const id of MARKT_STATIONEN) {
    const platz = MARKT_PLAETZE[id].find(([x, z]) => {
      const y = standHoehe(relief, x, z);
      return (
        !welt.kollision.blockedAt(x, z, 0.45, y) &&
        !gebaut.blocked(x, z, 0.6) &&
        !relief.boden?.(x, z) &&
        !relief.bearbeitet?.(x - 0.6, z - 0.6, x + 0.6, z + 0.6) &&
        Object.values(stationen).every((s) => Math.hypot(s.x - x, s.z - z) > MARKT_REICHWEITE)
      );
    });
    if (!platz) return null;
    const [x, z] = platz;
    stationen[id] = { x, y: standHoehe(relief, x, z), z };
  }
  return { stationen: stationen as Record<MarktStation, Stelle> };
}

/** Die Stelle in Reichweite von `(x, z)`. */
export const marktStationAn = (m: Markt | null, x: number, z: number): MarktStation | null => (m ? naechsteStelle(MARKT_STATIONEN, m.stationen, x, z, MARKT_REICHWEITE) : null);
