import type { ChunkCoord, ChunkData } from '../light/types';

/*
 * Feste Landschaften (Dorf Brezelbach, #1836): Eine Welt kann für Seeds mit einem bestimmten Präfix
 * eine handgebaute Karte statt des Zufallsgeländes liefern. Die Welt trägt sich beim Laden ihres
 * Moduls selbst ein; `generateVoxelChunk`, `VoxelWorldGrid` und die reine Weltlogik fragen sie über
 * `terrainForSeed`. Strikt frei von `three`, React und DOM.
 */

export interface VoxelTerrain {
  /** Seeds, die mit diesem Präfix beginnen, gehören der Landschaft (z. B. `dorf`). */
  prefix: string;
  /** Block an einer Weltstelle (ohne Änderungen), für die reine Weltlogik. */
  blockAt(wx: number, wy: number, wz: number): number;
  /** Ganzer Chunk, ein frisch erzeugtes Feld. */
  generate(coord: ChunkCoord): ChunkData;
  /** Startpunkt `[x, z]` in Blöcken; die Höhe sucht die Welt selbst. */
  spawn: readonly [number, number];
}

const terrains = new Map<string, VoxelTerrain>();

export function registerVoxelTerrain(terrain: VoxelTerrain): void {
  terrains.set(terrain.prefix, terrain);
}

export function terrainForSeed(seed: string | number | undefined | null): VoxelTerrain | undefined {
  if (typeof seed !== 'string') return undefined;
  for (const [prefix, terrain] of terrains) {
    if (seed.startsWith(prefix)) return terrain;
  }
  return undefined;
}
