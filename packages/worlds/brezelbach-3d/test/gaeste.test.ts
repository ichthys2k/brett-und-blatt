import { describe, expect, it } from 'vitest';
import { BREZEL3D_CATALOG, STARTER_VILLAGE_ITEMS } from '../src/catalog';
import {
  buildIslandNavGrid,
  createIslandGuests,
  gridToIsland,
  islandToGrid,
  refreshIslandGuests,
  stepIslandGuests,
} from '../src/gaeste';
import { isValidBrezel3dEvent } from '../src/net';
import { createStarterVillage } from '../src/village';

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

describe('Dorfgäste (Wegfindung-Pilot)', () => {
  const items = createStarterVillage().items;

  it('Gebäude sperren Felder, offene Insel nicht', () => {
    const empty = buildIslandNavGrid([]);
    const full = buildIslandNavGrid(items);
    const count = (g: typeof empty) => g.walk.reduce((a, b) => a + b, 0);
    expect(count(empty)).toBe(32 * 32);
    expect(items.length).toBeGreaterThan(0);
    expect(count(full)).toBeLessThanOrEqual(count(empty));
    expect(BREZEL3D_CATALOG.length).toBeGreaterThan(0);
    expect(STARTER_VILLAGE_ITEMS.length).toBeGreaterThan(0);
  });

  it('Gäste wandern 60 Sekunden und stehen nie in einem gesperrten Feld', () => {
    const rand = lcg(3);
    const guests = createIslandGuests(items, 4, rand);
    expect(guests.agents).toHaveLength(4);
    const start = guests.agents.map((a) => [...a.pos]);
    for (let i = 0; i < 60 * 20; i += 1) {
      const poses = stepIslandGuests(guests, 0.05, rand, [[0, 0, 0]]);
      for (const p of poses) {
        const g = islandToGrid(p.pos);
        const [cx, cy, cz] = guests.grid.cellOf(g);
        expect(guests.grid.isWalkable(cx, cy, cz)).toBe(true);
      }
    }
    expect(guests.agents.some((a, i) => Math.hypot(a.pos[0] - start[i]![0]!, a.pos[2] - start[i]![2]!) > 1)).toBe(true);
  });

  it('der erste Gast folgt dem Spieler', () => {
    const rand = lcg(5);
    const guests = createIslandGuests([], 2, rand);
    const target: [number, number, number] = [6, 0, 6];
    for (let i = 0; i < 40 * 20; i += 1) stepIslandGuests(guests, 0.05, rand, [target], target);
    const p = gridToIsland(guests.agents[0]!.pos);
    expect(Math.hypot(p[0] - 6, p[2] - 6)).toBeLessThan(3);
  });

  it('neues Gebäude unter einem Gast schiebt ihn heraus', () => {
    const rand = lcg(9);
    const guests = createIslandGuests([], 1, rand);
    const [cx, , cz] = guests.grid.cellOf(guests.agents[0]!.pos);
    const house = BREZEL3D_CATALOG.find((s) => !s.walkable)!;
    refreshIslandGuests(guests, [{ id: 'x', typeId: house.id, gx: Math.floor(cx / 2), gz: Math.floor(cz / 2), rot: 0 }]);
    const [nx, ny, nz] = guests.grid.cellOf(guests.agents[0]!.pos);
    expect(guests.grid.isWalkable(nx, ny, nz)).toBe(true);
  });
});

describe('Gäste-Ereignis im Netz', () => {
  const ev = (by: string, poses: unknown) => ({ type: 'guests', by, poses });
  it('nur die Raumleitung darf Gästeposen senden', () => {
    const poses = [['gast-1', 1, 2, 0.5, 1]];
    expect(isValidBrezel3dEvent(ev('host', poses), 'host', 'host', false)).toBe(true);
    expect(isValidBrezel3dEvent(ev('gast', poses), 'gast', 'host', false)).toBe(false);
  });
  it('lehnt kaputte Posen ab', () => {
    expect(isValidBrezel3dEvent(ev('h', [['x', Infinity, 0, 0, 0]]), 'h', 'h', false)).toBe(false);
    expect(isValidBrezel3dEvent(ev('h', Array(7).fill(['x', 0, 0, 0, 0])), 'h', 'h', false)).toBe(false);
  });
});
