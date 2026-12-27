import { describe, expect, it } from 'vitest';
import { LAKE_CREST } from '@brett-und-blatt/game-tower-climb';
import { DAMM_HOEHE, FUSS, GRUND_Y, INNEN, KRONE_Y, RAMPE, SEE, SEEWEG, imStausee, seeLage, seePunkt, stauseeHoehe } from '../src/stausee/form';
import { EINLAUF, SEE_PLAETZE, SEE_SOCKEL, SEE_START, STOCK_H } from '../src/stausee/platz';
import { BELAG, MAUER_D } from '../src/stausee/netz';
import { dauerColliders, weltAbschnitte } from '../src/physik';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { ACHALM } from '../src/geografie';
import { buildRelief } from '../src/relief';
import { seeConfig, SEE_STANDARD, seeSitzung } from '../src/stausee/lauf';

describe('Stausee', () => {
  it('lässt alles außerhalb unberührt und liegt nordöstlich der Achalm, abseits der Stadt', () => {
    expect(stauseeHoehe(0, 0, 7)).toBe(7);
    expect(stauseeHoehe(SEE.x + 300, SEE.z, 33)).toBe(33);
    for (let grad = 0; grad < 360; grad += 5) {
      const [x, z] = seePunkt((grad * Math.PI) / 180, 8);
      expect(Math.hypot(x, z)).toBeGreaterThan(500);
      expect(Math.hypot(x - ACHALM.x, z - ACHALM.z)).toBeGreaterThan(150);
    }
  });

  it('hat einen flachen Grund und eine Krone, die 24 Stockwerke darüber liegt', () => {
    expect(stauseeHoehe(SEE.x, SEE.z, 40)).toBeCloseTo(GRUND_Y);
    const [x, z] = seePunkt(Math.PI, 4);
    expect(stauseeHoehe(x, z, 40)).toBeCloseTo(KRONE_Y);
    expect(STOCK_H * LAKE_CREST).toBeCloseTo(DAMM_HOEHE);
  });

  it('hat 32 Turmplätze im Becken mit Abstand zueinander', () => {
    expect(SEE_SOCKEL).toHaveLength(SEE_PLAETZE);
    for (const [i, [x, z]] of SEE_SOCKEL.entries()) {
      expect(seeLage(x, z).d).toBeLessThan(-15);
      for (const [a, b] of SEE_SOCKEL.slice(i + 1)) expect(Math.hypot(x - a, z - b)).toBeGreaterThan(3);
    }
    expect(imStausee(SEE_START.x, SEE_START.z, 0)).toBe(true);
  });

  it('ist auf dem Weg hinauf zu Fuß begehbar', () => {
    const relief = buildRelief();
    for (let i = 1; i < SEEWEG.length; i += 1) {
      const [ax, az] = SEEWEG[i - 1]!;
      const [bx, bz] = SEEWEG[i]!;
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let k = 0; k < n; k += 1) {
        const p = (t: number) => relief.y(ax + (bx - ax) * t, az + (bz - az) * t);
        expect(Math.abs(p((k + 1) / n) - p(k / n))).toBeLessThan(1.6);
      }
    }
  });

  it('startet eine Runde mit 32 Plätzen', () => {
    const wahl = { ...SEE_STANDARD, bots: 99 };
    expect(seeConfig(wahl, 's').seats).toHaveLength(SEE_PLAETZE);
    const s = seeSitzung(wahl, 's');
    expect(s.view(0).climbers).toHaveLength(SEE_PLAETZE);
    expect(s.view(0).lake).toBeDefined();
    s.dispose();
  });
});

