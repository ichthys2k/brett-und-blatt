/*
 * Geometrie der Güterbahn (Stufe 7): eine Lokalbahn um 1900 mit Tenderlok und offenen Güterwagen, Gleise mit Schotter und
 * Schwellen, an beiden Orten ein Bahnhof mit Güterschuppen und Verladerampe und um Eningen die eigene Landschaft mit Dorf,
 * Kirche, Streuobst, Schafen, Achalm und Albtrauf. Alles aus eigenen Körpern mit Eckenfarben, je Gruppe ein Netz.
 * Maße in Metern vom Nordwesteck der Baufläche.
 */
import { WARE } from '@brett-und-blatt/fabrik';
import type { BufferGeometry } from 'three';
import { Koerper, WARENFARBE } from './haeuser';
import { GLEIS_Z_AB } from './flaeche';

/** Geländehöhe am Punkt (Meter ab Feldecke). */
export type Hoehe = (x: number, z: number) => number;

type P = readonly [number, number, number];

/** Gleis des eigenen Zugs und Gleis für den vom anderen Ort (Meter ab Nordrand). */
export const GLEIS = [GLEIS_Z_AB, GLEIS_Z_AB - 3.6] as const;
export const BAHNHOF_X = 64;
/** So hoch liegt die Schienenoberkante über dem Gelände. */
const SCHIENE = 0.55;
export const RAD = 0.5;
export const KAMIN: P = [6.55, 3.5, 0];

const HOLZ = '#8a5a32';
const DUNKEL = '#4a3222';
const EISEN = '#33363b';
const ROT = '#b4322a';
const MESSING = '#d8a93a';
const SANDSTEIN = '#d9b98a';
const ZIEGEL = '#a9432e';
const PUTZ = '#f1e6cc';
const GLAS = '#3c4f66';
const WEISS = '#f6f2e4';

/** Zylinder entlang x mit beiden Stirnflächen. */
function walze(k: Koerper, x0: number, x1: number, y: number, z: number, r: number, ecken: number, farbe: string, stirn = farbe): void {
  const p = (x: number, i: number): number[] => {
    const w = (i / ecken) * Math.PI * 2;
    return [x, y + Math.cos(w) * r, z + Math.sin(w) * r];
  };
  for (let i = 0; i < ecken; i++) {
    k.viereck(p(x0, i), p(x0, i + 1), p(x1, i + 1), p(x1, i), farbe);
    k.dreieck([x1, y, z], p(x1, i), p(x1, i + 1), stirn);
    k.dreieck([x0, y, z], p(x0, i + 1), p(x0, i), stirn);
  }
}

// ------------------------------------------------------------------ Fahrzeuge

