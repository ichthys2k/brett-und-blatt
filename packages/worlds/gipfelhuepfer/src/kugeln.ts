/*
 * Rollende Kugeln der Kurse (Fässer im Kullerturm, Schneekugeln am Gipfelsturm). Gerechnet mit der gemeinsamen Ballphysik
 * `@brett-und-blatt/physik3d/roll`. Welche Kugel wann startet, folgt allein aus der gemeinsamen Zeit: Jeder Wurf wird einmal
 * durchgerechnet und danach nur noch abgelesen, über das Netz geht nichts. Ein Treffer ist ein Stoß mit kurzem Stolpern, kein
 * Schaden. Rein, ohne three, React oder Rapier.
 */
import { ROLL_HZ, rollAt, rollRun, rollWorld, type RollMaterial, type RollMesh, type RollRun, type RollVec, type RollWorld } from '@brett-und-blatt/physik3d/roll';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';

/** So lange (ms) wächst die Kugel sichtbar heran, bevor sie losrollt. */
export const BALL_WARN_MS = 900;
/** So lange (ms) schrumpft sie am Ende ihres Wegs. */
const BALL_FADE_MS = 350;
/** Stoßstärke (m/s, die größte des Bewegungskerns) und Hüpfer nach oben. */
export const BALL_PUSH = 9;
export const BALL_LIFT = 5;
/** Körper der Figur für die Trefferprüfung (Radius etwas gnädiger als der Collider). */
const BODY_RADIUS = 0.22;
const BODY_HEIGHT = 1.35;

export interface BallLaunch {
  from: RollVec;
  vel: RollVec;
}

export interface BallTrack {
  id: string;
  look: 'fass' | 'schnee';
  radius: number;
  mesh: () => RollMesh;
  materials: readonly RollMaterial[];
  /** Trifft die Kugel dieses Material, endet ihr Weg. */
  endMaterial?: number;
  outY: number;
  launches: readonly BallLaunch[];
  /** Folge der Würfe (Index in `launches`), je Takt einer. */
  pattern: readonly number[];
  intervalMs: number;
  /** Verschiebung des Takts, damit mehrere Bahnen nicht gleichzeitig werfen. */
  offsetMs?: number;
  limitSec: number;
}

export interface BallRun {
  run: RollRun;
  durationMs: number;
}

const worlds = new WeakMap<BallTrack, RollWorld>();
const runs = new WeakMap<BallTrack, BallRun[]>();

/** Rechnet einen Wurf einmal je Gerät durch und merkt ihn sich. */
export function ballRun(track: BallTrack, index: number): BallRun {
  let list = runs.get(track);
  if (!list) runs.set(track, (list = []));
  let done = list[index];
  if (!done) {
    let world = worlds.get(track);
    if (!world) worlds.set(track, (world = rollWorld({ radius: track.radius, mesh: track.mesh(), materials: track.materials, outY: track.outY })));
    const launch = track.launches[index]!;
    const run = rollRun(world, [...launch.from], [...launch.vel], { limit: track.limitSec * ROLL_HZ });
    const end = run.hits.find((h) => h.material === track.endMaterial)?.tick ?? run.ticks;
    done = { run, durationMs: (end * 1000) / ROLL_HZ };
    list[index] = done;
  }
  return done;
}

export interface LiveBall {
  key: string;
  pos: Vec3;
  vel: Vec3;
  /** Alter seit dem Losrollen (ms); negativ, solange sie nur heranwächst. */
  ageMs: number;
  /** 0 bis 1. */
  scale: number;
}

/** Alle Kugeln einer Bahn zur gemeinsamen Zeit. */
export function ballsAt(track: BallTrack, timeMs: number): LiveBall[] {
  if (!Number.isFinite(timeMs)) return [];
  const out: LiveBall[] = [];
  const now = timeMs - (track.offsetMs ?? 0);
  const last = Math.floor(now / track.intervalMs);
  const n = track.pattern.length;
  const back = Math.ceil((BALL_WARN_MS + track.limitSec * 1000) / track.intervalMs);
  for (let slot = last; slot >= last - back; slot -= 1) {
    const ageMs = now - slot * track.intervalMs - BALL_WARN_MS;
    const { run, durationMs } = ballRun(track, track.pattern[((slot % n) + n) % n]!);
    if (ageMs >= durationMs) continue;
    const t = Math.max(0, ageMs) / 1000;
    const pos = rollAt(run, t);
    const next = rollAt(run, t + 0.05);
    const vel: Vec3 = ageMs < 0 ? [0, 0, 0] : [(next[0] - pos[0]) * 20, (next[1] - pos[1]) * 20, (next[2] - pos[2]) * 20];
    out.push({ key: `${track.id}:${slot}`, pos, vel, ageMs, scale: Math.max(0.05, Math.min(1, (ageMs + BALL_WARN_MS) / BALL_WARN_MS, (durationMs - ageMs) / BALL_FADE_MS)) });
  }
  return out;
}

export interface BallHit {
  dir: [number, number];
  strength: number;
  lift: number;
  key: string;
  at: Vec3;
}

/** Trifft eine rollende Kugel die Figur bei `pos` (Fußpunkt)? Der Stoß geht mit der Kugel, am Rand auch aus ihrer Bahn heraus. */
export function ballHit(track: BallTrack, timeMs: number, pos: Readonly<Vec3>): BallHit | null {
  const reach = track.radius + BODY_RADIUS;
  for (const ball of ballsAt(track, timeMs)) {
    if (ball.ageMs < 0 || ball.scale < 1) continue;
    const dx = pos[0] - ball.pos[0];
    const dz = pos[2] - ball.pos[2];
    const y = Math.max(pos[1] + BODY_RADIUS, Math.min(pos[1] + BODY_HEIGHT - BODY_RADIUS, ball.pos[1]));
    const dy = y - ball.pos[1];
    if (dx * dx + dy * dy + dz * dz >= reach * reach) continue;
    const v = Math.hypot(ball.vel[0], ball.vel[2]) || 1;
    const x = ball.vel[0] / v + (dx / reach) * 0.5;
    const z = ball.vel[2] / v + (dz / reach) * 0.5;
    const len = Math.hypot(x, z) || 1;
    return { dir: [x / len, z / len], strength: BALL_PUSH, lift: BALL_LIFT, key: ball.key, at: ball.pos };
  }
  return null;
}
