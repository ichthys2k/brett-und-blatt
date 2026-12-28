/*
 * Grasbüschel und Blumen auf den Wiesen: wo sie stehen. Rein und wiederholbar (Zufall aus dem Ort), ohne three.
 * Wachsen darf es auf Wiese mit grüner Farbe (also nicht in Wüste oder Schnee), über Wasser, nicht auf steilen Hängen
 * und nicht, wo ein Baustein, der Golfpark, ein Acker oder der Stausee liegt.
 */
import { placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { schimmerAn, toene } from './durchschimmern';
import { FELDFLUR, PARZELLEN } from './feldflur';
import { bodenFarbe } from './gelaende';
import { imPark } from './golf/park';
import { WASSER_Y, type Relief } from './relief';
import { seedNumber } from './rng';
import { FUSS_R, MITTE, TISCH } from './ruebenacker/huegel';
import { WELT_SEED } from './spec';
import { imStausee } from './stausee/form';
import { bodenAt } from './umland';

/** Kantenlänge eines Gras-Feldes (ein Zeichenaufruf je Art) und Abstand der Büschel darin. */
export const GRASFELD = 16;
const RASTER = 1;
/** Anteil der Büschel mit Blüte. */
const BLUETEN = 0.06;
const RAND = 0.35;

export interface Flaeche {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Belegung {
  belegt(x: number, z: number): boolean;
}

const ZELLE = 8;

/** Grundflächen aller Bausteine in einem Raster zum schnellen Nachschlagen. */
export function belegteFlaechen(...listen: readonly (readonly KenneyPlacement[])[]): Belegung {
  const raster = new Map<string, Flaeche[]>();
  for (const liste of listen) {
    for (const teil of liste) {
      const { min, max } = placementBox(teil);
      const f: Flaeche = { x0: min[0] - RAND, x1: max[0] + RAND, z0: min[2] - RAND, z1: max[2] + RAND };
      for (let i = Math.floor(f.x0 / ZELLE); i <= Math.floor(f.x1 / ZELLE); i += 1) {
        for (let j = Math.floor(f.z0 / ZELLE); j <= Math.floor(f.z1 / ZELLE); j += 1) {
          const key = `${i},${j}`;
          const zelle = raster.get(key);
          if (zelle) zelle.push(f);
          else raster.set(key, [f]);
        }
      }
    }
  }
  return {
    belegt: (x, z) => raster.get(`${Math.floor(x / ZELLE)},${Math.floor(z / ZELLE)}`)?.some((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) ?? false,
  };
}

export function freieAnlage(x: number, z: number): boolean {
  if (imPark(x, z, 1) || imStausee(x, z, 1)) return false;
  // Rübenhügel: nur der Hügel selbst und sein Tisch, ringsum wächst Gras.
  if (Math.hypot(x - MITTE.x, z - MITTE.z) < FUSS_R + 1 || Math.hypot(x - TISCH.x, z - TISCH.z) < 3) return false;
  return !PARZELLEN.some((p) => Math.abs(x - p.x) < FELDFLUR.breite / 2 + 0.5 && Math.abs(z - p.z) < FELDFLUR.tiefe / 2 + 0.5);
}

function zufall(i: number, j: number, k: number): number {
  const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

export interface Halm {
  x: number;
  y: number;
  z: number;
  drehung: number;
  groesse: number;
  /** Farbe in sRGB, 0..255. */
  farbe: readonly [number, number, number];
  bluete: boolean;
}

/** Alle Büschel im Feld `(cx, cz)`. */
export function grasImFeld(relief: Relief, belegung: Belegung, cx: number, cz: number): Halm[] {
  const seed = seedNumber(WELT_SEED);
  const aus: Halm[] = [];
  const n = GRASFELD / RASTER;
  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b < n; b += 1) {
      const i = cx * n + a;
      const j = cz * n + b;
      const x = (i + zufall(i, j, 1)) * RASTER;
      const z = (j + zufall(i, j, 2)) * RASTER;
      // Auf Freigelegtem und Geschüttetem wächst nichts.
      if (relief.abbau?.stoff(x, z)) continue;
      const h = relief.y(x, z);
      if (h < WASSER_Y + 0.5 || !freieAnlage(x, z) || belegung.belegt(x, z)) continue;
      const steil = Math.hypot(relief.y(x + 1, z) - relief.y(x - 1, z), relief.y(x, z + 1) - relief.y(x, z - 1)) / 2;
      if (steil > 0.5) continue;
      const bemalt = relief.boden?.(x, z);
      if ((bemalt ?? bodenAt(seed, x, z, h, steil)) !== 'wiese') continue;
      const gras = bodenFarbe('wiese', x, z, Boolean(bemalt), h);
      if (gras[1] < gras[0] * 1.08 || gras[1] < gras[2] * 1.08) continue;
      // Über einem Lager lichtet sich das Gras und nimmt dessen Ton an.
      const lager = bemalt ? null : schimmerAn(x, z);
      if (lager && zufall(i, j, 7) < lager.staerke * 0.7) continue;
      const [r, g, blau] = lager ? toene(gras, x, z) : gras;
      const hell = 0.9 + zufall(i, j, 3) * 0.28;
      aus.push({ x, y: h, z, drehung: zufall(i, j, 4) * Math.PI * 2, groesse: 0.7 + zufall(i, j, 5) * 0.7, farbe: [Math.min(255, r * hell), Math.min(255, g * hell), Math.min(255, blau * hell)], bluete: zufall(i, j, 6) < BLUETEN });
    }
  }
  return aus;
}

/** Prüfzahl der Höhen und Stoffe eines Felds: ändert sie sich, wird es neu gesät (`Relief.stand` gilt nur je Kachel von 64 m). */
export function feldPruefzahl(relief: Relief, cx: number, cz: number): number {
  let n = 0;
  for (let x = cx * GRASFELD; x <= (cx + 1) * GRASFELD; x += 2) {
    for (let z = cz * GRASFELD; z <= (cz + 1) * GRASFELD; z += 2) n = (Math.imul(n, 31) + Math.round(relief.y(x, z) * 100) * 2 + (relief.abbau?.stoff(x, z) ? 1 : 0)) | 0;
  }
  return n;
}
