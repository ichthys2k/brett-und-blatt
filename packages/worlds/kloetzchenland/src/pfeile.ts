import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import { MOBS, clearLine, type Mob } from './mobs';

/*
 * Pfeile des Überlebensmodus (#2230, Etappe 2): Flugbahn und Treffer in festen kleinen Schritten – ohne three, React und DOM.
 * Ein Pfeil trifft nur Klötzchen-Wesen; an Blöcken bleibt er stecken und verschwindet, durch Personen und Tiere fliegt er hindurch.
 */
export interface Arrow {
  pos: Vec3;
  vel: Vec3;
  power: number;
  age: number;
  /** Steckt (Sekunden seit dem Aufprall) oder `null`. */
  stuck: number | null;
}
export interface ArrowHit {
  nr: number;
  power: number;
  dir: readonly [number, number];
}

export const ARROW_GRAVITY = 9;
export const ARROW_LIFE = 5;
export const ARROW_STUCK = 2.5;
export const ARROW_MAX = 8;
/** Freundliche Zielhilfe: so weit (Grad) dreht ein Schuss zum nächsten Wesen in Blickrichtung. */
export const AIM_ASSIST = 10;
/** So nah (Blöcke) reicht die richtige Richtung am Boden: kleine Wesen vor den Füßen trifft man auch ohne Blick nach unten. */
export const AIM_NEAR = 7;
const STEP = 0.2;

/** Mitte des Körpers eines Wesens. */
export const mobCenter = (m: Mob): Vec3 => [m.agent.pos[0], m.agent.pos[1] + MOBS[m.kind]!.height * 0.5, m.agent.pos[2]];

/** Richtung des Schusses: auf das Wesen, das der Blickrichtung am nächsten ist (mit Ausgleich für den Fall des Pfeils), sonst der Blick.
 * Ist dort keines, zählt ein nahes Wesen unterhalb des Blicks, wenn die Richtung am Boden stimmt und keine Wand dazwischen ist. */
export function aimArrow(from: Vec3, look: Vec3, speed: number, mobs: Iterable<Mob>, solid: (x: number, y: number, z: number) => boolean = () => false): Vec3 {
  const near = Math.cos((AIM_ASSIST * Math.PI) / 180);
  let best = near;
  let out = look;
  let nearest = AIM_NEAR;
  let close: Vec3 | null = null;
  const level = Math.hypot(look[0], look[2]);
  for (const m of mobs) {
    if (m.gone > 0) continue;
    const c = mobCenter(m);
    const d = Math.hypot(c[0] - from[0], c[1] - from[1], c[2] - from[2]);
    if (d < 0.3 || d > 28) continue;
    const t = d / speed;
    const to: Vec3 = [c[0] - from[0], c[1] - from[1], c[2] - from[2]];
    const dot = (to[0] * look[0] + to[1] * look[1] + to[2] * look[2]) / d;
    const ground = Math.hypot(to[0], to[2]);
    // Wer deutlich nach oben schaut, meint nicht das Wesen am Boden.
    const below = ground < nearest && look[1] < 0.35 && to[1] / d < look[1] && (to[0] * look[0] + to[2] * look[2]) >= near * ground * level && clearLine(from, c, solid);
    if (dot <= best && !below) continue;
    const y = to[1] + 0.5 * ARROW_GRAVITY * t * t;
    const l = Math.hypot(to[0], y, to[2]);
    const dir: Vec3 = [to[0] / l, y / l, to[2] / l];
    if (dot > best) {
      best = dot;
      out = dir;
    } else {
      nearest = ground;
      close = dir;
    }
  }
  return out === look && close ? close : out;
}

export class Arrows {
  readonly list: Arrow[] = [];

  shoot(from: Vec3, dir: Vec3, speed: number, power: number): void {
    if (this.list.length >= ARROW_MAX) this.list.shift();
    this.list.push({ pos: from, vel: [dir[0] * speed, dir[1] * speed, dir[2] * speed], power, age: 0, stuck: null });
  }

  step(dt: number, mobs: readonly Mob[], solid: (x: number, y: number, z: number) => boolean): ArrowHit[] {
    const hits: ArrowHit[] = [];
    for (let i = this.list.length - 1; i >= 0; i -= 1) {
      const a = this.list[i]!;
      a.age += dt;
      if (a.stuck !== null) a.stuck += dt;
      if (a.age > ARROW_LIFE || (a.stuck ?? 0) > ARROW_STUCK) {
        this.list.splice(i, 1);
        continue;
      }
      if (a.stuck !== null) continue;
      const v = Math.hypot(a.vel[0], a.vel[1], a.vel[2]);
      const n = Math.max(1, Math.ceil((v * dt) / STEP));
      const h = dt / n;
      for (let k = 0; k < n; k += 1) {
        a.vel = [a.vel[0], a.vel[1] - ARROW_GRAVITY * h, a.vel[2]];
        const next: Vec3 = [a.pos[0] + a.vel[0] * h, a.pos[1] + a.vel[1] * h, a.pos[2] + a.vel[2] * h];
        const mob = mobs.find((m) => {
          const def = MOBS[m.kind]!;
          const p = m.agent.pos;
          return m.gone <= 0 && Math.hypot(next[0] - p[0], next[2] - p[2]) < def.radius + 0.2 && next[1] > p[1] - 0.15 && next[1] < p[1] + def.height + 0.25;
        });
        if (mob) {
          hits.push({ nr: mob.nr, power: a.power, dir: [a.vel[0], a.vel[2]] });
          this.list.splice(i, 1);
          break;
        }
        if (solid(Math.floor(next[0]), Math.floor(next[1]), Math.floor(next[2]))) {
          a.stuck = 0;
          break;
        }
        a.pos = next;
      }
    }
    return hits;
  }
}
