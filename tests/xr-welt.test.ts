/**
 * VR-Taverne T0 (#907): Raumplan und Kollisionswelt. Die Physik-Prüfung baut die Welt aus
 * `worldColliders` mit echtem Rapier (WASM) nach und lässt Körper fallen und gegen Wände fliegen.
 */
// Rapier ist Abhängigkeit der XR-App, nicht des Hauptordners: direkt aus ihrem Paketordner.
import RAPIER from '../apps/xr/node_modules/@dimforge/rapier3d-compat';
import { getFigureModel } from '../packages/tisch3d/src/figures/catalog';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHANDELIER, FIREPLACE, FIRE_POSITION, FURNISHINGS, GAME_TABLE, INN_DECOR, ROOM, SIDE_TABLES, TABLES, WALL_CLOCK, WINDOWS, beforeFireplace, chairPosition, insideRoom, worldColliders, type ColliderSpec, type Vec3 } from '../apps/xr/src/world';
import { handAngles } from '../apps/xr/src/scene/tavern/WallClock';
import { candleFlicker, fireFlicker } from '../apps/xr/src/scene/tavern/flicker';
import { tableToWorld, worldToTable } from '../apps/xr/src/table-frame';

beforeAll(async () => {
  await RAPIER.init();
});

function buildWorld(colliders: ColliderSpec[]) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  for (const c of colliders) {
    const desc = c.kind === 'cuboid' ? RAPIER.ColliderDesc.cuboid(...c.half) : RAPIER.ColliderDesc.cylinder(c.halfHeight, c.radius);
    desc.setTranslation(...c.position);
    if (c.kind === 'cuboid' && c.yaw) desc.setRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) });
    world.createCollider(desc, fixed);
  }
  return world;
}

function drop(world: InstanceType<typeof RAPIER.World>, at: Vec3, velocity: Vec3 = [0, 0, 0], radius = 0.02, steps = 400) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...at).setLinvel(...velocity).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.ball(radius).setRestitution(0.2), body);
  world.timestep = 1 / 72;
  for (let i = 0; i < steps; i += 1) world.step();
  const p = body.translation();
  return [p.x, p.y, p.z] as Vec3;
}

describe('Raumplan der Taverne (T0)', () => {
  it('der Spieltisch steht, wo er immer stand', () => {
    expect(GAME_TABLE.center).toEqual([0, 0.74, -0.55]);
    expect(GAME_TABLE.radius).toBe(0.62);
    expect(TABLES.filter((t) => t.game)).toHaveLength(1);
  });

  it('alle Tische und Stühle liegen im Raum und überlappen sich nicht', () => {
    for (const t of TABLES) expect(insideRoom(t.center, t.radius)).toBe(true);
    for (const t of SIDE_TABLES) for (const a of t.chairs) expect(insideRoom(chairPosition(t, a), 0.3)).toBe(true);
    for (let i = 0; i < TABLES.length; i += 1)
      for (let j = i + 1; j < TABLES.length; j += 1) {
        const a = TABLES[i]!;
        const b = TABLES[j]!;
        // Platz für Stühle und einen Durchgang: mindestens zwei Stuhlabstände plus 60 cm.
        expect(Math.hypot(a.center[0] - b.center[0], a.center[2] - b.center[2])).toBeGreaterThan(a.radius + b.radius + 0.76 + 0.6);
      }
  });

  it('der Kamin steht frei von den Tischen', () => {
    for (const t of TABLES) expect(Math.hypot(t.center[0] - FIREPLACE.position[0], t.center[2] - FIREPLACE.position[2])).toBeGreaterThan(t.radius + 0.9);
  });

  it('der Kaminblock steht ganz im Raum, das Feuer in seiner Öffnung', () => {
    for (const side of [-1, 1]) {
      const back = beforeFireplace(-FIREPLACE.depth, (side * FIREPLACE.width) / 2);
      expect(insideRoom(back), `Ecke ${back}`).toBe(true);
    }
    const front = beforeFireplace(0);
    const dist = Math.hypot(FIRE_POSITION[0] - front[0], FIRE_POSITION[2] - front[2]);
    expect(dist).toBeCloseTo(FIREPLACE.opening.depth / 2, 6);
  });

  it('Möbel stehen im Raum und nicht in Tischen, Stühlen oder dem Kamin', () => {
    const floor = FURNISHINGS.filter((f) => f.footprint && f.position[1] === 0);
    const chairs = SIDE_TABLES.flatMap((t) => t.chairs.map((a) => chairPosition(t, a)));
    for (const f of floor) {
      const r = Math.max(...f.footprint!) * 0.8;
      expect(insideRoom(f.position, Math.min(...f.footprint!) * 0.9), f.model).toBe(true);
      for (const t of TABLES) expect(Math.hypot(f.position[0] - t.center[0], f.position[2] - t.center[2]), `${f.model} an ${t.id}`).toBeGreaterThan(t.radius + r);
      for (const c of chairs) expect(Math.hypot(f.position[0] - c[0], f.position[2] - c[2]), `${f.model} an Stuhl`).toBeGreaterThan(r + 0.2);
      const fire = beforeFireplace(-FIREPLACE.depth / 2);
      expect(Math.hypot(f.position[0] - fire[0], f.position[2] - fire[2]), f.model).toBeGreaterThan(FIREPLACE.depth / 2 + r);
    }
  });

  it('Kleines auf den Tischen liegt auf der Platte', () => {
    for (const f of FURNISHINGS.filter((x) => !x.footprint && x.position[1] > 0.5)) {
      const t = TABLES.find((x) => Math.hypot(f.position[0] - x.center[0], f.position[2] - x.center[2]) < x.radius);
      expect(t, f.model).toBeDefined();
      expect(f.position[1]).toBeCloseTo(t!.center[1], 6);
    }
  });

  it('Wirtshaus: jedes Katalogmodell ist bekannt, Wandschmuck und Tresengut hängen im Raum (#1498)', () => {
    for (const f of [...FURNISHINGS, ...INN_DECOR].filter((x) => x.model.includes('.'))) {
      expect(getFigureModel(f.model), f.model).not.toBeNull();
      expect(f.size, f.model).toBeDefined();
      expect(insideRoom(f.position), f.model).toBe(true);
    }
  });

  it('Fenster, Uhr und Kronleuchter hängen an Wand bzw. Decke', () => {
    for (const w of WINDOWS) expect(Math.abs(w.center[0]) === ROOM.halfX || Math.abs(w.center[2]) === ROOM.halfZ).toBe(true);
    expect(Math.abs(WALL_CLOCK.position[2])).toBeGreaterThan(ROOM.halfZ - 0.1);
    expect(CHANDELIER[1]).toBeGreaterThan(ROOM.height - 0.1);
  });

  it('Uhrzeiger und Flackern', () => {
    expect(handAngles(3, 0, 0).hour).toBeCloseTo(Math.PI / 2, 9);
    expect(handAngles(15, 30, 0).minute).toBeCloseTo(Math.PI, 9);
    expect(handAngles(0, 0, 45).second).toBeCloseTo((3 * Math.PI) / 2, 9);
    for (let t = 0; t < 60; t += 0.137) {
      expect(fireFlicker(t)).toBeGreaterThan(0.7);
      expect(fireFlicker(t)).toBeLessThan(1.3);
      expect(candleFlicker(t, 1)).toBeGreaterThan(0.7);
    }
  });

  it('Kollisionswelt: Boden, Decke, vier Wände, Kamin, Platte und Fuß je Tisch', () => {
    const ids = worldColliders().map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['boden', 'decke', 'wand-hinten', 'wand-vorn', 'wand-links', 'wand-rechts', 'kamin', 'regal-2', 'sessel-0']));
    for (const t of TABLES) expect(ids).toEqual(expect.arrayContaining([`${t.id}-platte`, `${t.id}-fuss`]));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Mixed Reality: nur die Platte des Spieltischs, mitskaliert', () => {
    const only = worldColliders({ onlyGameTable: true, tableScale: 0.5 });
    expect(only).toHaveLength(1);
    const top = only[0]!;
    expect(top.kind === 'cylinder' && top.radius).toBeCloseTo(GAME_TABLE.radius * 0.5);
  });

  it('Tischsystem rechnet weiter um die Mitte des Spieltischs', () => {
    expect(worldToTable(GAME_TABLE.center, 0.5, 1)).toEqual(GAME_TABLE.center);
    const p: Vec3 = [0.2, 0.8, -0.3];
    worldToTable(tableToWorld(p, 0.7, 0.4), 0.7, 0.4).forEach((v, i) => expect(v).toBeCloseTo(p[i]!, 9));
  });
});

