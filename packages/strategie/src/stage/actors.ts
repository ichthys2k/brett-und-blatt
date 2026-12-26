import { Euler, IcosahedronGeometry, Matrix4, Quaternion, ShaderMaterial, Vector3, type BufferGeometry, type Group } from 'three';

import {
  FLAG_ACTING,
  FLAG_BUILDING,
  FLAG_MOVING,
  FLAG_REMEMBERED,
  FLAG_SHIELD,
  FLAG_SLOWED,
  FLAG_UNBUILT,
  FLAG_WET,
  TEAM_INFO,
  type ActorBook,
  type ActorView,
  type TeamId,
} from '../light';
import { easeStep } from './camera';
import { DECAL, colorOf, type DecalLayer } from './decals';
import { buildFigure } from './figures';
import { actorMaterial, type SharedUniforms } from './material';
import { PUFF, type PuffLayer } from './particles';
import { InstancePool } from './pool';
import { buildProp, type PropId } from './props';
import type { BarLayer } from './sprites';
import { STRUCTURE_SIZE, buildScaffold, buildStructure } from './structures';
import type { ActorKind, FigureId, StageLive, StructureId } from './types';

/* Zeichnet alle Figuren und Gebäude aus dem `ActorBook`: je Aussehen ein Zeichenaufruf, Haltung und Zustand je Eintrag. */

export const NEUTRAL_COLOR = '#b9a98c';
/** Krume der Erdblöcke im Ameisenbau. */
const OPEN_EARTH = '#d9a566';
const CLOSED_EARTH = '#94653f';
export const teamColor = (t: TeamId): string => (t === 0 ? NEUTRAL_COLOR : TEAM_INFO[t].color);

const LAYOUT = { iMatrix: 16, iTeam: 4, iAnim: 4, iState: 4 } as const;
const WHOLE = 999;

/** Weich nachgeführte Anzeige einer Figur (Übergänge, die das Netz nur als Schalter meldet). */
interface Soul {
  stamp: number;
  move: number;
  act: number;
  wet: number;
  frost: number;
  grey: number;
  shield: number;
  lag: number;
  dry: number;
  grown: number;
  drip: number;
}

const m4 = new Matrix4();
const q4 = new Quaternion();
const e3 = new Euler();
const p3 = new Vector3();
const s3 = new Vector3();

/** Hereinploppen mit leichtem Überschwingen (0 → 1). */
export function popIn(t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0.01;
  const u = t - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
}

/** Größe von Blume und Baum aus dem Rest 0–255; ganz leer bleibt ein kleiner Trieb stehen. */
export const remainScale = (extra: number): number => 0.42 + 0.58 * Math.sqrt(Math.max(0, Math.min(255, extra)) / 255);

/** Schneemann: sinkt mit der Trockenheit ein und geht in die Breite. */
export const meltScale = (dry: number): [number, number] => {
  const d = Math.max(0, Math.min(1, dry));
  return [1 + 0.22 * (1 - d), 0.3 + 0.7 * d];
};

const SHIELD_VERTEX = /* glsl */ `
attribute vec4 iA;
attribute vec4 iC;
varying vec3 vN;
varying vec3 vV;
varying vec4 vC;
void main() {
  vec3 w = iA.xyz + position * iA.w;
  vN = normal;
  vV = cameraPosition - w;
  vC = iC;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const SHIELD_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec3 vN;
varying vec3 vV;
varying vec4 vC;
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float shine = smoothstep(0.86, 0.97, dot(normalize(vN), normalize(vec3(-0.35, 0.8, 0.5))));
  float a = 0.12 + 0.62 * pow(f, 2.2) + shine * 0.7;
  gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), 0.45 + 0.4 * shine), a * vC.a);
  #include <colorspace_fragment>
}`;

export class ActorLayer {
  private readonly pools = new Map<string, InstancePool>();
  private readonly souls = new Map<number, Soul>();
  private readonly soft: ShaderMaterial;
  private readonly solid: ShaderMaterial;
  private readonly shieldMaterial: ShaderMaterial;
  private readonly shields: InstancePool;
  private stamp = 0;

