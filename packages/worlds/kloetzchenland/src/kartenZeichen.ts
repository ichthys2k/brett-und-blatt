import type { FullMapMarker, TerrainTile } from '@brett-und-blatt/hud/light';
import { DUNGEON_NAMES, dungeonInRegion, hashVoxelSeed, hoehlenfundAt, nestAt, terrainShift } from '@brett-und-blatt/welt3d/light';
import { dungeonOrt, dungeonTruhe } from './dungeon';

/*
 * Höhlen und Dungeons auf der großen Karte: nur, was man selbst gefunden hat. Höhlenfunde kommen aus der Merkliste der
 * genommenen Funde (nur an schon erkundeten Stellen dieses Kartenbuchs), Dungeons merkt sich das Gerät, sobald man an
 * ihrem Eingang stand oder drin war. Rein bis auf die zwei kleinen localStorage-Zugriffe.
 */

export const DUNGEONS_KEY = 'brett-und-blatt:karte-dungeons';
/** Breite einer Dungeon-Region in Blöcken (wie in `welt3d/voxel/dungeons.ts`). */
const REGION = 64;
/** So nah am Eingang gilt ein Dungeon als gesehen. */
export const ENTRANCE_REACH = 14;

/** Die Region (`rx,rz`) des Dungeons, den man an dieser Stelle entdeckt, sonst `null`. */
export function dungeonEntdeckt(gen: number, seed: string, pos: readonly [number, number, number]): string | null {
  if (gen !== 3) return null;
  const hash = hashVoxelSeed(seed);
  const inside = dungeonOrt(gen, pos, hash);
  if (inside) return inside.plan.region.join(',');
  const rx0 = Math.floor(pos[0] / REGION);
  const rz0 = Math.floor(pos[2] / REGION);
  for (let rz = rz0 - 1; rz <= rz0 + 1; rz += 1) {
    for (let rx = rx0 - 1; rx <= rx0 + 1; rx += 1) {
      const plan = dungeonInRegion(rx, rz, hash);
      if (!plan) continue;
      const [x, y, z] = plan.eingang;
      if (Math.hypot(x + 0.5 - pos[0], z + 0.5 - pos[2]) <= ENTRANCE_REACH && Math.abs(y - pos[1]) <= 8) return plan.region.join(',');
    }
  }
  return null;
}

function read(): Record<string, string[]> {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(DUNGEONS_KEY) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v ?? {}).map(([k, list]) => [k, Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(-200) : []]));
  } catch {
    return {};
  }
}

export const loadDungeons = (world: string): string[] => read()[world] ?? [];

export function saveDungeons(world: string, list: readonly string[]): void {
  try {
    const all = read();
    if (list.length > 0) all[world] = [...list];
    else delete all[world];
    globalThis.localStorage?.setItem(DUNGEONS_KEY, JSON.stringify(all));
  } catch {
    // Speicher gesperrt: gilt bis zum Neuladen
  }
}

const COLOR = { dungeon: '#8b4bc8', hoehle: '#8a7a68', nest: '#e8841c' } as const;

export function kartenFunde(options: {
  gen: number;
  seed: string;
  /** Merkliste der genommenen Funde (`landschaften.ts`). */
  funde: readonly string[];
  /** Gemerkte Dungeon-Regionen dieser Welt. */
  dungeons: readonly string[];
  tile: (cx: number, cz: number) => TerrainTile | undefined;
}): FullMapMarker[] {
  const { gen, seed, funde, dungeons, tile } = options;
  if (gen < 2) return [];
  const hash = hashVoxelSeed(seed);
  const regions = new Set(gen === 3 ? dungeons : []);
  const out: FullMapMarker[] = [];
  for (const key of funde) {
    if (!key.startsWith(`${seed}|`)) continue;
    const pos = key.slice(seed.length + 1).split(',').map(Number) as [number, number, number];
    if (pos.length !== 3 || !pos.every(Number.isFinite)) continue;
    const [x, y, z] = pos;
    const known = tile(Math.floor(x / 16), Math.floor(z / 16));
    if (!known) continue;
    const truhe = dungeonTruhe(gen, pos, hash);
    if (truhe) {
      regions.add(truhe.region.join(','));
      continue;
    }
    const nest = gen === 3 && nestAt(x, y, z, hash);
    if (!nest && !hoehlenfundAt(x, y, z, hash, terrainShift(gen as 2 | 3))) continue;
    out.push({ id: `fund-${key}`, group: 'funde', icon: nest ? 'fund' : 'hoehle', color: nest ? COLOR.nest : COLOR.hoehle, x: x + 0.5, y, z: z + 0.5, label: nest ? 'Nest' : 'Höhlenfund' });
  }
  for (const region of regions) {
    const [rx, rz] = region.split(',').map(Number) as [number, number];
    const plan = dungeonInRegion(rx, rz, hash);
    if (!plan) continue;
    const [x, y, z] = plan.eingang;
    out.push({ id: `dungeon-${region}`, group: 'funde', icon: 'dungeon', color: COLOR.dungeon, x: x + 0.5, y, z: z + 0.5, label: DUNGEON_NAMES[plan.thema] });
  }
  return out;
}
