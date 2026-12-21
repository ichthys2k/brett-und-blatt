import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
} from 'three';

import { TEAM_INFO } from '../light';
import { easeStep } from './camera';
import { FOG_GLSL, THEMES, type SharedUniforms, type StageTheme } from './material';
import type { GroundLayer } from './types';

/*
 * Boden: eine Fläche mit eigenem Shader. Farbe und Nebel liegen in EINER kleinen Textur (ein Bildpunkt je Feld), die auf
 * dem Prozessor weich nachgeführt und im Shader mit einem B-Spline geglättet wird – daher runde, nasse Farbkanten.
 * Drumherum liegt das Land wie ein Spielbrett mit Intarsienrahmen auf einem großen Holztisch.
 */

const GROUND_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GROUND_FRAGMENT = /* glsl */ `
#include <common>
uniform sampler2D uFloor;
uniform sampler2D uNoise;
uniform float uCells;
uniform float uTime;
uniform float uMotion;
uniform vec3 uGrass;
uniform vec3 uGrass2;
uniform vec3 uPath;
uniform vec3 uPlaza;
uniform vec3 uIce;
uniform vec3 uWater;
uniform vec3 uWaterDeep;
uniform vec3 uPaintA;
uniform vec3 uPaintB;
uniform float uSnow;
uniform float uHasPaint;
${FOG_GLSL}
varying vec3 vWorld;

// Kubischer B-Spline mit vier bilinearen Zugriffen.
vec4 soft(sampler2D tex, vec2 uv) {
  vec2 p = uv * uCells - 0.5;
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1;
  vec2 b = w2 + w3;
  vec2 u0 = (i - 0.5 + w1 / a) / uCells;
  vec2 u1 = (i + 1.5 + w3 / b) / uCells;
  return (texture2D(tex, u0) * a.x + texture2D(tex, vec2(u1.x, u0.y)) * b.x) * a.y
       + (texture2D(tex, vec2(u0.x, u1.y)) * a.x + texture2D(tex, u1) * b.x) * b.y;
}

float diamonds(vec2 p) {
  vec2 q = abs(fract(p) - 0.5);
  return 1.0 - smoothstep(0.24, 0.28, q.x + q.y * 0.8);
}
float leaves(vec2 p) {
  p.x += floor(p.y) * 0.5;
  vec2 q = fract(p) - 0.5;
  q = mat2(0.8, -0.6, 0.6, 0.8) * q;
  float w = 0.17 * (1.0 - pow(abs(q.y) / 0.34, 2.0));
  float leaf = 1.0 - smoothstep(w - 0.02, w + 0.02, abs(q.x));
  float vein = smoothstep(0.012, 0.03, abs(q.x));
  return leaf * step(abs(q.y), 0.34) * mix(0.35, 1.0, vein);
}

void main() {
  vec2 xz = vWorld.xz;
  vec2 uv = xz / (2.0 * uHalf) + 0.5;
  vec4 slow = texture2D(uNoise, xz * 0.021);
  vec4 mid = texture2D(uNoise, xz * 0.083);
  vec4 fine = texture2D(uNoise, xz * 0.31);
  vec2 wob = (mid.rg - 0.5) * 0.9 + (fine.rg - 0.5) * 0.22;

  // Untergrund: zwei Töne in weichen Flecken, kaum sichtbares Spielbrett-Karo, feine Halme bzw. Körnung.
  vec3 c = mix(uGrass2, uGrass, smoothstep(0.30, 0.70, slow.r * 0.6 + mid.g * 0.4));
  vec2 sq = floor((xz + uHalf) / 4.0);
  c *= 1.0 + (mod(sq.x + sq.y, 2.0) - 0.5) * 0.055;
  c *= 0.95 + 0.10 * fine.b;
  float tuft = smoothstep(0.70, 0.78, texture2D(uNoise, xz * vec2(0.55, 0.23)).b);
  c *= 1.0 - tuft * mix(0.10, 0.04, uSnow);

  vec4 fl = soft(uFloor, uv + wob * 0.55 / (2.0 * uHalf));
  float path = smoothstep(0.40, 0.50, fl.r);
  float pathRim = smoothstep(0.30, 0.42, fl.r) * (1.0 - path);
  vec3 pc = uPath * (0.92 + 0.14 * mid.b);
  float peb = smoothstep(0.74, 0.80, fine.b);
  pc *= 1.0 - peb * 0.12;
  c = mix(c, c * 0.86, pathRim);
  c = mix(c, pc, path);
  float plaza = smoothstep(0.42, 0.50, fl.g);
  vec2 tq = xz / 1.0;
  tq.x += mod(floor(tq.y), 2.0) * 0.5;
  vec2 tf = abs(fract(tq) - 0.5);
  float joint = smoothstep(0.44, 0.485, max(tf.x, tf.y));
  float tone = fract(sin(dot(floor(tq), vec2(12.9, 78.2))) * 437.5);
  vec3 plc = uPlaza * (0.90 + 0.16 * tone) * (1.0 - joint * 0.22);
  c = mix(c, plc, plaza);
  float ice = smoothstep(0.42, 0.52, fl.b);
  float scratch = smoothstep(0.62, 0.66, texture2D(uNoise, xz * vec2(0.05, 0.42) + xz.yx * 0.03).b);
  float gleam = smoothstep(0.45, 0.75, texture2D(uNoise, vec2(xz.x + xz.y, xz.x - xz.y) * vec2(0.03, 0.008)).r);
  vec3 icc = uIce * (0.90 + 0.14 * slow.g) + gleam * 0.10 + scratch * 0.12;
  c = mix(c, vec3(0.96), smoothstep(0.30, 0.42, fl.b) * (1.0 - ice) * 0.6);
  c = mix(c, icc, ice);

  // Farbe: dicke, nasse Schicht mit welligem Rand, Muster je Team und Glanzkante.
  vec4 g0 = soft(uGround, uv + wob * 0.75 / (2.0 * uHalf));
  if (uHasPaint > 0.5) {
    vec2 toSun = vec2(0.20, 0.22);
    vec4 g1 = soft(uGround, uv + (wob * 0.75 + toSun) / (2.0 * uHalf));
    float ha = smoothstep(0.36, 0.62, g0.r);
    float hb = smoothstep(0.36, 0.62, g0.g);
    float a = smoothstep(0.38, 0.42, g0.r);
    float b = smoothstep(0.38, 0.42, g0.g);
    float who = step(g0.r, g0.g);
    float amt = max(a, b);
    float h = max(ha, hb);
    float h1 = max(smoothstep(0.36, 0.62, g1.r), smoothstep(0.36, 0.62, g1.g));
    vec3 pa = mix(uPaintA, uPaintB, who);
    float pat = who > 0.5 ? leaves(xz * 0.62) : diamonds(xz * 0.62);
    vec3 pcol = pa * (0.93 + 0.12 * slow.b + 0.05 * (mid.r - 0.5));
    pcol = mix(pcol, pcol * 0.80, pat * 0.55 * h);
    float edge = clamp(h - h1, -1.0, 1.0);
    // Sonnenseite glänzt, Schattenseite wird tiefer.
    pcol = mix(pcol, pa * 0.62, clamp(-edge, 0.0, 1.0) * 0.55);
    pcol += vec3(1.0, 1.0, 0.98) * smoothstep(0.26, 0.62, edge) * 0.42;
    float sheen = smoothstep(0.52, 0.74, texture2D(uNoise, xz * vec2(0.020, 0.034) + vec2(uTime * 0.003 * uMotion, 0.0)).r);
    pcol += sheen * 0.040;
    float under = smoothstep(0.26, 0.38, max(g0.r, g0.g)) * (1.0 - amt);
    c = mix(c, c * 0.72, under * 0.7);
    c = mix(c, pcol, amt);
  }

  // Wasser: zwei treibende Wellenfelder, heller Saum am Ufer.
  float wat = fl.a;
  float wet = smoothstep(0.44, 0.50, wat);
  if (wat > 0.05) {
    float tt = uTime * mix(0.25, 1.0, uMotion);
    float w1 = texture2D(uNoise, xz * 0.055 + vec2(tt * 0.012, tt * 0.007)).r;
    float w2 = texture2D(uNoise, xz * 0.09 - vec2(tt * 0.010, -tt * 0.013)).g;
    vec3 wc = mix(uWater, uWaterDeep, smoothstep(0.5, 0.95, wat));
    float crest = smoothstep(0.015, 0.0, abs(w1 - w2)) ;
    wc += crest * 0.20;
    float foam = smoothstep(0.62, 0.50, wat + (w1 - 0.5) * 0.14 + 0.03 * sin(tt * 1.6));
    wc = mix(wc, vec3(0.93, 0.98, 1.0), foam * 0.85);
    c = mix(c, c * 0.80, smoothstep(0.24, 0.44, wat) * (1.0 - wet));
    c = mix(c, wc, wet);
  }

  if (uHasFog > 0.5) {
    float seen = g0.b;
    float cloud = texture2D(uNoise, xz * 0.03 + uTime * 0.004 * uMotion).r - 0.5;
    c = stratFogMix(c, clamp(seen + cloud * 0.16 * (1.0 - seen), 0.0, 1.0), 1.0);
  }
  // Der Rahmen wirft einen schmalen Schatten aufs Land.
  vec2 rim = uHalf - abs(xz);
  c *= 0.72 + 0.28 * smoothstep(0.0, 0.7, min(rim.x, rim.y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const TABLE_FRAGMENT = /* glsl */ `
