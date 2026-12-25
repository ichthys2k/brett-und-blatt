import { beforeAll, describe, expect, it } from 'vitest';
import { PATH_HALF, WALK_SPEED } from '../src/tuning';

import {
  DT, GLIDER_COOLDOWN, HEIGHT_SCALE, MAX_SLOPE, SECTION_PLACES, SECTION_PLACES_LARGE, SECTION_SIZE, SECTION_SIZE_LARGE, STORM_STEPS, TICK_HZ, TILE_SIZES, URACHER_KESSEL,
  botInputs, buildTile, chooseArea, chooseTiles, createBots, createRound, findWay, gliderLanding, glideRange, heightAt, inArea, nearPath, outsideZone, reliefOf,
  reliefPixels, rootTiles, sightLine, slopeAt, stepRound, tileName, viewFor,
  type Figure, type Inputs, type MapSpec, type RoundState,
} from '../src';
import { loadUrach } from './hoehen';

const map = URACHER_KESSEL;
beforeAll(loadUrach);

/** Ein runder Berg auf flacher Wiese: am Fuß flach, an den Flanken steiler als erlaubt. */
const HILL: MapSpec = { id: 'berg', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 0, z: 0, r: 40 }], obstacles: [], campfires: [], hills: [{ x: 0, z: 0, r: 60, h: 60 }] };

const run = (s: RoundState, seconds: number, inputs: Inputs = {}): void => {
  for (let i = 0; i < Math.round(seconds * TICK_HZ) && s.phase !== 'over'; i += 1) stepRound(s, inputs);
};
const put = (s: RoundState, f: Figure, x: number, z: number): void => {
  Object.assign(f, { state: 'up', x, z, y: heightAt(s.map, x, z), glide: null });
};
function field(m: MapSpec, spots: readonly (readonly [number, number])[]): { s: RoundState; figures: Figure[] } {
  const s = createRound({ seed: 'gelaende', squadSize: 1, slots: spots.length, map: m });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  s.area = { x: 0, z: 0, w: m.size, d: m.depth ?? m.size };
  Object.assign(s.storm, { x: 0, z: 0, r: 9000 });
  s.figures.forEach((f, i) => put(s, f, ...spots[i]!));
  return { s, figures: s.figures };
}

/** Kante mit tiefem Grund davor: der erste Punkt am Rutschenfelsen, von dem es nach Norden hinuntergeht. */
function edge(): { x: number; z: number } {
  for (let z = 1450; z > 900; z -= 2) if (slopeAt(map, -2150, z).steep < 0.5 && gliderLanding(map, -2150, z, 0)) return { x: -2150, z };
  throw new Error('keine Kante gefunden');
}

describe('Höhenfeld', () => {
  it('liest die Kartendatei: 600 × 500 Werte, tiefster Punkt 0, gestaucht', () => {
    const f = reliefOf('urach-10m');
    expect([f.w, f.h, f.step]).toEqual([600, 500, 10]);
    expect(f.data.reduce((a, b) => Math.min(a, b))).toBe(0);
    expect(f.max).toBeCloseTo((792.5 - 409.3) * HEIGHT_SCALE, 0);
    // Bad Urach liegt auf 464 m, der Schlossberg rund 230 m darüber.
    expect(heightAt(map, 475, -175) / HEIGHT_SCALE + 409.3).toBeCloseTo(464, -1);
    expect(heightAt(map, -1045, -240)).toBeGreaterThan(heightAt(map, 475, -175) + 120);
  });

  it('fragt zwischen den Werten bilinear ab und bleibt am Rand gültig', () => {
    const f = reliefOf('urach-10m');
    const at = (i: number, j: number): number => f.data[j * f.w + i]!;
    const [i, j] = [321, 187];
    const [x, z] = [f.x0 + i * 10, f.z0 + j * 10];
    expect(heightAt(map, x, z)).toBeCloseTo(at(i, j), 3);
    expect(heightAt(map, x + 5, z)).toBeCloseTo((at(i, j) + at(i + 1, j)) / 2, 3);
    expect(heightAt(map, x + 5, z + 5)).toBeCloseTo((at(i, j) + at(i + 1, j) + at(i, j + 1) + at(i + 1, j + 1)) / 4, 3);
    expect(Number.isFinite(heightAt(map, 99999, -99999))).toBe(true);
  });

  it('der Spielstand bleibt JSON ohne Höhenwerte', () => {
    const s = createRound({ seed: 'json', squadSize: 1, slots: 16, map });
    expect(JSON.stringify(s).length).toBeLessThan(200_000);
    expect(heightAt((JSON.parse(JSON.stringify(s)) as RoundState).map, 0, 0)).toBe(heightAt(map, 0, 0));
  });
});

