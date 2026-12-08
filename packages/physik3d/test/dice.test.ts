import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildDieShape, SHAPED_SIDES, type DieFaces, type DieShape } from '../../dice3d/src/shapes';
import {
  W6_TARGETS,
  findTopFace,
  restingW6Quaternion,
  sampleTrajectory,
  simulateDiceThrow,
  type DieColliderKind,
  type DieFaceTarget,
} from '../src/dice';

function shapeToTargets(shape: DieShape): Record<number, DieFaceTarget[]> {
  const out: Record<number, DieFaceTarget[]> = {};
  for (const [k, list] of Object.entries(shape.targets)) {
    out[Number(k)] = list.map((t) => ({
      dir: [t.dir.x, t.dir.y, t.dir.z],
      up: [t.up.x, t.up.y, t.up.z],
    }));
  }
  return out;
}

function shapeToCollider(shape: DieShape): DieColliderKind {
  if (shape.sides === 6 || shape.sides === 3) {
    return { kind: 'box', half: [0.6, 0.6, 0.6] };
  }
  if (shape.sides === 2) {
    return { kind: 'cylinder', halfHeight: 0.08, radius: 0.85 };
  }
  if (shape.faces === 'standard' && !(SHAPED_SIDES as readonly number[]).includes(shape.sides)) {
    return { kind: 'ball', radius: shape.radius };
  }
  const pos = shape.geometry.getAttribute('position');
  return { kind: 'convexHull', vertices: new Float32Array(pos.array as Float32Array) };
}

describe('Würfel-Physik-Vorausrechnung (#1456)', () => {
  it('trifft über 1 000 Zufallswürfe (W6) immer exakt den Sollwert', async () => {
    // 200 Würfe mit je 5 Würfeln = 1 000 geworfene W6-Würfel (wie im Würfelblock).
    const runs = 200;
    const perRun = 5;
    let totalMs = 0;
    let maxMs = 0;
    let checked = 0;

    for (let r = 0; r < runs; r++) {
      const values = Array.from({ length: perRun }, (_, i) => ((r * 7 + i * 3) % 6) + 1);
      const res = await simulateDiceThrow({
        dice: values.map((v, i) => ({
          value: v,
          size: 0.05,
          targetSpot: [(i - 2) * 0.08, 0, 0],
        })),
        arena: { center: [0, 0], halfX: 0.28, halfZ: 0.22 },
        seed: 1000 + r * 37,
        unitSize: 0.05,
      });

      totalMs += res.computeMs;
      if (res.computeMs > maxMs) maxMs = res.computeMs;
      expect(res.trajectories).toHaveLength(perRun);

      for (let i = 0; i < perRun; i++) {
        const traj = res.trajectories[i]!;
        const sampled = sampleTrajectory(traj, traj.duration + 1);
        expect(sampled.done).toBe(true);
        const top = findTopFace(sampled.quaternion, W6_TARGETS);
        expect(top.value).toBe(values[i]);
        expect(top.dot).toBeGreaterThan(0.95);
        checked++;
      }
    }

    expect(checked).toBe(1000);
    const avgMs = totalMs / runs;
    // Ziel: deutlich unter 30 ms je 5-Würfel-Wurf.
    expect(avgMs).toBeLessThan(30);
    // eslint-disable-next-line no-console
    console.info(`[physik3d/dice] 1 000 W6-Würfel (200×5): Ø ${avgMs.toFixed(2)} ms/Wurf, max ${maxMs.toFixed(2)} ms`);
  }, 30_000);

  it('trifft den Sollwert für alle Würfelformen aus dice3d (W2, W3, W4, W6, W8, W10, W12, W20, Prozent, Kugel)', async () => {
    const cases: { sides: number; faces: DieFaces }[] = [
      ...SHAPED_SIDES.map((sides) => ({ sides, faces: 'standard' as const })),
      { sides: 10, faces: 'percent-tens' },
      { sides: 10, faces: 'percent-ones' },
      { sides: 7, faces: 'standard' },
    ];

    for (const c of cases) {
      const shape = buildDieShape(c.sides, c.faces);
      const targets = shapeToTargets(shape);
      const collider = shapeToCollider(shape);

      // Mehrere Werte je Würfelform prüfen (inkl. 1, Mitte, Maximum).
      const sampleValues = Array.from(new Set([1, Math.max(1, Math.floor(c.sides / 2)), c.sides]));
      for (const value of sampleValues) {
        const res = await simulateDiceThrow({
          dice: [{ value, size: shape.radius * 1.4, collider, targets }],
          arena: { center: [0, 0], halfX: 5, halfZ: 4 },
          seed: c.sides * 997 + value * 31,
          unitSize: 1.2,
        });

        const traj = res.trajectories[0]!;
        const end = sampleTrajectory(traj, traj.duration + 1);
        expect(end.done).toBe(true);

        if (c.sides === 7) {
          // Kugel: dynamische Beschriftung (+Y lokal) muss am Ende oben liegen.
          const up = new Vector3(0, 1, 0).applyQuaternion(end.quaternion);
          expect(up.y).toBeGreaterThan(0.95);
        } else {
          const top = findTopFace(end.quaternion, targets);
          expect(top.value).toBe(value);
          expect(top.dot).toBeGreaterThan(0.95);
        }
      }
    }
  }, 30_000);

  it('lässt gehaltene Würfel (still) an ihrer Position liegen', async () => {
    const heldPos: [number, number, number] = [-0.12, 0.025, 0.04];
    const q = restingW6Quaternion(6);
    const heldQuat: [number, number, number, number] = [q.x, q.y, q.z, q.w];

    const res = await simulateDiceThrow({
      dice: [
        { value: 6, size: 0.05, still: true, position: heldPos, quaternion: heldQuat },
        { value: 4, size: 0.05, targetSpot: [0.06, 0, 0] },
      ],
      arena: { center: [0, 0], halfX: 0.25, halfZ: 0.2 },
      seed: 42,
      unitSize: 0.05,
    });

    expect(res.trajectories[0]!.still).toBe(true);
    expect(res.trajectories[0]!.endPosition).toEqual(heldPos);
    expect(res.trajectories[0]!.endQuaternion).toEqual(heldQuat);

    const end1 = sampleTrajectory(res.trajectories[1]!, res.trajectories[1]!.duration + 1);
    const top1 = findTopFace(end1.quaternion, W6_TARGETS);
    expect(top1.value).toBe(4);
  });

  it('hält Mäxle-Würfel innerhalb des Becher-Colliders', async () => {
    const cup = { at: [0, 0.03] as const, radius: 0.068, height: 0.095 };
    const res = await simulateDiceThrow({
      dice: [
        { value: 2, size: 0.036 },
        { value: 1, size: 0.036 },
      ],
      cup,
      seed: 2121,
      unitSize: 0.05,
    });

    for (let i = 0; i < 2; i++) {
      const traj = res.trajectories[i]!;
      const dx = traj.endPosition[0] - cup.at[0];
      const dz = traj.endPosition[2] - cup.at[1];
      const dist = Math.hypot(dx, dz);
      // Beide Würfel liegen unter dem Becher.
      expect(dist).toBeLessThan(cup.radius);
      const q = new Quaternion(...traj.endQuaternion);
      const top = findTopFace(q, W6_TARGETS);
      expect(top.value).toBe(i === 0 ? 2 : 1);
      expect(top.dot).toBeGreaterThan(0.95);
    }
  });
});
