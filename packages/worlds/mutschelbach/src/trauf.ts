/*
 * Probe „Albtrauf“: das Profil der Schichtstufe (flacher Hangfuß, steiler Oberhang, Felskranz aus Weißem Jura,
 * ebene Hochfläche) mit gebuchteter Kante. Rein, ohne three und DOM.
 */
import { albwegDistance } from './geo/ferne';
import { BERGE } from './geo/heimat';
import { felsFrei, steigAnteil, traufAnteil, traufKante } from './geo/trauf';
import { valueNoise } from './rng';

/* Die Höhen der Stufe stehen in `geo/trauf.ts`. */
export { TRAUF_H, felsFrei, inDerAlb, steigAnteil, traufAnteil, traufKante, traufProfil } from './geo/trauf';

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
/** Lichtungen um Spaltfels, Steinbruch, Mauern und Obstwiese (`felsen/landmarken.ts`): x, z, Halbmesser. */
const LICHTUNGEN = [[-360, 812, 34], [-460, 880, 46], [-615, 748, 30], [-510, 979, 24], [-510, 940, 20], [540, 1107, 24], [540, 1068, 20]] as const;
const lichtungAbstand = (x: number, z: number): number => Math.min(...LICHTUNGEN.map(([cx, cz, r]) => Math.hypot(x - cx, z - cz) - r));
const belegt = (x: number, z: number): boolean => (x > 140 && x < 385 && z > 900 && z < 1130) || lichtungAbstand(x, z) < 0;

/** Der Buchenwald an den Hängen: eine Krone je Rasterfeld, verwürfelt. */
export function traufWald(raster = 6.2): Krone[] {
  const groesse = raster / 6.2;
  const out: Krone[] = [];
  const setze = (i: number, j: number, x: number, z: number) => {
    const w = (k: number) => valueNoise(k, i * 7.31, j * 5.17, 1);
    const [px, pz] = [x + (w(91) - 0.5) * raster, z + (w(92) - 0.5) * raster];
    if (belegt(px, pz) || albwegDistance(px, pz) < 9) return;
    // Der Steig selbst bleibt frei.
    if (steigAnteil(px) > 0.85) return;
    // Waldwiesen und Schneisen.
    const wiese = valueNoise(93, px, pz, 55);
    if (wiese > 0.78) return;
    // Waldrand: Zu Wiesen, Lichtungen und zum Hangfuß hin werden die Bäume kleiner, außen stehen nur Büsche.
    const rand = Math.max(0.35, Math.min(1, (0.75 - wiese) / 0.15, lichtungAbstand(px, pz) / 16, (pz - traufKante(px) + 128) / 34));
    if (wiese > 0.73 && w(99) > 0.5) return;
    out.push({ x: px, z: pz, r: (3.1 + w(94) * 1.9) * groesse * rand, farbe: valueNoise(95, px, pz, 34) * 0.6 + w(96) * 0.4, nadel: valueNoise(97, px, pz, 80) > 0.64 && w(98) > 0.35 });
  };
  for (let i = 0; i * raster < 1800; i += 1) {
    const x = -900 + i * raster;
    const kante = traufKante(x);
    for (let j = 0; j * raster < 240; j += 1) {
      const d = -120 + j * raster;
      // Hang unter dem Fels und ein Waldsaum auf der Hochfläche; die Felswand bleibt frei.
      if ((d < -19 && valueNoise(99, x, d, 24) < 0.35 + (d + 120) / 80) || (d >= -19 && d <= 1 && !felsFrei(x)) || (d > 1 && d < 90)) setze(i, j, x, kante + d);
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
    if (belegt(x, z) || traufAnteil(x, z) < 0.6) continue;
    out.push({ x, z, breite: 9 + w(74) * 8, hoehe: 11 + w(75) * 15, dreh: (w(76) - 0.5) * 0.7, variante: i % 4 });
  }
  return out;
}

/** Buchenlaub nach Monat (0 = Januar): Winter graubraun, Frühling hell, Sommer satt, Herbst bunt; `dicht` schrumpft die Kronen. */
export function laubNachMonat(monat: number): { farben: readonly string[]; dicht: number } {
  if (monat <= 1 || monat === 11) return { farben: ['#93826f', '#a2907a', '#b09c83', '#887d70', '#bd9566'], dicht: 0.84 };
  if (monat === 2) return { farben: ['#8f8062', '#9b906c', '#8c9658', '#a89878', '#9dac60'], dicht: 0.88 };
  if (monat <= 4) return { farben: ['#4f8a35', '#66a03d', '#7cb247', '#8fbe52', '#a3c65e'], dicht: 1 };
  if (monat <= 7) return { farben: ['#2f5426', '#3b6a2c', '#4a7c31', '#5b8a37', '#6d8f34'], dicht: 1 };
  if (monat === 8) return { farben: ['#3f6229', '#557730', '#718532', '#8f8c34', '#a58a32'], dicht: 1 };
  return { farben: ['#8a3f1f', '#b0601f', '#c98a26', '#9a7a2a', '#556b2c'], dicht: 0.96 };
}

export interface Schutt {
  x: number;
  z: number;
  r: number;
  dreh: number;
}

/** Schutthalde: helle Brocken am Fuß der Felswände, oben dichter und größer. */
export function traufSchutt(): Schutt[] {
  const out: Schutt[] = [];
  let i = 0;
  for (const f of traufFelsen()) {
    for (let k = 0; k < 7; k += 1) {
      i += 1;
      const w = (s: number) => Math.abs(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1;
      const ab = 3 + w(1) * w(1) * 22;
      out.push({ x: f.x + (w(2) - 0.5) * f.breite * 1.4, z: f.z - ab, r: (0.5 + w(3) * 1.3) * (1 - ab / 45), dreh: w(4) * Math.PI * 2 });
    }
  }
  return out;
}

/** Schotter: feines Geröll unter manchen Wänden, auf der Sohle des Steinbruchs und beiderseits der Steintreppe. */
export function traufSchotter(): Schutt[] {
  const out: Schutt[] = [];
  let i = 0;
  const w = (s: number) => Math.abs(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1;
  const streue = (n: number, ort: () => readonly [number, number]) => {
    for (let k = 0; k < n; k += 1) {
      i += 1;
      const [x, z] = ort();
      out.push({ x, z, r: 0.12 + w(3) * w(3) * 0.3, dreh: w(4) * Math.PI * 2 });
    }
  };
  // Schuttfächer: nach unten breiter.
  traufFelsen().forEach((f, n) => {
    if (n % 3 === 0) streue(36, () => { const t = w(1); return [f.x + (w(2) - 0.5) * (3 + t * 14), f.z - 8 - t * 30]; });
  });
  streue(260, () => { const [a, t] = [w(1) * Math.PI * 2, Math.sqrt(w(2))]; return [-460 + Math.cos(a) * t * 14, 889 + Math.sin(a) * t * 9]; });
  const kante = traufKante(-430);
  streue(160, () => [-430 + (w(1) < 0.5 ? -1 : 1) * (1.6 + w(2) * 2.6), kante - 112 + w(5) * 108]);
  return out;
}
