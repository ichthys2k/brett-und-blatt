import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACHALM, BERGE, BRUECKENWEG, BURGWEG, ECHAZ, ERMS, WIESAZ } from '../src/geo/heimat';
import { ALBWEG } from '../src/geo/ferne';
import { WEGE as HOCHWEGE } from '../src/geo/hochalb';
import { LAND_WEGE } from '../src/geo/kranz';
import { BAUFLAECHEN, ORTSCHAFTEN } from '../src/geo/ortschaften';
import { UNTERBECKEN } from '../src/geo/stausee';
import { TRASSEN } from '../src/geo/trassen';
import { TOR_PLAETZE } from '../src/nebenwelt/tore';
import { linienAbstand } from '../src/linie';
import { valueNoise } from '../src/rng';
import { ALB_KARTE, albAbstandAusKarte } from '../src/geo/hochflaeche';

/*
 * Backt den Umriss der Albhochfläche: `alb/karte.txt` zeigt, wo in Wirklichkeit Land über 640 m liegt (20-m-Felder, `#` = Alb;
 * Höhen: Terrain Tiles auf AWS). Daraus wird der Abstand zur Kante, und Orte, Wege, Bahnen und Flüsse bekommen ihr Tal.
 * Nach einer Änderung an Karte, Orten oder Wegen: `ALB_BACKEN=1 corepack pnpm exec vitest run packages/worlds/mutschelbach/test/alb-backen.test.ts`.
 */

const { x0, z0, nx, nz, schritt, grenze } = ALB_KARTE;

interface Rechteck {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const rechteck = (r: Rechteck, x: number, z: number): number => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
const linie = (p: readonly (readonly [number, number])[], rand: number) => (x: number, z: number) => linienAbstand(x, z, p) - rand;

/** Abstand, den die Kante zu allem hält, was im Tal bleibt (je Eintrag: Abstand minus Breite des Tals). */
const TAELER: readonly ((x: number, z: number) => number)[] = [
  ...ORTSCHAFTEN.map((o) => (x: number, z: number) => rechteck({ x0: o.x - o.halb, z0: o.z - o.halb, x1: o.x + o.halb, z1: o.z + o.halb }, x, z) - 75),
  ...Object.values(BAUFLAECHEN).map((f) => (x: number, z: number) => rechteck(f, x, z) - 75),
  ...ORTSCHAFTEN.map((o) => linie(o.weg, 70)),
  ...TRASSEN.map((t) => linie(t.punkte, 75)),
  ...Object.values(LAND_WEGE).map((w) => linie(w, 70)),
  linie(ECHAZ, 80),
  linie(ERMS, 75),
  linie(WIESAZ, 60),
  linie(BURGWEG, 70),
  linie(BRUECKENWEG, 70),
  // Der Albweg steigt in seinem Tal bis auf die Hochfläche.
  linie(ALBWEG.filter(([, z]) => z < 960), 62),
  linie(HOCHWEGE[0]!, 62),
  // Schlösschen Lichtenstein mit Felswand, Aufstieg und Zahnstange.
  (x, z) => rechteck({ x0: 150, z0: 900, x1: 380, z1: 1095 }, x, z) - 55,
  (x, z) => Math.hypot(x - ACHALM.x, z - ACHALM.z) - 150 - 40,
  (x, z) => Math.hypot(x - UNTERBECKEN.x, z - UNTERBECKEN.z) - 90 - 60,
  (x, z) => Math.hypot(x - BERGE[0].x, z - BERGE[0].z) - BERGE[0].r - 60,
  // Die Tore zu den Albhöhlen stehen am Fuß der Alb.
  ...TOR_PLAETZE.hoehlen.map(([tx, tz]) => (x: number, z: number) => Math.hypot(x - tx, z - tz) - 105),
  // Nördlich des Wegs zur Wüste liegt keine Alb.
  (_, z) => z + 190,
];

/** Kleinster Wert, an den Übergängen weich, damit die Täler keine Ecken bekommen. */
const weich = (a: number, b: number): number => Math.min(a, b) - Math.max(0, 50 - Math.abs(a - b)) ** 2 / 200;

function backe(): string {
  const zeilen = readFileSync(new URL('./alb/karte.txt', import.meta.url), 'utf8').trim().split('\n');
  const alb = (i: number, j: number): boolean => zeilen[Math.min(nz - 1, Math.max(0, j))]![Math.min(nx - 1, Math.max(0, i))] === '#';
  let d: number[] = [];
  const reicht = Math.ceil(grenze / schritt) + 1;
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const innen = alb(i, j);
      let best = Infinity;
      for (let b = -reicht; b <= reicht; b += 1) for (let a = -reicht; a <= reicht; a += 1) if (alb(i + a, j + b) !== innen) best = Math.min(best, Math.hypot(a, b));
      const abstand = Math.min(grenze, best * schritt - schritt / 2);
      d.push(innen ? abstand : -abstand);
    }
  }
  // Einmal glätten, damit die Kante nicht den Feldern folgt.
  const glatt = (f: readonly number[]): number[] =>
    f.map((_, p) => {
      const [i, j] = [p % nx, Math.floor(p / nx)];
      let s = 0;
      for (const [a, b, w] of [[0, 0, 4], [1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1]] as const) s += w * f[Math.min(nz - 1, Math.max(0, j + b)) * nx + Math.min(nx - 1, Math.max(0, i + a))]!;
      return s / 16;
    });
  d = glatt(d).map((v, p) => {
    const [x, z] = [x0 + (p % nx) * schritt, z0 + Math.floor(p / nx) * schritt];
    // Buchten: Der Talrand schwankt nach außen, nie nach innen.
    const bucht = 34 * valueNoise(8811, x, z, 85);
    const tal = Math.min(...TAELER.map((t) => t(x, z))) - bucht;
    return Math.max(-grenze, weich(v, tal));
  });
  return Buffer.from(Int8Array.from(d.map((v) => Math.round(v))).buffer).toString('base64');
}

describe('Umriss der Albhochfläche', () => {
  it('ist aus Karte und Orten gebacken', () => {
    const neu = backe();
    if (process.env['ALB_BACKEN']) {
      const datei = new URL('../src/geo/hochflaeche.ts', import.meta.url);
      writeFileSync(datei, readFileSync(datei, 'utf8').replace(/const DATEN = '[^']*';/, `const DATEN = '${neu}';`));
      return;
    }
    expect(ALB_KARTE.daten === neu, 'Neu backen: ALB_BACKEN=1 corepack pnpm exec vitest run packages/worlds/mutschelbach/test/alb-backen.test.ts').toBe(true);
    expect(albAbstandAusKarte(0, 0)).toBe(-grenze);
  });
});
