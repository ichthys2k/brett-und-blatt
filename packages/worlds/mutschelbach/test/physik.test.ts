import { uferColliders } from '../src/stocherkahn/ufer';
import { haengeColliders } from '../src/bambus';
import { urwaldColliders } from '../src/regenwald';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { brueckenColliders, wasserSensoren } from '../src/bruecke';
import { seeColliders } from '../src/stausee/netz';
import { suedGrenze } from '../src/geo/bodensee';
import { ABSCHNITT, randColliders, weltAbschnitte, weltColliders } from '../src/physik';
import { SPAWN, WELT_R, WELT_SUED } from '../src/spec';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const ruhe = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

describe('Physik von Mutschelbach', () => {
  it('baut Boden und Blöcke', () => {
    const t = Date.now();
    const c = weltColliders(welt);
    console.log('colliders', c.length, Date.now() - t, 'ms');
    expect(c[0]!.kind).toBe('heightfield');
    expect(c.length).toBe(welt.blocker.length + 1 + seeColliders(welt.relief.y).length + brueckenColliders().length + haengeColliders().length + urwaldColliders().length + randColliders().length + uferColliders().length);
  });
  it('hält am Rand der Welt auf: niemand schwimmt hinaus und fällt', async () => {
    const colliders = weltColliders(welt);
    const sensors = wasserSensoren();
    // Nach Süden neben dem Durchgang zum fernen Land (#2257, `ferne.test.ts`).
    for (const [dx, dz, seite] of [[1, 0, 0], [-1, 0, 0], [0, 1, 900], [0, 1, -1000], [0, -1, 0]] as const) {
      // Nach Süden reicht die Welt weiter.
      const halb = dz > 0 ? WELT_SUED : WELT_R;
      const [x, z] = [dx * (WELT_R - 30) + seite, dz * (halb - 30)];
      const sim = await WorldPhysicsSimulation.create({ spawn: [x, welt.relief.y(x, z) + 0.5, z], colliders, sensors });
      let s = sim.getState();
      for (let i = 0; i < 60 * 15; i += 1) s = sim.step({ ...ruhe, moveX: dx, moveZ: dz, sprintHeld: true, jumpPressed: i % 40 === 0, jumpHeld: i % 40 < 10 }, 1 / 60).state;
      const weit = s.pos[0] * dx + s.pos[2] * dz;
      expect(weit).toBeGreaterThan(halb - 24);
      expect(weit).toBeLessThan(halb - 19.5);
      expect(s.pos[1]).toBeGreaterThan(-20);
      sim.dispose();
    }
  }, 60_000);
  it('hat bis an die Südgrenze überall Boden unter den Füßen (Bodensee)', () => {
    const abschnitte = weltAbschnitte(welt);
    for (let x = -1300; x <= 1200; x += 100) {
      for (let z = 2600; z <= suedGrenze(x); z += 60) {
        const [ix, iz] = [Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT)];
        const da = [...abschnitte.at(ix, iz), ...(abschnitte.live?.at(ix, iz) ?? [])];
        expect(da.some((c) => c.kind === 'heightfield'), `${x}, ${z}`).toBe(true);
      }
    }
  });
  it('trägt die Figur am Start und lässt sie springen', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [SPAWN[0], 0.5, SPAWN[1]], colliders: weltColliders(welt) });
    let s = sim.step(ruhe, 1 / 60).state;
    for (let i = 0; i < 60; i += 1) s = sim.step(ruhe, 1 / 60).state;
    expect(s.grounded).toBe(true);
    expect(Math.abs(s.pos[1] - welt.relief.y(SPAWN[0], SPAWN[1]))).toBeLessThan(0.15);
    let top = s.pos[1];
    s = sim.step({ ...ruhe, jumpHeld: true, jumpPressed: true }, 1 / 60).state;
    for (let i = 0; i < 40; i += 1) {
      s = sim.step({ ...ruhe, jumpHeld: true }, 1 / 60).state;
      top = Math.max(top, s.pos[1]);
    }
    expect(top).toBeGreaterThan(1);
    sim.dispose();
  });
});
