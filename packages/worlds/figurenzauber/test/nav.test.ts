import { describe, expect, it } from 'vitest';
import { BURG_LICHTENSTEIN, FZ_REACH, FZ_MAPS, TEST_MAP, distance, nearestNode, navOf, route, supported, walkClear, type FzMap, type Vec3 } from '../src';

/** Punkte entlang der Kante, etwa alle 25 cm. */
function along(a: Vec3, b: Vec3): Vec3[] {
  const n = Math.max(1, Math.ceil(distance(a, b) / 0.25));
  return Array.from({ length: n + 1 }, (_, i): Vec3 => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n]);
}

const goals = (map: FzMap): Vec3[] => [...map.seals.map((s) => s.pos), ...(map.winches ?? []).map((w) => w.pos), map.exit.pos];

describe.each(FZ_MAPS.map((m) => [m.name, m] as const))('Wegpunkte: %s', (_name, map) => {
  const nav = navOf(map);

  it('jede Kante ist frei von Wänden', () => {
    const blocked = nav.edges.filter((e) => !walkClear(nav.nodes[e.a]!, nav.nodes[e.b]!, map.solids));
    expect(blocked.map((e) => `${e.a}-${e.b}`)).toEqual([]);
  });

  it('Laufkanten haben durchgehend Boden unter sich', () => {
    const holes = nav.edges
      .filter((e) => e.kind === 'walk')
      .flatMap((e) => along(nav.nodes[e.a]!, nav.nodes[e.b]!).filter((p) => !supported(p, map.solids)).map((p) => `${e.a}-${e.b} bei ${p.map((v) => v.toFixed(2))}`));
    expect(holes.slice(0, 8)).toEqual([]);
  });

  it('nur gekennzeichnete Kanten führen durch Türen und das Tor', () => {
    const gates = [...(map.doors ?? []).map((d) => ({ id: d.id, box: d.box })), { id: 'ausgang', box: map.exit.gate }];
    for (const e of nav.edges) {
      for (const g of gates) if (e.door !== g.id) expect(walkClear(nav.nodes[e.a]!, nav.nodes[e.b]!, [g.box]), `${e.a}-${e.b} durch ${g.id}`).toBe(true);
    }
  });

  it('von jedem Startplatz führt ein Weg zu allen Siegeln, Winden und zum Ausgang', () => {
    for (const spawn of map.spawns) {
      const start = nearestNode(nav, spawn, (p) => walkClear(spawn, p, map.solids));
      expect(walkClear(spawn, nav.nodes[start]!, map.solids), spawn.join()).toBe(true);
      for (const goal of goals(map)) {
        const node = nearestNode(nav, goal);
        expect(distance(nav.nodes[node]!, goal), goal.join()).toBeLessThanOrEqual(node && goal === map.exit.pos ? map.exit.radius : FZ_REACH);
        expect(route(nav, start, node), `${start} -> ${node}`).not.toBeNull();
      }
    }
  });
});

describe('Wegpunkte', () => {
  it('decken beide Karten ab', () => {
    expect(navOf(BURG_LICHTENSTEIN)).not.toBe(navOf(TEST_MAP));
    expect(Object.keys(navOf(TEST_MAP).nodes).length).toBeGreaterThan(5);
  });
});
