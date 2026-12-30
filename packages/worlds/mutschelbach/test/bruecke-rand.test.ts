import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import type { CharacterMoveInput } from '@brett-und-blatt/physik3d/light';
import { describe, expect, it } from 'vitest';
import { BRUECKE_Z, standHoehe, wasserSensoren } from '../src/bruecke';
import { weltColliders } from '../src/physik';
import { WELT_SEED } from '../src/spec';
import { buildWelt } from '../src/welt';

const welt = buildWelt(WELT_SEED);
const colliders = weltColliders(welt);
const ruhe: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpPressed: false, jumpHeld: false, climbAxis: 0 };

describe('Rand der Echazbrücke', () => {
  it('bleibt an keiner Stelle quer zum Steg an den Geländerenden hängen', async () => {
    const haengt: string[] = [];
    for (let i = -20; i <= 20; i += 1) {
      const x = i * 0.15;
      for (const richtung of [1, -1]) {
        const start = BRUECKE_Z - 14 * richtung;
        const sim = await WorldPhysicsSimulation.create({ spawn: [x, standHoehe(welt.relief, x, start) + 0.1, start], colliders, sensors: wasserSensoren(), character: { walkSpeed: 5.5, sprintSpeed: 9.5 } });
        for (let n = 0; n < 30; n += 1) sim.step(ruhe, 1 / 60);
        let s = sim.getState();
        for (let n = 0; n < 400 && (s.pos[2] - BRUECKE_Z) * richtung < 14; n += 1) s = sim.step({ ...ruhe, moveZ: richtung }, 1 / 60).state;
        if ((s.pos[2] - BRUECKE_Z) * richtung < 14) haengt.push(`${x.toFixed(2)} ${richtung}: ${s.pos.join(' ')}`);
        sim.dispose();
      }
    }
    expect(haengt).toEqual([]);
  }, 120_000);
});
