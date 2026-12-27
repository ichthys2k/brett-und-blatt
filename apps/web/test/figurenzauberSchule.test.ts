import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { moverPositionAt, moverToPlatform, MechanismLog } from '@brett-und-blatt/physik3d/mechanism';
import { SCHULE as map, FZ_REACH, sightClear, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { liftClear, mechanismSpec, openNow, sensors, staticColliders, syncMechanism, walls } from '../src/console/figurenzauber/logic';

/*
 * Die Schule mit der echten Bewegung (Rapier): Jedes Siegel, jede Winde, der Schalter und der Ausgang sind erreichbar,
 * jedes Versteck auf zwei Wegen. Die Wege sind Wegpunkte, wie ein Mensch sie läuft.
 */

interface Leg {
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
async function run(start: Vec3, legs: Leg[], { open = [] as string[], dark = false, at = 0, trace = false } = {}): Promise<{ pos: Vec3; done: number; top: number }> {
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

async function reaches(start: Vec3, legs: Leg[], goal: Vec3, radius = 0.8, options: Parameters<typeof run>[2] = {}): Promise<void> {
  const { pos, done } = await run(start, legs, options);
  const where = `nach ${done}/${legs.length} Abschnitten bei ${pos.map((v) => v.toFixed(2)).join(', ')}`;
  expect(Math.hypot(pos[0] - goal[0], pos[2] - goal[2]), where).toBeLessThanOrEqual(radius);
  expect(Math.abs(pos[1] - goal[1]), where).toBeLessThan(0.6);
}

const seal = (id: string) => map.seals.find((s) => s.id === id)!.pos;
const winch = (id: string) => map.winches!.find((w) => w.id === id)!.pos;

describe('Schule: Aufbau', () => {
  it('Startplätze, Siegel, Winden, Schalter, Geheimwege und Ausgang stehen frei und auf festem Grund', () => {
    const inside = (p: Vec3) => map.solids.find((b) => Math.abs(p[0] - b.x) < b.w / 2 + 0.25 && Math.abs(p[2] - b.z) < b.d / 2 + 0.25 && p[1] + 0.1 > b.y && p[1] + 0.1 < b.y + b.h);
    const floor = (p: Vec3) => map.solids.some((b) => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[2] - b.z) <= b.d / 2 && Math.abs(b.y + b.h - p[1]) < 0.01);
    const points = [...map.spawns, ...map.seals.map((s) => s.pos), ...map.winches!.map((w) => w.pos), map.exit.pos, map.power!.pos, ...map.secrets!.flatMap((s) => [s.a, s.b])];
    for (const p of points) {
      expect(inside(p), p.join()).toBeUndefined();
      expect(floor(p), p.join()).toBe(true);
    }
  });

  it('Siegel sind nicht durch Decken zu greifen', () => {
    const boxes = walls(map, new Set());
    for (const s of map.seals) {
      for (const dy of [-3.8, 4]) {
        expect(Math.abs(dy) <= FZ_REACH && sightClear([s.pos[0], s.pos[1] + dy + 1.5, s.pos[2]], [s.pos[0], s.pos[1] + 1, s.pos[2]], boxes)).toBe(false);
      }
    }
  });
});

const YARD: Vec3 = [-4, 0, 1];
const HALL: Vec3 = [-4, 0, -4];

describe('Schule: Wege', () => {
  it('Musikraum: über die Treppe', () =>
    reaches(HALL, [{ to: [-4, -11] }, { to: [4, -11] }, { to: [4, -13.8] }, { to: [1.2, -13.8] }, { to: [1.2, -19.6], y: 4, sec: 12 }, { to: [1.2, -20.8] }, { to: [4, -20.8] }, { to: [4, -11] }, { to: [-12, -11] }, { to: [-12, -15] }, { to: [-15, -17] }], seal('musik')));

  it('Musikraum: über die Balkonleiter im Hinterhof', () => reaches([-15, 0, -25], [{ to: [-15, -23] }, { to: [-15, -20.5], climb: true, y: 4 }, { to: [-15, -17] }], seal('musik')));

  it('Dach: über die Feuerleiter', () => reaches([-22, 0, -3], [{ to: [-22, -6] }, { to: [-18, -6], climb: true, y: 8 }, { to: [-14, -12] }], seal('dach')));

  it('Dach: über die Luke im Flur', () => reaches([-15, 4, -11], [{ to: [-17.4, -11.3] }, { to: [-19.2, -11.3], climb: true, y: 8 }, { to: [-14, -12] }], seal('dach')));

  it('Dach: über die Luke im Musikraum', () => reaches([-10.8, 4, -19.3], [{ to: [-13.4, -19.3], climb: true, y: 8 }, { to: [-14, -12] }], seal('dach')));

  it('Dach: mit dem Aufzug, nur wenn der Strom umgelegt ist', async () => {
    // Bei 11 s steht die Plattform unten, bei 12 s fährt sie wieder los.
    const legs: Leg[] = [{ to: [6.4, -20.4] }, { to: [6.4, -20.4], y: 8, sec: 14 }, { to: [6.4, -18] }, { to: [-4, -16] }, { to: [-14, -12] }];
    await reaches([6.4, 0, -18.4], legs, seal('dach'), 0.8, { dark: true, at: 11 });
    const off = await run([6.4, 0, -18.4], legs, { at: 11 });
    expect(off.top).toBeLessThan(1);
  });

  it('der Aufzug drückt niemanden in den Boden', async () => {
    const { pos } = await run([6.4, 0, -20.4], [{ to: [6.4, -20.4] }, { to: [7.2, -20.4], y: -9, sec: 14 }], { dark: true, at: 3.2 });
    expect(pos[1]).toBeGreaterThan(-0.2);
  });

  it('Empore: über die Leiter', () => reaches([16.5, 0, -10], [{ to: [22, -16] }, { to: [22, -18.5], climb: true, y: 3.6 }, { to: [15, -19.5] }], seal('empore')));

  it('Empore: über das Trampolin', () => reaches([17, 0, -10], [{ to: [17, -12] }, { to: [17, -18.4], y: 3.6 }, { to: [15, -19.5] }], seal('empore')));

  it('Keller: durch den Kohlenschacht in Klassenraum A', () =>
    reaches([-12, 0, -11], [{ to: [-12, -14] }, { to: [-19.1, -16] }, { to: [-19.1, -18.3] }, { to: [-17.9, -18.3], y: -3.6, sec: 6 }, { to: [-10, -18.5] }], seal('keller')));

  it('Keller: aus dem Vorratskeller durch den Lüftungsschacht', () =>
    reaches([4, 0, -13.8], [{ to: [5.4, -17.3] }, { to: [3.7, -17.3], y: -3.6, sec: 6 }, { to: [-2, -16.9] }, { to: [-9.5, -16.9], duck: true, sec: 12 }, { to: [-10, -18.5] }], seal('keller')));

  it('aus dem Keller führen beide Leitern wieder hinauf', async () => {
    await reaches([-16, -3.6, -18.3], [{ to: [-19.3, -18.3], climb: true, y: 0 }], [-19.3, 0, -18.3]);
    await reaches([1, -3.6, -17.3], [{ to: [5.6, -17.3], climb: true, y: 0 }], [5.6, 0, -17.3]);
  });

  it('Stromschalter: vom Hof durch die Eingangstür', () => reaches(YARD, [{ to: [-4, -4] }, { to: [-6.8, -7.4] }], map.power!.pos));

  it('Winde auf dem Kletterturm: Leiter oder Wandlauf', async () => {
    await reaches([21, 0, 16], [{ to: [16.6, 16], climb: true, y: 3.4 }, { to: [16, 16] }], winch('turm'));
    await reaches([9, 0, 16], [{ to: [16, 16], jump: true, y: 3.4 }], winch('turm'));
  });

  it('Winde im Fahrradschuppen: von Norden oder von Osten', async () => {
    await reaches([-20, 0, 13.5], [{ to: [-20, 16.5] }, { to: [-18, 18] }], winch('fahrrad'));
    await reaches([-12.5, 0, 18], [{ to: [-18, 18] }], winch('fahrrad'));
  });

  it('über die Hofmauer: Kriechloch, Leiter oder das offene Gitter; das geschlossene Gitter hält', async () => {
    await reaches([-11.2, 0, 7], [{ to: [-11.2, 8.6] }, { to: [-11.2, 14], duck: true, sec: 12 }], [-11.2, 0, 14]);
    await reaches([9, 0, 7], [{ to: [9, 9.8] }, { to: [9, 11.1], climb: true, y: 3.2 }, { to: [9, 14], y: 0 }], [9, 0, 14]);
    await reaches([0, 0, 8], [{ to: [0, 14] }], [0, 0, 14], 0.8, { open: ['gittertor'] });
    const shut = await run([0, 0, 8], [{ to: [0, 14], sec: 4 }]);
    expect(shut.pos[2]).toBeLessThan(11);
  });

  it('Pausenhof: über die Sprossenwand aufs Klettergerüst, und darunter hindurch', async () => {
    await reaches([-14.5, 0, 6], [{ to: [-17.6, 6], climb: true, y: 2.2 }], [-17.6, 2.2, 6]);
    await reaches([-18.2, 0, 9], [{ to: [-18.2, 3] }], [-18.2, 0, 3]);
  });

  it('Pausenhof: vom Trampolin über die Hofmauer', async () => {
    const jump = await run([4, 0, 6.5], [{ to: [4, 9] }, { to: [4, 15], sec: 4 }]);
    expect(jump.pos[2], jump.pos.join()).toBeGreaterThan(12);
  });

  it('Pausenhof: über die Kiste auf den Container', () =>
    reaches([-2.5, 0, 21], [{ to: [-4.9, 21], jump: true, y: 1 }, { to: [-6.5, 21], jump: true, y: 2.2 }], [-6.5, 2.2, 21]));

  it('Ausgang: durchs offene Schultor', () => reaches([0, 0, 15], [{ to: [0, 27] }], map.exit.pos, 1, { open: ['ausgang'] }));

  it('Turnhalle und Geräteraum: zwei Wege', async () => {
    await reaches([16.5, 0, 0], [{ to: [16.5, -5] }], [16.5, 0, -5]);
    await reaches([9, 0, -11], [{ to: [13, -11] }], [13, 0, -11]);
    await reaches([17, 0, -4.7], [{ to: [21, -4.7] }], [21, 0, -4.7], 0.8, { open: ['geraete'] });
    await reaches([21.7, 0, -9], [{ to: [21.7, -8] }, { to: [21.7, -5], duck: true, sec: 10 }], [21.7, 0, -5]);
  });

  it('vom Dach trägt der Gleitschirm über die Hofmauer', async () => {
    const down = await run([-10.5, 8.6, -2.2], [{ to: [-10.5, 23], glide: true, sec: 14 }]);
    expect(down.pos[2], down.pos.join()).toBeGreaterThan(12);
    expect(down.pos[1]).toBeLessThan(0.5);
  });

  it('niemand fällt aus der Karte', async () => {
    const west = await run([-22, 0, 6], [{ to: [-40, 6], jump: true, sec: 8 }]);
    expect(west.pos[0]).toBeGreaterThan(-24.5);
    const fly = await run([-14, 8, -8], [{ to: [-60, -8], glide: true, sec: 14 }]);
    expect(fly.pos[0]).toBeGreaterThan(-24.8);
    expect(fly.pos[1]).toBeGreaterThan(-1);
  });
});
