import { beforeAll, describe, expect, it } from 'vitest';

import { aloft } from '../src/map';
import {
  ACHALM, GRAUKARTE_1KM, LICHTENSTEIN, TICK_HZ, URACHER_KESSEL, PICKUP_REACH,
  blockedAt, buildingsOf, canReach, climbable, createRound, heightAt, itemHeight, stepRound, withBuilding, zoneAt,
  type MapSpec, type ModeId, type Vec2,
} from '../src';
import type { Building } from '../src/bau/orte';
import { wayThrough } from '../src/bau/wege';
import { loadAchalm, loadLichtenstein, loadUrach } from './hoehen';

beforeAll(async () => {
  await loadUrach();
  await loadAchalm();
  await loadLichtenstein();
});

/** Rasterweite (m), in der die ganze Karte abgelaufen wird. */
const GRID = 2;

/** Alles, was man vom ersten Lagerfeuer aus zu Fuß erreicht, nach den Regeln des Laufens. */
function walkable(map: MapSpec): { near: (p: Vec2, r: number) => Vec2[]; share: number } {
  const [w, h] = [Math.floor(map.size / GRID), Math.floor((map.depth ?? map.size) / GRID)];
  const at = (k: number): Vec2 => ({ x: ((k % w) + 0.5) * GRID - map.size / 2, z: (Math.floor(k / w) + 0.5) * GRID - (map.depth ?? map.size) / 2 });
  const cell = (p: Vec2): [number, number] => [Math.floor((p.x + map.size / 2) / GRID), Math.floor((p.z + (map.depth ?? map.size) / 2) / GRID)];
  const seen = new Uint8Array(w * h);
  const [si, sj] = cell(map.campfires[0]!);
  const queue = [sj * w + si + 1];
  seen[queue[0]!] = 1;
  let count = 0;
  while (queue.length) {
    const k = queue.pop()!;
    const a = at(k);
    count += 1;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [i, j] = [(k % w) + di, Math.floor(k / w) + dj];
      const m = j * w + i;
      if (i < 0 || j < 0 || i >= w || j >= h || seen[m]) continue;
      const b = at(m);
      if (!climbable(map, a.x, a.z, b.x, b.z) || blockedAt(map, [], b.x, b.z)) continue;
      seen[m] = 1;
      queue.push(m);
    }
  }
  const near = (p: Vec2, r: number): Vec2[] => {
    const [ci, cj] = cell(p);
    const n = Math.ceil(r / GRID);
    const out: Vec2[] = [];
    for (let j = Math.max(0, cj - n); j <= Math.min(h - 1, cj + n); j += 1) for (let i = Math.max(0, ci - n); i <= Math.min(w - 1, ci + n); i += 1) if (seen[j * w + i]) out.push(at(j * w + i));
    return out.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) <= r);
  };
  return { near, share: count / (w * h) };
}

type Spot = Vec2 & { y?: number };

/** Kommt jemand von den begehbaren Punkten in die Nähe und von dort mit den Händen an den Fund? */
function reachable(map: MapSpec, ground: ReturnType<typeof walkable>, item: Spot): boolean {
  if (ground.near(item, PICKUP_REACH).some((p) => canReach(map, { ...p, y: heightAt(map, p.x, p.z) }, item))) return true;
  const b: Building | null = zoneAt(map, item.x, item.z);
  if (!b) return false;
  const goal = { x: item.x, z: item.z, y: itemHeight(map, item) };
  const outside = ground.near({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 3)
    .filter((p) => zoneAt(map, p.x, p.z) === b && (p.x < b.x0 - 0.5 || p.x > b.x1 + 0.5 || p.z < b.z0 - 0.5 || p.z > b.z1 + 0.5));
  const step = Math.max(1, Math.floor(outside.length / 12));
  return outside.some((p, i) => {
    if (i % step) return false;
    const end = wayThrough(map, b, { ...p, y: heightAt(map, p.x, p.z) }, goal)?.at(-1);
    return end !== undefined && Math.hypot(end.x - item.x, end.z - item.z) <= PICKUP_REACH && canReach(map, end, item);
  });
}

const name = (p: Spot): string => `${p.x.toFixed(1)}/${p.z.toFixed(1)}${p.y === undefined ? '' : `/${p.y.toFixed(1)}`}`;

describe('Funde liegen nur, wo man sie aufheben kann', () => {
  for (const map of [URACHER_KESSEL, ACHALM, LICHTENSTEIN, GRAUKARTE_1KM]) {
    it(`${map.name ?? map.id}: jeder Fundplatz der Bauten und alle Funde aus 24 Startwerten`, { timeout: 60_000 }, () => {
      const ground = walkable(map);
      expect(ground.share).toBeGreaterThan(0.9);
      const spots = buildingsOf(map).flatMap((b) => b.loot);
      // Was oben auf einem Parcours liegt, holt man nur kletternd (`parcours.test.ts`).
      expect(spots.filter((l) => !aloft(map, l.x, l.y, l.z) && !reachable(map, ground, l)).map(name), 'Fundplätze').toEqual([]);
      const known = new Set(spots.map(name));
      const bad = new Set<string>();
      let free = 0;
      for (let i = 0; i < 24; i += 1) {
        const s = createRound({ seed: `funde-${i}`, squadSize: 1, slots: map.rules?.slots?.at(-1) ?? (i % 2 ? 32 : 16), map, mode: (['klassisch', 'kurz'] satisfies ModeId[])[i % 2]! });
        for (const item of s.items) {
          if (known.has(name({ x: item.x, z: item.z, y: itemHeight(map, item) }))) continue;
          free += 1;
          if (!reachable(map, ground, item)) bad.add(`${s.seed}: ${name(item)}`);
        }
      }
      expect(free).toBeGreaterThan(500);
      expect([...bad]).toEqual([]);
    });
  }

  it('ein verplanter Platz in einer Mauer bekommt keinen Fund', () => {
    const base: MapSpec = { id: 'mauer', size: 1000, places: [{ id: 'pruefung', name: 'Haus', class: 'hot', x: 0, z: 0, r: 40 }], obstacles: [], campfires: [], trees: [] };
    const map = withBuilding(base, 'huette', 0, 0);
    const wall = { x: buildingsOf(map)[0]!.x0 + 0.5, z: 1.8, y: 0.06 };
    expect(blockedAt(map, [], wall.x, wall.z)).toBe(true);
    (buildingsOf(map)[0] as { loot: Building['loot'] }).loot = [wall];
    for (let i = 0; i < 10; i += 1) expect(createRound({ seed: `mauer-${i}`, squadSize: 1, slots: 2, map }).items.some((l) => l.x === wall.x && l.z === wall.z)).toBe(false);
  });

  it('der Ballon legt nichts in eine Wand', () => {
    const map = withBuilding({ id: 'ballonwiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 300, z: 300, r: 40 }], obstacles: [], campfires: [], trees: [] }, 'huette', 0, 0);
    const s = createRound({ seed: 'ballon', squadSize: 1, slots: 2, map });
    s.phase = 'play';
    s.items = [];
    // Knapp vor der Südwand: Ein Platz neben dem Korb läge darin.
    s.drops = [{ id: 0, x: 2.2, z: buildingsOf(map)[0]!.z1 + 0.4, at: 0, state: 'falling', t: 0.01 }];
    for (let i = 0; i < TICK_HZ && s.items.length === 0; i += 1) stepRound(s);
    expect(s.items).toHaveLength(4);
    expect(s.items.filter((l) => blockedAt(map, [], l.x, l.z)).map(name)).toEqual([]);
  });
});
