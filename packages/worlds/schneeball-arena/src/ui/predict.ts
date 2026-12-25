import { ActorBook, FLAG_MOVING, FLAG_WET, FlowCache, flowDirection, isBlockedAt, lineFree, nearestFree, yawOf, type ActorRow, type ActorView, type StratMap } from '@brett-und-blatt/strategie/light';

import { ARENA, freshMap, type ArenaLayout } from '../arena';
import type { ArenaOwn } from '../game';

/*
 * Vorhersage der eigenen Figur: Stick und „geh dorthin“ wirken sofort auf dem eigenen Gerät; die Rahmen der Raumleitung
 * ziehen die Anzeige sanft auf den wahren Ort. Alles andere (Ziel verfolgen, Sprünge, nass) folgt nur den Rahmen.
 */

export type MoveIntent = { k: 'none' } | { k: 'stick'; dx: number; dz: number } | { k: 'move'; x: number; z: number };

/** So weit (m) darf die Anzeige dem Rahmen vorauslaufen, bevor sie gebremst wird. */
export const leadFor = (speed: number): number => speed * 0.28 + 0.2;
const SNAP = 4;
const SLIDE = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2] as const;

/** Nächster Laufschritt aus einer Absicht; `null`, wenn es nicht weitergeht. */
export function stepIntent(map: StratMap, flows: FlowCache, x: number, z: number, intent: MoveIntent, speed: number, dt: number): [number, number, number] | null {
  if (intent.k === 'none') return null;
  let vx: number;
  let vz: number;
  let pace = speed;
  if (intent.k === 'stick') {
    const len = Math.hypot(intent.dx, intent.dz);
    if (len < 0.12) return null;
    let found = false;
    vx = 0;
    vz = 0;
    for (const a of SLIDE) {
      vx = intent.dx * Math.cos(a) - intent.dz * Math.sin(a);
      vz = intent.dx * Math.sin(a) + intent.dz * Math.cos(a);
      if (!lineFree(map, x, z, x + vx * 0.7, z + vz * 0.7, 0.3)) continue;
      pace = speed * Math.min(1, len) * Math.max(0.35, Math.cos(a));
      found = true;
      break;
    }
    if (!found) return null;
  } else {
    const d = Math.hypot(intent.x - x, intent.z - z);
    if (d < 0.35) return null;
    if (lineFree(map, x, z, intent.x, intent.z, 0.35)) [vx, vz] = [intent.x - x, intent.z - z];
    else {
      const goal = isBlockedAt(map, intent.x, intent.z) ? nearestFree(map, intent.x, intent.z) : ([intent.x, intent.z] as const);
      const dir = goal && flowDirection(map, flows.get(goal[0], goal[1]), x, z);
      if (!dir) return null;
      [vx, vz] = dir;
    }
  }
  const len = Math.hypot(vx, vz) || 1;
  const nx = x + (vx / len) * pace * dt;
  const nz = z + (vz / len) * pace * dt;
  if (isBlockedAt(map, nx, nz) && !isBlockedAt(map, x, z)) return null;
  return [nx, nz, yawOf(vx, vz)];
}

export class OwnMotion {
  readonly map = freshMap();
  private readonly flows = new FlowCache(this.map, 8);
  private walls = '';
  private layout: ArenaLayout = ARENA;
  /** Große Schneekugel laut letztem Rahmen: Man läuft nicht hindurch. */
  ball: { x: number; z: number; r: number } | null = null;
  x = 0;
  z = 0;
  yaw = 0;
  moving = false;
  private known = false;
  private intent: MoveIntent = { k: 'none' };
  private intentAt = -1e9;
  private frameAt = -1e9;
  private speed = 4.2;
  /** Rahmen sagt: steht (Wurf, Sprung, Heimweg). */
  private held = false;
  private wet = false;

  setLayout(layout: ArenaLayout): void {
    if (layout === this.layout) return;
    this.layout = layout;
    this.map.blocked.set(layout.blocked);
    this.map.version += 1;
    this.walls = '';
  }

  setIntent(intent: MoveIntent, now: number): void {
    this.intent = intent;
    this.intentAt = now;
  }

  get active(): boolean {
    return this.intent.k !== 'none' && !this.wet;
  }