describe('Karte „Uracher Kessel“', () => {
  it('14 bis 18 Orte auf begehbarem Grund, alle drei Klassen, Feuer nicht am Hang', () => {
    expect(map.places.length).toBeGreaterThanOrEqual(14);
    expect(map.places.length).toBeLessThanOrEqual(18);
    expect(new Set(map.places.map((p) => p.class))).toEqual(new Set(['hot', 'town', 'village']));
    for (const p of map.places) expect(slopeAt(map, p.x, p.z).steep, p.name).toBeLessThan(0.25);
    for (const c of map.campfires) expect(slopeAt(map, c.x, c.z).steep, `Feuer ${c.x}/${c.z}`).toBeLessThan(0.3);
  });

  it('Wege verbinden Tal und Hochfläche und sind überall begehbar', () => {
    let rise = 0;
    for (const p of map.paths!) {
      for (let i = 0; i + 3 < p.length; i += 2) for (const k of [0, 0.5]) expect(slopeAt(map, p[i]! + (p[i + 2]! - p[i]!) * k, p[i + 1]! + (p[i + 3]! - p[i + 1]!) * k).steep).toBeLessThan(MAX_SLOPE);
      rise = Math.max(rise, Math.abs(heightAt(map, p[0]!, p[1]!) - heightAt(map, p.at(-2)!, p.at(-1)!)));
    }
    expect(rise).toBeGreaterThan(120);
  });

  it('jeder Ort ist von der Stadt aus zu Fuß erreichbar', () => {
    const town = map.places[0]!;
    for (const p of map.places.slice(1)) expect(findWay(map, town, p), p.name).not.toBeNull();
  });
});

describe('Bewegung im Gelände', () => {
  it('bergauf langsamer als bergab, auf dem Weg am schnellsten', () => {
    const walk = (x: number, z: number, dir: { x: number; z: number }): number => {
      const { s, figures } = field(map, [[x, z], [2000, 1150]]);
      run(s, 1, { 0: { move: dir } });
      return Math.hypot(figures[0]!.x - x, figures[0]!.z - z);
    };
    const free: MapSpec = { ...HILL, hills: [{ x: 0, z: 0, r: 300, h: 60 }] };
    const go = (sign: number): number => {
      const { s, figures } = field(free, [[150, 0], [-400, 400]]);
      run(s, 1, { 0: { move: { x: sign, z: 0 } } });
      return Math.abs(figures[0]!.x - 150);
    };
    expect(go(-1)).toBeLessThan(go(1) * 0.85);
    const [ax, az, bx, bz] = map.paths![1]!;
    const l = Math.hypot(bx! - ax!, bz! - az!);
    expect(walk(ax!, az!, { x: (bx! - ax!) / l, z: (bz! - az!) / l })).toBeGreaterThan(5.5);
  });

  it('ein Steilhang sperrt nach oben; wer auf ihm steht, rutscht hinunter', () => {
    const { s, figures } = field(HILL, [[70, 0], [-400, 400]]);
    const me = figures[0]!;
    run(s, 40, { 0: { move: { x: -1, z: 0 } } });
    expect(me.x).toBeGreaterThan(30);
    expect(me.y).toBeLessThan(25);
    put(s, me, 30, 0);
    expect(slopeAt(HILL, 30, 0).steep).toBeGreaterThan(MAX_SLOPE);
    const before = me.y;
    run(s, 10);
    expect(me.y).toBeLessThan(before - 5);
    expect(slopeAt(HILL, me.x, me.z).steep).toBeLessThanOrEqual(MAX_SLOPE + 0.02);
  });

  it('auf der flachen Karte bleibt das Tempo unverändert', () => {
    const { s, figures } = field({ ...HILL, hills: [] }, [[0, 0], [300, 0]]);
    // Nach dem kurzen Anlauf: in einer Sekunde genau das Lauftempo.
    run(s, 1, { 0: { move: { x: 1, z: 0 } } });
    const from = figures[0]!.x;
    run(s, 1, { 0: { move: { x: 1, z: 0 } } });
    expect(figures[0]!.x - from).toBeCloseTo(WALK_SPEED, 5);
  });
});