/** Tenderlok, fährt mit dem Kamin nach +x. Ohne Räder. */
export function lokForm(kessel: string): BufferGeometry {
  const k = new Koerper();
  // Rahmen und Pufferbohlen.
  k.quader(5.35, 0.75, 0, 4.5, 0.3, 1.5, EISEN);
  for (const x of [3.05, 7.65]) {
    k.quader(x, 0.7, 0, 0.18, 0.42, 1.75, ROT);
    for (const z of [-0.6, 0.6]) walze(k, x - 0.22, x + 0.22, 0.91, z, 0.12, 6, EISEN);
  }
  // Kessel mit Messingreifen, Rauchkammer, Dome.
  walze(k, 4.55, 6.3, 1.78, 0, 0.72, 12, kessel);
  walze(k, 6.3, 7.1, 1.78, 0, 0.76, 12, EISEN, '#55595f');
  walze(k, 7.1, 7.17, 1.78, 0, 0.28, 8, MESSING);
  for (const x of [4.85, 5.6, 6.27]) walze(k, x, x + 0.09, 1.78, 0, 0.75, 12, MESSING);
  k.dreh(5.15, 2.3, 0, [[0.34, 0], [0.34, 0.42], [0.22, 0.62], [0, 0.68]], 8, MESSING);
  k.dreh(5.9, 2.4, 0, [[0.2, 0], [0.2, 0.28], [0, 0.4]], 8, kessel);
  // Kamin, oben weiter.
  k.dreh(KAMIN[0], 2.4, 0, [[0.24, 0], [0.19, 0.55], [0.36, 0.95], [0.36, 1.05]], 8, EISEN, '#151515');
  // Wasserkästen und Führerhaus mit rundem Dach.
  for (const z of [-0.68, 0.68]) k.quader(5.05, 1.05, z, 1.5, 0.7, 0.34, kessel, MESSING);
  k.quader(3.8, 1.05, 0, 1.4, 1.05, 1.66, kessel);
  for (const x of [3.14, 4.46]) for (const z of [-0.77, 0.77]) k.quader(x, 2.1, z, 0.12, 0.85, 0.12, kessel);
  for (const z of [-0.84, 0.84]) k.quader(3.8, 1.55, z, 0.7, 0.34, 0.02, GLAS);
  k.quader(3.8, 2.95, 0, 1.75, 0.14, 1.92, ROT);
  k.quader(3.8, 3.09, 0, 1.65, 0.16, 1.3, ROT);
  // Kohlen hinten im Führerstand.
  k.quader(3.35, 2.1, 0, 0.45, 0.22, 1.3, '#1c1c1f');
  // Laterne.
  k.quader(7.55, 1.15, 0, 0.26, 0.34, 0.34, MESSING, WEISS);
  // Zylinder und Triebstange.
  for (const z of [-0.93, 0.93]) {
    walze(k, 6.45, 7.2, 0.72, z, 0.24, 8, kessel, MESSING);
    k.quader(5.35, 0.52, z, 2.3, 0.1, 0.06, '#c6ccd4');
  }
  return k.fertig();
}

/** Wo die Wagen stehen (Mitte, x). */
export const WAGEN = [1.3, -1.9, -5.1] as const;

/** Drei offene Güterwagen mit Bordwänden, ohne Räder und Ladung. */
export function wagenForm(): BufferGeometry {
  const k = new Koerper();
  for (const x of WAGEN) {
    k.quader(x, 0.78, 0, 2.8, 0.22, 1.6, DUNKEL, HOLZ);
    for (const z of [-0.78, 0.78]) {
      k.quader(x, 1, z, 2.8, 0.26, 0.1, HOLZ);
      k.quader(x, 1.3, z, 2.8, 0.14, 0.08, HOLZ);
    }
    for (const dx of [-1.36, 1.36]) {
      k.quader(x + dx, 1, 0, 0.1, 0.45, 1.6, HOLZ);
      for (const z of [-0.8, 0.8]) k.quader(x + dx, 0.95, z, 0.14, 0.62, 0.14, EISEN);
      for (const z of [-0.55, 0.55]) walze(k, x + dx * 1.04 - 0.09, x + dx * 1.04 + 0.09, 0.88, z, 0.1, 6, EISEN);
    }
  }
  // Kupplungen.
  for (const x of [-3.5, -0.3, 2.9]) k.quader(x, 0.84, 0, 0.5, 0.08, 0.1, EISEN);
  return k.fertig();
}

/** Radpaare: Stelle und Halbmesser, alle in einem Schwung gezeichnet. */
export const RAEDER: readonly P[] = [
  ...[3.75, 4.95, 6.05].flatMap((x): P[] => [[x, RAD + SCHIENE - 0.08, -0.74], [x, RAD + SCHIENE - 0.08, 0.74]]),
  ...WAGEN.flatMap((x) => [-0.85, 0.85].flatMap((dx): P[] => [[x + dx, RAD + SCHIENE - 0.08, -0.74], [x + dx, RAD + SCHIENE - 0.08, 0.74]])),
];

