/*
 * Süden der Alb in der neuen Landschaft (`landschaft.ts`), nach dem Vorbild der echten Schwäbischen Alb: Am höchsten ist sie
 * an der Traufkante im Norden. Von dort senkt sie sich als schiefe Platte sanft nach Süden bis zur Donau: erst die kuppige
 * Kuppenalb, dann über eine niedrige Stufe (Klifflinie, einst die Küste eines Meeres) die flachere Flächenalb mit
 * Trockentälern. Jenseits der Donau beginnt die Savanne. Rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { DONAU } from './heimat';

/** So weit nördlich der Flusslinie endet die Abdachung; davor liegt die ebene Talaue. */
const AUE = 45;
/** Ab hier senkt sich die Alb nach Süden. Nördlich davon liegt der Kalkhang der Fabrik (`HANG_SITE`, bis z 1088): Seine Höhen bleiben, wie sie in Spielständen festgeschrieben sind. */
const FIRST_Z = 1100;

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Lage der Donau (z) bei `x`. */
export function donauZ(x: number): number {
  // Die Punkte laufen von West nach Ost: halbieren statt durchzählen (läuft je Bodenpunkt).
  let i = 1;
  let bis = DONAU.length - 1;
  while (i < bis) {
    const mitte = (i + bis) >> 1;
    if (DONAU[mitte]![0] < x) i = mitte + 1;
    else bis = mitte;
  }
  const [[ax, az], [bx, bz]] = [DONAU[i - 1]!, DONAU[i]!];
  return az + (bz - az) * Math.min(1, Math.max(0, (x - ax) / (bx - ax)));
}

/** Rand der Talaue (z) bei `x`: Hier läuft die Alb aus. */
export const suedKante = (x: number): number => donauZ(x) - AUE;

/** Abstand zum Südfuß der Alb in Metern: positiv auf der Alb, negativ in der Talaue, an der Donau und in der Savanne. */
export const suedAbstand = (x: number, z: number): number => suedKante(x) - z;

/** Wie weit unten an der Abdachung: 1 am First im Norden, 0 an der Talaue. */
const lage = (x: number, z: number): number => Math.min(1, Math.max(0, suedAbstand(x, z) / (suedKante(x) - FIRST_Z)));

/** Mitte der Klifflinie auf der Abdachung, verrauscht. */
const kliff = (x: number, z: number): number => 0.52 + 0.12 * (valueNoise(8814, x, z, 210) - 0.5);

/** Anteil der vollen Höhe der Hochfläche, der an dieser Stelle der Abdachung übrig ist (1 im Norden, fast 0 an der Donau). */
export function abdachung(x: number, z: number): number {
  const t = lage(x, z);
  if (t >= 1) return 1;
  const k = kliff(x, z);
  // Am First beginnt das Gefälle weich, mal früher, mal später; dann fallen beide Flächen gleichmäßig, dazwischen liegt die Stufe.
  const rundung = smooth(0.66, 1, t) * (1 - t) * (0.56 + 0.4 * (valueNoise(8816, x, z, 160) - 0.5));
  return 0.02 + (0.86 * t + 0.12 * smooth(k - 0.06, k + 0.06, t)) * (1 + rundung);
}

/** Anteil der Kuppen: im Norden voll, auf der Flächenalb nur noch flache Wellen. */
export const kuppenAnteil = (x: number, z: number): number => 0.35 + 0.65 * smooth(0.45, 0.62, lage(x, z));

/** Trockentäler: So tief (Meter) ist die Fläche eingeschnitten; sie laufen nach Süden zur Donau und führen kein Wasser. */
export function trockental(x: number, z: number): number {
  const t = lage(x, z);
  if (t <= 0 || t >= 0.95) return 0;
  // Gewunden und ungleich lang: Die Linie, auf der das Rauschen die Mitte trifft, ist die Talsohle.
  const n = Math.abs(valueNoise(8815, x + 75 * valueNoise(8817, x, z, 190), z * 0.4, 190) - 0.5);
  return n >= 0.2 ? 0 : 6.5 * (1 - smooth(0.01, 0.2, n)) * smooth(0, 0.16, t) * (1 - smooth(0.7, 0.95, t));
}

/** Liegt `(x, z)` auf der Flächenalb, dem flachen Ackerland im Süden? Sonst Kuppenalb oder außerhalb. */
export const aufFlaechenalb = (x: number, z: number): boolean => {
  const t = lage(x, z);
  return t > 0 && t < kliff(x, z) - 0.06;
};
