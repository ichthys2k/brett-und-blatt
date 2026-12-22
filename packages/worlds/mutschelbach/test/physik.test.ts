import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { weltColliders } from '../src/physik';
import { SPAWN } from '../src/spec';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const ruhe = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

describe('Physik von Mutschelbach', () => {
  it('baut Boden und Blöcke', () => {
    const t = Date.now();
    const c = weltColliders(welt);
    console.log('colliders', c.length, Date.now() - t, 'ms');
    expect(c[0]!.kind).toBe('heightfield');
    expect(c.length).toBe(welt.blocker.length + 1);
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