/** Ein Speichenrad mit Reifen, dreht um z. */
export function radForm(): BufferGeometry {
  const k = new Koerper();
  k.rad(0, 0, 0, RAD * 0.86, 0.08, 6, ROT);
  const n = 10;
  const p = (i: number, r: number, z: number): number[] => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, z];
  for (let i = 0; i < n; i++) {
    for (const z of [-0.07, 0.07]) {
      const [a, b, c, d] = [p(i, RAD * 0.76, z), p(i, RAD, z), p(i + 1, RAD, z), p(i + 1, RAD * 0.76, z)];
      if (z > 0) k.viereck(a, b, c, d, EISEN);
      else k.viereck(d, c, b, a, EISEN);
    }
    k.viereck(p(i, RAD, 0.07), p(i, RAD, -0.07), p(i + 1, RAD, -0.07), p(i + 1, RAD, 0.07), '#8d9096');
  }
  k.quader(0, -0.1, 0, 0.2, 0.2, 0.18, MESSING);
  return k.fertig();
}

/** Ladung auf den ersten `wagen` Wagen; die Form sagt, was es ist. */
export function ladungForm(ware: number, wagen: number): BufferGeometry {
  const k = new Koerper();
  const farbe = WARENFARBE[ware]!;
  for (const x of WAGEN.slice(0, wagen)) {
    if (ware === WARE.wool) {
      // Pralle, verschnürte Wollballen.
      const ballen = (bx: number, y: number, z: number): void => {
        k.dreh(bx, y, z, [[0.3, 0], [0.46, 0.2], [0.46, 0.5], [0.26, 0.72], [0, 0.76]], 7, WEISS);
        k.dreh(bx, y + 0.3, z, [[0.475, 0], [0.475, 0.07]], 7, DUNKEL, DUNKEL);
      };
      for (const dx of [-0.82, 0.05, 0.9]) for (const z of [-0.34, 0.34]) ballen(x + dx, 1, z);
      for (const dx of [-0.4, 0.48]) ballen(x + dx, 1.55, 0);
    } else if (ware === WARE.yarn) {
      // Stehende Garnspulen mit Holzscheiben.
      for (const dx of [-0.88, -0.3, 0.3, 0.88]) {
        for (const z of [-0.35, 0.35]) {
          k.dreh(x + dx, 1, z, [[0.27, 0], [0.27, 0.1]], 8, HOLZ);
          k.dreh(x + dx, 1.1, z, [[0.18, 0], [0.25, 0.3], [0.18, 0.6]], 8, '#a98fe0');
          k.dreh(x + dx, 1.7, z, [[0.27, 0], [0.27, 0.1]], 8, HOLZ);
        }
      }
    } else if (ware === WARE.cloth) {
      // Liegende Tuchballen in zwei Lagen.
      const rolle = (y: number, z: number, f: string): void => walze(k, x - 1.2, x + 1.2, y, z, 0.3, 8, f, WEISS);
      rolle(1.32, -0.42, '#3f6fb5');
      rolle(1.32, 0.42, '#c2374b');
      rolle(1.82, 0, '#3f6fb5');
      for (const dx of [-0.6, 0.6]) k.quader(x + dx, 1.02, 0, 0.1, 1.12, 0.3, DUNKEL);
    } else {
      for (const dx of [-0.85, 0, 0.85]) k.quader(x + dx, 1, 0, 0.74, 0.75, 1.3, farbe, HOLZ);
    }
  }
  return k.fertig();
}

// ------------------------------------------------------------------ Gleis und Bahnhof

/** Höhe des Gleises: folgt dem Gelände, über Wasser bleibt es als Brücke eben. */
export function gleisHoehe(h: Hoehe, x: number): number {
  return Math.max(0, h(x - 3, GLEIS[0]), h(x, GLEIS[0]), h(x + 3, GLEIS[0]));
}

/**
 * Beide Gleise und der Bahnhof. `richtung`: +1 führt das Gleis nach Osten aus dem Bild (Pfullingen), -1 nach Westen
 * (Eningen); am anderen Ende steht ein Prellbock.
 */