describe('Würfe und Sicht', () => {
  it('ein Wurf gegen den Hang endet am Hang und trifft dahinter niemanden', () => {
    const { s, figures } = field(HILL, [[-75, 0], [75, 0]]);
    let last = { x: 0, y: 0, z: 0 };
    stepRound(s, { 0: { throw: { yaw: Math.PI / 2, pitch: 0.1, power: 1 } } });
    expect(s.balls).toHaveLength(1);
    while (s.balls.length) {
      last = { ...s.balls[0]! };
      stepRound(s);
    }
    expect(last.x).toBeLessThan(-35);
    expect(last.y - heightAt(HILL, last.x, last.z)).toBeLessThan(2);
    expect(figures[1]!.warmth).toBe(3);
  });

  it('ein Rücken verdeckt die Sicht; wer hoch genug gleitet, ist zu sehen', () => {
    expect(sightLine(HILL, [], -70, 0, 70, 0, 1.5)).toBe(false);
    expect(sightLine(HILL, [], 70, -60, 70, 60, 1.5)).toBe(true);
    const { s, figures } = field(HILL, [[-70, 0], [70, 0]]);
    expect(viewFor(s, 0).others).toHaveLength(0);
    Object.assign(figures[1]!, { state: 'gliding', y: 200 });
    expect(viewFor(s, 0).others).toHaveLength(1);
  });

  it('auf dem Uracher Kessel verdeckt der Schlossberg das Tal dahinter', () => {
    expect(sightLine(map, [], -1400, -240, -700, -240, 1.5)).toBe(false);
    expect(sightLine(map, [], 475, -175, 520, -200, 1.5)).toBe(true);
  });
});

describe('Gleitflug', () => {
  it('reicht aus größerer Höhe weiter und endet auf Geländehöhe', () => {
    expect(glideRange(map, chooseArea('x', map, 16), 200)).toBeGreaterThan(glideRange(map, chooseArea('x', map, 16), 80));
    const s = createRound({ seed: 'gleiten', squadSize: 1, players: ['ich'], slots: 2, map });
    run(s, 5 + DT + 15);
    expect(s.ship.y).toBeGreaterThan(heightAt(map, s.ship.x, s.ship.z) + 30);
    run(s, DT, { 0: { jump: { x: s.ship.x + 150, z: s.ship.z } } });
    run(s, 40);
    const f = s.figures[0]!;
    expect(f.state).toBe('up');
    expect(f.y).toBeCloseTo(heightAt(map, f.x, f.z), 3);
  });

  it('gehaltener Stick: wer dauernd weit vorauslenkt, setzt trotzdem auf und schwebt nicht knapp über dem Boden', () => {
    const s = createRound({ seed: 'gleiten', squadSize: 1, players: ['ich'], slots: 2, map });
    run(s, 5 + DT + 15);
    const f = s.figures[0]!;
    run(s, DT, { 0: { jump: { x: s.ship.x + 400, z: s.ship.z } } });
    let [low, flown] = [0, 0];
    // Wie die Steuerung: alle 0,2 s ein Ziel weit voraus, auch wenn die Gleitweite längst verbraucht ist.
    for (let i = 0; i < 60 * TICK_HZ && f.state === 'gliding'; i += 1) {
      stepRound(s, i % 4 === 0 ? { 0: { jump: { x: f.x + 1000, z: f.z } } } : {});
      flown += DT;
      if (f.state === 'gliding' && f.y - heightAt(map, f.x, f.z) < 3) low += DT;
    }
    expect(f.state).toBe('up');
    expect(flown).toBeLessThan(45);
    expect(low).toBeLessThan(3);
  });

  it('Gleitschirm: Absprung nur an einer Kante, danach Pause', () => {
    const { x, z } = edge();
    const { s, figures } = field(map, [[x, z], [475, -175]]);
    const me = figures[0]!;
    me.bar[0] = { type: 'glider', rarity: 1, count: 1 };
    // Mit dem Rücken zur Kante passiert nichts.
    run(s, DT, { 0: { use: 0, look: Math.PI } });
    expect([me.state, me.gliderT]).toEqual(['up', 0]);
    const top = me.y;
    run(s, DT, { 0: { use: 0, look: 0 } });
    expect(me.state).toBe('gliding');
    run(s, 24);
    expect(me.state).toBe('up');
    expect(me.y).toBeLessThan(top - 25);
    expect(me.z).toBeLessThan(z - 40);
    expect(me.bar[0]?.type).toBe('glider');
    expect(me.gliderT).toBeGreaterThan(0);
    expect(me.gliderT).toBeLessThan(GLIDER_COOLDOWN);
  });
});

