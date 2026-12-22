import { describe, expect, it } from 'vitest';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';
import type { CharacterMoveInput } from '../src/characterLight';

/* Höhenfeld als Boden (Mutschelland): Höhe bei (x, z) = 0,5·x + 0,1·z, Feld von x = -20…20, z = -10…30. */
const step = 2;
const nx = 20;
const nz = 20;
const x0 = -20;
const z0 = -10;
const heights = new Float32Array((nx + 1) * (nz + 1));
for (let iz = 0; iz <= nz; iz += 1) for (let ix = 0; ix <= nx; ix += 1) heights[ix + iz * (nx + 1)] = 0.5 * (x0 + ix * step) + 0.1 * (z0 + iz * step);
const ruhe: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

async function lande(x: number, z: number): Promise<number> {
  const sim = await WorldPhysicsSimulation.create({
    spawn: [x, 0.5 * x + 0.1 * z + 0.3, z],
    colliders: [{ kind: 'heightfield', id: 'boden', nx, nz, step, x0, z0, heights }],
  });
  let y = 0;
  for (let i = 0; i < 120; i += 1) y = sim.step(ruhe, 1 / 60).state.pos[1];
  sim.dispose();
  return y;
}

describe('Höhenfeld-Collider', () => {
  it('trägt die Figur auf der richtigen Höhe (x und z nicht vertauscht)', async () => {
    for (const [x, z] of [[0, 0], [10, 0], [-10, 0], [0, 20], [5, -5]] as const) {
      const soll = 0.5 * x + 0.1 * z;
      expect(Math.abs((await lande(x, z)) - soll)).toBeLessThan(0.3);
    }
  });
});
