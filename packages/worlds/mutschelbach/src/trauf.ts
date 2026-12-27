/*
 * Probe „Albtrauf“: das Profil der Schichtstufe (flacher Hangfuß, steiler Oberhang, Felskranz aus Weißem Jura,
 * ebene Hochfläche) mit gebuchteter Kante. Rein, ohne three und DOM.
 */
import { BERGE, traufZ } from './geografie';
import { valueNoise } from './rng';

/** Höhe der Hochfläche. */
export const TRAUF_H = 90;

/** Lage der Traufkante: Sporne und Buchten statt einer glatten Linie. */
export function traufKante(x: number): number {
  return traufZ(x) + (valueNoise(8801, x, 0, 130) - 0.5) * 90 + (valueNoise(8802, x, 0, 41) - 0.5) * 26;
}

/** Höhe der Stufe im Abstand `d` hinter der Kante (negativ: davor, im Vorland). */
export function traufProfil(d: number): number {
  if (d <= -150) return 0;
  if (d < -16) return TRAUF_H * 0.74 * ((d + 150) / 134) ** 1.8;
  if (d < -6) return TRAUF_H * (0.74 + 0.21 * ((d + 16) / 10));
  return TRAUF_H * (0.95 + 0.05 * Math.min(1, (d + 6) / 16));
}

/** Zeigt die Wand hier nackten Fels? Sonst reicht der Wald bis zur Kante. */
export const felsFrei = (x: number): boolean => valueNoise(72, x, 0, 75) > 0.5;

/** Gehört `(x, z)` zur Alb (Stufe oder Einzelberg davor)? Dort gelten ihre Farben. */
export function inDerAlb(x: number, z: number): boolean {
  if (Math.abs(x) > 1100 || z > 1420) return false;
  return z > traufKante(x) - 160 || BERGE.some((b) => Math.hypot(x - b.x, z - b.z) < b.r);
}

export interface Krone {
  x: number;
  z: number;
  /** Halbmesser und Farbe (0..1) der Baumkrone. */
  r: number;
  farbe: number;
  /** Nadelbaum (spitz) statt Buche. */
  nadel: boolean;
}

export interface Fels {
  x: number;
  z: number;
  breite: number;
  hoehe: number;
  dreh: number;
  variante: number;
}

/** Hier stehen Gebäude, Bahn und Aufstieg unter dem Schlösschen: nichts hinstellen. */
const belegt = (x: number, z: number): boolean => x > 140 && x < 385 && z > 900 && z < 1130;

/** Der Buchenwald an den Hängen: eine Krone je Rasterfeld, verwürfelt. */
export function traufWald(raster = 6.2): Krone[] {
  const out: Krone[] = [];
  const setze = (i: number, j: number, x: number, z: number) => {
    const w = (k: number) => valueNoise(k, i * 7.31, j * 5.17, 1);
    const [px, pz] = [x + (w(91) - 0.5) * raster, z + (w(92) - 0.5) * raster];
    if (belegt(px, pz)) return;
    // Waldwiesen und Schneisen.
    if (valueNoise(93, px, pz, 55) > 0.73) return;
    out.push({ x: px, z: pz, r: 3.1 + w(94) * 1.9, farbe: valueNoise(95, px, pz, 34) * 0.6 + w(96) * 0.4, nadel: valueNoise(97, px, pz, 80) > 0.64 && w(98) > 0.35 });
  };
  for (let i = 0; i * raster < 1800; i += 1) {
    const x = -900 + i * raster;
    const kante = traufKante(x);
    for (let j = 0; j * raster < 210; j += 1) {
      const d = -120 + j * raster;
      // Hang unter dem Fels und ein Waldsaum auf der Hochfläche; die Felswand bleibt frei.
      if ((d < -19 && valueNoise(99, x, d, 24) < 0.35 + (d + 120) / 80) || (d >= -19 && d <= 1 && !felsFrei(x)) || (d > 1 && d < 55)) setze(i, j, x, kante + d);
    }
  }
  for (const [n, b] of BERGE.entries()) {
    for (let i = 0; i * raster < 2 * b.r; i += 1) {
      for (let j = 0; j * raster < 2 * b.r; j += 1) {
        const [x, z] = [b.x - b.r + i * raster, b.z - b.r + j * raster];
        const d = Math.hypot(x - b.x, z - b.z);
        if (d > b.kuppe + 8 && d < b.r * 0.82) setze(i + 1000 * (n + 1), j, x, z);
      }
    }
  }
  return out;
}

/** Felsnadeln und Bänke entlang der Kante, mit Lücken: der Kranz aus Weißem Jura. */
export function traufFelsen(): Fels[] {
  const out: Fels[] = [];
  for (let i = 0; i < 200; i += 1) {
    const w = (k: number) => valueNoise(k, i * 3.77, 11, 1);
    const x = -900 + i * 9 + (w(71) - 0.5) * 5;
    // Felsen stehen in Gruppen, vor allem an den Spornen.
    if (!felsFrei(x)) continue;
    const z = traufKante(x) - 12 + (w(73) - 0.5) * 6;
    if (belegt(x, z)) continue;
    out.push({ x, z, breite: 9 + w(74) * 8, hoehe: 11 + w(75) * 15, dreh: (w(76) - 0.5) * 0.7, variante: i % 4 });
  }
  return out;
}
