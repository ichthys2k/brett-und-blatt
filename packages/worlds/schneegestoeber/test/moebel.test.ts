import { describe, expect, it } from 'vitest';

import { FIGURE_RADIUS, blockedAt, buildingsOf, createRound, floorAt, heightAt, withBuilding, type KitId, type MapSpec } from '../src';
import { moveStep } from '../src/sim';
import { WALK_SPEED } from '../src/tuning';

/*
 * Möbel und Mauern lassen keine Taschen: Von jeder Stelle, an der eine Figur stehen kann, kommt sie nach draußen. Eine Lücke, die genau
 * so breit ist wie die Figur, hielte sie fest, weil sie sich darin nicht mehr quer bewegen kann.
 */

const WIESE: MapSpec = { id: 'moebelwiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 300, z: 300, r: 40 }], obstacles: [], campfires: [], trees: [] };
const GRID = 0.15;
const DIRS = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }] as const;

interface Spot {
  x: number;
  y: number;
  z: number;
}

/** Stellen, von denen eine Figur mit den Schritten der Regeln (`moveStep`) nicht hinausfindet. */
function traps(kit: KitId): string[] {
  const map = withBuilding(WIESE, kit, 0, 0);
  const b = buildingsOf(map)[0]!;
  const s = createRound({ seed: 'moebel', squadSize: 1, slots: 2, map });
  const base = structuredClone(s.figures[0]!);
  const good = new Set<string>();
  const stuck = new Set<string>();
  const keyOf = (p: Spot) => `${Math.round(p.x / GRID)}/${Math.round(p.z / GRID)}/${Math.round(p.y * 4)}`;
  const outside = (p: Spot) => p.x < b.x0 - 0.8 || p.x > b.x1 + 0.8 || p.z < b.z0 - 0.8 || p.z > b.z1 + 0.8;
  const next = (p: Spot, move: { x: number; z: number }): Spot => {
    // Schon im Lauf: Aus dem Stand käme ein Schritt wegen des Anlaufs kaum eine Rasterzelle weit.
    const f = { ...base, ...p, state: 'up' as const, bar: [], motion: { vx: move.x * WALK_SPEED, vy: 0, vz: move.z * WALK_SPEED } };
    moveStep(s, f, { move });
    return { x: f.x, y: f.y, z: f.z };
  };
  const caught = new Set<string>();
  const report = (p: Spot) => void caught.add(`${(p.x - b.x).toFixed(1)}/${(p.z - b.z).toFixed(1)} auf ${p.y.toFixed(1)}`);
  /** Rührt sich die Figur in keine Richtung mehr, auch nicht nach einer Sekunde? */
  const fixed = (p: Spot): boolean =>
    DIRS.every((d) => {
      let q = p;
      for (let i = 0; i < 20; i += 1) q = next(q, d);
      return Math.hypot(q.x - p.x, q.z - p.z) < 0.05;
    });
  const leaves = (start: Spot): boolean => {
    const seen = new Set([keyOf(start)]);
    const queue = [start];
    while (queue.length) {
      const p = queue.pop()!;
      if (outside(p) || good.has(keyOf(p))) {
        for (const k of seen) good.add(k);
        return true;
      }
      if (fixed(p)) report(p);
      for (const d of DIRS) {
        const q = next(p, d);
        const key = keyOf(q);
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push(q);
      }
    }
    // Alles, was von hier erreichbar ist, führt auch nicht hinaus.
    for (const k of seen) stuck.add(k);
    return false;
  };
  for (let x = b.x0 - 0.5; x < b.x1 + 0.5; x += GRID) {
    for (let z = b.z0 - 0.5; z < b.z1 + 0.5; z += GRID) {
      for (let from = heightAt(map, x, z) + 0.4; from < 12.5; from += 0.8) {
        const p = { x, z, y: floorAt(map, x, z, from) };
        if (Math.abs(p.y - from) > 0.81 || blockedAt(map, [], x, z, FIGURE_RADIUS, false, p.y) || good.has(keyOf(p))) continue;
        if (stuck.has(keyOf(p)) || !leaves(p)) report(p);
      }
    }
  }
  return [...caught];
}

describe('Möbel und Mauern', () => {
  it.each(['huette', 'scheune', 'fachwerk', 'turm', 'ruine', 'hoehle', 'wasserfall', 'gasthof', 'haeusle', 'burgrest', 'pferch', 'schloss', 'quelle', 'geruest', 'sprungturm'] as const)('%s: nirgends sitzt eine Figur fest', (kit) => {
    expect(traps(kit).slice(0, 12)).toEqual([]);
    // Das Schloss hat die meisten Stellen; jeder Schritt läuft durch den Bewegungskern.
  }, 240_000);
});
