/*
 * Wohin es zu Fuß geht: durch die Stadttore und auf den Landwegen. Wegweiser, Fahne und Begleiter rechnen damit gleich.
 * Rein, ohne three, React und DOM.
 */
import { ALBWEG } from './ferne';
import { STADT_R } from './spec';

export type Punkt = readonly [number, number];

/** Die drei Stadttore: Von drinnen nach draußen zeigt ein Brett zum passenden Tor, nicht durch die Mauer. */
const TORE: readonly (readonly [number, number])[] = [[0, -STADT_R], [0, STADT_R], [STADT_R, 0]];
const drinnen = (x: number, z: number) => Math.abs(x) < STADT_R && Math.abs(z) < STADT_R;

/** Punkt, auf den ein Brett an `(x, z)` zeigt. */
export function zeigtAuf(x: number, z: number, ziel: { x: number; z: number }): readonly [number, number] {
  if (!drinnen(x, z) || drinnen(ziel.x, ziel.z)) return [ziel.x, ziel.z];
  return TORE.reduce((a, b) => (Math.hypot(a[0] - x, a[1] - z) + Math.hypot(a[0] - ziel.x, a[1] - ziel.z) <= Math.hypot(b[0] - x, b[1] - z) + Math.hypot(b[0] - ziel.x, b[1] - ziel.z) ? a : b));
}

/** Lange Wege zu Ländern hinter den Bergen; jeder beginnt in Stadtnähe. */
export const LANDWEGE: readonly (readonly Punkt[])[] = [ALBWEG];

const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Nächstes Zwischenziel auf dem Weg von `von` nach `ziel`: Stadttor, Punkt eines Landwegs oder das Ziel selbst. */
export function zwischenziel(von: Punkt, ziel: Punkt, wege: readonly (readonly Punkt[])[] = LANDWEGE): Punkt {
  if (drinnen(von[0], von[1]) && !drinnen(ziel[0], ziel[1])) {
    const tor = zeigtAuf(von[0], von[1], { x: ziel[0], z: ziel[1] });
    // Ein Stück vor dem Tor hinaus, damit er nicht in der Mauer stehen bleibt.
    const l = Math.hypot(tor[0], tor[1]) || 1;
    return [tor[0] + (tor[0] / l) * 6, tor[1] + (tor[1] / l) * 6];
  }
  for (const weg of wege) {
    const ende = weg[weg.length - 1]!;
    if (abstand(von, ziel) < 250 || abstand(ende, ziel) > abstand(von, ziel) * 0.6) continue;
    let naechster = 0;
    for (let i = 1; i < weg.length; i += 1) if (abstand(von, weg[i]!) < abstand(von, weg[naechster]!)) naechster = i;
    if (abstand(von, weg[naechster]!) > 250) return weg[0]!;
    const i = abstand(von, weg[naechster]!) < 14 ? naechster + 1 : naechster;
    if (i < weg.length) return weg[i]!;
  }
  return ziel;
}

/** Länge des Fußwegs über alle Zwischenziele in Metern (Umwege um einzelne Häuser nicht mitgerechnet). */
export function weglaenge(von: Punkt, ziel: Punkt): number {
  let hier = von;
  let summe = 0;
  for (let i = 0; i < 60; i += 1) {
    const naechstes = zwischenziel(hier, ziel);
    summe += abstand(hier, naechstes);
    if (naechstes[0] === ziel[0] && naechstes[1] === ziel[1]) return summe;
    hier = naechstes;
  }
  return summe + abstand(hier, ziel);
}
