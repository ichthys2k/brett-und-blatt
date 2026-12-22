import { Color, PlaneGeometry, ShaderMaterial } from 'three';

import { FOG_GLSL, type SharedUniforms } from './material';
import { InstancePool } from './pool';

/*
 * Alles Flache am Boden – Schatten, Ringe, Zielhilfen, Wege, Kleckse – in EINEM Zeichenaufruf: je Eintrag ein Rechteck
 * am Boden, das der Shader je nach `kind` als Form ausmalt (Maße in Metern, Kanten auf den Bildpunkt genau).
 */
export const DECAL = {
  shadowRound: 0,
  shadowBox: 1,
  own: 2,
  selected: 3,
  hover: 4,
  base: 5,
  range: 6,
  circle: 7,
  line: 8,
  cone: 9,
  cells: 10,
  zone: 11,
  order: 12,
  burst: 13,
  splat: 14,
  wave: 15,
  dashes: 16,
  dot: 17,
  ping: 18,
} as const;
export type DecalId = (typeof DECAL)[keyof typeof DECAL];

const VERTEX = /* glsl */ `
attribute vec4 iA; // x, z, halbe Breite, halbe Tiefe
attribute vec4 iB; // Drehung, Art, p, q
attribute vec4 iC; // Farbe, Deckkraft
varying vec2 vP;
varying vec2 vHalf;
varying vec4 vB;
varying vec4 vC;
varying vec2 vXZ;
void main() {
  vec2 local = position.xy * 2.0 * iA.zw;
  float s = sin(iB.x);
  float c = cos(iB.x);
  // Lokale y-Achse zeigt in Blickrichtung (sin, cos), x nach rechts davon.
  vec2 xz = iA.xy + vec2(c, -s) * local.x + vec2(s, c) * local.y;
  vP = local;
  vHalf = iA.zw;
  vB = iB;
  vC = iC;
  vXZ = xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, iB.y < 1.5 ? 0.02 : 0.05, xz.y, 1.0);
}`;

