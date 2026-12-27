import { BLOCK_AIR, BLOCK_ORE, type Vec3, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';

/** So weit um die Figur wird nach sichtbarem Erz gesucht (Blöcke). */
export const GLINT_RADIUS = 9;

const FACES: readonly Vec3[] = [
  [0, 1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, -1, 0],
];

/** Erzblöcke in der Nähe mit mindestens einer freien Seite; verstecktes Erz verrät sich nicht. */
export function freiliegendesErz(grid: Pick<VoxelWorldGrid, 'getBlock'>, center: Vec3): { pos: Vec3; face: Vec3 }[] {
  const [cx, cy, cz] = [Math.floor(center[0]), Math.floor(center[1]), Math.floor(center[2])];
  const found: { pos: Vec3; face: Vec3 }[] = [];
  for (let x = cx - GLINT_RADIUS; x <= cx + GLINT_RADIUS; x += 1) {
    for (let y = cy - GLINT_RADIUS; y <= cy + GLINT_RADIUS; y += 1) {
      for (let z = cz - GLINT_RADIUS; z <= cz + GLINT_RADIUS; z += 1) {
        if (grid.getBlock(x, y, z) !== BLOCK_ORE) continue;
        const face = FACES.find((f) => grid.getBlock(x + f[0], y + f[1], z + f[2]) === BLOCK_AIR);
        if (face) found.push({ pos: [x, y, z], face });
      }
    }
  }
  return found;
}
