import { PlaneGeometry, ShaderMaterial } from 'three';

import { colorOf } from './decals';
import { InstancePool } from './pool';

/* Teilchen (Tropfen, Flocken, Herzen, Konfetti, Funken) in einem Zeichenaufruf; Bewegung auf dem Prozessor. */

export const PUFF = { drop: 0, flake: 1, heart: 2, confetti: 3, star: 4, mist: 5, ringlet: 6 } as const;
export type PuffId = (typeof PUFF)[keyof typeof PUFF];

export interface Puff {
  kind: PuffId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  size: number;
  /** Wachstum je Sekunde. */
  grow: number;
  life: number;
  age: number;
  spin: number;
  rot: number;
  color: string;
}

const VERTEX = /* glsl */ `
attribute vec4 iA; // Ort, Größe
attribute vec4 iB; // Art, Drehung, Deckkraft, Kippen
attribute vec4 iC; // Farbe
varying vec2 vP;
varying vec4 vB;
varying vec3 vC;
void main() {
  vP = position.xy * 2.0;
  vB = iB;
  vC = iC.rgb;
  float s = sin(iB.y);
  float c = cos(iB.y);
  vec2 q = position.xy * vec2(1.0, iB.w);
  q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * iA.w * 2.0;
  vec4 v = viewMatrix * vec4(iA.xyz, 1.0);
  v.xy += q;
  gl_Position = projectionMatrix * v;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vP;
varying vec4 vB;
varying vec3 vC;
void main() {
  int kind = int(vB.x + 0.5);
  float aa = fwidth(vP.x) * 1.2;
  float a = 0.0;
  vec3 c = vC;
  float r = length(vP);
  if (kind == 0) {
    a = 1.0 - smoothstep(0.8 - aa, 0.8 + aa, r);
    c = mix(c, vec3(1.0), 0.75 * (1.0 - smoothstep(0.16, 0.34, length(vP - vec2(-0.25, 0.3)))));
    c *= 0.82 + 0.25 * smoothstep(-0.8, 0.6, vP.y);
  } else if (kind == 1) {
    float an = atan(vP.y, vP.x);
    a = 1.0 - smoothstep(0.72 + 0.08 * cos(an * 6.0), 0.80 + 0.08 * cos(an * 6.0), r);
    c *= 0.90 + 0.12 * smoothstep(-0.8, 0.6, vP.y);
  } else if (kind == 2) {
    vec2 p = vec2(abs(vP.x), vP.y * 1.05 + 0.30) * 1.18;
    float d = p.x + p.y > 1.0 ? length(p - vec2(0.25, 0.75)) - 0.35355
      : sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(p - 0.5 * max(p.x + p.y, 0.0), p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
    a = 1.0 - smoothstep(-aa, aa, d);
    c = mix(vec3(1.0), c, 1.0 - smoothstep(-0.10 - aa, -0.06, d));
  } else if (kind == 3) {
    a = step(max(abs(vP.x) * 1.0, abs(vP.y) * 1.5), 0.95);
  } else if (kind == 4) {
    float an = atan(vP.x, vP.y);
    float k = 0.38 + 0.52 * pow(abs(cos(an * 2.0)), 6.0);
    a = 1.0 - smoothstep(k * 0.7, k, r);
    c = mix(c, vec3(1.0), 1.0 - smoothstep(0.0, 0.35, r));
  } else if (kind == 5) {
    a = pow(1.0 - smoothstep(0.0, 1.0, r), 1.6) * 0.6;
  } else {
    a = 1.0 - smoothstep(0.08, 0.08 + aa, abs(r - 0.8));
  }
  a *= vB.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

const MAX = 700;

export class PuffLayer {
  readonly pool: InstancePool;
  private readonly material: ShaderMaterial;
  private readonly list: Puff[] = [];

  constructor() {
    this.material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
    this.pool = new InstancePool(new PlaneGeometry(1, 1), this.material, { iA: 4, iB: 4, iC: 4 }, 128, MAX);
    this.pool.mesh.renderOrder = 6;
    this.pool.mesh.name = 'teilchen';
  }

  spawn(p: Partial<Puff> & Pick<Puff, 'kind' | 'x' | 'y' | 'z' | 'color'>): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ vx: 0, vy: 0, vz: 0, gravity: 9, drag: 0.6, size: 0.15, grow: 0, life: 0.7, age: 0, spin: 0, rot: 0, ...p });
  }

  update(dt: number): void {
    const { pool, list } = this;
    pool.begin();
    let keep = 0;
    for (const p of list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.25;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      p.rot += p.spin * dt;
      p.size += p.grow * dt;
      list[keep] = p;
      keep += 1;
      const i = pool.next();
      if (i < 0) continue;
      const t = p.age / p.life;
      const fade = p.kind === PUFF.mist ? 1 - t : 1 - Math.max(0, (t - 0.65) / 0.35);
      const pop = Math.min(1, t * 8 + 0.35);
      const c = colorOf(p.color);
      pool.put4('iA', i, p.x, p.y, p.z, p.size * pop * (p.kind === PUFF.drop ? 0.5 + 0.5 * fade : 1));
      pool.put4('iB', i, p.kind, p.rot, fade, p.kind === PUFF.confetti ? Math.cos(p.rot * 2.3 + p.age * 9) * 0.9 + 0.1 : 1);
      pool.put4('iC', i, c.r, c.g, c.b, 1);
    }
    list.length = keep;
    pool.end();
  }

  clear(): void {
    this.list.length = 0;
  }

  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
  }
}