const FRAGMENT = /* glsl */ `
#include <common>
uniform float uTime;
uniform float uMotion;
uniform sampler2D uNoise;
${FOG_GLSL}
varying vec2 vP;
varying vec2 vHalf;
varying vec4 vB;
varying vec4 vC;
varying vec2 vXZ;

float aa;
float band(float d, float w) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
float inside(float d) { return 1.0 - smoothstep(-aa, aa, d); }
float dashA(vec2 p, float n, float fill, float speed) {
  float a = atan(p.y, p.x) / 6.2831853 * n + uTime * speed * uMotion;
  float f = abs(fract(a) - 0.5) * 2.0;
  return 1.0 - smoothstep(fill - 0.08, fill + 0.08, f);
}

void main() {
  int kind = int(vB.y + 0.5);
  float R = vHalf.x;
  float r = length(vP);
  aa = max(fwidth(vP.x), fwidth(vP.y)) * 0.8 + 1e-4;
  float a = 0.0;
  vec3 c = vC.rgb;
  float t = uTime * uMotion;
  if (kind == 0) {
    float k = length(vP / vHalf);
    a = pow(1.0 - smoothstep(0.25, 1.0, k), 1.3);
  } else if (kind == 1) {
    vec2 q = max(abs(vP) - vHalf + 0.75, 0.0);
    a = 1.0 - smoothstep(0.0, 0.75, length(q));
  } else if (kind == 2) {
    float R0 = R * 0.80;
    a = band(r - R0, 0.055) + band(r - R * 0.93, 0.05) * dashA(vP, 6.0, 0.62, 0.55);
    a += 0.20 * smoothstep(R0 * 0.35, R0, r) * inside(r - R0);
  } else if (kind == 3) {
    float R0 = R * 0.90;
    a = band(r - R0, 0.05);
    a = max(a, 0.24 * smoothstep(R0 * 0.3, R0, r) * inside(r - R0));
    c = mix(c, vec3(1.0), band(r - R0, 0.028) * 0.85);
  } else if (kind == 4) {
    a = band(r - R * 0.9, 0.03) * dashA(vP, 8.0, 0.75, 0.0);
  } else if (kind == 5) {
    // Teamsockel: Brett als Raute mit Ecken, Blatt rund – auch ohne Farbe zu unterscheiden.
    float d = vB.z < 1.5 ? (abs(vP.x) + abs(vP.y)) * 0.80 - R * 0.66 : r - R * 0.80;
    a = band(d, 0.055) * 0.95 + inside(d) * 0.30;
    // Heller Saum, damit der Sockel auch auf der eigenen Farbe zu sehen ist.
    float hem = band(d - 0.10, 0.035);
    c = mix(c, vec3(1.0), hem);
    a = max(a, hem * 0.9);
  } else if (kind == 6) {
    a = band(r - R + 0.06, 0.045) * dashA(vP, floor(R * 4.0), 0.72, 0.12) + 0.05 * inside(r - R + 0.06);
  } else if (kind == 7) {
    float d = r - R + 0.08;
    a = band(d, 0.06) + inside(d) * (0.16 + 0.20 * smoothstep(0.2, 1.0, r / R));
    float sweep = fract(t * 0.7);
    a += band(r - sweep * R, 0.05) * (1.0 - sweep) * 0.6;
  } else if (kind == 8) {
    vec2 q = vHalf - abs(vP);
    float d = -min(q.x, q.y) + 0.05;
    a = band(d, 0.05) * 0.9 + inside(d) * (0.14 + 0.24 * smoothstep(-vHalf.y, vHalf.y, vP.y));
    float ch = fract((vP.y - abs(vP.x) * 0.9 * -1.0) * 0.45 - t * 1.1);
    a += inside(d) * smoothstep(0.70, 0.76, ch) * (1.0 - smoothstep(0.92, 0.98, ch)) * 0.30;
  } else if (kind == 9) {
    float ang = abs(atan(vP.x, vP.y));
    float side = r * sin(clamp(ang - vB.z, -1.5, 1.5));
    float d = max(r - R + 0.06, side);
    a = band(d, 0.05) * 0.95 + inside(d) * (0.14 + 0.26 * (r / R));
    float wv = fract(r * 0.5 - t * 0.9);
    a += inside(d) * smoothstep(0.75, 0.80, wv) * (1.0 - smoothstep(0.93, 0.98, wv)) * 0.22;
  } else if (kind == 10) {
    vec2 q = vHalf - abs(vP);
    float d = -min(q.x, q.y) + 0.06;
    vec2 u = fract((vP + vHalf) * vB.z / (2.0 * vHalf));
    vec2 e = min(u, 1.0 - u) * 2.0 * vHalf / vB.z;
    float grid = 1.0 - smoothstep(0.02, 0.02 + aa * 1.6, min(e.x, e.y));
    a = band(d, 0.06) + inside(d) * (0.30 + 0.30 * grid);
    // Geht nicht: zusätzlich schraffiert.
    if (vB.w < 0.5) a += inside(d) * smoothstep(0.62, 0.70, abs(fract((vP.x + vP.y) * 0.9) - 0.5) * 2.0) * 0.35;
  } else if (kind == 11) {
    float d = r - R + 0.08;
    float pulse = 0.5 + 0.5 * sin(uTime * 2.0 * uMotion);
    a = band(d, 0.07) * dashA(vP, floor(R * 3.0) + 3.0, 0.7, 0.2) + inside(d) * (0.12 + 0.08 * pulse + 0.22 * smoothstep(0.35, 1.0, r / R));
  } else if (kind == 12) {
    float p = vB.z;
    float R0 = R * mix(0.95, 0.30, p);
    a = band(r - R0, 0.06);
    // Vier Pfeilspitzen, die nach innen zeigen.
    vec2 q = abs(vP);
    vec2 m = vec2(max(q.x, q.y), min(q.x, q.y));
    float tip = m.x - R0 - 0.12;
    float tri = max(m.y - tip * 0.75, tip - 0.32);
    a = max(a, inside(tri) * step(0.0, tip));
    a *= 1.0 - smoothstep(0.6, 1.0, p);
  } else if (kind == 13) {
    float p = vB.z;
    float R0 = (R - 0.1) * (1.0 - pow(1.0 - p, 2.4));
    float w = mix(0.42, 0.08, p);
    a = smoothstep(R0 - w * 3.0, R0, r) * inside(r - R0) * 0.55 + band(r - R0 + 0.05, 0.07);
    a *= 1.0 - smoothstep(0.55, 1.0, p);
  } else if (kind == 14) {
    float p = vB.z;
    float ang = atan(vP.y, vP.x);
    float n1 = texture2D(uNoise, vec2(cos(ang), sin(ang)) * 0.10 + vB.w).r - 0.5;
    float arms = max(0.0, sin(ang * 7.0 + vB.w * 40.0)) * 0.16;
    float grow = 1.0 - pow(1.0 - min(1.0, p * 5.0), 3.0);
    float edge = R * grow * (0.70 + n1 * 0.55 + arms);
    float d = r - edge;
    a = inside(d);
    float drops = inside(length(vP - vec2(cos(vB.w * 9.0), sin(vB.w * 9.0)) * R * 0.86 * grow) - R * 0.09)
      + inside(length(vP - vec2(cos(vB.w * 9.0 + 2.3), sin(vB.w * 9.0 + 2.3)) * R * 0.90 * grow) - R * 0.07)
      + inside(length(vP - vec2(cos(vB.w * 9.0 + 4.4), sin(vB.w * 9.0 + 4.4)) * R * 0.84 * grow) - R * 0.08);
    a = max(a, clamp(drops, 0.0, 1.0));
    c += band(d + 0.10, 0.04) * 0.30;
    a *= 0.85 * (1.0 - smoothstep(0.55, 1.0, p));
  } else if (kind == 15) {
    float p = vB.z;
    float y = (vP.y + vHalf.y) / (2.0 * vHalf.y);
    float ed = texture2D(uNoise, vXZ * 0.12).r - 0.5;
    float sideA = 1.0 - smoothstep(vHalf.x * 0.82, vHalf.x * 0.98, abs(vP.x) + ed * 0.5);
    float body = smoothstep(p - 0.55, p, y) * (1.0 - smoothstep(p - 0.01, p + 0.01, y));
    float stripes = 0.5 + 0.5 * sin(vP.x * 6.0 + ed * 9.0);
    a = body * sideA * (0.45 + 0.35 * stripes);
    c = mix(c, vec3(1.0), stripes * 0.35 * body);
    a *= 1.0 - smoothstep(0.85, 1.0, vB.w);
  } else if (kind == 16) {
    float f = abs(fract((vP.y) * 0.9 - t * 0.6) - 0.5) * 2.0;
    a = (1.0 - smoothstep(0.55, 0.65, f)) * (1.0 - smoothstep(vHalf.x - aa, vHalf.x, abs(vP.x)));
  } else if (kind == 17) {
    a = inside(r - R * 0.55) + band(r - R * 0.86, 0.045) * 0.9;
  } else if (kind == 18) {
    float p = fract(uTime * 0.8 * max(uMotion, 0.4));
    a = band(r - R * p, 0.07) * (1.0 - p) + band(r - R * 0.34, 0.06) + inside(r - R * 0.34) * 0.25;
  }
  a = clamp(a, 0.0, 1.0) * vC.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(kind < 2 ? c : stratFog(c, vXZ, 0.35), a);
  #include <colorspace_fragment>
}`;

