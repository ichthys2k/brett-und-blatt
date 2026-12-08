import RAPIER from '@dimforge/rapier3d-compat';
import type { TableSpec } from '@brett-und-blatt/engine';
import { beforeAll, describe, expect, it } from 'vitest';
import { tableColliders, type ColliderSpec, type Vec3 } from '../src/colliders';

beforeAll(async () => {
  await RAPIER.init();
});

function buildWorld(colliders: readonly ColliderSpec[]) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  for (const c of colliders) {
    const desc =
      c.kind === 'cuboid'
        ? RAPIER.ColliderDesc.cuboid(...c.half)
        : RAPIER.ColliderDesc.cylinder(c.halfHeight, c.radius);
    desc.setTranslation(...c.position);
    if (c.kind === 'cuboid' && c.yaw) {
      desc.setRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) });
    }
    world.createCollider(desc, fixed);
  }
  return world;
}

function stepBall(world: InstanceType<typeof RAPIER.World>, at: Vec3, velocity: Vec3 = [0, 0, 0], radius = 0.015, steps = 240): Vec3 {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...at).setLinvel(...velocity).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.ball(radius).setRestitution(0.2), body);
  world.timestep = 1 / 72;
  for (let i = 0; i < steps; i += 1) world.step();
  const p = body.translation();
  return [p.x, p.y, p.z];
}

describe('physik3d: Tisch-Collider', () => {
  it('baut Tischplatte, Rand und Fangboden auch ohne TableSpec', () => {
    const list = tableColliders();
    expect(list.some((c) => c.id === 'tisch-platte' && c.kind === 'cylinder')).toBe(true);
    expect(list.filter((c) => c.id.startsWith('tisch-rand-'))).toHaveLength(16);
    expect(list.some((c) => c.id === 'fangboden' && c.kind === 'cuboid')).toBe(true);
    expect(tableColliders(null, { rimHeight: 0, floorY: null })).toHaveLength(1);
  });

  it('leitet grid (mit at, ohne leere Platte), points (rect/round/hex), rack und supply ab', () => {
    const spec: TableSpec = {
      zones: [
        { kind: 'grid', id: 'brett', cols: 3, rows: 3, cell: 0.08, plate: [0.28, 0.28], at: [0.05, -0.02] },
        { kind: 'grid', id: 'overlay', cols: 3, rows: 3, cell: 0.08, plate: [0, 0] },
        { kind: 'points', id: 'kreis', points: [[0, 0]], lines: [], plate: [0.42, 0.42], shape: 'round' },
        { kind: 'points', id: 'sechs', points: [[0, 0]], lines: [], plate: [0.36, 0.36], shape: 'hex' },
        { kind: 'points', id: 'rechteck', points: [[0, 0]], lines: [], plate: [0.32, 0.32] },
        { kind: 'rack', id: 'gestell', cols: 7, rows: 6, cell: 0.045 },
        { kind: 'supply', id: 'schale', owner: 0, at: [-0.25, 0.1], style: 'bowl', piece: { shape: 'stone', color: 'dark' } },
        { kind: 'supply', id: 'deckel', owner: 1, at: [0.25, -0.1], style: 'lid', piece: { shape: 'stone', color: 'light' } },
      ],
      objects: [],
      actions: [],
    };
    const colliders = tableColliders(spec);
    const ids = colliders.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);

    expect(colliders.find((c) => c.id === 'zone-brett-platte')).toEqual({
      kind: 'cuboid',
      id: 'zone-brett-platte',
      position: [0.05, 0.008, -0.02],
      half: [0.14, 0.008, 0.14],
    });
    expect(colliders.find((c) => c.id === 'zone-overlay-platte')).toBeUndefined();
    expect(colliders.find((c) => c.id === 'zone-kreis-platte')?.kind).toBe('cylinder');
    expect(colliders.find((c) => c.id === 'zone-sechs-platte')?.kind).toBe('cylinder');
    expect(colliders.find((c) => c.id === 'zone-rechteck-platte')?.kind).toBe('cuboid');
    expect(colliders.some((c) => c.id === 'zone-gestell-sockel')).toBe(true);
    expect(colliders.some((c) => c.id === 'zone-gestell-wand')).toBe(true);
    expect(colliders.some((c) => c.id === 'zone-schale-schale')).toBe(true);
    expect(colliders.some((c) => c.id === 'zone-deckel-deckel')).toBe(true);

    for (const c of colliders) {
      if (c.kind === 'cuboid') {
        for (const h of c.half) expect(h).toBeGreaterThan(0);
      } else {
        expect(c.halfHeight).toBeGreaterThan(0);
        expect(c.radius).toBeGreaterThan(0);
      }
    }
  });

  it('Rapier-Simulation: Körper bleibt auf Brett liegen und prallt am Tischrand ab', () => {
    const spec: TableSpec = {
      zones: [{ kind: 'grid', id: 'g', cols: 3, rows: 3, cell: 0.08, plate: [0.28, 0.28] }],
      objects: [],
      actions: [],
    };
    const world = buildWorld(tableColliders(spec, { rimHeight: 0.08 }));
    // Auf das Brett fallen lassen (Brettoberkante bei y = 0.016, Kugelradius 0.015 → ~0.031)
    const landed = stepBall(world, [0, 0.3, 0]);
    expect(landed[1]).toBeGreaterThan(0.025);
    expect(landed[1]).toBeLessThan(0.045);

    // Waagerecht Richtung Rand rollen lassen: der Tischrand hält die Kugel auf der Platte.
    const bounced = stepBall(world, [0.4, 0.02, 0], [1.2, 0, 0], 0.015, 180);
    expect(Math.hypot(bounced[0], bounced[2])).toBeLessThan(0.62);
    expect(bounced[1]).toBeGreaterThan(-0.01);
  });
});