export function bahnhofForm(h: Hoehe, richtung: 1 | -1): BufferGeometry {
  const k = new Koerper();
  const stumpf = BAHNHOF_X - richtung * 20;
  const fern = BAHNHOF_X + richtung * 300;
  const [von, bis] = [Math.min(stumpf, fern), Math.max(stumpf, fern)];
  const SCHRITT = 4;
  for (const z of GLEIS) {
    for (let x = von; x < bis; x += SCHRITT) {
      const [a, b] = [gleisHoehe(h, x), gleisHoehe(h, x + SCHRITT)];
      // Schotterbett mit Böschung.
      const seite = (q: number): void => {
        const ecken = [[x, a + 0.3, z + q * 1.15], [x + SCHRITT, b + 0.3, z + q * 1.15], [x + SCHRITT, b - 0.05, z + q * 1.65], [x, a - 0.05, z + q * 1.65]] as const;
        if (q > 0) k.viereck(ecken[3], ecken[2], ecken[1], ecken[0], '#8d8477');
        else k.viereck(ecken[0], ecken[1], ecken[2], ecken[3], '#8d8477');
      };
      seite(1);
      seite(-1);
      k.viereck([x, a + 0.3, z + 1.15], [x + SCHRITT, b + 0.3, z + 1.15], [x + SCHRITT, b + 0.3, z - 1.15], [x, a + 0.3, z - 1.15], '#a49a8a');
      for (const q of [-0.72, 0.72]) k.latte([x, a + SCHIENE - 0.05, z + q], [x + SCHRITT, b + SCHIENE - 0.05, z + q], 0.14, '#5d6068');
      // Brückenpfeiler über der Echaz.
      if (h(x + 2, z) < -1) k.quader(x + 2, h(x + 2, z) - 0.5, z, 0.9, a - h(x + 2, z) + 0.7, 3, SANDSTEIN);
    }
    for (let x = von + 0.4; x < bis; x += Math.abs(x - BAHNHOF_X) < 60 ? 1.1 : 2.4) k.quader(x, gleisHoehe(h, x) + 0.28, z, 0.42, 0.16, 2.1, DUNKEL, HOLZ);
    // Prellbock.
    const y = gleisHoehe(h, stumpf);
    for (const q of [-0.72, 0.72]) k.latte([stumpf + richtung * 1.2, y + 0.5, z + q], [stumpf, y + 1.3, z + q], 0.22, EISEN);
    k.quader(stumpf, y + 1.05, z, 0.35, 0.4, 2.2, ROT, WEISS);
  }
  const g = gleisHoehe(h, BAHNHOF_X);
  // Verladerampe zwischen Feld und Gleis, mit Auffahrten.
  const rz = GLEIS[0] + 2.7;
  k.quader(BAHNHOF_X, g - 0.1, rz, 18, 0.95, 2.6, SANDSTEIN, '#cbb89a');
  for (const s of [-1, 1]) {
    const x0 = BAHNHOF_X + s * 9;
    const flaeche = [[x0, g + 0.85, rz + 1.3], [x0 + s * 3, g, rz + 1.3], [x0 + s * 3, g, rz - 1.3], [x0, g + 0.85, rz - 1.3]] as const;
    k.platte(flaeche[0], flaeche[1], flaeche[2], flaeche[3], '#b9a68a');
  }
  // Fässer, Ballen und Kisten auf der Rampe, dazu ein Drehkran.
  for (const [dx, farbe] of [[-7.6, HOLZ], [-6.7, HOLZ], [-7.15, '#a0703f']] as const) k.dreh(BAHNHOF_X + dx, g + 0.85, rz + (dx === -7.15 ? 0.7 : 0), [[0.34, 0], [0.42, 0.4], [0.34, 0.8]], 7, farbe, DUNKEL);
  for (const [dx, dz] of [[4.6, 0.2], [5.6, 0.4], [5.1, -0.6]] as const) k.quader(BAHNHOF_X + dx, g + 0.85, rz + dz, 0.85, 0.7, 0.7, '#c99a5b', HOLZ);
  const kx = BAHNHOF_X + 8.3;
  k.quader(kx, g + 0.85, rz + 0.5, 0.35, 2.6, 0.35, DUNKEL);
  k.latte([kx, g + 3.3, rz + 0.5], [kx, g + 3.5, rz - 2.2], 0.22, HOLZ);
  k.latte([kx, g + 2, rz + 0.5], [kx, g + 3.35, rz - 1.2], 0.14, HOLZ);
  k.latte([kx, g + 3.4, rz - 2.2], [kx, g + 2.5, rz - 2.2], 0.05, EISEN);
  k.quader(kx, g + 2.1, rz - 2.2, 0.55, 0.45, 0.55, '#c9bfa8');
  // Bahnhofsgebäude: Sandsteinsockel, Fachwerk darüber, steiles Dach und Uhr.
  const bz = GLEIS[1] - 4.6;
  const bx = BAHNHOF_X - 3;
  k.quader(bx, g, bz, 8.4, 2.6, 4.2, SANDSTEIN);
  k.quader(bx, g + 2.6, bz, 8.4, 1.9, 4.2, PUTZ);
  const vz = bz + 2.12;
  for (let i = 0; i <= 6; i++) k.quader(bx - 4.1 + i * 1.367, g + 2.6, vz, 0.18, 1.9, 0.04, DUNKEL);
  for (const y of [2.6, 4.35]) k.quader(bx, g + y, vz, 8.4, 0.18, 0.06, DUNKEL);
  for (const dx of [-2.75, 0, 2.75]) k.quader(bx + dx, g + 3, vz + 0.01, 0.75, 1, 0.05, GLAS, WEISS);
  for (const dx of [-2.7, 2.7]) k.quader(bx + dx, g + 0.9, vz, 1, 1.2, 0.06, GLAS, WEISS);
  k.quader(bx, g, vz, 1.2, 2, 0.08, DUNKEL);
  k.dach(bx, g + 4.5, bz, 9, 2.4, 4.9, ZIEGEL, PUTZ);
  k.quader(bx - 2.6, g + 5.4, bz, 0.6, 1.9, 0.6, '#8a4a38');
  // Uhrentürmchen.
  k.quader(bx, g + 6.1, bz + 0.4, 1.5, 1.6, 1.5, PUTZ);
  k.zacken(bx, g + 7, bz + 1.18, 0.56, 0.54, 8, 0.04, EISEN, false);
  k.zacken(bx, g + 7, bz + 1.21, 0.46, 0.45, 8, 0.04, WEISS, false);
  k.quader(bx, g + 7, bz + 1.25, 0.07, 0.36, 0.02, EISEN);
  k.quader(bx + 0.13, g + 6.98, bz + 1.25, 0.28, 0.06, 0.02, EISEN);
  k.dreh(bx, g + 7.7, bz + 0.4, [[1.2, 0], [0, 1.5]], 4, '#3f6a5a');
  // Güterschuppen mit Bretterwänden und Schiebetor.
  const sx = BAHNHOF_X + 6;
  k.quader(sx, g, bz, 6.2, 2.8, 3.8, '#7a4f2e');
  for (let i = 0; i <= 8; i++) k.quader(sx - 3 + i * 0.75, g, bz + 1.92, 0.08, 2.8, 0.03, DUNKEL);
  k.quader(sx, g, bz + 1.95, 1.9, 2.3, 0.06, '#4f6b3c');
  k.dach(sx, g + 2.8, bz, 6.8, 1.6, 4.6, '#5b5f66', '#7a4f2e');
  // Laternen und ein Signalmast am Gleisende.
  for (const dx of [-9.5, 9.5]) {
    k.quader(BAHNHOF_X + dx, g, rz + 1.6, 0.16, 3.1, 0.16, EISEN);
    k.quader(BAHNHOF_X + dx, g + 3.1, rz + 1.6, 0.45, 0.5, 0.45, '#ffd978', EISEN);
  }
  const mx = BAHNHOF_X + richtung * 14;
  k.quader(mx, gleisHoehe(h, mx), GLEIS[0] + 2, 0.22, 5.2, 0.22, WEISS);
  k.quader(mx + richtung * 0.7, gleisHoehe(h, mx) + 4.7, GLEIS[0] + 2, 1.5, 0.35, 0.08, ROT);
  return k.fertig();
}

