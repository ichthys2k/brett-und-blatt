import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { BURG_LICHTENSTEIN as map, FZ_REACH, sightClear, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { clearFraction, sensors, staticColliders, walls } from '../src/console/figurenzauber/logic';

/*
 * Burg Lichtenstein mit der echten Bewegung (Rapier): Jedes Siegel, jede Winde und der Ausgang sind erreichbar, und zu
 * den Verstecken führen je zwei Wege. Die Wege sind Wegpunkte, wie ein Mensch sie läuft.
 */

interface Leg {
  to: [number, number];
  /** Sprung, sobald man am Boden (oder an der Wand) ist. */
  jump?: boolean;
  /** Stick „vor“ für Leitern. */
  climb?: boolean;
  duck?: boolean;
  /** Fertig erst auf dieser Höhe (stehend). */
  y?: number;
  /** Gleitschirm: Sprung gehalten. */
  glide?: boolean;
  sprint?: boolean;
  sec?: number;
  /** Von der Wand abspringen. */
  off?: boolean;
}

async function run(start: Vec3, legs: Leg[], trace = false): Promise<{ pos: Vec3; done: number }> {
  const sim = await WorldPhysicsSimulation.create({ spawn: [...start], colliders: staticColliders(map), sensors: sensors(map), profile: 'precise', paraglider: true });
  let s: CharacterMotionState = sim.getState();
  let done = 0;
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
      s = sim.step({ moveX: dx * k, moveZ: dz * k, jumpHeld, jumpPressed: press, sprintHeld: leg.sprint ?? false, crouchHeld: leg.duck ?? false, climbAxis: leg.climb ? 1 : 0 }, FIXED_STEP).state;
      if (trace && i % 20 === 0) console.log(done, s.pos.map((v) => v.toFixed(1)).join(), s.grounded, s.ledge?.mode, s.wall?.mode);
    }
    if (!ok) break;
    done += 1;
  }
  const pos: Vec3 = [...s.pos];
  sim.dispose();
  return { pos, done };
}

async function reaches(start: Vec3, legs: Leg[], goal: Vec3, radius: number): Promise<void> {
  const { pos, done } = await run(start, legs);
  const where = `nach ${done}/${legs.length} Abschnitten bei ${pos.map((v) => v.toFixed(2)).join(', ')}`;
  expect(Math.hypot(pos[0] - goal[0], pos[2] - goal[2]), where).toBeLessThanOrEqual(radius);
  expect(Math.abs(pos[1] - goal[1]), where).toBeLessThan(0.6);
}

const seal = (id: string) => map.seals.find((s) => s.id === id)!.pos;
const winch = (id: string) => map.winches!.find((w) => w.id === id)!.pos;
const YARD: Vec3 = [-4.5, 0, 8];
const COURT: Vec3 = [0, 0, 0];

describe('Burg Lichtenstein: Aufbau', () => {
  it('Startplätze, Siegel, Winden und Ausgang stehen frei und auf festem Grund', () => {
    const inside = (p: Vec3) => map.solids.find((b) => Math.abs(p[0] - b.x) < b.w / 2 + 0.25 && Math.abs(p[2] - b.z) < b.d / 2 + 0.25 && p[1] + 0.1 > b.y && p[1] + 0.1 < b.y + b.h);
    const floor = (p: Vec3) => map.solids.some((b) => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[2] - b.z) <= b.d / 2 && Math.abs(b.y + b.h - p[1]) < 0.01);
    for (const p of [...map.spawns, ...map.seals.map((s) => s.pos), ...map.winches!.map((w) => w.pos), map.exit.pos]) {
      expect(inside(p), p.join()).toBeUndefined();
      expect(floor(p), p.join()).toBe(true);
    }
  });

  it('Siegel sind nicht durch Decken oder Wände zu greifen', () => {
    const boxes = walls(map, new Set());
    for (const s of map.seals) {
      for (const [dx, dy, dz] of [[0, -3.8, 0], [0, 4, 0]] as const) {
        const from: Vec3 = [s.pos[0] + dx, s.pos[1] + dy, s.pos[2] + dz];
        expect(Math.abs(dy) <= FZ_REACH && sightClear([from[0], from[1] + 1.5, from[2]], [s.pos[0], s.pos[1] + 1, s.pos[2]], boxes)).toBe(false);
      }
    }
  });

  it('Kamera wird vor Wände gezogen', () => {
    const boxes = walls(map, new Set());
    expect(clearFraction([-5, 1.4, -18], [-12, 3, -18], boxes)).toBeLessThan(0.4);
    expect(clearFraction([0, 1.4, 10], [0, 3, 14], boxes)).toBe(1);
  });
});

