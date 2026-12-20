import { ZELLE } from './raster';
import type { AufgeloestesTeil, TeilSpec } from './types';

/** Straßenpinsel (E3): Zellen auf dem Stadtraster, Fantasy-Town-Pflaster wie die Hauptstraßen (y = 0,02). */
const STRASSE_Y = 0.02;

export function zelleVon(x: number, z: number): [number, number] {
  return [Math.round(x / ZELLE), Math.round(z / ZELLE)];
}

/** Alle Zellen auf der Strecke von `a` nach `b` (Bresenham, jede Zelle einmal). */
export function zellenZwischen(a: readonly [number, number], b: readonly [number, number]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let [x, z] = a;
  const dx = Math.abs(b[0] - x);
  const dz = Math.abs(b[1] - z);
  const sx = x < b[0] ? 1 : -1;
  const sz = z < b[1] ? 1 : -1;
  let err = dx - dz;
  for (let n = 0; n < 4000; n += 1) {
    out.push([x, z]);
    if (x === b[0] && z === b[1]) break;
    const e2 = 2 * err;
    if (e2 > -dz) {
      err -= dz;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      z += sz;
    }
  }
  return out;
}

function istStrasse(t: AufgeloestesTeil): boolean {
  return t.kit === 'fantasy-town-kit' && t.model === 'road' && Math.abs(t.pos[1] - STRASSE_Y) < 0.05;
}

export function strasseAn(teile: readonly AufgeloestesTeil[], zx: number, zz: number): AufgeloestesTeil | null {
  return teile.find((t) => istStrasse(t) && Math.round(t.pos[0] / ZELLE) === zx && Math.round(t.pos[2] / ZELLE) === zz) ?? null;
}

/** Pflaster für alle Zellen, auf denen noch keins liegt. */
export function strasseMalen(teile: readonly AufgeloestesTeil[], zellen: ReadonlyArray<readonly [number, number]>): TeilSpec[] {
  const belegt = new Set<string>();
  for (const t of teile) if (istStrasse(t)) belegt.add(`${Math.round(t.pos[0] / ZELLE)},${Math.round(t.pos[2] / ZELLE)}`);
  const out: TeilSpec[] = [];
  for (const [zx, zz] of zellen) {
    const key = `${zx},${zz}`;
    if (belegt.has(key)) continue;
    belegt.add(key);
    out.push({ kit: 'fantasy-town-kit', model: 'road', pos: [zx * ZELLE, STRASSE_Y, zz * ZELLE], rotY: 0, scale: [ZELLE, 1, ZELLE] });
  }
  return out;
}

/** Pflaster auf den Zellen, zum Wegnehmen. */
export function strasseWeg(teile: readonly AufgeloestesTeil[], zellen: ReadonlyArray<readonly [number, number]>): AufgeloestesTeil[] {
  const out: AufgeloestesTeil[] = [];
  for (const [zx, zz] of zellen) {
    const t = strasseAn(teile, zx, zz);
    if (t) out.push(t);
  }
  return out;
}
