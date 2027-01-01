import { beforeAll, describe, expect, it } from 'vitest';
import { WorldPhysicsSimulation } from '../../../physik3d/src/WorldPhysics';
import { bauSchoenbergturm } from '../src/schoenberg/bauen';
import { drinImSchoenberg, imLoch, imSchoenberg, M, SCHOENBERG, schoenbergColliders, SEITEN, STEIGUNG_JE_RUNDE, treppenPunkt, turmBoden, type P2 } from '../src/schoenberg/plan';
import { holeSpielWelt } from '../src/welt';

const DT = 1 / 60;

/** Der Hang rund um den Turm als Höhenfeld, wie in der Welt (alle 4 m ein Messpunkt). */
function hang(relief: { y(x: number, z: number): number }) {
  const n = 8, step = 4, x0 = SCHOENBERG.x - 16, z0 = SCHOENBERG.z - 16;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) heights[i + j * (n + 1)] = relief.y(x0 + i * step, z0 + j * step);
  return { kind: 'heightfield' as const, id: 'hang', nx: n, nz: n, step, x0, z0, heights };
}
const welt = holeSpielWelt();
const Y = turmBoden(welt.relief);

beforeAll(async () => {
  (await WorldPhysicsSimulation.create({})).dispose();
});

/** Läuft vom Eingang Wegpunkt für Wegpunkt; gibt die Stelle zurück (ab Turmmitte und Turmboden). */
async function lauf(wege: readonly P2[]) {
  const sim = await WorldPhysicsSimulation.create({
    spawn: [SCHOENBERG.x, welt.relief.y(SCHOENBERG.x, SCHOENBERG.z + 4) + 0.1, SCHOENBERG.z + 4],
    colliders: [hang(welt.relief), ...schoenbergColliders(welt.relief)],
    character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
  });
  let pos: [number, number, number] = [0, 0, 0];
  let t = 0;
  for (const [x, z] of wege) {
    for (let i = 0; i < 240; i += 1) {
      const dx = SCHOENBERG.x + x - (i ? pos[0] : SCHOENBERG.x), dz = SCHOENBERG.z + z - (i ? pos[2] : SCHOENBERG.z + 4);
      const d = Math.hypot(dx, dz);
      if (i && d < 0.18) break;
      const s = Math.min(0.5, d * 2) / (d || 1);
      t += DT;
      const r = sim.step({ moveX: dx * s, moveZ: dz * s, jumpHeld: false, jumpPressed: false }, DT, [], t);
      pos = [...r.state.pos] as [number, number, number];
    }
  }
  sim.dispose();
  return [pos[0] - SCHOENBERG.x, pos[1] - Y, pos[2] - SCHOENBERG.z] as const;
}

/** Vom Vorbau durch die Innentür und die Wendeltreppe ganz hinauf. */
function hinauf(s: -1 | 1): P2[] {
  const wege: P2[] = [[0, 2.2], [0, 0.9], [0, 0], treppenPunkt(s, 0, 1)];
  for (let w = 0.35; w < M.umdrehungen * Math.PI * 2; w += 0.35) wege.push(treppenPunkt(s, w, 0.72));
  wege.push(treppenPunkt(s, M.umdrehungen * Math.PI * 2, 0.75), [0, 0]);
  return wege;
}

describe('Schönbergturm', () => {
  it('beide Wendeltreppen führen vom Eingang in den Aussichtsgang', async () => {
    for (const s of SEITEN) {
      const [x, y] = await lauf(hinauf(s));
      expect(y).toBeGreaterThan(M.gang - 0.1);
      expect(y).toBeLessThan(M.gang + 0.3);
      expect(Math.abs(x)).toBeLessThan(0.6);
    }
  }, 60_000);

  it('oben geht man durch den Gang von einem Turm zum anderen und eine Treppe wieder hinunter', async () => {
    const runter = [...hinauf(-1), ...hinauf(1).slice(3).reverse(), [0, 0] as P2];
    const [, y] = await lauf(runter);
    expect(y).toBeLessThan(0.3);
  }, 90_000);

  it('Wände und Fenster halten die Kamera, der Bogen nicht', () => {
    const in_ = (x: number, z: number, h: number) => imSchoenberg(SCHOENBERG.x + x, SCHOENBERG.z + z, Y + h, welt.relief);
    expect(in_(2.3, M.tief - 0.1, 8)).toBe(true);
    expect(in_(0, 0, 8)).toBe(false);
    expect(in_(0, 0.6, 1.2)).toBe(false);
    expect(in_(-0.73, M.tief - 0.1, 19.8)).toBe(true);
    expect(imLoch(0, 0)).toBe(false);
    expect(drinImSchoenberg([SCHOENBERG.x, Y + M.gang, SCHOENBERG.z], welt.relief)).toBe(true);
    expect(drinImSchoenberg([SCHOENBERG.x, Y, SCHOENBERG.z + 3], welt.relief)).toBe(false);
    expect(STEIGUNG_JE_RUNDE).toBeGreaterThan(2.5);
  });

  it('bleibt klein genug für schwache Geräte', () => {
    const { aussen, innen } = bauSchoenbergturm(0, 0, 0);
    expect(aussen.dreiecke).toBeLessThan(4000);
    expect(innen.dreiecke).toBeLessThan(2500);
  });
});
