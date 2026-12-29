/*
 * Wohin es zu Fuß geht: durch die Stadttore und auf den Landwegen. Wegweiser, Fahne und Begleiter rechnen damit gleich.
 * Rein, ohne three, React und DOM.
 */
import { BAMBUSWEGE } from './bambus';
import { ALBWEG } from './ferne';
import { LAND_WEGE } from './kranz';
import { LAGEN, toWelt, type LandId } from './lage';
import { URWALDWEGE } from './regenwald';
import { STADT_R } from './spec';
import { WUESTENWEGE } from './wueste';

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
export const LANDWEGE: readonly (readonly Punkt[])[] = [
  ALBWEG,
  weiter(LAND_WEGE.west, 'bambus', BAMBUSWEGE[0]!),
  ...(LAND_WEGE.tuebingen.length ? [[...LAND_WEGE.west.filter(([x]) => x > -1060), ...LAND_WEGE.tuebingen]] : []),
  ...(LAND_WEGE.ammer.length ? [[...LAND_WEGE.west.filter(([x]) => x > -1060), ...LAND_WEGE.tuebingen.filter(([, z]) => z > -925), ...LAND_WEGE.ammer]] : []),
  weiter(LAND_WEGE.nord, 'regen', URWALDWEGE[0]!),
  weiter(LAND_WEGE.ost, 'wueste', WUESTENWEGE[0]!),
];

/** Der Weg durch den Pass, verlängert um den ersten Weg des Landes dahinter. */
function weiter(zugang: readonly Punkt[], land: LandId, landweg: readonly Punkt[]): Punkt[] {
  const bis = Math.hypot(...zugang[zugang.length - 1]!) + 5;
  return [...zugang, ...landweg.map(([x, z]) => toWelt(LAGEN[land], x, z)).filter((p) => Math.hypot(...p) > bis)];
}

/** So nah gilt ein Wegpunkt als erreicht. */
const AM_PUNKT = 14;

const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Nächstes Zwischenziel auf dem Weg von `von` nach `ziel`: Stadttor, Punkt eines Landwegs oder das Ziel selbst. */
export function zwischenziel(von: Punkt, ziel: Punkt, wege: readonly (readonly Punkt[])[] = LANDWEGE): Punkt {
  if (drinnen(von[0], von[1]) && !drinnen(ziel[0], ziel[1])) {
    const tor = zeigtAuf(von[0], von[1], { x: ziel[0], z: ziel[1] });
    // Ein Stück vor dem Tor hinaus, damit er nicht in der Mauer stehen bleibt.
    const l = Math.hypot(tor[0], tor[1]) || 1;
    return [tor[0] + (tor[0] / l) * 6, tor[1] + (tor[1] / l) * 6];
  }
  // Lohnt sich ein Landweg, dann der, dessen Ende dem Ziel am nächsten liegt.
  let weg: readonly Punkt[] | null = null;
  let rest = abstand(von, ziel) * 0.6;
  for (const w of wege) {
    const d = abstand(w[w.length - 1]!, ziel);
    if (abstand(von, ziel) >= 250 && d <= rest) [weg, rest] = [w, d];
  }
  if (weg) {
    // Der nächste Abschnitt des Wegs; von dort geht es zu seinem Ende, nie zurück.
    let abschnitt = 0;
    let naehe = Infinity;
    let anteil = 0;
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [a, b] = [weg[i]!, weg[i + 1]!];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = ((von[0] - a[0]) * dx + (von[1] - a[1]) * dz) / (dx * dx + dz * dz || 1);
      const k = Math.max(0, Math.min(1, t));
      const d = abstand(von, [a[0] + k * dx, a[1] + k * dz]);
      if (d < naehe) [abschnitt, naehe, anteil] = [i, d, t];
    }
    if (naehe > 250 || (abschnitt === 0 && anteil <= 0 && abstand(von, weg[0]!) >= AM_PUNKT)) return weg[0]!;
    const i = abstand(von, weg[abschnitt + 1]!) < AM_PUNKT ? abschnitt + 2 : abschnitt + 1;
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