  constructor(
    private readonly root: Group,
    private readonly kinds: readonly ActorKind[],
    shared: SharedUniforms,
    private readonly reduced: boolean,
  ) {
    this.soft = actorMaterial(shared, false);
    this.solid = actorMaterial(shared, true);
    this.shieldMaterial = new ShaderMaterial({ uniforms: { uTime: shared.uTime }, vertexShader: SHIELD_VERTEX, fragmentShader: SHIELD_FRAGMENT, transparent: true, depthWrite: false });
    this.shields = new InstancePool(new IcosahedronGeometry(1, 3), this.shieldMaterial, { iA: 4, iC: 4 }, 8, 256);
    this.shields.mesh.renderOrder = 5;
    this.shields.mesh.name = 'schutzblasen';
    root.add(this.shields.mesh);
  }

  private pool(key: string, build: () => BufferGeometry, solid: boolean): InstancePool {
    let p = this.pools.get(key);
    if (!p) {
      p = new InstancePool(build(), solid ? this.solid : this.soft, LAYOUT, 16, 512);
      p.mesh.name = key;
      p.begin();
      this.pools.set(key, p);
      this.root.add(p.mesh);
    }
    return p;
  }
  private figure = (id: FigureId): InstancePool => this.pool(`figur-${id}`, () => buildFigure(id), false);
  private structure = (id: StructureId): InstancePool => this.pool(`bau-${id}`, () => buildStructure(id), true);

  /** Kleines Ding an beliebiger Stelle; Farbe als Hexwert. Nur zwischen `begin` und `end` eines Bildes. */
  prop(id: PropId, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number, color: string, flash = 0): void {
    const p = this.pool(`ding-${id}`, () => buildProp(id), false);
    e3.set(rx, ry, rz, 'YXZ');
    m4.compose(p3.set(x, y, z), q4.setFromEuler(e3), s3.set(sx, sy, sz));
    this.write(p, color, WHOLE, 0, 0, 0, (x * 0.37 + z * 0.73) % 1, 0, flash, 0, 0);
  }

  private write(p: InstancePool, color: string, cut: number, walk: number, move: number, act: number, seed: number, wet: number, flash: number, frost: number, grey: number): void {
    const i = p.next();
    if (i < 0) return;
    m4.toArray(p.data.iMatrix!, i * 16);
    const c = colorOf(color);
    p.put4('iTeam', i, c.r, c.g, c.b, cut);
    p.put4('iAnim', i, walk, move, act, seed);
    p.put4('iState', i, wet, flash, frost, grey);
  }

  begin(): void {
    for (const p of this.pools.values()) p.begin();
    this.shields.begin();
  }
  end(): void {
    for (const p of this.pools.values()) p.end();
    this.shields.end();
  }

  /** Schatten und Teamsockel zuerst (unter allen Ringen), dann Figuren, Balken und Ringe. */
  draw(book: ActorBook, live: StageLive, decals: DecalLayer, bars: BarLayer, puffs: PuffLayer, dt: number, now: number, barScale: number): void {
    this.stamp += 1;
    for (const v of book.list) {
      const kind = this.kinds[v.kind];
      if (!kind) continue;
      const soul = this.soul(v, dt);
      if ('figure' in kind.look) this.drawFigure(v, kind, kind.look.figure, soul, decals, puffs, dt, now);
      else this.drawStructure(v, kind.look.structure, soul, decals, puffs, dt, now, live.selected.has(v.id) ? 2 : live.hovered === v.id ? 1 : 0);
      this.drawBar(v, kind, soul, bars, barScale);
    }
    for (const [id, s] of this.souls) if (s.stamp !== this.stamp) this.souls.delete(id);
    this.drawRings(book, live, decals);
  }

