import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { echazAuen } from '../src/auen';
import { DAMM_STUFEN, auenOrtAn, auenOrte, dammTeile, rutscht } from '../src/auenOrte';
import { wasserSensoren } from '../src/bruecke';
import { weltColliders } from '../src/physik';
import { WASSER_Y } from '../src/relief';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const plaetze = auenOrte(welt);
const colliders = [...weltColliders(welt), ...plaetze.colliders];
const sensors = wasserSensoren();
const ruhe = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

describe('Orte der Echaz-Auen (#2254)', () => {
  it('stehen alle in der unbebauten Welt, aus vorhandenen Modellen', () => {
    expect(plaetze.orte.map((o) => o.id)).toEqual(['brueckenhaus', 'otterrutsche', 'seerosen', 'entensteg', 'holzstapel', 'biberdamm']);
    for (const t of [...plaetze.teile, ...dammTeile(DAMM_STUFEN)]) expect(hasKenneyModel(t)).toBe(true);
    const ids = plaetze.teile.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const o of plaetze.orte) expect(auenOrtAn(plaetze.orte, o.x, o.z)).toBe(o.id);
    expect(dammTeile(0)).toEqual([]);
    expect(dammTeile(99)).toHaveLength(DAMM_STUFEN);
  });

  it('lässt Welt und Zierde, wie sie sind', () => {
    const vorher = JSON.stringify([welt.teile, welt.blocker, echazAuen(welt)]);
    auenOrte(welt);
    expect(JSON.stringify([welt.teile, welt.blocker, echazAuen(welt)])).toBe(vorher);
  });

  it('weicht Gebautem, Geformtem und Gesetztem samt den Körpern', () => {
    const bau = { kit: 'fantasy-town-kit', model: 'planks', pos: [-62, 0, 262] as [number, number, number], from: 'bau' };
    const mit = auenOrte({ ...welt, teile: [...welt.teile, bau] });
    expect(mit.rutsche).toBeNull();
    expect(mit.colliders.some((c) => c.id === 'auenort-rutsche')).toBe(false);
    expect(mit.orte.map((o) => o.id)).toEqual(['brueckenhaus', 'seerosen', 'entensteg', 'holzstapel', 'biberdamm']);
    const gesetzt = auenOrte({ ...welt, wirkungen: [{ id: 'l1', a: 'licht', p: [-95, 0, 266], r: 3 }] });
    expect(gesetzt.orte.some((o) => o.id === 'biberdamm' || o.id === 'holzstapel')).toBe(false);
    expect(auenOrte({ ...welt, relief: { ...welt.relief, boden: () => 'weg' } })).toEqual({ teile: [], colliders: [], orte: [], rutsche: null });
  });

  it('trägt über die Rutsche ins tiefe Wasser', async () => {
    const { x, bahn } = plaetze.rutsche!;
    const [z0, y0] = bahn[0]!;
    const sim = await WorldPhysicsSimulation.create({ spawn: [x, y0 + 0.3, z0 - 1], colliders, sensors });
    let s = sim.getState();
    // Nur ein kurzer Anlauf, dann führt die Bahn wie auf der Bühne von selbst bergab.
    let gerutscht = 0;
    for (let i = 0; i < 60 * 6; i += 1) {
      const gleitet = rutscht(plaetze.rutsche, s.pos);
      if (gleitet) gerutscht += 1;
      s = sim.step({ ...ruhe, moveZ: i < 90 || gleitet ? 1 : 0, sprintHeld: gleitet }, 1 / 60).state;
    }
    expect(gerutscht).toBeGreaterThan(30);
    expect(s.pos[2]).toBeGreaterThan(bahn[bahn.length - 1]![0] - 2);
    expect(s.pos[1]).toBeLessThan(WASSER_Y);
    sim.dispose();
  }, 30_000);

  it('lässt vom Steg wieder ans Ufer laufen', async () => {
    const tisch = plaetze.teile.find((t) => t.id === 'auenort-tisch')!;
    const sim = await WorldPhysicsSimulation.create({ spawn: [tisch.pos[0], tisch.pos[1] + 0.3, tisch.pos[2] - 3], colliders, sensors });
    let s = sim.getState();
    for (let i = 0; i < 60 * 3; i += 1) s = sim.step({ ...ruhe, moveZ: -1 }, 1 / 60).state;
    expect(s.pos[2]).toBeLessThan(272);
    expect(s.pos[1]).toBeGreaterThan(tisch.pos[1]);
    sim.dispose();
  }, 30_000);

  it('trägt auf Seerosen und Steg', async () => {
    const rose = plaetze.teile.find((t) => t.id === 'auenort-rose-2')!;
    const tisch = plaetze.teile.find((t) => t.id === 'auenort-tisch')!;
    for (const [x, y, z] of [rose.pos, [tisch.pos[0], tisch.pos[1], tisch.pos[2] - 3]]) {
      const sim = await WorldPhysicsSimulation.create({ spawn: [x!, y! + 1, z!], colliders, sensors });
      let s = sim.getState();
      for (let i = 0; i < 90; i += 1) s = sim.step(ruhe, 1 / 60).state;
      expect(s.grounded).toBe(true);
      expect(s.pos[1]).toBeGreaterThan(WASSER_Y);
      sim.dispose();
    }
  }, 30_000);
});
