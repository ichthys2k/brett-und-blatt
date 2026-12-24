import { ROLL_HZ, rollStep, rollWorld, type RollBall, type RollMaterial, type RollWorld } from '@brett-und-blatt/physik3d/roll';
import { BALL_RADIUS, WALK_RADIUS, bridgeHeight, hazardPush, terrainHeight, type Field } from './field';

/*
 * Riesen-Teigkugel: rollt mit der gemeinsamen Kugelphysik (`physik3d/roll`) über das Gelände und wird geschoben. Allein geht
 * es langsam, zu zweit zügig; ein Hecht gibt ihr einen Schubs. Reine Rechnung auf reinem JSON; der Host entscheidet, alle
 * anderen rechnen dieselbe Kugel voraus und lassen sich von ihm berichtigen.
 */

export interface SammelBall {
  p: [number, number, number];
  v: [number, number, number];
  n: [number, number, number] | null;
  air: number;
  still: number;
  /** Bis zu dieser Spielzeit (ms) ist die Kugel weg (gerade abgeliefert). */
  goneUntilMs: number;
  /** Spielzeit der letzten Berührung (irgendwer, ein Mensch, je Team); −1 = noch nie. */
  touchMs: number;
  humanMs: number;
}

export interface BallPusher {
  pos: readonly [number, number, number];
  vel: readonly [number, number, number];
  human: boolean;
  diving?: boolean;
}

/** Höchsttempo (m/s) beim Schieben mit 1, 2 und mehr Figuren. */
export const PUSH_SPEEDS = [2.4, 4.2, 4.8] as const;
const PUSH_ACCEL = 7;
const KICK_SPEED = 6.5;
/** Nach so langer Ruhe (ms) weit weg vom Liegeplatz kommt die Kugel zurück. */
const IDLE_BACK_MS = 16_000;
const MATERIALS: readonly RollMaterial[] = [
  { bounce: 0.2, drag: 0.35, dragSpeed: 0.35 },
  { bounce: 0.45, drag: 0.3, dragSpeed: 0.3 },
];

const worlds = new WeakMap<Field, RollWorld>();

/** Dreiecke des Geländes, der Brücken, Stämme, Felsen und Türme für die Kugel. */
export function ballWorld(field: Field): RollWorld {
  const known = worlds.get(field);
  if (known) return known;
  const points: number[] = [];
  const material: number[] = [];
  const tri = (m: number, ...p: number[]) => {
    points.push(...p);
    material.push(m);
  };
  const wall = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, m = 1) => {
    tri(m, ax, y0, az, bx, y0, bz, bx, y1, bz);
    tri(m, ax, y0, az, bx, y1, bz, ax, y1, az);
  };
  const step = 1.1;
  const n = Math.ceil((WALK_RADIUS + 1.2) / step);
  const h = (i: number, k: number) => terrainHeight(field, i * step, k * step);
  for (let i = -n; i < n; i += 1) {
    for (let k = -n; k < n; k += 1) {
      const x0 = i * step;
      const z0 = k * step;
      if (Math.hypot(x0 + step / 2, z0 + step / 2) > WALK_RADIUS + 1.6) continue;
      const a = h(i, k);
      const b = h(i + 1, k);
      const c = h(i + 1, k + 1);
      const d = h(i, k + 1);
      tri(0, x0, a, z0, x0, d, z0 + step, x0 + step, c, z0 + step);
      tri(0, x0, a, z0, x0 + step, c, z0 + step, x0 + step, b, z0);
    }
  }
  for (const b of field.bridges) {
    const alongX = b.hx >= b.hz;
    const half = alongX ? b.hx : b.hz;
    const wide = (alongX ? b.hz : b.hx) + 0.3;
    const at = (u: number, s: number): [number, number, number] => {
      const x = alongX ? b.x + u : b.x + s * wide;
      const z = alongX ? b.z + s * wide : b.z + u;
      return [x, Math.abs(u) > half ? terrainHeight(field, x, z) - 0.05 : bridgeHeight(b, x, z), z];
    };
    const cuts = [-half - 0.7, -half, -half / 2, 0, half / 2, half, half + 0.7];
    for (let k = 0; k + 1 < cuts.length; k += 1) {
      const p = [at(cuts[k]!, -1), at(cuts[k + 1]!, -1), at(cuts[k + 1]!, 1), at(cuts[k]!, 1)] as const;
      tri(1, ...p[0], ...p[1], ...p[2]);
      tri(1, ...p[0], ...p[2], ...p[3]);
      for (const [q, r] of [[p[0], p[1]], [p[3], p[2]]] as const) wall(q[0], q[2], r[0], r[2], -1, Math.min(q[1], r[1]));
    }
  }
  const prism = (x: number, z: number, r: number, sides: number, y0: number, y1: number) => {
    for (let k = 0; k < sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      const b = ((k + 1) / sides) * Math.PI * 2;
      wall(x + Math.cos(a) * r, z + Math.sin(a) * r, x + Math.cos(b) * r, z + Math.sin(b) * r, y0, y1);
    }
  };
  for (const o of field.obstacles) {
    const y = terrainHeight(field, o.x, o.z);
    prism(o.x, o.z, o.r * 0.8, 6, y - 1, y + 2.5);
  }
  for (const b of field.bars) prism(b.x, b.z, 0.3, 4, -0.5, 1.5);
  for (const p of field.podiums) {
    wall(p.x - p.hx, p.z - p.hz, p.x + p.hx, p.z - p.hz, -0.5, 3);
    wall(p.x + p.hx, p.z - p.hz, p.x + p.hx, p.z + p.hz, -0.5, 3);
    wall(p.x + p.hx, p.z + p.hz, p.x - p.hx, p.z + p.hz, -0.5, 3);
    wall(p.x - p.hx, p.z + p.hz, p.x - p.hx, p.z - p.hz, -0.5, 3);
  }
  prism(0, 0, WALK_RADIUS + 0.4, 56, -2, 6);
  const world = rollWorld({ radius: BALL_RADIUS, mesh: { points, material }, materials: MATERIALS, outY: -6, maxSpeed: 14 });
  worlds.set(field, world);
  return world;
}

