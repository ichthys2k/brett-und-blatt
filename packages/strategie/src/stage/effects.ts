import { TEAM_INFO, type TeamId } from '../light';
import type { ActorLayer } from './actors';
import { DECAL, type DecalLayer } from './decals';
import { PUFF, type PuffId, type PuffLayer } from './particles';
import type { PropId } from './props';
import type { TextLayer } from './sprites';
import type { StageFx } from './types';

/* Kurzlebige Wirkungen: Würfe im Bogen, Platscher, Wellen, Herzen, Konfetti und aufsteigende Worte. */

const MAX_FX = 60;
const CONFETTI = ['#ff5d8f', '#ffd447', '#5ad1c0', '#7b6cf0', '#ff9d3c', '#6cc26a', '#5aa9ff'];
const FLOAT_SECONDS = 1.15;

type Look = 'wasser' | 'schnee' | 'farbe';
const splashColor = (look: Look, team: TeamId): string => (look === 'wasser' ? '#53bdf2' : look === 'schnee' ? '#ffffff' : team ? TEAM_INFO[team].paint : '#ff7fb0');

interface Live {
  fx: StageFx;
  age: number;
  life: number;
  seed: number;
  /** Nächstes Teilchen der Spur. */
  emit: number;
}

/** Lebensdauer einer Wirkung in Sekunden. */
export function fxSeconds(fx: StageFx): number {
  switch (fx.kind) {
    case 'throw':
    case 'ring':
      return Math.max(0.05, Math.min(6, fx.seconds));
    case 'wave':
      return Math.max(0.05, Math.min(6, fx.seconds)) + 0.35;
    case 'splash':
      return fx.look === 'farbe' ? 1.1 : 0.85;
    case 'order':
      return 0.55;
    case 'float':
      return FLOAT_SECONDS;
    default:
      return 0.05;
  }
}

/** Höhe der Wurfbahn (m) am Anteil `t`; weite Würfe fliegen höher. */
export const throwHeight = (t: number, dist: number): number => 0.9 * (1 - t) + 4 * t * (1 - t) * Math.min(3.2, 0.5 + dist * 0.2);

export class EffectLayer {
  private readonly list: Live[] = [];

  constructor(private readonly puffs: PuffLayer, private readonly reduced: boolean) {}

  add(fx: StageFx): void {
    if (fx.kind === 'stop') {
      const at = this.list.findIndex((e) => e.fx.kind === 'throw' && e.fx.id === fx.id);
      if (at >= 0) this.list.splice(at, 1);
      return;
    }
    const seed = Math.random();
    if (fx.kind === 'splash') this.burstSplash(fx.x, fx.z, fx.r, fx.look, fx.team);
    else if (fx.kind === 'hearts') this.hearts(fx.x, fx.z, fx.r);
    else if (fx.kind === 'confetti') this.confetti(fx.x, fx.z, fx.r);
    else if (fx.kind === 'sparkle') this.sparkle(fx.x, fx.z, fx.color);
    if (fx.kind === 'hearts' || fx.kind === 'confetti' || fx.kind === 'sparkle') return;
    if (this.list.length >= MAX_FX) this.list.shift();
    this.list.push({ fx, age: 0, life: fxSeconds(fx), seed, emit: 0 });
  }

  private n(count: number): number {
    return Math.max(1, Math.round(count * (this.reduced ? 0.35 : 1)));
  }