describe('Physik der Taverne (T0, Rapier)', () => {
  it('ein Würfel bleibt auf der Platte jedes Tischs liegen', () => {
    for (const t of TABLES) {
      const world = buildWorld(worldColliders());
      const p = drop(world, [t.center[0] + 0.1, t.center[1] + 0.5, t.center[2]]);
      expect(p[1]).toBeCloseTo(t.center[1] + 0.02, 2);
      expect(Math.hypot(p[0] - t.center[0], p[2] - t.center[2])).toBeLessThan(t.radius);
    }
  });

  it('neben dem Tisch fällt er auf den Boden', () => {
    const world = buildWorld(worldColliders());
    const p = drop(world, [0, 1.5, 1.5]);
    expect(p[1]).toBeCloseTo(0.02, 2);
  });

  it('was mit 8 m/s gegen eine Wand fliegt, bleibt im Raum', () => {
    for (const v of [[8, 1, 0], [-8, 1, 0], [0, 1, 8], [0, 1, -8], [0, 9, 0]] as Vec3[]) {
      const world = buildWorld(worldColliders());
      const p = drop(world, [0.5, 1.4, 1.2], v, 0.02, 720);
      expect(insideRoom(p, -0.05), `${v} → ${p.map((n) => n.toFixed(2))}`).toBe(true);
    }
  });

  it('in Mixed Reality trägt die verkleinerte Platte, daneben fällt es durch', () => {
    const world = buildWorld(worldColliders({ onlyGameTable: true, tableScale: 0.5 }));
    const c = GAME_TABLE.center;
    expect(drop(world, [c[0] + 0.2, c[1] + 0.3, c[2]])[1]).toBeCloseTo(c[1] + 0.02, 2);
    const world2 = buildWorld(worldColliders({ onlyGameTable: true, tableScale: 0.5 }));
    expect(drop(world2, [c[0] + 0.45, c[1] + 0.3, c[2]])[1]).toBeLessThan(0);
  });

  it('der Boden reicht über die Wände hinaus (keine Lücke in den Ecken)', () => {
    const floor = worldColliders().find((c) => c.id === 'boden');
    expect(floor?.kind === 'cuboid' && floor.half[0]).toBeGreaterThan(ROOM.halfX);
    expect(floor?.kind === 'cuboid' && floor.half[2]).toBeGreaterThan(ROOM.halfZ);
  });
});