const round = (n: number): number => {
  const v = Math.round(n * 1000) / 1000;
  return Number.isFinite(v) && v !== 0 ? v : 0;
};

export function homeBall(field: Field, index: number, goneUntilMs = 0): SammelBall {
  const [x, z] = field.balls[index]!;
  return { p: [x, round(terrainHeight(field, x, z) + BALL_RADIUS), z], v: [0, 0, 0], n: null, air: 0, still: 0, goneUntilMs, touchMs: -1, humanMs: -1 };
}

export const ballHere = (ball: SammelBall, elapsedMs: number): boolean => elapsedMs >= ball.goneUntilMs;

export function cloneBall(b: SammelBall): SammelBall {
  return { ...b, p: [b.p[0], b.p[1], b.p[2]], v: [b.v[0], b.v[1], b.v[2]], n: b.n ? [b.n[0], b.n[1], b.n[2]] : null };
}

/** Ein 60-Hz-Schritt einer Kugel: schieben lassen, rollen, notfalls zurück an den Liegeplatz. */
export function stepBall(field: Field, index: number, ball: SammelBall, bodies: readonly BallPusher[], elapsedMs: number, dt: number): SammelBall {
  if (!ballHere(ball, elapsedMs)) return ball;
  const next = cloneBall(ball);
  const reach = BALL_RADIUS + 0.6;
  const pushers: { nx: number; nz: number; diving: boolean }[] = [];
  for (const b of bodies) {
    const dx = next.p[0] - b.pos[0];
    const dz = next.p[2] - b.pos[2];
    const d = Math.hypot(dx, dz);
    if (d > reach || d < 1e-4 || Math.abs(b.pos[1] - (next.p[1] - BALL_RADIUS)) > 1.3) continue;
    const nx = dx / d;
    const nz = dz / d;
    if (b.vel[0] * nx + b.vel[2] * nz < 0.6) continue;
    pushers.push({ nx, nz, diving: Boolean(b.diving) });
    next.touchMs = elapsedMs;
    if (b.human) next.humanMs = elapsedMs;
  }
  const cap = PUSH_SPEEDS[Math.min(pushers.length, PUSH_SPEEDS.length) - 1] ?? 0;
  for (const { nx, nz, diving } of pushers) {
    const along = next.v[0] * nx + next.v[2] * nz;
    const top = diving ? KICK_SPEED : cap;
    if (along >= top) continue;
    const add = Math.min(top - along, (diving ? 60 : PUSH_ACCEL) * dt);
    next.v[0] += nx * add;
    next.v[2] += nz * add;
  }
  const hit = hazardPush(field, next.p[0], next.p[1] - BALL_RADIUS, next.p[2], elapsedMs, BALL_RADIUS * 0.8);
  if (hit && next.v[0] * hit.dir[0] + next.v[2] * hit.dir[1] < 2.5) {
    next.v[0] += hit.dir[0] * 0.6;
    next.v[2] += hit.dir[1] * 0.6;
  }
  const speed = Math.hypot(next.v[0], next.v[1], next.v[2]);
  // Ruhende Kugel ohne Berührung kostet nichts.
  if (pushers.length > 0 || hit || speed > 0.02 || !next.n) {
    const roll: RollBall = { p: next.p, v: next.v, n: next.n, air: next.air, still: next.still };
    const world = ballWorld(field);
    let out = false;
    for (let i = 0; i < Math.max(1, Math.round(dt * ROLL_HZ)); i += 1) out = rollStep(world, roll, 0) === 'out' || out;
    if (out || !roll.p.every(Number.isFinite)) return homeBall(field, index);
    next.p = [round(roll.p[0]), round(roll.p[1]), round(roll.p[2])];
    next.v = [round(roll.v[0]), round(roll.v[1]), round(roll.v[2])];
    next.n = roll.n ? [round(roll.n[0]), round(roll.n[1]), round(roll.n[2])] : null;
    next.air = Math.min(roll.air, 999);
    next.still = Math.min(roll.still, 999);
  }
  const home = field.balls[index]!;
  const far = Math.hypot(next.p[0] - home[0], next.p[2] - home[1]) > 1.5;
  if (far && next.touchMs >= 0 && elapsedMs - next.touchMs > IDLE_BACK_MS) return homeBall(field, index);
  return next;
}