  private soul(v: ActorView, dt: number): Soul {
    let s = this.souls.get(v.id);
    if (!s) {
      s = { stamp: 0, move: 0, act: 0, wet: v.flags & FLAG_WET ? 1 : 0, frost: 0, grey: v.flags & FLAG_REMEMBERED ? 1 : 0, shield: 0, lag: v.dry, dry: v.dry, grown: v.extra, drip: 0 };
      this.souls.set(v.id, s);
    }
    s.stamp = this.stamp;
    const k = easeStep(10, dt);
    const slow = easeStep(5, dt);
    const on = (flag: number) => (v.flags & flag ? 1 : 0);
    s.move += (on(FLAG_MOVING) - s.move) * k;
    s.act += (on(FLAG_ACTING) - s.act) * k;
    s.wet += (on(FLAG_WET) - s.wet) * slow;
    s.frost += (on(FLAG_SLOWED) - s.frost) * slow;
    s.grey += (on(FLAG_REMEMBERED) - s.grey) * slow;
    s.shield += (on(FLAG_SHIELD) - s.shield) * k;
    s.dry += (v.dry - s.dry) * k;
    s.lag = v.dry >= s.lag ? v.dry : Math.max(v.dry, s.lag - dt * 0.55);
    s.grown += (v.extra - s.grown) * slow;
    return s;
  }

  private drawFigure(v: ActorView, kind: ActorKind, id: FigureId, s: Soul, decals: DecalLayer, puffs: PuffLayer, dt: number, now: number): void {
    const calm = this.reduced ? 0.25 : 1;
    const step = v.walk * 11;
    const seed = (v.id * 0.6180339) % 1;
    const t = now / 1000 + seed * 7;
    const pop = this.reduced ? 1 : popIn((now - v.bornMs) / 260);
    let y = 0;
    let pitch = 0;
    let roll = 0;
    let sy = 1 + Math.sin(t * 2.2) * 0.012 * calm;
    if (id === 'springer' || id === 'roessel') {
      // Pferde hoppeln.
      const hop = Math.abs(Math.sin(step * 0.42));
      y = hop * 0.3 * s.move * calm;
      pitch = Math.cos(step * 0.84) * 0.13 * s.move * calm;
      sy += (hop - 0.5) * 0.08 * s.move * calm;
    } else if (id === 'turmwagen') {
      roll = Math.sin(step * 1.7) * 0.018 * s.move * calm;
      pitch = Math.sin(step * 1.1) * 0.02 * s.move * calm;
    } else {
      y = Math.abs(Math.sin(step)) * 0.075 * s.move * calm;
      roll = Math.sin(step) * 0.11 * s.move * calm;
      pitch = 0.09 * s.move;
    }
    pitch += s.act * Math.sin(t * 9) * 0.07 * calm;
    // Nass: Kopf hängt, Figur sackt ein wenig zusammen.
    pitch += s.wet * 0.2;
    sy *= 1 - 0.13 * s.wet;
    const flash = v.hitMs > 0 ? Math.max(0, 1 - (now - v.hitMs) / 220) : 0;
    const squash = flash * 0.1 * calm;
    // Die Rollkugel wächst: `extra` ist ihre Größe in Prozent.
    const grow = id === 'schubkugel' && v.extra > 0 ? s.grown / 100 : 1;
    const wide = grow * pop * (1 + squash + 0.05 * s.wet);
    e3.set(pitch, v.yaw, roll, 'YXZ');
    m4.compose(p3.set(v.x, y, v.z), q4.setFromEuler(e3), s3.set(wide, grow * pop * sy * (1 - squash), wide));
    this.write(this.figure(id), teamColor(v.team), WHOLE, v.walk, s.move, s.act, seed, s.wet, flash, s.frost, s.grey);

    // Arbeiterinnen tragen ihren Krümel über dem Kopf.
    if (id === 'ameise' && v.extra > 0) {
      const k = 0.55 + 0.12 * Math.min(4, v.extra);
      this.prop('krume', v.x + Math.sin(v.yaw) * 0.4, y + 1.32, v.z + Math.cos(v.yaw) * 0.4, 0.2, v.yaw + seed * 6, 0.2, k, k, k, '#ffffff');
    }
    const r = kind.radius;
    decals.add(DECAL.shadowRound, v.x - 0.16 * r - y * 0.3, v.z - 0.2 * r - y * 0.3, r * 1.75 * pop, r * 1.55 * pop, 0, '#0d1024', 0.42 - y * 0.4);
    if (v.team) decals.add(DECAL.base, v.x, v.z, r * 1.4 * pop, r * 1.4 * pop, 0, TEAM_INFO[v.team].color, 0.85 * (1 - 0.6 * s.wet) * (1 - 0.6 * s.grey), v.team);
    if (s.shield > 0.02) {
      const i = this.shields.next();
      if (i >= 0) {
        const c = colorOf(teamColor(v.team));
        this.shields.put4('iA', i, v.x, kind.height * 0.5 + y, v.z, Math.max(r * 1.35, kind.height * 0.66) * (0.7 + 0.3 * s.shield));
        this.shields.put4('iC', i, c.r, c.g, c.b, s.shield);
      }
    }
    if (s.wet > 0.4 || s.frost > 0.6) {
      s.drip -= dt;
      if (s.drip <= 0) {
        const wet = s.wet > 0.4;
        s.drip = (wet ? 0.13 : 0.3) / calm + seed * 0.05;
        const a = t * 13.7;
        puffs.spawn({ kind: wet ? PUFF.drop : PUFF.flake, x: v.x + Math.sin(a) * r * 0.8, y: kind.height * (0.35 + 0.5 * Math.abs(Math.sin(a * 1.7))), z: v.z + Math.cos(a) * r * 0.8 + 0.1, vy: 0.3, gravity: wet ? 7 : 1, size: wet ? 0.075 : 0.06, life: wet ? 0.55 : 0.9, color: wet ? '#58c2f5' : '#ffffff' });
      }
    }
  }

