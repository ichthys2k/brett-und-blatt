import { describe, expect, it } from 'vitest';
import { RoadNet, alignment, type Road, type Spot, type TrackKind, type TrackPoint } from '../src';

const at = (x: number, z: number, y = 1000): Spot => ({ x: x * 100, z: z * 100, y });

function road(kind: TrackKind, points: [number, number, number?][], extra: Partial<TrackPoint> = {}): Road {
  const made = alignment({ format: 1, kind, points: points.map(([x, z, y = 1000]) => ({ ...at(x, z, y), radius: 2_000, ...extra })) });
  if (!made.ok) throw new Error(JSON.stringify(made.issues));
  return { kind, line: made.value };
}

const used = (net: RoadNet, from: Spot, to: Spot, vehicle: 'donkey' | 'coach' = 'donkey') => {
  const route = net.route(from, to, vehicle);
  return route && [...new Set(route.points.slice(1).map((p) => p.on))];
};

describe('Straßennetz', () => {
  it('geht ohne Wege geradeaus über die Wiese', () => {
    // 139 m mit 139 cm/s sind 100 s.
    expect(new RoadNet([]).route(at(0, 0), at(139, 0), 'donkey')).toMatchObject({ ticks: 2_000, points: [{ on: null }, { on: null }] });
    expect(new RoadNet([]).route(at(0, 0), at(139, 0), 'coach')).toBeNull();
  });

  it('nimmt den Umweg über die Straße, wenn er schneller ist, sonst nicht', () => {
    const detour = (z: number) => new RoadNet([road('road', [[0, 0], [0, z], [200, z], [200, 0]])]);
    expect(used(detour(60), at(0, 0), at(200, 0))).toContain('road');
    expect(used(detour(600), at(0, 0), at(200, 0))).toEqual([null]);
  });

  it('rechnet schnelleren Belag schneller', () => {
    const ticks = (kind: TrackKind) => new RoadNet([road(kind, [[0, 0], [300, 0]])]).route(at(0, 0), at(300, 0), 'donkey')!.ticks;
    expect(ticks('road')).toBeLessThan(ticks('path'));
    expect(ticks('path')).toBeLessThan(ticks('trail'));
    expect(ticks('trail')).toBeLessThan(new RoadNet([]).route(at(0, 0), at(300, 0), 'donkey')!.ticks);
  });

  it('wechselt an Kreuzungen und Enden, auch mit dem Wagen', () => {
    const net = new RoadNet([road('road', [[0, 0], [100, 0]]), road('path', [[50, 0], [50, 80]])]);
    expect(used(net, at(0, 0), at(50, 80), 'coach')).toEqual(['road', 'path']);
    // Eine Brücke darüber ist keine Kreuzung.
    const over = new RoadNet([road('road', [[0, 0], [100, 0]]), road('road', [[50, -40, 1600], [50, 40, 1600]])]);
    expect(over.route(at(0, 0), at(50, 40, 1600), 'coach')).toBeNull();
  });

  it('lädt einen Wagen nur dicht am Weg', () => {
    const net = new RoadNet([road('road', [[0, 0], [100, 0]])]);
    expect(net.route(at(0, 6), at(100, 0), 'coach')).not.toBeNull();
    expect(net.route(at(0, 12), at(100, 0), 'coach')).toBeNull();
  });

  it('meidet, was im Weg ist', () => {
    // Ein Bach bei x = 50, nur die Brücke auf der Straße führt hinüber.
    const open = (a: Spot, b: Spot) => (a.x - 5_000) * (b.x - 5_000) > 0;
    expect(new RoadNet([], open).route(at(0, 0), at(100, 0), 'donkey')).toBeNull();
    const net = new RoadNet([road('trail', [[0, 20], [100, 20]], { build: 'bridge' })], open);
    expect(net.route(at(0, 20), at(100, 20), 'donkey')).not.toBeNull();
  });

  it('zählt die Steigung in jeder Richtung für sich und rechnet jede Route nur einmal', () => {
    const net = new RoadNet([road('road', [[0, 0, 1000], [200, 0, 2000]])]);
    const up = net.route(at(0, 0, 1000), at(200, 0, 2000), 'donkey')!;
    const down = net.route(at(200, 0, 2000), at(0, 0, 1000), 'donkey')!;
    expect(up.ticks).toBeGreaterThan(down.ticks);
    expect(net.route(at(0, 0, 1000), at(200, 0, 2000), 'donkey')).toBe(up);
  });

  it('bleibt bei großen Netzen schnell', () => {
    // 20 Straßen zu 500 m im Gitter: 10 km mit Kreuzungen.
    const roads = Array.from({ length: 10 }, (_, i) => [road('road', [[0, i * 50], [500, i * 50]]), road('path', [[i * 50, 0], [i * 50, 500]])]).flat();
    let start = performance.now();
    const net = new RoadNet(roads);
    const build = performance.now() - start;
    start = performance.now();
    for (const vehicle of ['donkey', 'coach'] as const) expect(net.route(at(0, 0), at(450, 450), vehicle)).not.toBeNull();
    console.log(`Netz: ${net.size} Haltepunkte, gebaut in ${build.toFixed(0)} ms, 2 Routen in ${(performance.now() - start).toFixed(0)} ms`);
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});
