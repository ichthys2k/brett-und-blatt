/*
 * „Die Echaz-Auen“ (#2452, viertes Kapitel): Stellen auf der Wiese nördlich der Echaz, östlich des Entenstegs und westlich
 * der Mühle, neben den Orten der Aue (`auenOrte.ts`). Wie beim Markttag wird nichts Festes gebaut: Figuren, Tümpel und Gras
 * stehen nicht in `Welt.teile` und werden nirgends gespeichert; Gelände und Wasser bleiben. Was Spielende bauen, setzen oder
 * formen, hat Vorrang: Berührt das eine Stelle, gilt die nächste freie, sonst fehlt die Geschichte in der Welt (im Quest-Buch
 * bleibt sie spielbar). Rein, ohne three und DOM.
 */
import { belegt } from './auen';
import { naechsteStelle, type Stelle } from './geschichtsort';
import type { Welt } from './welt';

export type FroschStation = 'igel' | 'tuempel' | 'wiese' | 'biber';

export const FROSCH_STATIONEN: readonly FroschStation[] = ['igel', 'tuempel', 'wiese', 'biber'];

export const FROSCH_NAMEN: Readonly<Record<FroschStation, string>> = { igel: 'Herr Igel', tuempel: 'Wiesentümpel', wiese: 'Wiese am Tümpel', biber: 'Baumeister Biber' };

export const FROSCH_REICHWEITE = 1.6;

/** Ankunfts-Kennung der Bühne (`arrival`). */
export const FROSCH_ANKUNFT = 'auen';

/** Ankunft nördlich von Herrn Igel, mit Blick nach Süden zum Fluss. */
export const FROSCH_START: readonly [number, number, number] = [68, 238, Math.PI];

/** Wunschplätze je Stelle, danach die Ausweichplätze (x, z). */
export const FROSCH_PLAETZE: Readonly<Record<FroschStation, readonly (readonly [number, number])[]>> = {
  igel: [[68, 243], [72, 240], [64, 240]],
  tuempel: [[62, 250], [58, 249], [86, 250]],
  wiese: [[75, 250], [78, 247], [90, 247]],
  biber: [[56, 244], [52, 246], [82, 242]],
};

/** Der Tümpel liegt so weit südlich seiner Stelle (man steht am Ufer), mit diesem Halbmesser. */
export const TUEMPEL_ABSTAND = 2.8;
export const TUEMPEL_R = 2;

export interface FroschOrt {
  stationen: Readonly<Record<FroschStation, Stelle>>;
}

export function froschOrt(welt: Welt): FroschOrt | null {
  const { relief } = welt;
  // Nur, was Spielende gebaut oder gesetzt haben; dazu alle festen Körper.
  const gebaut = belegt({ ...welt, teile: welt.teile.filter((t) => t.from === 'bau' || t.from === 'streu'), blocker: [] }, { x0: 48, z0: 232, x1: 96, z1: 262 });
  /** Frei bis `r` Meter um den Punkt: nichts Gebautes, Gesetztes, Geformtes oder Bemaltes. */
  const frei = (x: number, z: number, r: number) =>
    !gebaut.blocked(x, z, r) && !relief.bearbeitet?.(x - r, z - r, x + r, z + r) && ![-r, 0, r].some((dx) => [-r, 0, r].some((dz) => relief.boden?.(x + dx, z + dz)));
  const stationen: Partial<Record<FroschStation, Stelle>> = {};
  for (const id of FROSCH_STATIONEN) {
    const platz = FROSCH_PLAETZE[id].find(
      ([x, z]) =>
        !welt.kollision.blockedAt(x, z, 0.45, relief.y(x, z)) &&
        frei(x, z, 0.6) &&
        (id !== 'tuempel' || frei(x, z + TUEMPEL_ABSTAND, TUEMPEL_R)) &&
        Object.values(stationen).every((s) => Math.hypot(s.x - x, s.z - z) > 2 * FROSCH_REICHWEITE),
    );
    if (!platz) return null;
    const [x, z] = platz;
    stationen[id] = { x, y: relief.y(x, z), z };
  }
  return { stationen: stationen as Record<FroschStation, Stelle> };
}

/** Die Stelle in Reichweite von `(x, z)`. */
export const froschStationAn = (o: FroschOrt | null, x: number, z: number): FroschStation | null => (o ? naechsteStelle(FROSCH_STATIONEN, o.stationen, x, z, FROSCH_REICHWEITE) : null);
