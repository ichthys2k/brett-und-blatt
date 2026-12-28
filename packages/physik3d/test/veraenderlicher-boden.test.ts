import { describe, expect, it } from 'vitest';
import type { WorldStaticColliderSpec } from '../src/characterLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';
import { heightfieldY, type WorldColliderSections } from '../src/sectionsLight';

const RUHE = { moveX: 0, moveZ: 0, jumpHeld: false, sprintHeld: false } as unknown as Parameters<WorldPhysicsSimulation['step']>[0];

/** Boden von 32 × 32 m je Abschnitt, dessen Höhe sich setzen lässt. */
function boden() {
  let hoehe = 0;
  let revision = 1;
  const specs = new Map<string, WorldStaticColliderSpec>();
  const sections: WorldColliderSections = {
    size: 32,
    radius: 20,
    near: 10,
    keep: 40,
    at: () => [],
    live: {
      revision: () => revision,
      at: (ix, iz) => {
        const id = `b${ix},${iz}`;
        const alt = specs.get(id);
        // Nur der Abschnitt der Figur ändert sich.
        if (alt && !(ix === 0 && iz === 0)) return [alt];
        const spec: WorldStaticColliderSpec = { kind: 'heightfield', id, nx: 16, nz: 16, step: 2, x0: ix * 32, z0: iz * 32, heights: new Float32Array(17 * 17).fill(ix === 0 && iz === 0 ? hoehe : 0) };
        specs.set(id, spec);
        return [spec];
      },
    },
  };
  return { sections, setze: (h: number) => ((hoehe = h), (revision += 1)) };
}

describe('Veränderlicher Boden', () => {
  it('hebt die Figur beim Aufschütten an und lässt sie beim Abgraben auf den neuen Boden sinken', async () => {
    const { sections, setze } = boden();
    const sim = await WorldPhysicsSimulation.create({ spawn: [16, 0.05, 16], sections });
    const laufe = (n: number) => {
      let tief = Infinity;
      for (let k = 0; k < n; k += 1) tief = Math.min(tief, sim.step(RUHE, 1 / 60).state.pos[1]);
      return tief;
    };
    laufe(30);
    expect(sim.getState().pos[1]).toBeCloseTo(0, 1);
    // In Schritten von 25 cm und einmal gleich 2 m: nie unter dem neuen Boden.
    for (const h of [0.25, 0.5, 0.75, 2.75]) {
      setze(h);
      expect(laufe(20)).toBeGreaterThan(h - 0.05);
    }
    setze(1);
    expect(laufe(90)).toBeGreaterThan(0.95);
    expect(sim.getState().pos[1]).toBeCloseTo(1, 1);
    expect(sim.getState().grounded).toBe(true);
    sim.dispose();
  });

  it('heightfieldY teilt die Zellen wie Rapier', () => {
    const f: WorldStaticColliderSpec = { kind: 'heightfield', id: 'h', nx: 1, nz: 1, step: 2, x0: 0, z0: 0, heights: new Float32Array([0, 0, 0, 1]) };
    expect(heightfieldY(f, 1.5, 1.5)).toBeCloseTo(0.5);
    expect(heightfieldY(f, 0.5, 0.5)).toBe(0);
    expect(heightfieldY(f, 3, 0)).toBeNull();
  });
});
