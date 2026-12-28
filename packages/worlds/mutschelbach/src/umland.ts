import { BRUECKE_LANG, BRUECKE_Z, brueckenTeile, BRUECKE_HERKUNFT } from './bruecke';
import { waldAt } from './geo/boden';
import { albwegDistance } from './geo/ferne';
import { ACHALM, burgwegDistance, LICHTUNGEN } from './geo/heimat';
import { landwegDistance } from './geo/kranz';
import { inOrtschaft } from './geo/ortschaften';
import { imStausee, seewegAbstand } from './geo/stausee';
import { buildRelief } from './relief';
import { HEX_W, STADT_R, WELT_R, type Blocker, type WeltTeil } from './spec';
import { hash2, seedNumber } from './rng';

export { ACHALM, ACHALM_TOP, ECHAZ, echazDistance, traufZ } from './geografie';
/* Bodenart und Waldgebiete stehen in `geo/boden.ts`. */
export { artAus, bodenAt, bodenFelder, waldAt, type Boden, type BodenFelder } from './geo/boden';

/*
 * Umland: Bäume (Fantasy-Town-Kit) und die Brücke über die Echaz auf dem Gelände von `relief.ts`. Wiesen, Hügel,
 * Berge und Wasser sind seit dem Gelände-Umbau keine Kacheln mehr, sondern das glatte Gelände-Netz der Bühne. Rein, ohne three.
 */

const TOWN = 'fantasy-town-kit';

/** Mittelpunkt der Hexzelle in Reihe `row`, Spalte `col` (Reihenabstand 0,866·Breite); Raster der Baumverteilung. */
export function hexCenter(col: number, row: number): [number, number] {
  return [col * HEX_W + (row & 1 ? HEX_W / 2 : 0), row * HEX_W * 0.8660254];
}

export interface Umland {
  teile: WeltTeil[];
  blocker: Blocker[];
  baeume: number;
}

/**
 * Baut Bäume und Brücke innerhalb `radius`. Die Stadtfläche bleibt frei. Wo Bäume stehen, bestimmt der Boden
 * (`relief.ts`): nicht im Wasser und nicht am Steilhang.
 */
export function buildUmland(seedText: string, radius = WELT_R): Umland {
  const relief = buildRelief(seedText);
  const seed = seedNumber(seedText);
  const teile: WeltTeil[] = [];
  const blocker: Blocker[] = [];
  let baeume = 0;
  const rowMax = Math.ceil(radius / (HEX_W * 0.866)) + 1;
  const colMax = Math.ceil(radius / HEX_W) + 1;
  const frei = STADT_R + HEX_W * 0.9;
  // Brücken über Echaz und Neckar (`bruecke.ts`).
  teile.push(...brueckenTeile().filter((t) => Math.hypot(t.pos[0], t.pos[2]) <= radius || (radius >= BRUECKE_Z + BRUECKE_LANG && t.from === BRUECKE_HERKUNFT)));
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
        if (inOrtschaft(bx, bz, 3)) continue;
        // Die Burg und der Stausee bleiben baumfrei.
        if (Math.hypot(bx - ACHALM.x, bz - ACHALM.z) < 22 || imStausee(bx, bz, 4)) continue;
        // Ebenso Landstraßen, Wanderwege und die Plätze am Berg.
        if (landwegDistance(bx, bz) < 4 || albwegDistance(bx, bz) < 3 || seewegAbstand(bx, bz) < 3) continue;
        if (LICHTUNGEN.some(([x0, z0, x1, z1]) => bx > x0 - 2 && bx < x1 + 2 && bz > z0 - 2 && bz < z1 + 2)) continue;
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