// ------------------------------------------------------------------ Eningen

/** Feste Streuung ohne Zufallszahl: für dieselbe Nummer immer derselbe Wert in [0, 1). */
const streu = (n: number): number => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

function fachwerkhaus(k: Koerper, x: number, y: number, z: number, b: number, t: number, nr: number): void {
  const wand = [PUTZ, '#e9d3a7', '#e4e2d4'][nr % 3]!;
  k.quader(x, y - 0.3, z, b, 1.5, t, SANDSTEIN);
  k.quader(x, y + 1.2, z, b, 2.2, t, wand);
  const v = z + t / 2 + 0.02;
  for (let i = 0; i <= 3; i++) k.quader(x - b / 2 + 0.1 + (i * (b - 0.2)) / 3, y + 1.2, v, 0.16, 2.2, 0.03, DUNKEL);
  for (const hoch of [1.2, 3.25]) k.quader(x, y + hoch, v, b, 0.15, 0.05, DUNKEL);
  k.latte([x - b / 2 + 0.1, y + 1.3, v + 0.03], [x - b / 6, y + 3.3, v + 0.03], 0.13, DUNKEL);
  k.latte([x + b / 2 - 0.1, y + 1.3, v + 0.03], [x + b / 6, y + 3.3, v + 0.03], 0.13, DUNKEL);
  k.quader(x, y + 1.8, v, 0.7, 0.9, 0.04, GLAS);
  k.quader(x, y, v, 0.8, 1.2, 0.06, DUNKEL);
  k.dach(x, y + 3.4, z, b + 0.5, t * 0.62, t + 0.6, nr % 2 ? ZIEGEL : '#8f3b2a', wand);
}