describe('Ausschnitt', () => {
  it('bis 16 Plätze ein zufälliges Quadrat mit mindestens vier Orten, darüber die ganze Karte', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i += 1) {
      const a = chooseArea(`a${i}`, map, 16);
      expect([a.w, a.d]).toEqual([SECTION_SIZE, SECTION_SIZE]);
      expect(Math.abs(a.x) + 1000).toBeLessThanOrEqual(3000);
      expect(Math.abs(a.z) + 1000).toBeLessThanOrEqual(2500);
      expect(map.places.filter((p) => inArea(a, p)).length).toBeGreaterThanOrEqual(SECTION_PLACES);
      seen.add(`${a.x}/${a.z}`);
    }
    expect(seen.size).toBeGreaterThan(30);
    expect(chooseArea('a', map, 16)).toEqual(chooseArea('a', map, 16));
    for (let i = 0; i < 30; i += 1) {
      const a = chooseArea(`a${i}`, map, 32);
      expect([a.w, a.d]).toEqual([SECTION_SIZE_LARGE, SECTION_SIZE_LARGE]);
      expect(Math.abs(a.x) + SECTION_SIZE_LARGE / 2).toBeLessThanOrEqual(3000);
      expect(Math.abs(a.z) + SECTION_SIZE_LARGE / 2).toBeLessThanOrEqual(2500);
      expect(map.places.filter((p) => inArea(a, p)).length).toBeGreaterThanOrEqual(SECTION_PLACES_LARGE);
    }
  });

  it('Funde, Sturmkreise und Route liegen im Ausschnitt; außerhalb stürmt es von Anfang an', () => {
    for (const seed of ['b1', 'b2', 'b3']) {
      const s = createRound({ seed, squadSize: 1, slots: 16, map });
      expect(s.items.every((i) => inArea(s.area, i))).toBe(true);
      expect(inArea(s.area, s.storm.next, s.storm.next.r - 1)).toBe(true);
      expect(inArea(s.area, { x: (s.ship.fx + s.ship.tx) / 2, z: (s.ship.fz + s.ship.tz) / 2 })).toBe(true);
      expect(outsideZone(s, { x: s.area.x, z: s.area.z })).toBe(false);
      expect(outsideZone(s, { x: s.area.x + 1001, z: s.area.z })).toBe(true);
      expect(s.storm.t).toBeCloseTo(STORM_STEPS[0]!.wait * s.storm.k);
    }
  });
});

describe('Geländenetz', () => {
  it('liefert für den scharfen Boden dieselben Höhen und den Abstand zum Wegrand statt fertiger Wegfarben', () => {
    const [ax, az] = [map.paths![0]![0]!, map.paths![0]![1]!];
    const [x0, z0] = [Math.floor(ax / 50) * 50, Math.floor(az / 50) * 50];
    const [plain, sharp] = [buildTile(map, x0, z0, 50), buildTile(map, x0, z0, 50, true)];
    expect(plain.layers).toBeUndefined();
    expect(sharp.positions).toEqual(plain.positions);
    let inside = 0;
    for (let i = 0; i < 441; i += 1) {
      const path = nearPath(map, sharp.positions[i * 3]!, sharp.positions[i * 3 + 2]!);
      const edge = sharp.layers![i * 2 + 1]!;
      expect(edge).toBeCloseTo(path ? Math.max(-12, PATH_HALF - path.d) : -12, 4);
      if (edge > 0) inside += 1;
      expect(Math.floor(sharp.layers![i * 2]!)).toBeLessThanOrEqual(64);
    }
    expect(inside).toBeGreaterThan(0);
  });

  it('Kacheln liegen auf dem Gelände; geteilt wird nur lückenlos', () => {
    const tile = buildTile(map, 400, -200, 50);
    for (let i = 0; i < 441; i += 40) expect(tile.positions[i * 3 + 1]).toBeCloseTo(heightAt(map, tile.positions[i * 3]!, tile.positions[i * 3 + 2]!), 3);
    const roots = rootTiles(map);
    const built = new Set(roots.map(tileName));
    const eye = { x: 475, y: 40, z: -175 };
    const area = (list: { level: number }[]): number => list.reduce((n, t) => n + TILE_SIZES[t.level]! ** 2, 0);
    const whole = area(roots);
    for (let i = 0; i < 40; i += 1) {
      const { show, missing } = chooseTiles(roots, eye, 33, Infinity, (t) => built.has(tileName(t)));
      expect(area(show)).toBe(whole);
      if (missing.length === 0) break;
      for (const t of missing.slice(0, 8)) built.add(tileName(t));
    }
    const { show } = chooseTiles(roots, eye, 33, Infinity, (t) => built.has(tileName(t)));
    expect(show.some((t) => t.level === TILE_SIZES.length - 1)).toBe(true);
    expect(show.length).toBeLessThan(160);
  });

  it('das Reliefbild ist nicht einfarbig', () => {
    const px = reliefPixels(map, 0, 0, 2000, 40);
    const greens = new Set<number>();
    for (let i = 0; i < px.length; i += 4) greens.add(px[i + 1]!);
    expect(greens.size).toBeGreaterThan(20);
  });
});

