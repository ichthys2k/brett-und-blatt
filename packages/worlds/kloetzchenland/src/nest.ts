import { BLOCK_KISTE, hashVoxelSeed, nestAt, nesterUm, type Vec3, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { LightProbe } from './dunkel';

/*
 * Nester in den Höhlen tiefer Welten (#2230, Etappe 5): Solange es um die Kiste dunkel ist, kommen in ihrer Nähe Höhlenwesen
 * nach. Stehen rundum Lichter, ist das Nest still und die Kiste geht auf. Es zählen nur Lampen, nie der Himmel; jedes Gerät
 * liest das aus den Blöcken der Welt, es gibt dafür weder Nachricht noch Speicher.
 */

type Lamp = (x: number, y: number, z: number) => number;

/** So hell muss es an allen vier Seiten der Kiste sein. */
export const NEST_LIGHT = 10;
/** So weit um eine Person sorgt ein Nest für Nachschub (Blöcke). */
export const NEST_RANGE = 28;
export const NEST_DARK_NOTICE = 'Im Nest ist es noch dunkel. Stell rundum Lichter auf, dann geht die Kiste auf.';

/** Ist es rundum hell? */
export const nestLit = ([x, y, z]: Vec3 | readonly [number, number, number], lamp: Lamp): boolean =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => lamp(x + dx!, y, z + dz!) >= NEST_LIGHT);

/** Das nächste Nest um `at`, das noch Nachschub schickt; ohne seine Kiste ist es ebenfalls still. */
export function activeNest(grid: VoxelWorldGrid, at: Vec3, seedHash: number, lamp: Lamp): readonly [number, number, number] | null {
  if (grid.gen !== 3) return null;
  return nesterUm(at[0], at[2], NEST_RANGE, seedHash).find((n) => Math.abs(n[1] - at[1]) < 10 && grid.getBlock(n[0], n[1], n[2]) === BLOCK_KISTE && !nestLit(n, lamp)) ?? null;
}

/** Gehört die Kiste an `pos` zu einem Nest, in dem es noch dunkel ist? */
export function nestIsDark(grid: VoxelWorldGrid, pos: readonly [number, number, number]): boolean {
  if (grid.gen !== 3 || !nestAt(pos[0], pos[1], pos[2], hashVoxelSeed(grid.seed))) return false;
  const probe = new LightProbe(grid);
  return !nestLit(pos, (x, y, z) => probe.block(x, y, z));
}