const hexCache = new Map<string, Color>();
/** Lineare Farbe zu einem Hexwert, zwischengespeichert. */
export function colorOf(hex: string): Color {
  let c = hexCache.get(hex);
  if (!c) {
    c = new Color(hex);
    hexCache.set(hex, c);
  }
  return c;
}

export class DecalLayer {
  readonly pool: InstancePool;
  private readonly material: ShaderMaterial;

  constructor(shared: SharedUniforms) {
    this.material = new ShaderMaterial({ uniforms: { ...shared }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: 2 });
    this.pool = new InstancePool(new PlaneGeometry(1, 1), this.material, { iA: 4, iB: 4, iC: 4 }, 128, 1600);
    this.pool.mesh.renderOrder = 1;
    this.pool.mesh.name = 'bodenzeichen';
  }

  /** `yaw` 0 blickt nach +z; `hx` halbe Breite quer dazu, `hz` halbe Länge in Blickrichtung. */
  add(kind: DecalId, x: number, z: number, hx: number, hz: number, yaw: number, color: string, alpha: number, p = 0, q = 0): void {
    const i = this.pool.next();
    if (i < 0) return;
    const c = colorOf(color);
    this.pool.put4('iA', i, x, z, hx, hz);
    this.pool.put4('iB', i, yaw, kind, p, q);
    this.pool.put4('iC', i, c.r, c.g, c.b, alpha);
  }

  /** Streifen von A nach B. */
  strip(kind: DecalId, x: number, z: number, tx: number, tz: number, width: number, color: string, alpha: number, p = 0, q = 0): void {
    const len = Math.hypot(tx - x, tz - z);
    if (len < 0.05) return;
    this.add(kind, (x + tx) / 2, (z + tz) / 2, width / 2, len / 2, Math.atan2(tx - x, tz - z), color, alpha, p, q);
  }

  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
  }
}
