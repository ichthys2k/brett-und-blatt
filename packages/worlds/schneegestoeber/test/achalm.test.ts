import { beforeAll, describe, expect, it } from 'vitest';

import {
  ACHALM as map, DT, MAPS, MAX_SLOPE, MODE_IDS, TICK_HZ, URACHER_KESSEL,
  areaOf, blockedAt, botFor, botInputs, buildingsOf, coopPeople, createRound, findWay, fitSlots, heightAt, inArea, mapById, planOf, reliefOf, sectionOf,
  slopeAt, slotsOf, stage, stepRound, stormTimeOf, treesOf, validSetup, wayThrough, zoneAt,
  DEFAULT_SETUP, LAGEN, RoundHost,
} from '../src';
import { loadAchalm } from './hoehen';

beforeAll(loadAchalm);

describe('Karte „Achalm“: Gelände und Orte', () => {
  it('2,4 × 2,4 km echtes Höhenfeld, der Gipfel nahe der Mitte', () => {
    const f = reliefOf('achalm-10m');
    expect([f.w, f.h, f.step]).toEqual([240, 240, 10]);
    expect(areaOf(map)).toMatchObject({ w: 2400, d: 2400 });
    let top = 0;
    for (let i = 1; i < f.data.length; i += 1) if (f.data[i]! > f.data[top]!) top = i;
    expect(Math.hypot(f.x0 + (top % f.w) * f.step, f.z0 + Math.floor(top / f.w) * f.step)).toBeLessThan(60);
    expect(f.max).toBeCloseTo((705.9 - 395.5) * 0.6, 0);
  });

  it('Orte und Feuer auf begehbarem Grund, Wege überall begehbar, jeder Ort vom Gipfel aus erreichbar', () => {
    expect(new Set(map.places.map((p) => p.class))).toEqual(new Set(['hot', 'town', 'village']));
    for (const p of map.places) expect(slopeAt(map, p.x, p.z).steep, p.name).toBeLessThan(0.35);
    for (const c of map.campfires) {
      expect(slopeAt(map, c.x, c.z).steep, `Feuer ${c.x}/${c.z}`).toBeLessThan(0.3);
      expect(blockedAt(map, [], c.x, c.z, 0.5, false), `Feuer ${c.x}/${c.z}`).toBe(false);
    }
    for (const p of map.paths!) {
      for (let i = 0; i + 3 < p.length; i += 2) for (const k of [0, 0.5]) expect(slopeAt(map, p[i]! + (p[i + 2]! - p[i]!) * k, p[i + 1]! + (p[i + 3]! - p[i + 1]!) * k).steep).toBeLessThan(MAX_SLOPE);
    }
    for (const p of map.places.slice(1)) {
      expect(findWay(map, map.places[0]!, p), p.name).not.toBeNull();
      expect(findWay(map, p, map.places[0]!), p.name).not.toBeNull();
    }
  });

  it('20 bis 30 Häuser, dazu Turm, Burgreste und Pferch; nichts steht ineinander, kein Baum im Haus', () => {
    const all = buildingsOf(map);
    const houses = all.filter((b) => !['turm', 'burgrest', 'pferch'].includes(b.kit));
    expect(houses.length).toBeGreaterThanOrEqual(20);
    expect(houses.length).toBeLessThanOrEqual(30);
    const at = (place: string) => all.filter((b) => b.place === place).map((b) => b.kit);
    expect(at('gipfel').sort()).toEqual(['burgrest', 'turm']);
    expect(at('gasthof')).toContain('gasthof');
    expect(at('schafstall')).toEqual(expect.arrayContaining(['scheune', 'pferch']));
    expect(at('weinberg')).toContain('haeusle');
    const planned = Object.values(map.sites!).reduce((n, s) => n + Object.values(s.kits).reduce((a, b) => a + b, 0) + (s.fixed?.length ?? 0), 0);
    expect(all).toHaveLength(planned);
    all.forEach((b, i) => {
      for (const o of all.slice(i + 1)) expect(b.x0 < o.x1 && o.x0 < b.x1 && b.z0 < o.z1 && o.z0 < b.z1, `${b.place}: ${b.kit} und ${o.kit}`).toBe(false);
    });
    for (const t of treesOf(map)) expect(zoneAt(map, t.x, t.z), `Baum ${t.x}/${t.z}`).toBeNull();
  });

  it('jeder Fundplatz in den Bauten ist von draußen zu Fuß erreichbar', () => {
    for (const b of buildingsOf(map)) {
      const from = { x: b.x0 - 3, z: b.z0 - 3 };
      for (const l of b.loot) expect(wayThrough(map, b, { ...from, y: heightAt(map, from.x, from.z) }, l), `${b.place}: ${b.kit} ${l.x.toFixed(1)}/${l.z.toFixed(1)}`).not.toBeNull();
    }
  });

  it('auf den Streuobstwiesen stehen Obstbäume, auf der Schafweide kein Wald', () => {
    const trees = treesOf(map);
    expect(trees.filter((t) => t.fruit).length).toBeGreaterThan(300);
    expect(trees.filter((t) => !t.fruit).length).toBeGreaterThan(1000);
    expect(trees.filter((t) => Math.hypot(t.x + 240, t.z - 180) < 90)).toHaveLength(0);
  });
});