describe('Bots auf dem Uracher Kessel', () => {
  it('die Wegsuche meidet Steilhänge und nimmt von der Stadt auf die Hochfläche die Steige', () => {
    const way = findWay(map, map.places.find((p) => p.id === 'bad-urach')!, map.places.find((p) => p.id === 'hof-am-trauf')!)!;
    expect(way.length).toBeGreaterThan(30);
    for (const p of way) expect(slopeAt(map, p.x, p.z).steep).toBeLessThan(MAX_SLOPE);
    expect(way.filter((p) => nearPath(map, p.x, p.z)).length).toBeGreaterThan(way.length / 2);
  });

  it('wenige Squads landen nicht alle am selben Ort, auch wenn die Route kaum Orte erreicht', () => {
    for (const seed of ['lauf-4-11', 'lauf-4-16']) {
      const s = createRound({ seed, squadSize: 4, slots: 16, map });
      const bots = createBots(s);
      while (s.phase !== 'play' || s.phaseT < 16) stepRound(s, botInputs(s, bots));
      const leads = s.squads.map((q) => s.figures.find((f) => f.squad === q.id)!);
      for (const a of leads) for (const b of leads) if (a.squad < b.squad) expect(Math.hypot(a.x - b.x, a.z - b.z), `${seed} ${a.squad}/${b.squad}`).toBeGreaterThan(100);
    }
  });

  // Mehr Runden mit Kennzahlen: `node scripts/schneegestoeber-runden.mjs 12 mittel uracher-kessel`.
  for (const squadSize of [1, 2, 4] as const) {
    it(`Runde mit 16 Figuren (Squads zu ${squadSize}): 8 bis 18 Minuten, ein Sieger-Squad, niemand hängt lange fest`, () => {
      const s = createRound({ seed: `urach-${squadSize}`, squadSize, slots: 16, map });
      const bots = createBots(s);
      const marks = new Map<number, { x: number; z: number; t: number }>();
      let hung = 0;
      while (s.phase !== 'over' && s.tick < 20 * 60 * TICK_HZ) {
        stepRound(s, botInputs(s, bots));
        if (s.phase !== 'play' || s.tick % TICK_HZ !== 0) continue;
        for (const b of bots) {
          const f = s.figures[b.id]!;
          const m = marks.get(b.id);
          const walks = f.state === 'up' && b.held.move && Math.hypot(b.held.move.x, b.held.move.z) > 0.5;
          if (!walks || !m || Math.hypot(f.x - m.x, f.z - m.z) > 3) marks.set(b.id, { x: f.x, z: f.z, t: s.phaseT });
          else hung = Math.max(hung, s.phaseT - m.t);
        }
      }
      expect(s.phase).toBe('over');
      expect(s.squads.filter((q) => q.place === 1)).toHaveLength(1);
      expect(s.tick * DT).toBeGreaterThanOrEqual(8 * 60);
      expect(s.tick * DT).toBeLessThanOrEqual(18 * 60);
      expect(hung).toBeLessThan(60);
    });
  }
});