  frame(own: ArenaOwn, walls: readonly number[], now: number): void {
    this.frameAt = now;
    this.wet = own.wet > 0;
    this.held = own.speed <= 0;
    if (own.speed > 0 && !this.wet) this.speed = own.speed;
    const key = walls.join();
    if (key !== this.walls) {
      const base = freshMap(this.layout).blocked;
      this.map.blocked.set(base);
      for (const c of walls) if (c >= 0 && c < this.map.blocked.length) this.map.blocked[c] = 1;
      this.map.version += 1;
      this.walls = key;
    }
    // Die Raumleitung hat den Weg beendet oder ersetzt: Vorhersage loslassen.
    if (this.intent.k === 'move' && now - this.intentAt > 450 && own.order[0] !== 1) this.intent = { k: 'none' };
    if (this.wet) this.intent = { k: 'none' };
  }

  /** Schreibt den gezeigten Ort fort; (sx, sz) ist der geglättete Ort aus den Rahmen. */
  step(sx: number, sz: number, syaw: number, dt: number): void {
    if (!this.known || Math.hypot(sx - this.x, sz - this.z) > SNAP) {
      this.known = true;
      this.x = sx;
      this.z = sz;
      this.yaw = syaw;
      this.moving = false;
      return;
    }
    // Ein Halt gilt nur, wenn der Rahmen jünger ist als der Befehl.
    const blocked = this.held && this.frameAt > this.intentAt + 120;
    const next = this.active && !blocked ? stepIntent(this.map, this.flows, this.x, this.z, this.intent, this.speed, dt) : null;
    this.moving = next !== null;
    if (next) {
      [this.x, this.z] = next;
      const b = this.ball;
      const d = b ? Math.hypot(this.x - b.x, this.z - b.z) : Infinity;
      if (b && d < b.r + 0.45 && d > 0.01) {
        this.x = b.x + ((this.x - b.x) / d) * (b.r + 0.45);
        this.z = b.z + ((this.z - b.z) / d) * (b.r + 0.45);
      }
      this.turn(next[2], dt);
    } else this.turn(syaw, dt);
    const ex = sx - this.x;
    const ez = sz - this.z;
    const err = Math.hypot(ex, ez);
    const free = next ? leadFor(this.speed) : 0;
    if (err > free + 1e-4) {
      const k = ((err - free) / err) * Math.min(1, dt * (next ? 6 : 9));
      this.x += ex * k;
      this.z += ez * k;
    }
  }

  private turn(to: number, dt: number): void {
    let d = to - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * 16);
  }

  reset(): void {
    this.known = false;
    this.intent = { k: 'none' };
  }
}

/** Figurenbuch der Bühne, in dem die eigene Figur der Vorhersage folgt. */
export class ArenaBook extends ActorBook {
  own: number | null = null;
  private sx = 0;
  private sz = 0;
  private syaw = 0;
  private fresh = true;

  constructor(readonly motion: OwnMotion) {
    super();
  }

  override apply(rows: readonly ActorRow[], now: number): void {
    const before = this.own === null || this.fresh ? undefined : this.byId.get(this.own);
    // Der Vergleich mit dem Rahmen (auch der Sprung bei großem Abstand) gilt dem Ort aus den Rahmen.
    if (before) this.place(before, this.sx, this.sz, this.syaw);
    super.apply(rows, now);
    const v = before && this.byId.get(before.id);
    if (!v) return;
    this.sx = v.x;
    this.sz = v.z;
    this.syaw = v.yaw;
    this.place(v, this.motion.x, this.motion.z, this.motion.yaw);
  }

  private place(v: ActorView, x: number, z: number, yaw: number): void {
    v.x = x;
    v.z = z;
    v.yaw = yaw;
  }

  override advance(dt: number): void {
    const v = this.own === null ? undefined : this.byId.get(this.own);
    if (v && !this.fresh) {
      // Die Glättung rechnet mit dem Ort aus den Rahmen weiter, nicht mit dem vorhergesagten.
      this.place(v, this.sx, this.sz, this.syaw);
    }
    super.advance(dt);
    if (!v) {
      this.fresh = true;
      return;
    }
    this.sx = v.x;
    this.sz = v.z;
    this.syaw = v.yaw;
    this.fresh = false;
    if (v.flags & FLAG_WET) this.motion.setIntent({ k: 'none' }, 0);
    this.motion.step(v.x, v.z, v.yaw, dt);
    if (this.motion.moving && !(v.flags & FLAG_MOVING)) {
      v.flags |= FLAG_MOVING;
      v.walk += dt;
    }
    this.place(v, this.motion.x, this.motion.z, this.motion.yaw);
  }

  override clear(): void {
    super.clear();
    this.fresh = true;
    this.motion.reset();
  }
}
