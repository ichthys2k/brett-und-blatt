import { beforeAll, describe, expect, it } from 'vitest';

import { isParcours } from '../src/bau/saetze';
import {
  DEFAULT_SETUP, DT, LAGEN, LICHTENSTEIN as map, MAPS, MAX_SLOPE, MODES, MODE_IDS, RoundHost, TICK_HZ, URACHER_KESSEL,
  areaOf, blockedAt, botFor, botInputs, buildingsOf, chooseArea, createRound, findWay, fitSlots, heightAt, inArea, mapById, planOf, reliefOf, sectionOf, slopeAt, slotsFor, slotsOf,
  stage, stepRound, tightFromOf, treesOf, validSetup, wayThrough, zoneAt,
} from '../src';
import { loadLichtenstein } from './hoehen';

beforeAll(loadLichtenstein);

const place = (id: string) => map.places.find((p) => p.id === id)!;
/** Orte unten im Tal; alle übrigen liegen auf der Hochfläche oder an ihrer Kante. */
const VALLEY = ['honau', 'olgahoehle', 'echazquelle', 'talmuehle'];

describe('Karte „Lichtenstein“: Gelände und Orte', () => {
  it('3,2 × 3,0 km echtes Höhenfeld, im Spiel gut 190 m Höhenunterschied', () => {
    const f = reliefOf('lichtenstein-10m');
    expect([f.w, f.h, f.step]).toEqual([320, 300, 10]);
    expect(areaOf(map)).toMatchObject({ w: 3200, d: 3000 });
    expect(f.max).toBeCloseTo((834.4 - 511.3) * 0.6, 0);
  });

  it('das Tal liegt tief, die Hochfläche hoch, das Schloss an der Kante über dem Tal', () => {
    for (const p of map.places) {
      if (VALLEY.includes(p.id)) expect(heightAt(map, p.x, p.z), p.name).toBeLessThan(60);
      else if (p.id !== 'steighuette') expect(heightAt(map, p.x, p.z), p.name).toBeGreaterThan(100);
    }
    const castle = buildingsOf(map).find((b) => b.kit === 'schloss')!;
    expect(heightAt(map, (castle.x0 + castle.x1) / 2, castle.z1) - heightAt(map, (castle.x0 + castle.x1) / 2, castle.z0 - 150)).toBeGreaterThan(50);
  });

  it('Orte und Feuer auf begehbarem Grund, Wege überall begehbar, vom Schloss in jeden Ort und zurück', () => {
    expect(new Set(map.places.map((p) => p.class))).toEqual(new Set(['hot', 'town', 'village']));
    for (const p of map.places) expect(slopeAt(map, p.x, p.z).steep, p.name).toBeLessThan(0.35);
    for (const c of map.campfires) {
      expect(slopeAt(map, c.x, c.z).steep, `Feuer ${c.x}/${c.z}`).toBeLessThan(0.3);
      expect(blockedAt(map, [], c.x, c.z, 0.5, false), `Feuer ${c.x}/${c.z}`).toBe(false);
    }
    for (const p of map.paths!) {
      for (let i = 0; i + 3 < p.length; i += 2) for (const k of [0, 0.5]) expect(slopeAt(map, p[i]! + (p[i + 2]! - p[i]!) * k, p[i + 1]! + (p[i + 3]! - p[i + 1]!) * k).steep).toBeLessThan(MAX_SLOPE);
    }
    const castle = place('schloss');
    for (const p of map.places.filter((q) => q !== castle)) {
      expect(findWay(map, castle, p), p.name).not.toBeNull();
      expect(findWay(map, p, castle), p.name).not.toBeNull();
    }
  });

  it('alle geplanten Bauten stehen, nichts steht ineinander, kein Baum im Haus', () => {
    const all = buildingsOf(map).filter((b) => !isParcours(b.kit));
    const planned = Object.values(map.sites!).reduce((n, s) => n + Object.values(s.kits).reduce((a, b) => a + b, 0) + (s.fixed?.length ?? 0), 0);
    expect(all).toHaveLength(planned);
    expect(all).toHaveLength(59);
    const at = (id: string) => all.filter((b) => b.place === id).map((b) => b.kit);
    expect(at('schloss')).toEqual(['schloss']);
    expect(at('alter-lichtenstein')).toEqual(['burgrest']);
    expect(at('olgahoehle')).toContain('hoehle');
    expect(at('echazquelle')).toContain('quelle');
    expect(at('honau')).toHaveLength(10);
    all.forEach((b, i) => {
      for (const o of all.slice(i + 1)) expect(b.x0 < o.x1 && o.x0 < b.x1 && b.z0 < o.z1 && o.z0 < b.z1, `${b.place}: ${b.kit} und ${o.kit}`).toBe(false);
    });
    for (const t of treesOf(map)) expect(zoneAt(map, t.x, t.z), `Baum ${t.x}/${t.z}`).toBeNull();
  });

  it('jeder Fundplatz in den Bauten ist von draußen zu Fuß erreichbar', () => {
    for (const b of buildingsOf(map).filter((h) => !isParcours(h.kit))) {
      // Am Schloss von Süden her: Im Norden fällt gleich hinter der Mauer der Fels ab.
      const from = b.kit === 'schloss' ? { x: (b.x0 + b.x1) / 2, z: b.z1 + 3 } : { x: b.x0 - 3, z: b.z0 - 3 };
      for (const l of b.loot) expect(wayThrough(map, b, { ...from, y: heightAt(map, from.x, from.z) }, l), `${b.place}: ${b.kit} ${l.x.toFixed(1)}/${l.z.toFixed(1)}`).not.toBeNull();
    }
  });
});

