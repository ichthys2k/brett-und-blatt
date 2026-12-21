import {
  createFlatNavGrid,
  createNavAgent,
  navAgentPose,
  setNavMode,
  stepNavAgent,
  type NavAgent,
  type NavAgentPose,
  type NavGrid,
  type Vec3,
} from '@brett-und-blatt/welt3d/light';
import { ISLAND_GRID_SIZE, TILE_SIZE, buildingSpecById, cellsOfPlacement } from './catalog';
import type { PlacedBuilding } from './village';

/*
 * Pilot der Wegfindung (#2110): Dorfgäste in „Brezelbach 3D“, die über die Insel wandern oder dem Spieler folgen.
 * Reine Logik; gerechnet wird nur bei der Raumleitung, die anderen bekommen die Posen (`NavAgentPose`).
 * Die Insel ist 16 × 16 Felder à 2 m; das Raster teilt jedes Feld in 2 × 2, damit Wege an Häusern enger anliegen.
 */

export const GUEST_SUBDIVISION = 2;
export const MAX_GUESTS = 6;

const CELLS = ISLAND_GRID_SIZE * GUEST_SUBDIVISION;
const HALF = (ISLAND_GRID_SIZE * TILE_SIZE) / 2;

/** Raster aus den aufgestellten Gebäuden: begehbare Dekoration (Wege, Blumen) sperrt nicht, feste Bauwerke schon. */
export function buildIslandNavGrid(items: readonly PlacedBuilding[]): NavGrid {
  const blocked = new Set<number>();
  for (const item of items) {
    const spec = buildingSpecById(item.typeId);
    if (!spec || spec.walkable) continue;
    for (const [gx, gz] of cellsOfPlacement(item.gx, item.gz, spec, item.rot)) {
      for (let dz = 0; dz < GUEST_SUBDIVISION; dz += 1)
        for (let dx = 0; dx < GUEST_SUBDIVISION; dx += 1) blocked.add((gz * GUEST_SUBDIVISION + dz) * CELLS + gx * GUEST_SUBDIVISION + dx);
    }
  }
  return createFlatNavGrid([CELLS, CELLS], (x, z) => blocked.has(z * CELLS + x), {
    cellSize: TILE_SIZE / GUEST_SUBDIVISION,
  });
}

/** Weltposition (Insel um 0, 0) → Rasterposition und zurück: das Raster beginnt in der Inselecke. */
export const islandToGrid = (p: Vec3): Vec3 => [p[0] + HALF, p[1], p[2] + HALF];
export const gridToIsland = (p: Vec3): Vec3 => [p[0] - HALF, p[1], p[2] - HALF];

export interface IslandGuests {
  grid: NavGrid;
  agents: NavAgent[];
}

export function createIslandGuests(items: readonly PlacedBuilding[], count: number, rand: () => number): IslandGuests {
  const grid = buildIslandNavGrid(items);
  const agents: NavAgent[] = [];
  const n = Math.max(0, Math.min(MAX_GUESTS, Math.floor(count)));
  for (let i = 0; i < n; i += 1) {
    const probe: Vec3 = [rand() * CELLS * grid.cellSize, 0, rand() * CELLS * grid.cellSize];
    const cell = grid.nearestWalkable(probe, CELLS);
    if (!cell) continue;
    agents.push(createNavAgent(`gast-${i + 1}`, grid.centerOf(...cell), 'wander'));
  }
  return { grid, agents };
}

/** Bauwerke haben sich geändert: Raster neu aufbauen; Gäste, die nun in einem Gebäude stehen, rücken ans nächste freie Feld. */
export function refreshIslandGuests(guests: IslandGuests, items: readonly PlacedBuilding[]): void {
  guests.grid = buildIslandNavGrid(items);
  for (const a of guests.agents) {
    const [cx, cy, cz] = guests.grid.cellOf(a.pos);
    if (guests.grid.isWalkable(cx, cy, cz)) continue;
    const cell = guests.grid.nearestWalkable(a.pos, CELLS);
    if (cell) a.pos = guests.grid.centerOf(...cell);
    setNavMode(a, a.mode, a.target);
  }
}

/**
 * Ein Schritt für alle Gäste. `followers` folgen dem Spieler (Standort in Inselkoordinaten), die übrigen wandern.
 * Gäste weichen einander und den Spielern aus (`players`, Inselkoordinaten).
 */
export function stepIslandGuests(
  guests: IslandGuests,
  dt: number,
  rand: () => number,
  players: readonly Vec3[],
  followTarget: Vec3 | null = null,
): NavAgentPose[] {
  const playersGrid = players.map(islandToGrid);
  const follow = followTarget ? islandToGrid(followTarget) : null;
  for (const a of guests.agents) {
    const mode = follow && a.id === guests.agents[0]?.id ? 'follow' : 'wander';
    if (a.mode !== mode) setNavMode(a, mode);
    const others = [...playersGrid, ...guests.agents.filter((o) => o !== a).map((o) => o.pos)];
    stepNavAgent(a, { grid: guests.grid, dt, rand, followTarget: follow, others });
  }
  return guests.agents.map((a) => {
    const pose = navAgentPose(a);
    return { ...pose, pos: gridToIsland(pose.pos) };
  });
}
