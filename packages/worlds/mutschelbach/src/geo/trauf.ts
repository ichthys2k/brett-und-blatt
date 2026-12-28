/*
 * Höhen der Schichtstufe „Albtrauf“: gebuchtete Kante, Profil (flacher Hangfuß, steiler Oberhang, ebene Hochfläche) und
 * die Steigen hinauf. Wald, Felsen und Schutt darauf stehen in `../trauf.ts`. Rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { albwegDistance } from './ferne';
import { BERGE, traufZ } from './heimat';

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
export const felsFrei = (x: number): boolean => valueNoise(72, x, 0, 75) > 0.5 && steigAnteil(x) < 0.3;

/** Gehört `(x, z)` zur Alb (Stufe oder Einzelberg davor)? Dort gelten ihre Farben. */
export function inDerAlb(x: number, z: number): boolean {
  if (Math.abs(x) > 1100 || z > 1420) return false;
  return z > traufKante(x) - 160 || BERGE.some((b) => Math.hypot(x - b.x, z - b.z) < b.r);
}