describe('Burg Lichtenstein: Wege', () => {
  it('Kapellendach: Leiter von Norden', () =>
    reaches([8, 0, -10], [{ to: [12, -9.6] }, { to: [12, -7.4], climb: true, y: 4.4 }, { to: seal('kapelle').filter((_, i) => i !== 1) as [number, number] }], seal('kapelle'), 1));

  it('Kapellendach: Wandsprung zwischen Pfeiler und Westwand', () =>
    reaches([7.9, 0, 3], [{ to: [7.9, -1] }, { to: [9.6, -1], jump: true, off: true, y: 4.4, sec: 12 }, { to: [11, -6] }], seal('kapelle'), 1));

  it('Keller: durch den Längsgang vom Graben', () =>
    reaches([0, -4, 20], [{ to: [0.9, 19] }, { to: [0, 7] }, { to: [-8.5, 7.5] }], seal('keller'), 1));

  it('Keller: vom Quergang geduckt durch den Kriechspalt', () =>
    reaches([-17, -4, -6.5], [{ to: [-6.3, -6.5] }, { to: [-6.3, 3], duck: true, sec: 12 }, { to: [-8.5, 7.5] }], seal('keller'), 1));

  it('Turm: drei Leitern', () =>
    reaches(
      COURT,
      [
        { to: [-5, 2] }, { to: [-10.5, 2] }, { to: [-10.5, -0.8], climb: true, y: 3.8 },
        { to: [-8.3, -0.6] }, { to: [-7.8, -3] }, { to: [-8.3, -5.4] }, { to: [-10.5, -5.7] }, { to: [-10.5, -4.6], climb: true, y: 7.6 },
        { to: [-8.9, -4.6] }, { to: [-8.7, -3] }, { to: [-10.4, -3], climb: true, y: 11.4 },
      ],
      seal('turm'),
      1,
    ));

  it('Turm: Wandlauf an der Westseite', () =>
    reaches([-16, 0, -3], [{ to: [-12.9, -3], jump: true, y: 3.8 }, { to: [-11.9, -3], jump: true, y: 7.6 }, { to: [-10.8, -3], jump: true, y: 11.4 }], seal('turm'), 1.2));

  it('Altan: Saalleiter aufs Dach', () =>
    reaches([0, 0, -12], [{ to: [0, -17] }, { to: [4, -18] }, { to: [7.6, -18], climb: true, y: 5 }, { to: [6.7, -20.5] }, { to: [3, -20] }, { to: [0, -30.6] }], seal('altan'), 1));

  it('Altan: über den Anbau', () =>
    reaches([-13.5, 0, -22], [{ to: [-9.3, -22], jump: true, y: 2.6 }, { to: [-7, -22], jump: true, y: 5 }, { to: [0, -30.6] }], seal('altan'), 1));

  it('Turm abwärts: Gleitschirm aufs Felsband, durch den Stollen zurück in den Saal', async () => {
    const down = await run([-10.5, 11.4, -3], [{ to: [-10.5, -45], glide: true, sec: 8 }]);
    expect(down.pos[1], down.pos.join()).toBeLessThan(-2.5);
    expect(down.pos[2]).toBeLessThan(-30);
    const landed = await run([-10.5, -4, -32.5], [{ to: [-5.4, -32] }, { to: [-6.45, -26.4] }, { to: [-6.45, -23] }, { to: [-5.4, -23] }, { to: [-5.4, -27], climb: true, y: 0 }]);
    expect(landed.done, landed.pos.join()).toBe(5);
  });

  it('Schacht hinter dem Altar führt in die Kasematten und zurück', () =>
    reaches([16, -4, -6.5], [{ to: [15, -7.65] }, { to: [13.4, -7.65] }, { to: [13.4, -6.8] }, { to: [15, -6.8], climb: true, y: 0 }], [14.8, 0, -6.8], 0.6));

  it('Die Leitern im Gang halten niemanden auf, der von hinten kommt', async () => {
    // „Stick vor“ greift jede Leiter: Ohne Rückwand stieg man von hinten unter die Decke und hing dort fest.
    await reaches([16.5, -4, -6.8], [{ to: [15, -7.65], climb: true }, { to: [11, -7.65], climb: true }], [11, -4, -7.65], 0.6);
    await reaches([-5.4, -4, -30], [{ to: [-6.45, -26.4], climb: true }, { to: [-6.45, -22], climb: true }], [-6.45, -4, -22], 0.6);
    const head = await run([-5.4, -4, -30], [{ to: [-5.4, -23], climb: true, sec: 4 }]);
    expect(head.pos[1], head.pos.join()).toBeLessThan(-3.5);
  });

  it('Winde auf der Bastion: Kantengriff oder über die Ringmauer', async () => {
    await reaches([9, 0, 16], [{ to: [13.6, 15.6], jump: true, y: 2.8 }, { to: [14.8, 15] }], winch('bastion'), 1);
    await reaches([14, 0, 9], [{ to: [17.4, 9], jump: true, y: 2.8 }, { to: [17.4, 12.6] }, { to: [15, 15] }], winch('bastion'), 1);
  });

  it('Winde an der Felsnase: vom Hof', () => reaches([-12, 0, -10], [{ to: [-12, -16] }, { to: [-14.5, -27], sec: 12 }], winch('fels'), 1));

  it('Ausgang: Kriechgang oder Leiter über die Zwingermauer, dann durchs Tor auf die Brücke', async () => {
    await reaches([-12.2, 0, 1], [{ to: [-12.2, 3] }, { to: [-12.2, 8.5], duck: true, sec: 12 }], [-12.2, 0, 8.5], 0.6);
    await reaches([8.5, 0, 2], [{ to: [8.5, 4.2] }, { to: [8.5, 5.6], climb: true, y: 4 }, { to: [8.5, 8], y: 0 }], [8.5, 0, 8], 0.6);
    // Mit offenem Tor (ohne Gatter in den Kästen).
    await reaches([0, 0, 9], [{ to: [0, 21.5] }], map.exit.pos, 1);
  });

  it('Aus dem Graben und vom Felsband führen Leitern nach oben', async () => {
    await reaches([-14.5, -4, 21], [{ to: [-14.5, 16], climb: true, y: 0 }], [-14.5, 0, 16], 0.8);
    await reaches([-20, -4, 0], [{ to: [-16, 0], climb: true, y: 0 }], [-16, 0, 0], 0.8);
    await reaches([20, -4, 0], [{ to: [16, 0], climb: true, y: 0 }], [16, 0, 0], 0.8);
  });

  it('niemand fällt aus der Karte', async () => {
    const west = await run([-17, 0, -20], [{ to: [-40, -20], jump: true, sec: 8 }]);
    expect(west.pos[0]).toBeGreaterThan(-22.7);
    expect(west.pos[1]).toBeGreaterThan(-4.5);
    const north = await run([-10.5, 11.4, -3], [{ to: [-10.5, -60], glide: true, sec: 14 }]);
    expect(north.pos[2]).toBeGreaterThan(-34.8);
    expect(north.pos[1]).toBeGreaterThan(-4.5);
  });
});