describe('Karte „Achalm“: Aufstellung', () => {
  it('bietet 8 und 16 Plätze an; Uracher Kessel und Graukarte bleiben bei allen drei Größen', () => {
    expect(slotsOf(map)).toEqual([8, 16]);
    expect(fitSlots(map, 32)).toBe(16);
    for (const m of MAPS.filter((q) => q !== map)) expect(slotsOf(m)).toEqual([8, 16, 32]);
    expect(planOf({ ...DEFAULT_SETUP, map: 'achalm', slots: 32 }, 40)).toMatchObject({ slots: 16, people: 16 });
    expect(planOf({ ...DEFAULT_SETUP, map: 'achalm', mode: 'koop', slots: 8 }, 16)).toMatchObject({ slots: 16, people: coopPeople(map) });
    expect(coopPeople(map)).toBe(12);
  });

  it('die Standardkarte bleibt, alte Aufstellungen gelten weiter', () => {
    expect(DEFAULT_SETUP.map).toBe('uracher-kessel');
    expect(validSetup({ squadSize: 2, botLevel: 'mittel', slots: 32, map: 'uracher-kessel' })).toBe(true);
    expect(validSetup({ ...DEFAULT_SETUP, map: 'achalm' })).toBe(true);
    expect(mapById('achalm')).toBe(map);
    // Ohne eigene Angaben gelten Ausschnitt und Sturmzeiten der Spielart.
    expect(sectionOf(URACHER_KESSEL, 'klassisch', 16)).toEqual({ size: 2000, places: 4 });
    expect(stormTimeOf(URACHER_KESSEL, 'klassisch', 2000)).toBe(1.15);
    expect(stormTimeOf(map, 'klassisch', 1300)).toBeLessThan(1);
  });

  it('der Ausschnitt liegt auf der Karte und hat genug Orte, die Schlitten beginnen am Berg und an den Höfen', () => {
    for (const mode of MODE_IDS) {
      for (const slots of [8, 16]) {
        for (let i = 0; i < 12; i += 1) {
          const s = createRound({ seed: `ausschnitt-${i}`, squadSize: 4, slots, map, mode, ...(mode === 'koop' ? { players: ['m0'] } : {}) });
          const want = sectionOf(map, mode, slots);
          expect(s.area.w).toBe(want.size);
          expect(Math.abs(s.area.x) + s.area.w / 2).toBeLessThanOrEqual(1200);
          expect(Math.abs(s.area.z) + s.area.d / 2).toBeLessThanOrEqual(1200);
          expect(map.places.filter((p) => inArea(s.area, p)).length).toBeGreaterThanOrEqual(want.places);
          expect(s.sleds.length).toBeGreaterThanOrEqual(3);
          const summit = map.places[0]!;
          expect(inArea(s.area, summit, summit.r)).toBe(true);
          expect(s.sleds.some((d) => Math.hypot(d.x - summit.x, d.z - summit.z) < summit.r * 1.5), `${mode} ${slots} ${i}`).toBe(true);
        }
      }
    }
  });

  it('die Testlagen der Karte stellen die Figur an ihren Schauplatz', () => {
    for (const lage of ['gipfel', 'aussicht', 'burg', 'gasthof', 'hof', 'ortsrand', 'pferch', 'schlitten', 'fahrt', 'wald'] as const) {
      expect(LAGEN).toContain(lage);
      const host = RoundHost.create({ ...DEFAULT_SETUP, map: 'achalm', squadSize: 2 }, [{ id: 'a', name: 'Ada' }], 'lagen');
      while (host.state.phase !== 'flight') host.step();
      const me = host.frameFor('a').me;
      stage(host.state, me, lage);
      host.step();
      const f = host.state.figures[me]!;
      expect(['up', 'glide'], lage).toContain(f.state);
      expect(inArea(host.state.area, f), lage).toBe(true);
      expect(blockedAt(map, [], f.x, f.z, 0.3, false, f.y + 0.05), lage).toBe(false);
      if (lage === 'aussicht') expect(f.y - heightAt(map, f.x, f.z)).toBeGreaterThan(8);
    }
  });
});

describe('Karte „Achalm“: ganze Bot-Runden', () => {
  it.each([1, 2, 4] as const)('Squads zu %i: genau ein Sieger in höchstens 10 Minuten, niemand sitzt fest', (squadSize) => {
    const s = createRound({ seed: `achalm-${squadSize}`, squadSize, botLevel: 'mittel', slots: 16, map });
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
    expect((s.tick * DT) / 60).toBeLessThan(10);
  }, 60_000);
});
