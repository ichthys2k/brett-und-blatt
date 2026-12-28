/*
 * Höhen der Schichtstufe „Albtrauf“: gebuchtete Kante, Profil (flacher Hangfuß, steiler Oberhang, ebene Hochfläche) und
 * die Steigen hinauf. Wald, Felsen und Schutt darauf stehen in `../trauf.ts`. Rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { albwegDistance } from './ferne';
import { BERGE, traufZ } from './heimat';
import { albAbstandAusKarte } from './hochflaeche';
import { NEUE_LANDSCHAFT } from './landschaft';
import { suedAbstand, suedKante } from './suedkante';

/** Höhe der Hochfläche. */
export const TRAUF_H = 90;

/** Lage der Traufkante: Sporne und Buchten statt einer glatten Linie. */
export function traufKante(x: number): number {
  return traufZ(x) + (valueNoise(8801, x, 0, 130) - 0.5) * 90 + (valueNoise(8802, x, 0, 41) - 0.5) * 26;
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Wie weit bei `(x, z)` die neue Stufe gilt (0 = bisherige Form). Unberührt bleiben der Umkreis der Stadt,
 * das Schlösschen Lichtenstein samt Aufstieg und Bahn, der Albweg über den Pass und das Land hinter der Kante.
 */
export function traufAnteil(x: number, z: number): number {
  if (z < 780 || Math.abs(x) >= 1100) return 0;
  const d = z - traufKante(x);
  if (d >= 150) return 0;
  const stadt = smooth(951, 985, Math.hypot(x, z));
  const schloss = 1 - smooth(100, 140, x) * (1 - smooth(385, 435, x));
  const a = stadt * schloss * (1 - smooth(950, 1100, Math.abs(x))) * (1 - smooth(60, 150, d));
  return a > 0 ? a * smooth(20, 60, albwegDistance(x, z)) : 0;
}

/** Steigen: Hier führt eine Rinne ohne Fels hinauf, damit man zu Fuß auf die Alb kommt. */
const STEIGEN = [-720, -430, -40, 620, 880] as const;
export const steigAnteil = (x: number): number => Math.max(...STEIGEN.map((s) => 1 - smooth(12, 40, Math.abs(x - s))));

/** Höhe der Stufe im Abstand `d` hinter der Kante (negativ: davor, im Vorland). */
export function traufProfil(x: number, d: number): number {
  const w = steigAnteil(x);
  const rampe = TRAUF_H * Math.min(1, Math.max(0, (d + 150) / 190));
  return wand(d) * (1 - w) + rampe * w;
}

function wand(d: number): number {
  if (d <= -150) return 0;
  if (d < -16) return TRAUF_H * 0.74 * ((d + 150) / 134) ** 1.8;
  if (d < -6) return TRAUF_H * (0.74 + 0.21 * ((d + 16) / 10));
  return TRAUF_H * (0.95 + 0.05 * Math.min(1, (d + 6) / 16));
}

/** Zeigt die Wand hier nackten Fels? Sonst reicht der Wald bis zur Kante. */
export const felsFrei = (x: number, z: number): boolean =>
  NEUE_LANDSCHAFT && x > -745 ? valueNoise(72, x, z, 75) > 0.42 && albSteige(x, z) < 0.3 : valueNoise(72, x, 0, 75) > 0.5 && steigAnteil(x) < 0.3;

/*
 * Neue Landschaft (`landschaft.ts`): Die Kante folgt der echten Alb (`hochflaeche.ts`) mit Buchten und Tälern, dahinter
 * liegt eine Hochfläche statt der schmalen Kette. Nach Westen geht sie in die Hochalb über, im Osten fällt sie zur Wüste ab.
 */

/** Höhe der Hochfläche an der Kante im Norden und Osten; nach Süden steigt sie sanft bis `TRAUF_H`. */
export const ALB_H = 70;
/** So weit vor der Kante beginnt der Hang. */
export const ALB_FUSS = 90;
/** Ende der Hochfläche im Osten (Abstand von der Stadt). */
const ALB_OSTRAND = 1240;

/** Steigen der neuen Alb: Mitte auf der Kante; hier führt eine Rampe ohne Wand hinauf. */
export const ALB_STEIGEN: readonly (readonly [x: number, z: number])[] = [
  // Von Glems, von Eningen und vom Echaztal hinauf; dazu steigt der Albweg in seinem Tal.
  [775, -37],
  [610, 363],
  [455, 709],
  // Von der Savanne hinauf, westlich und östlich vom Albweg.
  [-560, Math.round(suedKante(-560))],
  [420, Math.round(suedKante(420))],
];

/** Lage der Kante (z) bei `x`: von `vonZ` nach Süden die erste Stelle, an der die Hochfläche beginnt. */
export function kanteAb(x: number, vonZ: number): number {
  let z = vonZ;
  while (z < 1200 && kantenAbstand(x, z) < 0) z += 1;
  return z;
}

/** Abstand hinter der Traufkante (negativ: davor, im Vorland), in beiden Landschaften. */
export function kantenAbstand(x: number, z: number): number {
  if (!NEUE_LANDSCHAFT) return z - traufKante(x);
  // Im Südwesten reicht die Hochfläche weiter nach Westen als die Karte, bis an die Hochalb.
  // Und hinter dem Schlösschen Lichtenstein bleibt keine Mulde zurück.
  const karte = albAbstandAusKarte(x, z) + (x < -600 ? 127 * smooth(1180, 1300, z) : 0) + 70 * smooth(1075, 1125, z) * smooth(20, 80, x) * (1 - smooth(480, 560, x));
  return Math.min(karte, ALB_OSTRAND - Math.hypot(x, z) + 560 * smooth(200, 1200, z), suedAbstand(x, z));
}

/** So viel weiter westlich endet die neue Alb im Süden. */
const westlicher = (z: number): number => 130 * smooth(1180, 1300, z);

/** Wie weit bei `(x, z)` die neue Alb gilt; im Westen und am Schlösschen Lichtenstein bleibt das Gelände, wie es ist. */
export function albGilt(x: number, z: number): number {
  const schloss = Math.hypot(Math.max(150 - x, 0, x - 375), Math.max(930 - z, 0, z - 1090));
  return smooth(-800, -690, x + westlicher(z)) * smooth(0, 70, schloss);
}

/** Wie sehr hier eine Steige statt der Wand hinaufführt. */
export function albSteige(x: number, z: number): number {
  let w = 1 - smooth(14, 44, albwegDistance(x, z));
  for (const [sx, sz] of ALB_STEIGEN) w = Math.max(w, 1 - smooth(34, 90, Math.hypot(x - sx, z - sz)));
  return w;
}

/** Höhe der neuen Alb über dem Vorland im Abstand `d` hinter der Kante. */
export function albProfil(x: number, z: number, d: number): number {
  if (d <= -ALB_FUSS) return 0;
  const hoch = ALB_H + (TRAUF_H - ALB_H) * smooth(860, 1120, z);
  const w = d < 72 ? albSteige(x, z) : 0;
  const rampe = hoch * Math.min(1, (d + ALB_FUSS) / (ALB_FUSS + 72));
  // Nach Osten läuft die Hochfläche ohne Wand aus.
  const ost = smooth(1060, 1120, Math.hypot(x, z)) * (1 - smooth(1300, 1420, z));
  const weich = Math.max(w, ost);
  return hoch * albWand(d) * (1 - weich) + rampe * weich;
}

function albWand(d: number): number {
  if (d < -14) return 0.7 * ((d + ALB_FUSS) / (ALB_FUSS - 14)) ** 1.6;
  if (d < -5) return 0.7 + 0.25 * ((d + 14) / 9);
  return 0.95 + 0.05 * Math.min(1, (d + 5) / 16);
}

/** Gehört `(x, z)` zur Alb (Stufe oder Einzelberg davor)? Dort gelten ihre Farben. */
export function inDerAlb(x: number, z: number): boolean {
  if (NEUE_LANDSCHAFT && x > -745 - westlicher(z)) return kantenAbstand(x, z) > -ALB_FUSS || Math.hypot(x - BERGE[0].x, z - BERGE[0].z) < BERGE[0].r;
  if (Math.abs(x) > 1100 || z > 1420) return false;
  return z > traufKante(x) - 160 || BERGE.some((b) => Math.hypot(x - b.x, z - b.z) < b.r);
}