function obstbaum(k: Koerper, x: number, y: number, z: number, nr: number): void {
  const r = 1.25 + streu(nr) * 0.6;
  k.dreh(x, y - 0.2, z, [[0.24, 0], [0.16, 1.6]], 5, DUNKEL);
  const laub = ['#5c9a3c', '#6fae45', '#4f8a36'][nr % 3]!;
  k.dreh(x, y + 1.3, z, [[0.2, 0], [r, r * 0.55], [r * 0.85, r * 1.2], [0, r * 1.6]], 6, laub);
  // Jeder dritte trägt Äpfel.
  if (nr % 3 === 0) {
    for (let i = 0; i < 5; i++) {
      const w = i * 1.4 + 0.5;
      k.quader(x + Math.cos(w) * r * 0.92, y + 1.3 + r * (0.55 + (i % 2) * 0.35), z + Math.sin(w) * r * 0.92, 0.24, 0.24, 0.24, '#d23b3b');
    }
  }
}

function schaf(k: Koerper, x: number, y: number, z: number, nr: number): void {
  const d = streu(nr + 7) > 0.5 ? 1 : -1;
  // Runder Wollkörper mit Stummelschwanz.
  walze(k, x - 0.55, x + 0.55, y + 0.75, z, 0.42, 7, WEISS);
  k.quader(x - d * 0.66, y + 0.72, z, 0.2, 0.22, 0.2, WEISS);
  const frisst = nr % 3 === 0;
  k.quader(x + d * 0.68, y + (frisst ? 0.25 : 0.85), z, 0.36, 0.4, 0.36, '#3b3330');
  for (const dx of [-0.35, 0.35]) for (const dz of [-0.2, 0.2]) k.quader(x + dx, y, z + dz, 0.13, 0.45, 0.13, '#3b3330');
}