describe('Stausee: fester Beton', () => {
  const welt = { relief: buildRelief() };
  const lauf = async (von: [number, number], nach: [number, number], s: number) => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [von[0], welt.relief.y(...von) + 0.3, von[1]], colliders: dauerColliders(welt), sections: weltAbschnitte({ ...welt, blocker: [] }) });
    const [dx, dz] = [nach[0] - von[0], nach[1] - von[1]];
    const l = Math.hypot(dx, dz) || 1;
    const ruhe = { moveX: 0, moveZ: 0, jumpPressed: false, jumpHeld: false, divePressed: false, duckHeld: false, sprintHeld: false };
    let p = sim.step(ruhe, 1 / 60).state.pos;
    for (let i = 0; i < 60; i += 1) p = sim.step(ruhe, 1 / 60).state.pos;
    for (let i = 0; i < s * 60; i += 1) p = sim.step({ ...ruhe, moveX: dx / l, moveZ: dz / l }, 1 / 60).state.pos;
    sim.dispose();
    return p;
  };

  it('steht auf Sohle und Krone genau auf dem gezeichneten Belag', async () => {
    for (const [x, z] of [SEE_SOCKEL[0]!, seePunkt(Math.PI, -16), seePunkt(Math.PI, 5), seePunkt(Math.PI, -10)]) {
      const [, y] = await lauf([x, z], [x, z], 0);
      expect(Math.abs(y - (welt.relief.y(x, z) + BELAG))).toBeLessThan(0.12);
    }
  });

  it('lässt nicht durch die Mauer, aber oben an der Auffahrt hinaus', async () => {
    const zu = await lauf(seePunkt(Math.PI, 5), seePunkt(Math.PI, -10), 2);
    expect(seeLage(zu[0], zu[2]).d).toBeGreaterThan(MAUER_D);
    const w = ((RAMPE.bis - 5) * Math.PI) / 180;
    const offen = await lauf(seePunkt(w, -9), seePunkt(w, 8), 4);
    expect(seeLage(offen[0], offen[2]).d).toBeGreaterThan(MAUER_D + 1);
  });

  it('hält den Einlaufturm rundum fest', async () => {
    for (let grad = 0; grad < 360; grad += 45) {
      const w = (grad * Math.PI) / 180;
      const von: [number, number] = [EINLAUF.x + Math.cos(w) * 7, EINLAUF.z + Math.sin(w) * 7];
      const p = await lauf(von, [EINLAUF.x, EINLAUF.z], 2);
      expect(Math.hypot(p[0] - EINLAUF.x, p[2] - EINLAUF.z)).toBeGreaterThan(EINLAUF.r + 0.2);
    }
  });
});

describe('Stausee: Wege im Becken', () => {
  const welt = { relief: buildRelief() };
  const ruhe = { moveX: 0, moveZ: 0, jumpPressed: false, jumpHeld: false, divePressed: false, duckHeld: false, sprintHeld: false };
  const starte = async (x: number, z: number, y: number) => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [x, y, z], colliders: dauerColliders(welt), sections: weltAbschnitte({ ...welt, blocker: [] }) });
    for (let i = 0; i < 60; i += 1) sim.step(ruhe, 1 / 60);
    return sim;
  };
  const hinzu = (sim: WorldPhysicsSimulation, [zx, zz]: [number, number], s: number) => {
    let p = sim.step(ruhe, 1 / 60).state.pos;
    for (let i = 0; i < s * 60 && Math.hypot(zx - p[0], zz - p[2]) > 0.6; i += 1) {
      const l = Math.hypot(zx - p[0], zz - p[2]);
      p = sim.step({ ...ruhe, moveX: (zx - p[0]) / l, moveZ: (zz - p[2]) / l }, 1 / 60).state.pos;
    }
    return p;
  };
  const punkt = (grad: number, d: number) => seePunkt((grad * Math.PI) / 180, d);

  it('führt die Auffahrt von der Sohle bis auf die Krone', async () => {
    const [x, z] = punkt(RAMPE.von - 8, FUSS - 2);
    const sim = await starte(x, z, GRUND_Y + 0.3);
    let p = sim.step(ruhe, 1 / 60).state.pos;
    for (let grad = RAMPE.von; grad <= RAMPE.bis - 5; grad += 5) p = hinzu(sim, punkt(grad, FUSS + 2.5), 4);
    expect(p[1]).toBeGreaterThan(KRONE_Y - 1.5);
    p = hinzu(sim, punkt(RAMPE.bis - 5, 6), 8);
    expect(seeLage(p[0], p[2]).d).toBeGreaterThan(MAUER_D + 1);
    expect(p[1]).toBeGreaterThan(KRONE_Y - 0.2);
    sim.dispose();
  });

  it('lässt nirgends in die Wand laufen', async () => {
    for (let grad = 0; grad < 360; grad += 20) {
      if (grad > RAMPE.von - 15 && grad < RAMPE.bis + 15) continue;
      const [x, z] = punkt(grad, FUSS - 4);
      const sim = await starte(x, z, GRUND_Y + 0.3);
      const p = hinzu(sim, punkt(grad, INNEN + 4), 3);
      const { d, grad: g } = seeLage(p[0], p[2]);
      // Höhe der gezeichneten Wand an dieser Stelle: nie darunter.
      const wand = GRUND_Y + Math.max(0, ((KRONE_Y - GRUND_Y) * (d - FUSS)) / (INNEN - FUSS));
      expect(p[1], `${g}`).toBeGreaterThan(wand - 0.15);
      sim.dispose();
    }
  });
});