#include <common>
uniform sampler2D uNoise;
uniform float uHalf;
uniform vec3 uSun;
varying vec3 vWorld;
varying vec3 vN;
vec3 wood(vec2 p, vec3 dark, vec3 light) {
  float g = texture2D(uNoise, p * vec2(0.012, 0.16)).r;
  float f = texture2D(uNoise, p * vec2(0.05, 1.1)).b;
  float rings = 0.5 + 0.5 * sin(p.y * 2.2 + g * 13.0);
  return mix(dark, light, clamp(rings * 0.45 + f * 0.45 + g * 0.2, 0.0, 1.0));
}
void main() {
  vec3 n = normalize(vN);
  vec2 p = vWorld.xz;
  vec2 a = abs(p);
  float out_ = max(a.x, a.y) - uHalf;
  vec3 c;
  if (vWorld.y < -1.2) {
    // Tischplatte aus breiten Bohlen.
    float plank = floor(p.y / 9.0);
    c = wood(p + vec2(plank * 31.0, 0.0), vec3(0.150, 0.066, 0.030), vec3(0.290, 0.142, 0.066));
    c *= 0.90 + 0.18 * fract(sin(plank * 17.3) * 91.7);
    c *= 1.0 - 0.5 * smoothstep(0.46, 0.497, abs(fract(p.y / 9.0) - 0.5));
    // Weicher Schatten des Bretts und dunkler Raum nach außen.
    vec2 sh = max(abs(p + vec2(1.2, 1.4)) - uHalf - 2.6, 0.0);
    c *= 0.42 + 0.58 * smoothstep(0.0, 4.5, length(sh));
    c *= 1.0 - 0.75 * smoothstep(uHalf * 0.4 + 8.0, uHalf + 60.0, length(max(a - uHalf, 0.0)));
  } else {
    bool alongX = a.y > a.x;
    vec2 w = alongX ? p : p.yx;
    c = wood(w * 1.6, vec3(0.255, 0.105, 0.042), vec3(0.460, 0.225, 0.095));
    if (n.y > 0.7) {
      // Intarsie: helles und dunkles Holz im Wechsel, von Leisten gefasst.
      float band = step(0.62, out_) * step(out_, 1.82);
      float k = floor((alongX ? p.x : p.y) / 1.2 + 0.5);
      float two = mod(k + step(1.22, out_), 2.0);
      vec3 inlay = mix(wood(w * 2.1, vec3(0.17, 0.065, 0.028), vec3(0.24, 0.10, 0.045)), wood(w * 2.1, vec3(0.72, 0.50, 0.27), vec3(0.84, 0.64, 0.40)), two);
      c = mix(c, inlay, band);
      float line = smoothstep(0.05, 0.02, abs(out_ - 0.56)) + smoothstep(0.05, 0.02, abs(out_ - 1.88));
      c = mix(c, vec3(0.86, 0.66, 0.34), clamp(line, 0.0, 1.0));
      float mitre = smoothstep(0.05, 0.0, abs(a.x - a.y));
      c *= 1.0 - 0.45 * mitre;
    }
  }
  float l = clamp(dot(n, uSun) * 0.6 + 0.45, 0.0, 1.2);
  gl_FragColor = vec4(c * l * 1.15, 1.0);
  #include <colorspace_fragment>
}`;

/** Rahmen aus vier Leisten mit Gehrung und abgeschrägten Kanten (Querschnitt außen → innen). */
export function frameGeometry(half: number, width = 2.5, top = 0.34, bottom = -1.5): BufferGeometry {
  const b = 0.16;
  // Querschnitt als [Abstand von der Landkante nach außen, Höhe].
  const profile: [number, number][] = [
    [0, -0.05],
    [0, top - b],
    [b, top],
    [width - b, top],
    [width, top - b],
    [width, bottom],
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  for (let side = 0; side < 4; side += 1) {
    const turn = (x: number, z: number): [number, number] => (side === 0 ? [x, z] : side === 1 ? [z, -x] : side === 2 ? [-x, -z] : [-z, x]);
    for (let i = 0; i < profile.length - 1; i += 1) {
      const [o0, y0] = profile[i]!;
      const [o1, y1] = profile[i + 1]!;
      const len = Math.hypot(o1 - o0, y1 - y0);
      const ny = (o1 - o0) / len;
      const nOut = -(y1 - y0) / len;
      const [nx, nz] = turn(0, nOut);
      const corner = (o: number, y: number, s: number): number[] => {
        const [x, z] = turn(s * (half + o), half + o);
        return [x, y, z];
      };
      const a0 = corner(o0, y0, -1);
      const b0 = corner(o0, y0, 1);
      const a1 = corner(o1, y1, -1);
      const b1 = corner(o1, y1, 1);
      pos.push(...a0, ...a1, ...b0, ...b0, ...a1, ...b1);
      for (let k = 0; k < 6; k += 1) nor.push(nx, ny, nz);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  return geo;
}

function gridTexture(size: number, data: Uint8Array): DataTexture {
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Bodenart (0 Wiese, 1 Weg, 2 Platz, 3 Eis) und Wasser als vier Kanäle. */
export function floorBytes(size: number, floor?: Uint8Array | null, water?: Uint8Array | null): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    const f = floor?.[i] ?? 0;
    if (f >= 1 && f <= 3) out[i * 4 + f - 1] = 255;
    if (water?.[i] === 1) out[i * 4 + 3] = 255;
  }
  return out;
}

export class GroundMesh {
  readonly group = new Group();
  private readonly tex: DataTexture;
  private readonly bytes: Uint8Array;
  private readonly shown: Float32Array;
  private readonly floorTex: DataTexture;
  private readonly material: ShaderMaterial;
  private readonly tableMaterial: ShaderMaterial;
  private version = -1;
  private settling = false;
  private first = true;

  constructor(
    private readonly size: number,
    cell: number,
    theme: StageTheme,
    private readonly shared: SharedUniforms,
    floor?: Uint8Array | null,
    water?: Uint8Array | null,
  ) {
    const colors = THEMES[theme];
    const half = (size * cell) / 2;
    this.bytes = new Uint8Array(size * size * 4);
    this.shown = new Float32Array(size * size * 3);
    this.tex = gridTexture(size, this.bytes);
    this.floorTex = gridTexture(size, floorBytes(size, floor, water));
    shared.uGround.value = this.tex;
    const col = (hex: string) => ({ value: new Color(hex) });
    this.material = new ShaderMaterial({
      uniforms: {
        ...shared,
        uFloor: { value: this.floorTex },
        uHasPaint: { value: 0 },
        uGrass: col(colors.grass),
        uGrass2: col(colors.grass2),
        uPath: col(colors.path),
        uPlaza: col(colors.plaza),
        uIce: col(colors.ice),
        uWater: col(colors.water),
        uWaterDeep: col(colors.waterDeep),
        uPaintA: col(TEAM_INFO[1].paint),
        uPaintB: col(TEAM_INFO[2].paint),
      },
      vertexShader: GROUND_VERTEX,
      fragmentShader: GROUND_FRAGMENT,
    });
    const land = new Mesh(new PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), this.material);
    land.name = 'land';
    this.tableMaterial = new ShaderMaterial({ uniforms: { ...shared }, vertexShader: GROUND_VERTEX, fragmentShader: TABLE_FRAGMENT, side: DoubleSide });
    const frame = new Mesh(frameGeometry(half), this.tableMaterial);
    frame.name = 'rahmen';
    const reach = half * 2 + 160;
    const table = new Mesh(new BoxGeometry(reach, 0.2, reach).translate(0, -1.62, 0), this.tableMaterial);
    table.name = 'tisch';
    this.group.add(land, frame, table);
    for (const m of [land, frame, table]) m.frustumCulled = false;
  }

  /** Führt Farbe und Sicht weich nach; lädt die Textur nur, solange sich etwas bewegt. */
  update(ground: GroundLayer, dt: number): void {
    if (ground.version !== this.version) {
      this.version = ground.version;
      this.settling = true;
      this.material.uniforms.uHasPaint!.value = ground.paint ? 1 : 0;
      this.shared.uHasFog.value = ground.fog ? 1 : 0;
    }
    if (!this.settling) return;
    const kPaint = this.first ? 1 : easeStep(9, dt);
    const kFog = this.first ? 1 : easeStep(4.5, dt);
    this.first = false;
    let busy = false;
    const { paint, fog } = ground;
    const s = this.shown;
    const b = this.bytes;
    for (let i = 0, n = this.size * this.size; i < n; i += 1) {
      const p = paint ? paint[i]! : 0;
      const goal0 = p === 1 ? 255 : 0;
      const goal1 = p === 2 ? 255 : 0;
      const goal2 = fog ? fog[i]! * 127.5 : 255;
      const o = i * 3;
      const v0 = s[o]! + (goal0 - s[o]!) * kPaint;
      const v1 = s[o + 1]! + (goal1 - s[o + 1]!) * kPaint;
      const v2 = s[o + 2]! + (goal2 - s[o + 2]!) * kFog;
      if (Math.abs(goal0 - v0) + Math.abs(goal1 - v1) + Math.abs(goal2 - v2) > 1.5) busy = true;
      s[o] = v0;
      s[o + 1] = v1;
      s[o + 2] = v2;
      const q = i * 4;
      b[q] = v0;
      b[q + 1] = v1;
      b[q + 2] = v2;
      b[q + 3] = 255;
    }
    this.settling = busy;
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    this.floorTex.dispose();
    this.material.dispose();
    this.tableMaterial.dispose();
    for (const c of this.group.children) (c as Mesh).geometry.dispose();
  }
}
