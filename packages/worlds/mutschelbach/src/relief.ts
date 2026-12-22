import { ACHALM, ACHALM_TOP, echazDistance, traufZ } from './geografie';
import { seedNumber, valueNoise } from './rng';
import { STADT_R, WELT_R, WELT_SEED } from './spec';

/*
 * Relief von Mutschelland: eine einzige, reine Höhenfunktion `groundY(x, z)` (Meter, ohne three und DOM). Aus ihr kommen
 * das Gelände-Netz der Bühne, die Fußhöhe der Figuren, die Platzierung von Bäumen und Wahrzeichen und die Steigungsgrenze.
 * Sie hängt nur vom Seed ab und ist auf allen Geräten gleich; übertragen wird nichts.
 *
 * Aufbau: sanfte Hügel im Umland, Planierung unter der Stadt (Höhe 0), Achalm als Kegel mit ebener Kuppe für die Burg,
 * Albtrauf als Bergkette im Süden, die Echaz als Einschnitt mit einer Furt-Brücke bei x = 0, abfallender Rand der Welt.
 */

/** Höhe der ebenen Kuppe der Achalm (trägt die Burg, `wahrzeichen.ts`). */
export const ACHALM_KUPPE = ACHALM_TOP * 0.8;
/** Halbe Breite der Kuppe, Radius des ganzen Kegels. */
const KUPPE_R = 24;
const KEGEL_R = 170;
/** Größte begehbare Steigung (Höhe je Meter Weg, 1 = 45°). */
export const MAX_STEIGUNG = 1;
/** Wasserspiegel der Echaz. */
export const WASSER_Y = -0.45;
/** Tiefe des Echaz-Betts. */
const BETT_Y = -1.2;

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export interface Relief {
  /** Höhe des Bodens bei `(x, z)` in Metern. */
  y(x: number, z: number): number;
  /** Steigung (Höhe je Meter) bei `(x, z)`, größte Richtung. */
  steigung(x: number, z: number): number;
  /** Vom Welt-Editor überschriebene Bodenart bei `(x, z)` (Terraforming) oder `null`. */
  boden?(x: number, z: number): 'wiese' | 'acker' | 'sand' | 'fels' | 'weg' | null;
  /** Hat das Rechteck (Meter) bearbeitetes Gelände? Dort baut die Bühne ein feineres Netz. */
  bearbeitet?(x0: number, z0: number, x1: number, z1: number): boolean;
  /** Zählt Änderungen; ändert sie sich, baut die Bühne das Gelände neu. */
  version?: number;
  /** Stand der jüngsten Änderung im Rechteck; damit baut die Bühne nur betroffene Kacheln neu. */
  stand?(x0: number, z0: number, x1: number, z1: number): number;
}

/** Baut das Relief für einen Seed; Ergebnisse sind rein und ohne Zwischenspeicher. */
export function buildRelief(seedText: string = WELT_SEED): Relief {
  const seed = seedNumber(seedText);
  const y = (x: number, z: number): number => {
    // Sanfte Hügel; im Tal bleibt der Boden knapp über dem Wasserspiegel (keine Tümpel außerhalb der Echaz).
    let h = 18 * smooth(0.45, 0.85, valueNoise(seed + 21, x, z, 260)) + (valueNoise(seed + 22, x, z, 70) - 0.5) * 2 + 0.9;
    // Albtrauf: Anstieg nach Süden mit rauer Kante.
    const t = traufZ(x);
    const s = smooth(t - 120, t + 100, z);
    h += s * (90 + (valueNoise(seed + 23, x, z, 60) - 0.5) * 24);
    // Achalm: Kegel mit ebener Kuppe.
    const dA = Math.hypot(x - ACHALM.x, z - ACHALM.z);
    const aw = 1 - smooth(KUPPE_R, KEGEL_R, dA);
    h = h * (1 - aw) + ACHALM_KUPPE * aw;
    // Echaz: Einschnitt; bei x = 0 liegt die Brücke auf Höhe 0.
    const d = echazDistance(x, z);
    h = BETT_Y + (h - BETT_Y) * smooth(3, 15, d);
    const bruecke = (1 - smooth(14, 26, Math.abs(x))) * (1 - smooth(14, 24, d));
    h *= 1 - bruecke;
    // Stadt: Planierung auf Höhe 0 innerhalb der Mauer, weicher Rand.
    const rStadt = Math.max(Math.abs(x), Math.abs(z));
    h *= smooth(STADT_R + 8, STADT_R + 90, rStadt);
    // Rand der Welt fällt ins Wasser ab.
    h -= 7 * smooth(WELT_R - 150, WELT_R + 60, Math.hypot(x, z));
    return h;
  };
  const steigung = (x: number, z: number): number => {
    const e = 1;
    const gx = (y(x + e, z) - y(x - e, z)) / (2 * e);
    const gz = (y(x, z + e) - y(x, z - e)) / (2 * e);
    return Math.hypot(gx, gz);
  };
  return { y, steigung };
}