/** Ein Höhenzug: je Stützpunkt Fuß, Waldkante, weißer Fels und Hochfläche. */
function albtrauf(k: Koerper): void {
  // Fuß des Hangs von Nordwesten über Nordosten nach Süden; dahinter ist „außen“.
  const fuss: readonly (readonly [number, number])[] = [[30, -105], [70, -95], [110, -100], [145, -80], [175, -45], [182, 0], [172, 40], [184, 80], [176, 125], [190, 170], [180, 220]];
  const [mx, mz] = [64, 64];
  const schnitt = fuss.map(([x, z], i) => {
    const l = Math.hypot(x - mx, z - mz);
    const [ux, uz] = [(x - mx) / l, (z - mz) / l];
    const hoch = (i === 0 ? 0.25 : 1) * (26 + streu(i) * 9);
    const p = (weit: number, y: number): P => [x + ux * weit, y, z + uz * weit];
    return [p(0, -1), p(16, hoch * 0.3), p(32, hoch * 0.78), p(34, hoch * 1.02), p(60, hoch * 1.08), p(95, -1)];
  });
  const farben = ['#4d7f36', '#3d6b2f', '#e3ddcc', '#5f8f3f', '#4d7f36'];
  for (let i = 1; i < schnitt.length; i++) {
    for (let j = 0; j < farben.length; j++) k.viereck(schnitt[i - 1]![j]!, schnitt[i]![j]!, schnitt[i]![j + 1]!, schnitt[i - 1]![j + 1]!, farben[j]!);
    // Zerklüftete Felsen an der Traufkante, damit das Band nicht wie eine Straße wirkt.
    for (let n = 0; n < 6; n++) {
      const t = (n + streu(i * 11 + n)) / 6;
      const [u, o] = [2, 3].map((j) => [0, 1, 2].map((a) => schnitt[i - 1]![j]![a]! + (schnitt[i]![j]![a]! - schnitt[i - 1]![j]![a]!) * t));
      const hoch = (o![1]! - u![1]!) * (0.5 + streu(i * 5 + n) * 0.9) + 2;
      const r = 2 + streu(i * 3 + n) * 2.6;
      k.dreh(u![0]!, u![1]! - 1, u![2]!, [[r * 1.1, 0], [r * 0.8, hoch * 0.8], [r * 0.3, hoch], [0, hoch * 1.02]], 5, n % 2 ? '#cfc7b3' : '#eae5d6');
    }
    // Buchenwald am Hang.
    for (let n = 0; n < 16; n++) {
      const [t, u, lage] = [streu(i * 31 + n), streu(i * 57 + n), n % 2];
      const misch = (a: P, b: P, v: number): [number, number, number] => [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v];
      const [x, y, z] = misch(misch(schnitt[i - 1]![lage]!, schnitt[i - 1]![lage + 1]!, u), misch(schnitt[i]![lage]!, schnitt[i]![lage + 1]!, u), t);
      k.dreh(x, y - 0.5, z, [[2.4 + streu(n), 0], [0, 5 + streu(n + i) * 2]], 5, n % 3 ? '#2f5c2a' : '#46772f');
    }
  }
}

/** Der Zeugenberg zwischen Eningen und Reutlingen mit seinem Turm. */
function achalm(k: Koerper): void {
  const [x, z] = [-45, -115];
  k.dreh(x, -1, z, [[58, 0], [34, 14], [16, 31], [7, 37]], 12, '#57863a', '#8fb055');
  k.dreh(x, 35, z, [[3, 0], [2.6, 11], [3.3, 11.3], [3.3, 13]], 8, '#cfc3a8');
  for (let i = 0; i < 40; i++) {
    const [w, r] = [i * 2.4, 22 + streu(i) * 30];
    const y = r > 34 ? ((58 - r) / 24) * 14 - 1 : 13 + ((34 - r) / 18) * 17;
    k.dreh(x + Math.cos(w) * r, y - 0.5, z + Math.sin(w) * r, [[2.2, 0], [0, 4.5]], 5, '#35632c');
  }
}