  private drawStructure(v: ActorView, id: StructureId, s: Soul, decals: DecalLayer, puffs: PuffLayer, dt: number, now: number, picked: 0 | 1 | 2): void {
    const { side, height, round } = STRUCTURE_SIZE[id];
    const seed = (v.id * 0.6180339) % 1;
    const unbuilt = (v.flags & FLAG_UNBUILT) !== 0;
    const pop = this.reduced || v.flags & FLAG_REMEMBERED ? 1 : popIn((now - v.bornMs) / 320);
    let sx = pop;
    let sy = pop;
    let tilt = 0;
    let color = teamColor(v.team);
    if (id === 'erde') {
      // Beim Graben sinkt der Block ein; wo gerade gegraben werden kann, ist die Krume heller. Der Ring
      // am Boden wäre verdeckt, deshalb zeigt sie auch Zeiger und Auswahl.
      sy *= 0.25 + 0.75 * s.dry;
      color = picked === 2 ? '#8dff9c' : picked === 1 ? '#ffe9b8' : v.extra > 0 ? OPEN_EARTH : CLOSED_EARTH;
    } else if (id === 'farbblume' || id === 'baum' || id === 'kruemel' || id === 'beere') {
      const k = remainScale(s.grown);
      sx *= k;
      sy *= k;
    } else if (id === 'schneemann') {
      const [w, h] = meltScale(s.dry);
      sx *= w;
      sy *= h;
      tilt = (1 - s.dry) * 0.16;
      if (s.dry < 0.92) {
        const p = (1 - s.dry) * 1.75 + 0.55;
        this.prop('puetze', v.x, 0, v.z, 0, seed * 6, 0, p, 1, p, '#ffffff');
        s.drip -= dt;
        if (s.drip <= 0) {
          s.drip = 0.22;
          const a = now * 0.0137 + seed;
          puffs.spawn({ kind: PUFF.drop, x: v.x + Math.sin(a) * 0.8, y: 1.6 * h, z: v.z + Math.cos(a) * 0.8 + 0.2, gravity: 7, size: 0.1, life: 0.6, color: '#7fd0f5' });
        }
      }
    }
    const flash = v.hitMs > 0 ? Math.max(0, 1 - (now - v.hitMs) / 240) : 0;
    const shake = this.reduced ? 0 : flash * Math.sin(now * 0.05) * 0.04;
    e3.set(0, v.yaw, tilt + shake, 'YXZ');
    m4.compose(p3.set(v.x, 0, v.z), q4.setFromEuler(e3), s3.set(sx, sy, sx));
    const part = Math.max(0, Math.min(100, s.grown)) / 100;
    const cut = unbuilt ? height * (0.08 + 0.95 * part) : WHOLE;
    this.write(this.structure(id), color, cut, 0, 0, s.act, seed, 0, flash * 0.6, s.frost, s.grey);
    if (unbuilt) {
      const p = this.pool('bau-geruest', buildScaffold, true);
      m4.compose(p3.set(v.x, 0, v.z), q4.setFromEuler(e3.set(0, v.yaw, 0)), s3.set(side * 0.98, height * 0.8, side * 0.98));
      this.write(p, NEUTRAL_COLOR, WHOLE, 0, 0, 0, seed, 0, 0, 0, s.grey);
      s.drip -= dt;
      if (s.drip <= 0 && v.flags & FLAG_ACTING) {
        s.drip = 0.16;
        const a = now * 0.021 + seed * 9;
        puffs.spawn({ kind: PUFF.mist, x: v.x + Math.sin(a) * side * 0.5, y: 0.2, z: v.z + Math.cos(a) * side * 0.5, vy: 0.9, gravity: 0, size: 0.3, grow: 0.6, life: 0.7, color: '#efe0c0' });
      }
    }
    const lift = Math.min(1.1, height * sy * 0.2);
    if (round) decals.add(DECAL.shadowRound, v.x - lift * 0.6, v.z - lift * 0.55, (side * 0.5 + 0.35 + lift * 0.4) * sx, (side * 0.5 + 0.35 + lift * 0.4) * sx, 0, '#0d1024', 0.5);
    else decals.add(DECAL.shadowBox, v.x - lift * 0.45, v.z - lift * 0.4, side * 0.5 + 0.3 + lift * 0.45, side * 0.5 + 0.3 + lift * 0.4, v.yaw, '#0d1024', 0.42);
  }

