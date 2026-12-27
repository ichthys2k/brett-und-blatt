import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { moverPositionAt, moverToPlatform, MechanismLog } from '@brett-und-blatt/physik3d/mechanism';
import type { FzMap, Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { expect } from 'vitest';
import { liftClear, mechanismSpec, openNow, sensors, staticColliders, syncMechanism } from '../src/console/figurenzauber/logic';

/* Wege auf einer Karte mit der echten Bewegung (Rapier) ablaufen: Wegpunkte, wie ein Mensch sie läuft. */

export interface Leg {
  to: [number, number];
  jump?: boolean;
  climb?: boolean;
  duck?: boolean;
  y?: number;
  off?: boolean;
  glide?: boolean;
  sec?: number;
}

/** Türen und Tor stehen für diese Läufe offen oder zu; `dark`: Der Strom liegt beim Aufzug. */
export async function run(map: FzMap, start: Vec3, legs: Leg[], { open = [] as string[], dark = false, at = 0, trace = false } = {}): Promise<{ pos: Vec3; done: number; top: number }> {
  const spec = mechanismSpec(map);
  const log = new MechanismLog();
  const opened = new Set<string>();
  const darkTime = dark ? { from: 0, until: 1e9 } : undefined;
  const colliders = [...staticColliders(map)];
  let clock = at;
  let feet: Vec3 = [...start];
  const platforms = spec.movers.map((m) => {
    const platform = moverToPlatform(spec, m, log);
    const lift = map.lifts?.find((l) => l.id === m.id);
    return lift ? { ...platform, positionAt: (sec: number) => liftClear(lift.box, moverPositionAt(spec, m, log, sec), feet) } : platform;
  });
  const sim = await WorldPhysicsSimulation.create({ spawn: [...start], colliders, platforms, sensors: sensors(map), profile: 'precise', paraglider: true });
  let s: CharacterMotionState = sim.getState();
  let done = 0;
  let top = s.pos[1];
  for (const leg of legs) {
    let held = false;
    let ok = false;
    for (let i = 0; i < 60 * (leg.sec ?? 8); i += 1) {
      const dx = leg.to[0] - s.pos[0];
      const dz = leg.to[1] - s.pos[2];
      const d = Math.hypot(dx, dz);
      const onGround = s.grounded && !s.ladder?.active;
      if (d < 0.35 && (leg.y === undefined || (onGround && Math.abs(s.pos[1] - leg.y) < 0.3))) {
        ok = true;
        break;
      }
      const k = d > 0.15 ? 1 / d : 0;
      const wallJump = Boolean(leg.off) && !s.grounded && (s.wall?.coyoteMs ?? 0) > 0 && !s.wall?.run && !s.ladder?.active;
      const press: boolean = Boolean(leg.jump) && (s.grounded || wallJump) && !s.ledge?.mode.match(/hang|mantle/) && !held;
      held = press;
      const jumpHeld = Boolean(leg.glide) || (Boolean(leg.jump) && (!s.grounded || press));
      clock += FIXED_STEP;
      const want = openNow(map, { doors: open, gateOpen: open.includes('ausgang'), ...(darkTime ? { dark: darkTime } : {}) }, clock * 1000);
      for (const d2 of map.doors ?? []) if (open.includes(d2.id)) want.add(d2.id);
      else want.delete(d2.id);
      syncMechanism(log, map, opened, want, clock * 1000);
      s = sim.step({ moveX: dx * k, moveZ: dz * k, jumpHeld, jumpPressed: press, sprintHeld: false, crouchHeld: leg.duck ?? false, climbAxis: leg.climb ? 1 : 0 }, FIXED_STEP, [], clock).state;
      feet = [...s.pos];
      top = Math.max(top, s.pos[1]);
      if (trace && i % 20 === 0) console.log(done, s.pos.map((v) => v.toFixed(2)).join(), s.grounded, s.ledge?.mode, s.wall?.mode, moverPositionAt(spec, spec.movers.at(-1)!, log, clock)[1].toFixed(1));
    }
    if (!ok) break;
    done += 1;
  }
  const pos: Vec3 = [...s.pos];
  sim.dispose();
  return { pos, done, top };
}

export async function reaches(map: FzMap, start: Vec3, legs: Leg[], goal: Vec3, radius = 0.8, options: Parameters<typeof run>[3] = {}): Promise<void> {
  const { pos, done } = await run(map, start, legs, options);
  const where = `nach ${done}/${legs.length} Abschnitten bei ${pos.map((v) => v.toFixed(2)).join(', ')}`;
  expect(Math.hypot(pos[0] - goal[0], pos[2] - goal[2]), where).toBeLessThanOrEqual(radius);
  expect(Math.abs(pos[1] - goal[1]), where).toBeLessThan(0.6);
}