  private burstSplash(x: number, z: number, r: number, look: Look, team: TeamId): void {
    const color = splashColor(look, team);
    const kind: PuffId = look === 'schnee' ? PUFF.flake : PUFF.drop;
    const count = this.n(Math.min(26, 9 + r * 5));
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const sp = (1.1 + Math.random() * 1.6) * Math.sqrt(Math.max(0.5, r)) * 1.5;
      this.puffs.spawn({ kind, x: x + Math.sin(a) * 0.15, y: 0.3, z: z + Math.cos(a) * 0.15, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 2.6 + Math.random() * 2.6, gravity: look === 'schnee' ? 8 : 11, size: 0.10 + Math.random() * 0.13, life: 0.5 + Math.random() * 0.3, color: i % 4 === 0 && look !== 'schnee' ? '#ffffff' : color, spin: 4 });
    }
    for (let i = 0; i < this.n(4); i += 1) this.puffs.spawn({ kind: PUFF.mist, x: x + (Math.random() - 0.5) * r, y: 0.35, z: z + (Math.random() - 0.5) * r, vy: 0.7, gravity: 0, size: 0.35, grow: 0.9, life: 0.45, color: look === 'farbe' ? color : '#eaf7ff' });
  }

  private hearts(x: number, z: number, r: number): void {
    const count = this.n(Math.min(14, 5 + r * 2.5));
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r;
      this.puffs.spawn({ kind: PUFF.heart, x: x + Math.sin(a) * d, y: 0.4 + Math.random() * 0.6, z: z + Math.cos(a) * d, vy: 1.4 + Math.random() * 0.9, vx: (Math.random() - 0.5) * 0.7, gravity: -0.3, drag: 0.9, size: 0.17 + Math.random() * 0.12, life: 0.9 + Math.random() * 0.5, color: i % 3 ? '#ff4f7d' : '#ff8fb3', rot: (Math.random() - 0.5) * 0.5 });
    }
  }

  private confetti(x: number, z: number, r: number): void {
    const count = this.n(Math.min(44, 16 + r * 8));
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * r * 1.7;
      this.puffs.spawn({ kind: PUFF.confetti, x, y: 0.9, z, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 4 + Math.random() * 3.2, gravity: 6.5, drag: 1.5, size: 0.12 + Math.random() * 0.06, life: 1.1 + Math.random() * 0.6, spin: (Math.random() - 0.5) * 14, rot: a, color: CONFETTI[i % CONFETTI.length]! });
    }
  }

  private sparkle(x: number, z: number, color: string): void {
    for (let i = 0; i < this.n(9); i += 1) {
      const a = Math.random() * Math.PI * 2;
      this.puffs.spawn({ kind: PUFF.star, x: x + Math.sin(a) * 0.5, y: 0.4 + Math.random() * 1.1, z: z + Math.cos(a) * 0.5, vx: Math.sin(a) * 0.8, vz: Math.cos(a) * 0.8, vy: 1.2, gravity: 0.8, size: 0.13 + Math.random() * 0.15, life: 0.55 + Math.random() * 0.4, spin: 2, color });
    }
  }

  update(dt: number, actors: ActorLayer, decals: DecalLayer, texts: TextLayer): void {
    let keep = 0;
    const landed: StageFx[] = [];
    for (const e of this.list) {
      e.age += dt;
      const { fx } = e;
      if (e.age >= e.life) {
        if (fx.kind === 'throw') landed.push(fx);
        continue;
      }
      this.list[keep] = e;
      keep += 1;
      const p = e.age / e.life;
      if (fx.kind === 'throw') this.drawThrow(e, fx, p, dt, actors, decals);
      else if (fx.kind === 'splash') decals.add(DECAL.splat, fx.x, fx.z, fx.r, fx.r, e.seed * 6, splashColor(fx.look, fx.team), 0.95, p, e.seed);
      else if (fx.kind === 'ring') decals.add(DECAL.burst, fx.x, fx.z, fx.r, fx.r, 0, fx.color, 1, p);
      else if (fx.kind === 'order') decals.add(DECAL.order, fx.x, fx.z, 1.05, 1.05, 0, fx.tone === 'gehen' ? '#b9ff9a' : fx.tone === 'nass' ? '#59ccff' : '#ffd34d', 1, p);
      else if (fx.kind === 'wave') this.drawWave(e, fx, dt, actors, decals);
      else if (fx.kind === 'float') {
        const up = 1 - (1 - p) ** 2.2;
        texts.add(fx.text, fx.color, fx.x, 1.7, fx.z, 27 * Math.min(1, 0.55 + p * 5), (this.reduced ? 10 : 46) * up, 1 - Math.max(0, (p - 0.65) / 0.35));
      }
    }
    this.list.length = keep;
    for (const fx of landed) {
      if (fx.kind !== 'throw') continue;
      const look: Look | null = fx.look === 'wasser' ? 'wasser' : fx.look === 'schnee' ? 'schnee' : fx.look === 'pinsel' ? 'farbe' : null;
      const size = fx.size ?? 1;
      if (look) this.add({ kind: 'splash', x: fx.tx, z: fx.tz, r: 0.75 * size, team: fx.team, look });
      else if (fx.look === 'herz') this.hearts(fx.tx, fx.tz, 0.5 * size);
      else this.sparkle(fx.tx, fx.tz, fx.look === 'brezel' ? '#ffd98a' : '#ffffff');
    }
  }

  private drawThrow(e: Live, fx: Extract<StageFx, { kind: 'throw' }>, p: number, dt: number, actors: ActorLayer, decals: DecalLayer): void {
    const dist = Math.hypot(fx.tx - fx.x, fx.tz - fx.z);
    const x = fx.x + (fx.tx - fx.x) * p;
    const z = fx.z + (fx.tz - fx.z) * p;
    const y = throwHeight(p, dist) + 0.25;
    const yaw = Math.atan2(fx.tx - fx.x, fx.tz - fx.z);
    const size = (fx.size ?? 1) * 1.25;
    const spin = this.reduced ? 0 : e.age * 11;
    const prop: PropId = fx.look;
    const [rx, ry, rz] = fx.look === 'karte' ? [-1.2, yaw + spin, 0] : fx.look === 'herz' || fx.look === 'brezel' ? [-0.5, Math.sin(spin * 0.4) * 0.5, 0] : fx.look === 'wasser' ? [0, yaw, 0] : [spin, yaw, 0];
    actors.prop(prop, x, y, z, rx, ry, rz, size, size, size, fx.team ? TEAM_INFO[fx.team].color : '#ffffff');
    decals.add(DECAL.shadowRound, x, z, 0.42 * size, 0.36 * size, 0, '#0d1024', 0.4);
    e.emit -= dt;
    if (e.emit <= 0 && !this.reduced) {
      e.emit = 0.035;
      const look = fx.look;
      const kind: PuffId = look === 'wasser' || look === 'pinsel' ? PUFF.drop : look === 'herz' ? PUFF.heart : look === 'schnee' ? PUFF.flake : PUFF.star;
      const color = look === 'wasser' ? '#7fd2f8' : look === 'pinsel' ? (fx.team ? TEAM_INFO[fx.team].paint : '#ff7fb0') : look === 'herz' ? '#ff7fa3' : '#ffffff';
      this.puffs.spawn({ kind, x: x + (Math.random() - 0.5) * 0.2, y: y + (Math.random() - 0.5) * 0.2, z, vy: 0.2, gravity: look === 'wasser' ? 6 : 1.5, size: 0.10 * size, life: 0.35, color });
    }
  }

  private drawWave(e: Live, fx: Extract<StageFx, { kind: 'wave' }>, dt: number, actors: ActorLayer, decals: DecalLayer): void {
    const run = Math.max(0.05, fx.seconds);
    const p = Math.min(1, e.age / run);
    const fade = Math.max(0, (e.age - run) / 0.35);
    const color = fx.look === 'wasser' ? '#4fbdf0' : fx.look === 'eis' ? '#aee4fb' : '#f4f9ff';
    const yaw = Math.atan2(fx.tx - fx.x, fx.tz - fx.z);
    decals.strip(DECAL.wave, fx.x, fx.z, fx.tx, fx.tz, fx.width, color, 0.95, p, fade);
    const x = fx.x + (fx.tx - fx.x) * p;
    const z = fx.z + (fx.tz - fx.z) * p;
    const h = (fx.look === 'eis' ? 0.55 : 1.05) * Math.min(1, p * 6) * (1 - fade);
    if (h > 0.02) actors.prop('welle', x, 0, z, 0, yaw, 0, fx.width, h * 1.25, 0.8 + h * 0.4, color);
    e.emit -= dt;
    if (e.emit <= 0 && p < 1) {
      e.emit = this.reduced ? 0.12 : 0.03;
      const side = (Math.random() - 0.5) * fx.width;
      this.puffs.spawn({ kind: fx.look === 'wasser' ? PUFF.drop : fx.look === 'eis' ? PUFF.star : PUFF.flake, x: x + Math.cos(yaw) * side, y: 0.5 * h + 0.2, z: z - Math.sin(yaw) * side, vx: Math.sin(yaw) * 2.4, vz: Math.cos(yaw) * 2.4, vy: 2.2 + Math.random() * 1.6, size: 0.13, life: 0.5, color: Math.random() < 0.4 ? '#ffffff' : color });
    }
  }
}
