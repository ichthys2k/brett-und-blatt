import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector2, type Texture } from 'three';

import { colorOf } from './decals';
import { InstancePool } from './pool';

/*
 * Bilder, die immer zur Kamera schauen und in Bildpunkten messen: Balken über den Köpfen, Zeichen (Ping) und kurze
 * Worte. Zeichen und Worte liegen in zwei selbst gemalten Bildtafeln (Canvas), Balken malt der Shader.
 */

const SPRITE_VERTEX = /* glsl */ `
attribute vec4 iA; // Weltpunkt, Drehung
attribute vec4 iB; // Mitte in px über dem Punkt (x, y), halbe Größe in px
attribute vec4 iC; // Ausschnitt der Bildtafel: u, v, Breite, Höhe
attribute vec4 iD; // Farbe, Deckkraft
uniform vec2 uView;
varying vec2 vUv;
varying vec4 vD;
void main() {
  vec4 p = projectionMatrix * viewMatrix * vec4(iA.xyz, 1.0);
  float s = sin(iA.w);
  float c = cos(iA.w);
  vec2 q = position.xy * 2.0 * iB.zw;
  q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + iB.xy;
  p.xy += q / uView * 2.0 * p.w;
  vUv = iC.xy + (position.xy + 0.5) * iC.zw;
  vD = iD;
  gl_Position = p;
}`;
const SPRITE_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec4 vD;
void main() {
  vec4 c = texture2D(uMap, vUv) * vD;
  if (c.a < 0.01) discard;
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;

const BAR_VERTEX = /* glsl */ `
attribute vec4 iA; // Weltpunkt, Breite px
attribute vec4 iB; // Füllung, Nachlauf, Team, Höhe px
attribute vec4 iC; // Farbe, Art (0 Trockenheit, 1 Bau)
uniform vec2 uView;
varying vec2 vP;
varying float vW;
varying vec4 vB;
varying vec4 vC;
void main() {
  vec4 p = projectionMatrix * viewMatrix * vec4(iA.xyz, 1.0);
  float h = iB.w;
  // Links Platz für das Teamzeichen, ringsum etwas Rand.
  vec2 half_ = vec2(iA.w * 0.5 + h * 1.5, h * 1.5);
  vec2 q = position.xy * 2.0 * half_;
  vP = q;
  vW = iA.w * 0.5;
  vB = iB;
  vC = iC;
  vec2 anchor = floor((p.xy / p.w * 0.5 + 0.5) * uView) + vec2(0.0, h * 1.3);
  p.xy = ((anchor + q) / uView * 2.0 - 1.0) * p.w;
  gl_Position = p;
}`;
const BAR_FRAGMENT = /* glsl */ `
varying vec2 vP;
varying float vW;
varying vec4 vB;
varying vec4 vC;
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  float h = vB.w;
  float aa = max(fwidth(vP.x), 1e-3);
  float d = box(vP, vec2(vW, h * 0.5), h * 0.42);
  float x = (vP.x + vW) / (2.0 * vW);
  vec3 ink = vec3(0.022, 0.027, 0.055);
  vec3 c = vec3(0.075, 0.085, 0.13);
  float fill = step(x, vB.x);
  float lag = step(x, vB.y);
  vec3 col = vC.rgb;
  col = mix(col * 0.82, mix(col, vec3(1.0), 0.34), smoothstep(-h * 0.5, h * 0.5, vP.y));
  c = mix(c, vec3(0.86, 0.90, 0.98), lag * (1.0 - fill));
  c = mix(c, col, fill);
  if (vC.w > 0.5) c = mix(c, c * 0.72, fill * step(0.5, fract((vP.x + vP.y) / (h * 1.1))));
  // Feine Viertelstriche.
  float q = abs(fract(x * 4.0 + 0.5) - 0.5) * vW * 0.5;
  float inner = step(0.04, x) * step(x, 0.96);
  c = mix(c, ink, (1.0 - smoothstep(0.35, 0.35 + aa, q)) * inner * 0.75);
  float a = 1.0 - smoothstep(0.0, aa, d - 1.3);
  c = mix(c, ink, smoothstep(-aa, 0.0, d));
  if (vB.z > 0.5) {
    // Teamzeichen: Raute für Brett, Blatt für Blatt.
    vec2 g = vP - vec2(-vW - h * 0.15, 0.0);
    float r = h * 1.02;
    float dd;
    if (vB.z < 1.5) dd = (abs(g.x) + abs(g.y)) * 0.7071 - r * 0.74;
    else {
      vec2 k = mat2(0.7071, 0.7071, -0.7071, 0.7071) * g;
      float o = r * 0.62;
      dd = max(length(k - vec2(o, 0.0)), length(k + vec2(o, 0.0))) - r * 1.18;
    }
    vec3 gc = mix(vC.rgb, vec3(1.0), 0.18);
    if (vC.w > 0.5) gc = vec3(0.95, 0.75, 0.25);
    vec3 m = mix(gc, vec3(1.0), smoothstep(-1.3 - aa, -1.3, dd));
    float ga = 1.0 - smoothstep(0.0, aa, dd - 1.2);
    m = mix(m, ink, smoothstep(0.0, aa, dd));
    c = mix(c, m, ga);
    a = max(a, ga);
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

export class BarLayer {
  readonly pool: InstancePool;
  readonly material: ShaderMaterial;
  constructor(view: Vector2) {
    this.material = new ShaderMaterial({ uniforms: { uView: { value: view } }, vertexShader: BAR_VERTEX, fragmentShader: BAR_FRAGMENT, transparent: true, depthTest: false, depthWrite: false });
    this.pool = new InstancePool(new PlaneGeometry(1, 1), this.material, { iA: 4, iB: 4, iC: 4 }, 64, 512);
    this.pool.mesh.renderOrder = 20;
    this.pool.mesh.name = 'balken';
  }
  add(x: number, y: number, z: number, width: number, height: number, fill: number, lag: number, team: number, color: string, building: boolean): void {
    const i = this.pool.next();
    if (i < 0) return;
    const c = colorOf(color);
    this.pool.put4('iA', i, x, y, z, width);
    this.pool.put4('iB', i, fill, Math.max(fill, lag), team, height);
    this.pool.put4('iC', i, c.r, c.g, c.b, building ? 1 : 0);
  }
  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
  }
}

class SpriteLayer {
  readonly pool: InstancePool;
  private readonly material: ShaderMaterial;
  constructor(view: Vector2, protected readonly texture: Texture, name: string, order: number) {
    this.material = new ShaderMaterial({ uniforms: { uView: { value: view }, uMap: { value: texture } }, vertexShader: SPRITE_VERTEX, fragmentShader: SPRITE_FRAGMENT, transparent: true, depthTest: false, depthWrite: false });
    this.pool = new InstancePool(new PlaneGeometry(1, 1), this.material, { iA: 4, iB: 4, iC: 4, iD: 4 }, 16, 256);
    this.pool.mesh.renderOrder = order;
    this.pool.mesh.name = name;
  }
  protected put(x: number, y: number, z: number, rot: number, px: number, py: number, w: number, h: number, uv: readonly [number, number, number, number], alpha: number, color = '#ffffff'): void {
    const i = this.pool.next();
    if (i < 0) return;
    const c = colorOf(color);
    this.pool.put4('iA', i, x, y, z, rot);
    this.pool.put4('iB', i, px, py, w / 2, h / 2);
    this.pool.put4('iC', i, uv[0], uv[1], uv[2], uv[3]);
    this.pool.put4('iD', i, c.r, c.g, c.b, alpha);
  }
  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

type Ctx = CanvasRenderingContext2D;
function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return [el, el.getContext('2d') as Ctx];
}

export const ICONS = ['hierhin', 'achtung', 'hilfe', 'danke'] as const;
export type IconId = (typeof ICONS)[number];

/** Farbe des Bodenrings je Zeichen. */
export const PING_COLOR: Readonly<Record<IconId, string>> = { hierhin: '#49d0ff', achtung: '#ffc62e', hilfe: '#ff5a5f', danke: '#ff7fc0' };

/** Vier Zeichen, die sich schon im Umriss unterscheiden: Tropfen, Dreieck, Achteck, Herz. Spitze unten in der Mitte. */
function paintIcon(g: Ctx, id: IconId): void {
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = '#1b2036';
  const outline = (fill: string) => {
    g.lineWidth = 16;
    g.strokeStyle = ink;
    g.stroke();
    g.lineWidth = 8;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = fill;
    g.fill();
  };
  g.beginPath();
  if (id === 'hierhin') {
    g.moveTo(64, 118);
    g.bezierCurveTo(48, 90, 24, 78, 24, 50);
    g.arc(64, 50, 40, Math.PI, 0);
    g.bezierCurveTo(104, 78, 80, 90, 64, 118);
    g.closePath();
    outline('#1f9fe0');
    g.strokeStyle = '#ffffff';
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(64, 28);
    g.lineTo(64, 70);
    g.moveTo(47, 54);
    g.lineTo(64, 71);
    g.lineTo(81, 54);
    g.stroke();
  } else if (id === 'achtung') {
    g.moveTo(64, 12);
    g.lineTo(116, 98);
    g.lineTo(76, 98);
    g.lineTo(64, 118);
    g.lineTo(52, 98);
    g.lineTo(12, 98);
    g.closePath();
    outline('#ffc62e');
    g.strokeStyle = ink;
    g.lineWidth = 13;
    g.beginPath();
    g.moveTo(64, 42);
    g.lineTo(64, 64);
    g.stroke();
    g.beginPath();
    g.arc(64, 83, 7, 0, 7);
    g.fillStyle = ink;
    g.fill();
  } else if (id === 'hilfe') {
    // Rettungsring auf einem Achteck.
    for (let i = 0; i < 8; i += 1) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      const x = 64 + Math.cos(a) * 48;
      const y = 56 + Math.sin(a) * 48;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
      if (i === 1) {
        g.lineTo(74, 101);
        g.lineTo(64, 118);
        g.lineTo(54, 101);
      }
    }
    g.closePath();
    outline('#e63f4c');
    g.lineWidth = 17;
    g.strokeStyle = '#ffffff';
    g.beginPath();
    g.arc(64, 56, 22, 0, 7);
    g.stroke();
    g.strokeStyle = '#e63f4c';
    g.lineCap = 'butt';
    for (let i = 0; i < 4; i += 1) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      g.beginPath();
      g.arc(64, 56, 22, a - 0.3, a + 0.3);
      g.stroke();
    }
  } else {
    g.moveTo(64, 118);
    g.bezierCurveTo(-8, 68, 10, 14, 40, 14);
    g.bezierCurveTo(54, 14, 62, 24, 64, 34);
    g.bezierCurveTo(66, 24, 74, 14, 88, 14);
    g.bezierCurveTo(118, 14, 136, 68, 64, 118);
    g.closePath();
    outline('#ff5fa8');
    g.fillStyle = '#ffd3e8';
    g.beginPath();
    g.ellipse(40, 42, 9, 14, 0.5, 0, 7);
    g.fill();
  }
  g.restore();
}

export class IconLayer extends SpriteLayer {
  constructor(view: Vector2) {
    const [el, g] = canvas(256, 256);
    ICONS.forEach((id, i) => {
      g.save();
      g.translate((i % 2) * 128, Math.floor(i / 2) * 128);
      paintIcon(g, id);
      g.restore();
    });
    const tex = new CanvasTexture(el);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    super(view, tex, 'zeichen', 22);
  }
  /** Zeichen, dessen Spitze `lift` px über dem Weltpunkt steht. */
  add(id: IconId, x: number, y: number, z: number, size: number, lift: number, rot: number, alpha = 1): void {
    const i = ICONS.indexOf(id);
    this.put(x, y, z, rot, 0, lift + size * 0.42, size, size, [(i % 2) * 0.5, i < 2 ? 0.5 : 0, 0.5, 0.5], alpha);
  }
}

const COLS = 4;
const ROWS = 16;
const SLOT_W = 256;
const SLOT_H = 64;

/** Kurze Worte: jedes Wort wird einmal gemalt und bleibt in einem der 64 Fächer, bis es am längsten ungenutzt ist. */
export class TextLayer extends SpriteLayer {
  private readonly slots = new Map<string, { slot: number; used: number; width: number }>();
  private readonly ctx: Ctx;
  private readonly free: number[] = Array.from({ length: COLS * ROWS }, (_, i) => i);
  private tick = 0;

  constructor(view: Vector2) {
    const [el, g] = canvas(COLS * SLOT_W, ROWS * SLOT_H);
    const tex = new CanvasTexture(el);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.generateMipmaps = false;
    super(view, tex, 'worte', 23);
    this.ctx = g;
  }

  private slotFor(text: string, color: string): { slot: number; width: number } {
    const key = `${color}|${text}`;
    this.tick += 1;
    const known = this.slots.get(key);
    if (known) {
      known.used = this.tick;
      return known;
    }
    let slot = this.free.pop();
    if (slot === undefined) {
      let oldest = '';
      let min = Infinity;
      for (const [k, s] of this.slots) if (s.used < min) [oldest, min] = [k, s.used];
      slot = this.slots.get(oldest)!.slot;
      this.slots.delete(oldest);
    }
    const g = this.ctx;
    const x = (slot % COLS) * SLOT_W;
    const y = Math.floor(slot / COLS) * SLOT_H;
    g.clearRect(x, y, SLOT_W, SLOT_H);
    g.font = '800 40px system-ui, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const wide = SLOT_W - 16;
    const width = Math.min(wide, g.measureText(text).width);
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(20,24,42,0.92)';
    g.strokeText(text, x + SLOT_W / 2, y + SLOT_H / 2 + 2, wide);
    g.fillStyle = color;
    g.fillText(text, x + SLOT_W / 2, y + SLOT_H / 2 + 2, wide);
    this.texture.needsUpdate = true;
    const made = { slot, used: this.tick, width };
    this.slots.set(key, made);
    return made;
  }

  /** `size` = Zeilenhöhe in px. */
  add(text: string, color: string, x: number, y: number, z: number, size: number, lift: number, alpha: number): void {
    const s = this.slotFor(text, color);
    const u = (s.slot % COLS) / COLS;
    const v = 1 - (Math.floor(s.slot / COLS) + 1) / ROWS;
    this.put(x, y, z, 0, 0, lift, (size * SLOT_W) / SLOT_H, size, [u, v, 1 / COLS, 1 / ROWS], alpha);
  }
}
