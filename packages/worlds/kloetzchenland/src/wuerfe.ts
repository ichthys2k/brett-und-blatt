import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import { augenzahl } from './bosse';
import { isThrower, type Mob } from './mobs';

/*
 * Würfe der Klötzchen-Wesen (#2230, Etappe 4): Schneeball des Frostlings, Schlammspritzer des Moorblubbs – ohne three, React
 * und DOM. Über das Netz geht nur der Zustand „schubst“; jedes Gerät lässt daraufhin denselben Bogen fliegen und prüft allein
 * die eigene Figur. Blöcke, Tiere und andere Personen bleiben unberührt.
 */
export type BallKind = 'schneeball' | 'schlamm' | 'wuerfel';
/** Was dieses Wesen gerade wirft; Meister Sechs nur bei der Fünf (Etappe 6). */
export const ballOf = (m: Mob): BallKind | null => (isThrower(m.def) ? (m.def.trick as BallKind) : m.def.trick === 'sechs' && augenzahl(m.extra) === 5 ? 'wuerfel' : null);
export interface Ball {
  kind: BallKind;
  pos: Vec3;
  vel: Vec3;
  age: number;
}
export interface BallHit {
  kind: BallKind;
  /** Flugrichtung (x, z). */
  dir: readonly [number, number];
}

export const BALL_MAX = 8;
const BALL_LIFE = 2;
const BALL_GRAVITY = 6;
/** Langsam genug, um zur Seite zu gehen; auf ebenem Boden fällt der Wurf nach gut sechs Blöcken herunter. */
const BALL_SPEED = 7.5;
const BALL_RISE = 1.6;
/** Früher wirft dasselbe Wesen nicht wieder, auch wenn sein Zustand zweimal ankommt (Sekunden). */
const BALL_PAUSE = 1.5;
/** Körper der eigenen Figur. */
const BODY_RADIUS = 0.45;
const BODY_HEIGHT = 1.7;
const STEP = 0.2;

export class Throws {
  readonly list: Ball[] = [];
  private clock = 0;
  private readonly last = new Map<number, number>();

  /** `feet` `null`: die eigene Figur ist gerade nicht erreichbar (sitzt, reitet, Fenster offen). */
  step(dt: number, mobs: readonly Mob[], feet: Vec3 | null, solid: (x: number, y: number, z: number) => boolean): BallHit[] {
    this.clock += dt;
    if (this.last.size > 100) this.last.clear();
    for (const m of mobs) {
      const kind = ballOf(m);
      if (m.bump <= 0 || m.gone > 0 || kind === null || this.clock - (this.last.get(m.nr) ?? -Infinity) < BALL_PAUSE) continue;
      this.last.set(m.nr, this.clock);
      if (this.list.length >= BALL_MAX) this.list.shift();
      const sin = Math.sin(m.agent.yaw);
      const cos = Math.cos(m.agent.yaw);
      const [x, y, z] = m.agent.pos;
      const vorn = m.def.boss ? m.def.radius + 0.1 : 0.3;
      this.list.push({ kind, pos: [x + sin * vorn, y + (m.def.boss ? 1.2 : 0.8), z + cos * vorn], vel: [sin * BALL_SPEED, BALL_RISE, cos * BALL_SPEED], age: 0 });
    }
    const hits: BallHit[] = [];
    const n = Math.max(1, Math.ceil((BALL_SPEED * dt) / STEP));
    const h = dt / n;
    for (let i = this.list.length - 1; i >= 0; i -= 1) {
      const b = this.list[i]!;
      b.age += dt;
      let done = b.age > BALL_LIFE;
      for (let k = 0; k < n && !done; k += 1) {
        b.vel = [b.vel[0], b.vel[1] - BALL_GRAVITY * h, b.vel[2]];
        b.pos = [b.pos[0] + b.vel[0] * h, b.pos[1] + b.vel[1] * h, b.pos[2] + b.vel[2] * h];
        if (feet && Math.hypot(b.pos[0] - feet[0], b.pos[2] - feet[2]) < BODY_RADIUS && b.pos[1] > feet[1] - 0.1 && b.pos[1] < feet[1] + BODY_HEIGHT) {
          hits.push({ kind: b.kind, dir: [b.vel[0], b.vel[2]] });
          done = true;
        } else done = solid(Math.floor(b.pos[0]), Math.floor(b.pos[1]), Math.floor(b.pos[2]));
      }
      if (done) this.list.splice(i, 1);
    }
    return hits;
  }
}