/** Alles, was nur um Eningen steht. Die Baufläche (0 bis 128) und der Bahnhof bleiben frei. */
export function eningenForm(h: Hoehe): BufferGeometry {
  const k = new Koerper();
  const boden = (x: number, z: number): number => h(x, z);
  // Das Dorf nördlich des Bahnhofs mit der Andreaskirche.
  const haeuser: readonly (readonly [number, number])[] = [[20, -29], [30, -33], [40, -28], [47, -39], [56, -33], [80, -30], [90, -37], [99, -28], [109, -34], [36, -45], [84, -48], [97, -47], [58, -49]];
  haeuser.forEach(([x, z], i) => fachwerkhaus(k, x, boden(x, z), z, 4.6 + streu(i) * 1.6, 3.8, i));
  const [kx, kz] = [70, -36];
  const y = boden(kx, kz);
  k.quader(kx + 4.5, y - 0.3, kz - 1, 9, 6, 5.5, PUTZ);
  k.dach(kx + 4.5, y + 5.7, kz - 1, 9.4, 3.8, 6.2, ZIEGEL, PUTZ);
  for (const dx of [2.2, 4.6, 7]) k.quader(kx + dx, y + 1.8, kz + 1.77, 0.8, 2.6, 0.05, GLAS, SANDSTEIN);
  k.quader(kx - 1.8, y - 0.3, kz - 1, 4, 13, 4, SANDSTEIN);
  k.quader(kx - 1.8, y + 12.7, kz - 1, 4.3, 0.4, 4.3, DUNKEL);
  k.zacken(kx - 1.8, y + 10.6, kz + 1.06, 1.1, 1.06, 10, 0.05, EISEN, false);
  k.zacken(kx - 1.8, y + 10.6, kz + 1.1, 0.92, 0.9, 10, 0.05, WEISS, false);
  k.quader(kx - 1.8, y + 10.6, kz + 1.15, 0.12, 0.7, 0.02, EISEN);
  k.quader(kx - 1.8, y + 7, kz + 1.02, 0.9, 1.7, 0.05, DUNKEL);
  k.dreh(kx - 1.8, y + 13.1, kz - 1, [[2.9, 0], [0, 10]], 4, '#3f6a5a');
  k.quader(kx - 1.8, y + 23, kz - 1, 0.12, 1.3, 0.12, MESSING);
  k.quader(kx - 1.8, y + 23.7, kz - 1, 0.7, 0.12, 0.12, MESSING);
  // Streuobst: lockere Reihen rund um das Feld.
  const reihen: readonly (readonly [number, number, number, number])[] = [
    [-24, -4, -4, 132], [132, -4, 160, 132], [-4, 134, 132, 162], [4, -9, 36, -4], [92, -9, 124, -4], [-30, -52, 14, -20], [116, -52, 160, -20],
  ];
  let nr = 0;
  for (const [x0, z0, x1, z1] of reihen) {
    const eng = x1 - x0 > 25 || z1 - z0 > 25 ? 9 : 7;
    for (let x = x0 + 2; x < x1; x += eng) {
      for (let z = z0 + 2; z < z1; z += eng) {
        nr++;
        if (streu(nr * 3) < 0.25) continue;
        const [px, pz] = [x + (streu(nr) - 0.5) * 2.4, z + (streu(nr + 99) - 0.5) * 1.6];
        obstbaum(k, px, boden(px, pz), pz, nr);
      }
    }
  }
  // Schafherden am Feldrand, bei Bahnhof und Hang.
  const herden: readonly (readonly [number, number])[] = [[20, -4], [110, -4], [-9, 36], [-9, 84], [138, 24], [138, 76], [40, 137], [92, 137]];
  herden.forEach(([hx, hz], i) => {
    for (let n = 0; n < 5; n++) {
      const [x, z] = [hx + (n - 2) * 1.9 + streu(i * 9 + n), hz + (streu(i * 13 + n) - 0.5) * 3];
      schaf(k, x, boden(x, z), z, i * 5 + n);
    }
  });
  albtrauf(k);
  achalm(k);
  return k.fertig();
}

/** Bahnhof und Güterschuppen in Pfullingen als feste Körper fürs Gehen, in Metern der Welt ab Feldecke (x0, z0). */
export function bahnhofKoerper(x0: number, z0: number): { x0: number; z0: number; x1: number; z1: number; y1: number; from: string }[] {
  const mitte = z0 + GLEIS[1] - 4.6;
  return [
    { x0: x0 + BAHNHOF_X - 7.2, x1: x0 + BAHNHOF_X + 1.2, z0: mitte - 2.1, z1: mitte + 2.1, y1: 4.5, from: 'echazwerk-bahnhof' },
    { x0: x0 + BAHNHOF_X + 2.9, x1: x0 + BAHNHOF_X + 9.1, z0: mitte - 1.9, z1: mitte + 1.9, y1: 2.8, from: 'echazwerk-schuppen' },
  ];
}