describe('Karte „Lichtenstein“: Aufstellung', () => {
  it('bietet 16 und 32 Plätze an, weniger werden angehoben; die Standardkarte bleibt', () => {
    expect(slotsOf(map)).toEqual([16, 32]);
    expect(fitSlots(map, 8)).toBe(16);
    expect(slotsFor(map, 4)).toEqual([16, 32]);
    expect(planOf({ ...DEFAULT_SETUP, map: 'lichtenstein', slots: 8 }, 1).slots).toBe(16);
    expect(MAPS.map((m) => m.id)).toContain('lichtenstein');
    expect(mapById('lichtenstein')).toBe(map);
    expect(validSetup({ ...DEFAULT_SETUP, map: 'lichtenstein' })).toBe(true);
    expect(DEFAULT_SETUP.map).toBe('uracher-kessel');
    expect(tightFromOf(map, 'klassisch')).toBe(4);
    expect(tightFromOf(URACHER_KESSEL, 'klassisch')).toBe(MODES.klassisch.tightFrom);
  });

  it('das Schloss liegt immer im Ausschnitt, dazu genug Orte und Schlitten', () => {
    // Die Arena hat ihre eigene Karte.
    for (const mode of MODE_IDS.filter((m) => MODES[m].flight > 0)) {
      for (const slots of [16, 32]) {
        for (let i = 0; i < 8; i += 1) {
          const s = createRound({ seed: `ausschnitt-${i}`, squadSize: 4, slots, map, mode, ...(mode === 'koop' ? { players: ['m0'] } : {}) });
          const want = sectionOf(map, mode, slots);
          expect(s.area.w).toBe(want.size);
          expect(Math.abs(s.area.x) + s.area.w / 2).toBeLessThanOrEqual(1600);
          expect(Math.abs(s.area.z) + s.area.d / 2).toBeLessThanOrEqual(1500);
          expect(map.places.filter((p) => inArea(s.area, p)).length).toBeGreaterThanOrEqual(want.places);
          expect(inArea(s.area, place('schloss'), place('schloss').r)).toBe(true);
          expect(s.sleds.length).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('Honau liegt mit allen Bauten in jeder Spielart in rund vier von zehn Ausschnitten oder mehr, und die Ausschnitte wechseln', () => {
    const homes = buildingsOf(map).filter((b) => b.place === 'honau');
    for (const [mode, slots] of [['klassisch', 16], ['klassisch', 32], ['kurz', 16], ['kurz', 32]] as const) {
      let seen = 0;
      const areas = new Set<string>();
      for (let i = 0; i < 200; i += 1) {
        const a = chooseArea(`tal-${i}`, map, slots, mode);
        areas.add(`${a.x}/${a.z}`);
        if (homes.every((b) => inArea(a, { x: b.x0, z: b.z0 }) && inArea(a, { x: b.x1, z: b.z1 }))) seen += 1;
      }
      // `share` 0,4 von 200 sind 80 mit Zufallsstreuung.
      expect(seen, `${mode} ${slots}`).toBeGreaterThan(65);
      expect(areas.size, `${mode} ${slots}`).toBeGreaterThan(80);
    }
  });

  it('die Testlagen der Karte stellen die Figur an ihren Schauplatz', () => {
    for (const lage of ['schloss', 'schlosshof', 'schlossturm', 'altan', 'honau', 'altburg', 'olgahoehle', 'quelle', 'traifelberg'] as const) {
      expect(LAGEN).toContain(lage);
      const host = RoundHost.create({ ...DEFAULT_SETUP, map: 'lichtenstein', slots: 32, squadSize: 2 }, [{ id: 'a', name: 'Ada' }], 'lagen');
      while (host.state.phase !== 'flight') host.step();
      const me = host.frameFor('a').me;
      stage(host.state, me, lage);
      host.step();
      const f = host.state.figures[me]!;
      expect(['up', 'glide'], lage).toContain(f.state);
      expect(blockedAt(map, [], f.x, f.z, 0.3, false, f.y + 0.05), lage).toBe(false);
      const floor = f.y - heightAt(map, f.x, f.z);
      if (lage === 'schlossturm') expect(floor).toBeGreaterThan(8);
      if (lage === 'altan') expect(floor).toBeGreaterThan(2.5);
    }
  });
});

describe('Karte „Lichtenstein“: ganze Bot-Runden', () => {
  it.each([1, 2, 4] as const)('Squads zu %i: genau ein Sieger in höchstens 12 Minuten, niemand sitzt fest', (squadSize) => {
    const s = createRound({ seed: `lichtenstein-${squadSize}`, squadSize, botLevel: 'mittel', slots: 16, map });
    const bots = s.figures.map((f) => botFor(s, f));
    const marks = s.figures.map((f) => ({ x: f.x, z: f.z, t: 0 }));
    while (s.phase !== 'over' && s.tick < 15 * 60 * TICK_HZ) {
      stepRound(s, botInputs(s, bots));
      if (s.phase !== 'play' || s.tick % TICK_HZ) continue;
      for (const b of bots) {
        const [f, m] = [s.figures[b.id]!, marks[b.id]!];
        const walks = f.state === 'up' && f.sled < 0 && b.held.move && Math.hypot(b.held.move.x, b.held.move.z) > 0.5;
        if (!walks || Math.hypot(f.x - m.x, f.z - m.z) > 3) marks[b.id] = { x: f.x, z: f.z, t: s.tick };
        expect((s.tick - marks[b.id]!.t) * DT, `Figur ${b.id} bei ${f.x.toFixed(0)}/${f.z.toFixed(0)}`).toBeLessThan(40);
      }
    }
    expect(s.phase).toBe('over');
    expect(s.squads.filter((q) => q.place === 1)).toHaveLength(1);
    expect((s.tick * DT) / 60).toBeLessThan(12);
  }, 60_000);
});
