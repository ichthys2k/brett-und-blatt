import { aufLandstrasse, burgwegDistance, ACHALM, echazDistance } from './geografie';
import { buildRelief, type Relief } from './relief';
import { HEX_W, STADT_R, WELT_R, type Blocker, type WeltTeil } from './spec';
import { hash2, seedNumber, valueNoise } from './rng';

export { ACHALM, ACHALM_TOP, ECHAZ, echazDistance, traufZ } from './geografie';

/*
 * Umland: Bäume (Fantasy-Town-Kit) und die Brücke über die Echaz (Hexagon-Kit) auf dem Gelände von `relief.ts`. Wiesen, Hügel,
 * Berge und Wasser sind seit dem Gelände-Umbau keine Kacheln mehr, sondern das glatte Gelände-Netz der Bühne. Rein, ohne three.
 */

const HEX = 'hexagon-kit';
const TOWN = 'fantasy-town-kit';

/** Modellhöhe der Brückenkachel (Manifest, docs/spiele/mutschelbach-kenney-masse.md). */
const BRUECKE_H = 0.54;
/** Die Brücke ist auf 2 m Höhe gestaucht; ihre Oberseite liegt auf dem Damm bei Höhe 0. */
const BRUECKE_UNTER = 2;

/** Boden-Art an einem Punkt, für Färbung und Baumwuchs. */
export type Boden = 'wiese' | 'acker' | 'sand' | 'fels' | 'weg';

/** Mittelpunkt der Hexzelle in Reihe `row`, Spalte `col` (Reihenabstand 0,866·Breite); Raster der Baumverteilung. */
export function hexCenter(col: number, row: number): [number, number] {
  return [col * HEX_W + (row & 1 ? HEX_W / 2 : 0), row * HEX_W * 0.8660254];
}

/** Boden-Art bei `(x, z)`; reine Funktion von Seed, Höhe und Steigung. */
export function bodenAt(seed: number, x: number, z: number, h: number, steigung: number): Boden {
  if (aufLandstrasse(x, z) && steigung < 0.6) return 'weg';
  if (steigung > 0.65 || h > 70) return 'fels';
  // Burgweg: gestampfter Pfad bis zum Tor der Burg.
  if (h > -0.2 && burgwegDistance(x, z) < 2.4) return 'weg';
  // Gipfel der Achalm: nackter Fels rund um die Burg.
  if (Math.hypot(x - ACHALM.x, z - ACHALM.z) < 55) return 'fels';
  if (h < -0.2) return 'sand';
  if (valueNoise(seed + 31, x, z, 180) > 0.55 && Math.hypot(x, z) < 520 && h < 4 && steigung < 0.15) return 'acker';
  return 'wiese';
}

/** Wächst hier Wald? Auf Hügeln und in feuchten Mulden dichter. */
export function waldAt(seed: number, x: number, z: number, h: number): boolean {
  if (h < -0.2) return false;
  if (burgwegDistance(x, z) < 6) return false;
  // Bewaldete Hänge der Achalm.
  const dA = Math.hypot(x - ACHALM.x, z - ACHALM.z);
  if (dA > 60 && dA < 170) return true;
  return valueNoise(seed + 41, x, z, 150) > (h > 6 ? 0.35 : 0.58);
}

export interface Umland {
  teile: WeltTeil[];
  blocker: Blocker[];
  baeume: number;
}

/** Baut Bäume und Brücke innerhalb `radius`. Die Stadtfläche bleibt frei. */
export function buildUmland(seedText: string, radius = WELT_R, relief: Relief = buildRelief(seedText)): Umland {
  const seed = seedNumber(seedText);
  const teile: WeltTeil[] = [];
  const blocker: Blocker[] = [];
  let baeume = 0;
  const rowMax = Math.ceil(radius / (HEX_W * 0.866)) + 1;
  const colMax = Math.ceil(radius / HEX_W) + 1;
  const frei = STADT_R + HEX_W * 0.9;
  // Brücke: eine Kachel quer über die Echaz bei x = 0 (das Relief legt dort einen ebenen Damm auf Höhe 0).
  for (let row = -rowMax; row <= rowMax; row += 1) {
    const [x, z] = hexCenter(0, row);
    if (Math.abs(z) > radius || z < STADT_R) continue;
    if (echazDistance(x, z) < HEX_W * 0.55) {
      teile.push({ kit: HEX, model: 'bridge', pos: [x, -BRUECKE_UNTER, z], scale: [HEX_W, BRUECKE_UNTER / BRUECKE_H, HEX_W], from: 'umland', solid: false });
    }
  }
  for (let row = -rowMax; row <= rowMax; row += 1) {
    for (let col = -colMax; col <= colMax; col += 1) {
      const [x, z] = hexCenter(col, row);
      if (Math.hypot(x, z) > radius) continue;
      if (Math.abs(x) < frei && Math.abs(z) < frei) continue;
      if (Math.hypot(x, z) >= 520 && Math.hypot(x - ACHALM.x, z - ACHALM.z) > 180) continue;
      if (!waldAt(seed, x, z, relief.y(x, z))) continue;
      const hang = relief.y(x, z);
      const n = hang > 6 ? 4 : 7;
      for (let i = 0; i < n; i += 1) {
        const bx = x + (hash2(seed + 1, col * 31 + i, row) - 0.5) * HEX_W * 0.8;
        const bz = z + (hash2(seed + 2, col, row * 31 + i) - 0.5) * HEX_W * 0.7;
        const y = relief.y(bx, bz);
        if (y < -0.2 || relief.steigung(bx, bz) > 0.65 || burgwegDistance(bx, bz) < 4) continue;
        const hoch = hash2(seed + 3, col + i, row) > 0.45;
        const s = 2.6 + hash2(seed + 4, col, row + i) * 1.4;
        teile.push({
          kit: TOWN,
          model: hoch ? 'tree-high-round' : 'tree',
          pos: [bx, y, bz],
          rotY: ([0, 90, 180, 270] as const)[Math.floor(hash2(seed + 5, col + i, row - i) * 4)]!,
          scale: s,
          from: 'wald',
          solid: true,
        });
        baeume += 1;
        blocker.push({ x0: bx - 0.7, z0: bz - 0.7, x1: bx + 0.7, z1: bz + 0.7, from: 'baum', y0: y - 0.5, y1: y + 3.5 });
      }
    }
  }
  return { teile, blocker, baeume };
}