  private drawBar(v: ActorView, kind: ActorKind, s: Soul, bars: BarLayer, scale: number): void {
    const unbuilt = (v.flags & FLAG_UNBUILT) !== 0;
    if (kind.bar === 'never' || v.flags & FLAG_REMEMBERED) return;
    if (kind.bar === 'hurt' && v.dry > 0.995 && !unbuilt && !(v.flags & FLAG_WET)) return;
    const building = (v.flags & FLAG_BUILDING) !== 0 || 'structure' in kind.look;
    const width = (building ? 62 : 22 + 11 * kind.height) * scale;
    const height = (building ? 8 : 5 + kind.height) * Math.max(0.85, scale);
    if (unbuilt) bars.add(v.x, kind.height, v.z, width, height, Math.min(1, s.grown / 100), 0, v.team, '#f2b233', true);
    else bars.add(v.x, kind.height + 0.12, v.z, width, height, v.dry, s.lag, v.team, v.flags & FLAG_WET ? '#55bff2' : v.team ? TEAM_INFO[v.team].paint : '#e9d9b0', false);
  }

  private drawRings(book: ActorBook, live: StageLive, decals: DecalLayer): void {
    const ring = (id: number, type: 'own' | 'selected' | 'hover') => {
      const v = book.byId.get(id);
      const kind = v && this.kinds[v.kind];
      if (!v || !kind) return;
      const r = kind.radius * 1.35 + 0.18;
      if (type === 'own') decals.add(DECAL.own, v.x, v.z, r * 1.25, r * 1.25, 0, '#ffd84a', 1);
      else if (type === 'selected') decals.add(DECAL.selected, v.x, v.z, r * 1.08, r * 1.08, 0, '#8dff9c', 1);
      else decals.add(DECAL.hover, v.x, v.z, r * 1.22, r * 1.22, 0, '#ffffff', 0.95);
    };
    if (live.own !== null) ring(live.own, 'own');
    for (const id of live.selected) if (id !== live.own) ring(id, 'selected');
    if (live.hovered !== null && !live.selected.has(live.hovered)) ring(live.hovered, 'hover');
  }

  dispose(): void {
    for (const p of this.pools.values()) p.dispose();
    this.shields.dispose();
    this.soft.dispose();
    this.solid.dispose();
    this.shieldMaterial.dispose();
  }
}
