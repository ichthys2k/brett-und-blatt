/*
 * Geländebild der Karte: je Bildpunkt Bodenart und Landschaftsfarbe wie im Spiel (`gelaende.ts`), Wasser nach Tiefe,
 * Schummerung, Höhenlinien und in der Nahansicht eine Körnung je Bodenart. Rein, ohne three und DOM; Norden (−z) ist oben.
 */
import { WELT_GRENZE } from '../ferne';
import { suedGrenze } from '../geo/bodensee';
import { bodenFarbe } from '../gelaende';
import { INNEN, imStausee, seeLage } from '../stausee/form';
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
  return Math.min(1, Math.hypot(Math.max(Math.abs(x) - WELT_GRENZE, 0), Math.max(-z - WELT_GRENZE, z - suedGrenze(x) - 150, 0)) / 220);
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

/** Höhenzeilen je Teilschritt. Die Bildzeilen selbst geben nach jeder Zeile ab: Auf schwachen Geräten dauert eine schon ein Bild lang. */
const HOEHEN_JE_SCHRITT = 8;

/** Höhen mit einem Punkt Rand für die Neigung; in der Nähe nur jeder zweite Punkt gemessen, dazwischen gemittelt. */
function* hoehen(relief: Relief, a: Ausschnitt): Generator<void, Float32Array> {
  const { x0, z0, mpp, breite, hoehe } = a;
  const b = breite + 2;
  const hoch = hoehe + 2;
  const schritt = mpp <= 1 ? 2 : 1;
  const y = (i: number, j: number) => relief.y(x0 + (i - 0.5) * mpp, z0 + (j - 0.5) * mpp);
  const h = new Float32Array(b * hoch);
  if (schritt === 1) {
    for (let j = 0; j < hoch; j += 1) {
      for (let i = 0; i < b; i += 1) h[j * b + i] = y(i, j);
      if (j % HOEHEN_JE_SCHRITT === HOEHEN_JE_SCHRITT - 1) yield;
    }
    return h;
  }
  // Das Raster liegt auf geraden Punkten; so passen benachbarte Kacheln (gerade Kantenlänge) aneinander.
  const nb = Math.ceil(b / 2) + 1;
  const grob = new Float32Array(nb * (Math.ceil(hoch / 2) + 1));
  for (let j = 0; j * 2 <= hoch; j += 1) {
    for (let i = 0; i < nb; i += 1) grob[j * nb + i] = y(i * 2, j * 2);
    if (j % HOEHEN_JE_SCHRITT === HOEHEN_JE_SCHRITT - 1) yield;
  }
  for (let j = 0; j < hoch; j += 1) {
    for (let i = 0; i < b; i += 1) {
      const q = (j >> 1) * nb + (i >> 1);
      const rechts = i & 1;
      const unten = (j & 1) * nb;
      h[j * b + i] = (grob[q]! + grob[q + rechts]! + grob[q + unten]! + grob[q + unten + rechts]!) / 4;
    }
  }
  return h;
}

/** Das Geländebild als RGBA. */
export function bodenBild(relief: Relief, a: Ausschnitt, stil: KartenStil, seedText: string = WELT_SEED): Uint8ClampedArray<ArrayBuffer> {
  const schritte = bodenSchritte(relief, a, stil, seedText);
  let s = schritte.next();
  while (!s.done) s = schritte.next();
  return s.value;
}

/** Wie `bodenBild`, aber in Teilschritten, damit das Spiel dazwischen weiterzeichnen kann. */
export function* bodenSchritte(relief: Relief, a: Ausschnitt, stil: KartenStil, seedText: string = WELT_SEED): Generator<void, Uint8ClampedArray<ArrayBuffer>> {
  const seed = seedNumber(seedText);
  const { x0, z0, mpp, breite, hoehe } = a;
  const b = breite + 2;
  const h = yield* hoehen(relief, a);
  yield;
  // In der Nähe ändert sich die Landschaftsfarbe kaum: je 4×4 Punkte und Bodenart nur einmal rechnen.
  const farben = mpp <= 1 ? new Map<string, Rgb>() : null;
  const out = new Uint8ClampedArray(new ArrayBuffer(breite * hoehe * 4));
  const nah = mpp < 1.2;
  const kornAnteil = stil.korn * Math.min(1, (1.2 - mpp) / 0.8);
  // Weit herausgezoomt wirkt die Neigung flach: dafür überhöhen.
  const ueber = 1 + Math.min(1.6, mpp / 4);
  // Die Zeilen in einer eigenen Funktion: im Generator selbst rechnet die Schleife deutlich langsamer.
  const zeile = (j: number) => {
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
        // Offene Grube: gewachsenes Gestein und lockere Erde in ihren eigenen Farben.
        const stoff = relief.abbau?.stoff(x, z);
        const bemalt = stoff ? (stoff.hart ? 'fels' : 'sand') : relief.boden?.(x, z);
        art = bemalt ?? artAus(bodenFelder(seed, x, z, y, Math.hypot(dx, dz), mpp));
        if (stoff) farbe = stoff.farbe;
        else if (art === 'weg') farbe = stil.weg;
        else if (!farben || bemalt) farbe = bodenFarbe(art, x, z, Boolean(bemalt), y);
        else {
          const key = `${art}${i >> 2}:${j >> 2}`;
          let f = farben.get(key);
          if (!f) farben.set(key, (f = bodenFarbe(art, x, z, false, y)));
          farbe = f;
        }
        // Stausee: Asphalt im Becken, helle Krone.
        const see = imStausee(x, z, 0) ? seeLage(x, z).d : null;
        if (see !== null) farbe = see < INNEN ? [112, 108, 100] : [196, 190, 176];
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
  };
  for (let j = 0; j < hoehe; j += 1) {
    if (j > 0) yield;
    zeile(j);
  }
  return out;
}
