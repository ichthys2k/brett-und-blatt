/*
 * Geländebild der Karte: je Bildpunkt Bodenart und Landschaftsfarbe wie im Spiel (`gelaende.ts`), Wasser nach Tiefe,
 * Schummerung, Höhenlinien und in der Nahansicht eine Körnung je Bodenart. Rein, ohne three und DOM; Norden (−z) ist oben.
 */
import { ALT_GRENZE, FERN_GEBIETE } from '../ferne';
import { bodenFarbe } from '../gelaende';
import { hash2, seedNumber, valueNoise } from '../rng';
import { WASSER_Y, type Relief } from '../relief';
import { artAus, bodenFelder, type Boden } from '../umland';
import { WELT_SEED } from '../spec';
import type { KartenStil, Rgb } from './stil';

export interface Ausschnitt {
  x0: number;
  z0: number;
  /** Meter je Bildpunkt. */
  mpp: number;
  breite: number;
  hoehe: number;
}

/** Wie blass ein Punkt ist: in der begehbaren Welt gar nicht, dahinter weich bis zum Papierton. */
function blaesse(x: number, z: number): number {
  let d = Math.hypot(Math.max(Math.abs(x) - ALT_GRENZE, 0), Math.max(Math.abs(z) - ALT_GRENZE, 0));
  for (const r of FERN_GEBIETE) d = Math.min(d, Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)));
  return Math.min(1, d / 220);
}

const misch = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Helligkeit der Körnung (−1..1) für eine Bodenart an einem Punkt; nur in der Nähe sichtbar. */
function korn(seed: number, art: Boden, x: number, z: number): number {
  const fein = hash2(seed + 71, Math.floor(x * 4), Math.floor(z * 4)) - 0.5;
  const fleck = valueNoise(seed + 72, x, z, 3) - 0.5;
  switch (art) {
    case 'wiese': {
      // Grasbüschel: vereinzelte dunkle und helle Halme.
      const h = hash2(seed + 73, Math.floor(x * 1.6), Math.floor(z * 1.6));
      return fleck * 0.55 + (h > 0.93 ? -0.7 : h < 0.05 ? 0.6 : 0) + fein * 0.25;
    }
    case 'acker': {
      // Furchen quer über das Feld.
      return Math.sin((x * 0.6 + z * 1.0) * 3.2) * 0.45 + fein * 0.3;
    }
    case 'sand': {
      // Windrippel.
      return Math.sin(x * 1.9 + valueNoise(seed + 74, x, z, 9) * 11) * 0.3 + fein * 0.45;
    }
    case 'fels': {
      // Brocken und Risse.
      const riss = Math.abs(valueNoise(seed + 75, x, z, 5) - 0.5) < 0.025 ? -1 : 0;
      return (hash2(seed + 76, Math.floor((x + z * 0.4) / 1.3), Math.floor(z / 1.1)) - 0.5) * 0.9 + riss + fein * 0.3;
    }
    case 'weg': {
      // Kiesel.
      const k = hash2(seed + 77, Math.floor(x * 3), Math.floor(z * 3));
      return (k > 0.86 ? 0.7 : k < 0.1 ? -0.6 : 0) + fleck * 0.3;
    }
  }
}

/** Das Geländebild als RGBA. */
export function bodenBild(relief: Relief, a: Ausschnitt, stil: KartenStil, seedText: string = WELT_SEED): Uint8ClampedArray<ArrayBuffer> {
  const seed = seedNumber(seedText);
  const { x0, z0, mpp, breite, hoehe } = a;
  const b = breite + 2;
  // Höhen mit einem Punkt Rand für die Neigung.
  const h = new Float32Array(b * (hoehe + 2));
  for (let j = 0; j < hoehe + 2; j += 1) for (let i = 0; i < b; i += 1) h[j * b + i] = relief.y(x0 + (i - 0.5) * mpp, z0 + (j - 0.5) * mpp);
  const out = new Uint8ClampedArray(new ArrayBuffer(breite * hoehe * 4));
  const nah = mpp < 1.2;
  const kornAnteil = stil.korn * Math.min(1, (1.2 - mpp) / 0.8);
  // Weit herausgezoomt wirkt die Neigung flach: dafür überhöhen.
  const ueber = 1 + Math.min(1.6, mpp / 4);
  for (let j = 0; j < hoehe; j += 1) {
    const z = z0 + (j + 0.5) * mpp;
    for (let i = 0; i < breite; i += 1) {
      const x = x0 + (i + 0.5) * mpp;
      const q = (j + 1) * b + i + 1;
      // Weit draußen ist nur noch Papier.
      const blass = blaesse(x, z);
      if (blass >= 1) {
        out.set([stil.papier[0], stil.papier[1], stil.papier[2], 255], (j * breite + i) * 4);
        continue;
      }
      const y = h[q]!;
      const dx = (h[q + 1]! - h[q - 1]!) / (2 * mpp);
      const dz = (h[q + b]! - h[q - b]!) / (2 * mpp);
      let farbe: Rgb;
      let art: Boden | null = null;
      if (y < WASSER_Y) {
        const t = Math.min(1, (WASSER_Y - y) / 2);
        farbe = [misch(stil.wasser[0], stil.wasserTief[0], t), misch(stil.wasser[1], stil.wasserTief[1], t), misch(stil.wasser[2], stil.wasserTief[2], t)];
        // Heller Saum am Ufer.
        if (WASSER_Y - y < 0.18 * Math.max(1, mpp)) farbe = [farbe[0] + 40, farbe[1] + 40, farbe[2] + 30];
      } else {
        const bemalt = relief.boden?.(x, z);
        art = bemalt ?? artAus(bodenFelder(seed, x, z, y, Math.hypot(dx, dz), mpp));
        farbe = art === 'weg' ? stil.weg : bodenFarbe(art, x, z, Boolean(bemalt), y);
        if (art !== 'weg') farbe = [misch(farbe[0], stil.papier[0], stil.papierAnteil), misch(farbe[1], stil.papier[1], stil.papierAnteil), misch(farbe[2], stil.papier[2], stil.papierAnteil)];
      }
      // Licht von Nordwesten.
      let licht = 1;
      if (art !== null) {
        const n = (dx + dz) * ueber;
        licht = 1 + Math.max(-0.42, Math.min(0.28, n * 0.55)) * stil.schatten;
        if (nah && kornAnteil > 0) licht += korn(seed, art, x, z) * 0.13 * kornAnteil;
        if (stil.linien > 0) {
          const stufe = Math.floor(y / stil.linien);
          if (stufe !== Math.floor(h[q - 1]! / stil.linien) || stufe !== Math.floor(h[q - b]! / stil.linien)) licht *= 1 - stil.linienStaerke * (stufe % 5 === 0 ? 1.4 : 0.8);
        }
      }
      // Jenseits der begehbaren Welt: blass.
      const o = (j * breite + i) * 4;
      out[o] = misch(farbe[0] * licht, stil.papier[0], blass);
      out[o + 1] = misch(farbe[1] * licht, stil.papier[1], blass);
      out[o + 2] = misch(farbe[2] * licht, stil.papier[2], blass);
      out[o + 3] = 255;
    }
  }
  return out;
}
