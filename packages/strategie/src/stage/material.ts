import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three';

import type { StratStageProps } from './types';

export type StageTheme = StratStageProps['theme'];

/** Farben je Landschaft. */
export interface ThemeColors {
  sky: string;
  grass: string;
  grass2: string;
  path: string;
  plaza: string;
  ice: string;
  water: string;
  waterDeep: string;
  /** Schnee auf waagerechten Flächen von Landschaft und Gebäuden (0–1). */
  snow: number;
  /** Laub wird gelb bis rot (0–1). */
  autumn: number;
}

export const THEMES: Readonly<Record<StageTheme, ThemeColors>> = {
  wiese: { sky: '#3d2a1f', grass: '#a5cf6b', grass2: '#8dbf5a', path: '#e6cf9d', plaza: '#d8cfc0', ice: '#cfeaf6', water: '#4fb6d9', waterDeep: '#2f8fbf', snow: 0, autumn: 0 },
  herbst: { sky: '#38251b', grass: '#cdbb66', grass2: '#b9a24f', path: '#dcb98a', plaza: '#cfc0ad', ice: '#d5e8ee', water: '#4aa5bd', waterDeep: '#2f7c9c', snow: 0, autumn: 0.85 },
  strand: { sky: '#3a2b22', grass: '#f0dba4', grass2: '#e5ca8b', path: '#cfae79', plaza: '#dcd2c2', ice: '#d9f0f7', water: '#47c4d6', waterDeep: '#1f98bb', snow: 0, autumn: 0 },
  schnee: { sky: '#2c2a33', grass: '#eef4fb', grass2: '#dde8f5', path: '#cdbfae', plaza: '#c9c3c4', ice: '#a9d9ee', water: '#5fb4d6', waterDeep: '#3a8dba', snow: 0.95, autumn: 0 },
  // Ameisenbau: saftige Wiese, „Weg“ ist festgetretene Erde im aufgeschnittenen Bau.
  bau: { sky: '#33241a', grass: '#93c95a', grass2: '#7ab64a', path: '#c79a68', plaza: '#d8cfc0', ice: '#cfeaf6', water: '#4fb6d9', waterDeep: '#2f8fbf', snow: 0, autumn: 0 },
};

export const SUN = new Vector3(0.42, 0.78, 0.46).normalize();

/** Gemeinsame Uniforms: Zeit, Bodentextur (Rot/Grün = Farbe der Teams, Blau = Sicht) und Landschaft. */
export interface SharedUniforms {
  [name: string]: { value: unknown };
  uTime: { value: number };
  /** 1 = volle Bewegung, klein bei „weniger Bewegung“. */
  uMotion: { value: number };
  uGround: { value: Texture | null };
  uHasFog: { value: number };
  uHalf: { value: number };
  uCells: { value: number };
  uSun: { value: Vector3 };
  uSnow: { value: number };
  uAutumn: { value: number };
  uNoise: { value: Texture };
}

export function createShared(size: number, cell: number, theme: StageTheme, reduced: boolean): SharedUniforms {
  return {
    uTime: { value: 0 },
    uMotion: { value: reduced ? 0.25 : 1 },
    uGround: { value: null },
    uHasFog: { value: 0 },
    uHalf: { value: (size * cell) / 2 },
    uCells: { value: size },
    uSun: { value: SUN },
    uSnow: { value: THEMES[theme].snow },
    uAutumn: { value: THEMES[theme].autumn },
    uNoise: { value: noiseTexture() },
  };
}

/** Nahtloses Rauschen in vier Kanälen (Wertrauschen verschiedener Feinheit), einmal gerechnet. */
export function noiseTexture(size = 128): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rnd = (x: number, y: number, k: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const value = (x: number, y: number, cells: number, k: number) => {
    const gx = (x / size) * cells;
    const gy = (y / size) * cells;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => rnd(a % cells, b % cells, k);
    const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
    const low = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
    return top * (1 - sy) + low * sy;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const o = (y * size + x) * 4;
      data[o] = 255 * (0.65 * value(x, y, 8, 1) + 0.35 * value(x, y, 16, 2));
      data[o + 1] = 255 * (0.65 * value(x, y, 8, 3) + 0.35 * value(x, y, 16, 4));
      data[o + 2] = 255 * (0.6 * value(x, y, 32, 5) + 0.4 * value(x, y, 64, 6));
      data[o + 3] = 255 * rnd(x, y, 7);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Nebel über Dinge: unbekannt dunkel blaugrau, gesehen gedämpft. Weich am Kartenrand. */
export const FOG_GLSL = /* glsl */ `
uniform sampler2D uGround;
uniform float uHasFog;
uniform float uHalf;
vec3 stratFogMix(vec3 c, float seen, float amount) {
  float unknown = 1.0 - smoothstep(0.02, 0.48, seen);
  float dim = 1.0 - smoothstep(0.5, 0.96, seen);
  float g = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, mix(c, vec3(g), 0.55) * vec3(0.60, 0.66, 0.80), dim * amount);
  return mix(c, mix(vec3(0.055, 0.075, 0.13), c, 0.16), unknown * amount);
}
vec3 stratFog(vec3 c, vec2 xz, float amount) {
  if (uHasFog < 0.5) return c;
  vec2 uv = clamp(xz / (2.0 * uHalf) + 0.5, 0.0, 1.0);
  return stratFogMix(c, texture2D(uGround, uv).b, amount);
}`;

const ACTOR_VERTEX = /* glsl */ `
#include <common>
attribute vec3 color;
attribute float aMask;
attribute float aMove;
attribute vec3 aPivot;
#ifdef STRAT_INST
attribute mat4 iMatrix;
attribute vec4 iTeam;
attribute vec4 iAnim;
attribute vec4 iState;
#endif
uniform float uTime;
uniform float uMotion;
uniform vec4 uGhostTeam;
varying vec3 vColor;
varying float vMask;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vLocalY;
varying vec4 vTeam;
varying vec4 vState;
varying float vSeed;

vec2 turn(vec2 p, float a) {
  float s = sin(a);
  float c = cos(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void main() {
  vec3 p = position;
  vec3 n = normal;
#ifdef STRAT_INST
  vec4 anim = iAnim;
  vTeam = iTeam;
  vState = iState;
#else
  vec4 anim = vec4(0.0);
  vTeam = uGhostTeam;
  vState = vec4(0.0);
#endif
  float t = uTime + anim.w * 7.0;
  float step_ = anim.x * 11.0;
  float mv = anim.y;
  float act = anim.z;
  vec3 q = p - aPivot;
  if (aMove < 0.5) {
  } else if (aMove < 2.5) {
    float ph = step_ + (aMove > 1.5 ? PI : 0.0);
    p.z += sin(ph) * 0.17 * mv;
    p.y += max(0.0, cos(ph)) * 0.13 * mv;
  } else if (aMove < 4.5) {
    float side = aMove > 3.5 ? -1.0 : 1.0;
    float a = side * sin(step_) * 0.35 * mv + act * (side > 0.0 ? sin(t * 9.0) * 0.65 - 0.45 : -0.5 - 0.25 * sin(t * 9.0));
    q.yz = turn(q.yz, a);
    n.yz = turn(n.yz, a);
    p = aPivot + q;
  } else if (aMove < 5.5) {
    float a = anim.x * 5.0;
    q.yz = turn(q.yz, a);
    n.yz = turn(n.yz, a);
    p = aPivot + q;
  } else if (aMove < 6.5) {
    float d = abs(q.x);
    float w = sin(d * 3.2 - t * 4.2) * 0.13 * d * uMotion;
    p.z += w;
    p.y += cos(d * 2.4 - t * 3.4) * 0.03 * d * uMotion;
    n.x -= cos(d * 3.2 - t * 4.2) * 0.45 * uMotion * sign(q.x) * sign(n.z);
    n = normalize(n);
  } else if (aMove < 7.5) {
    float a = -t * 0.75 * uMotion;
    q.xy = turn(q.xy, a);
    n.xy = turn(n.xy, a);
    p = aPivot + q;
  } else if (aMove < 8.5) {
    float d = length(q);
    p.x += sin(t * 2.6 + step_ * 0.5) * 0.16 * d * (0.35 + mv) * mix(0.4, 1.0, uMotion);
    p.y += abs(sin(step_ * 0.5)) * 0.10 * d * mv;
  } else if (aMove < 9.5) {
    p.y = aPivot.y + q.y * (1.0 + 0.10 * sin(t * 5.0 + p.x * 9.0) * uMotion);
    p.xz += 0.02 * sin(t * 7.0 + p.y * 9.0) * uMotion;
  } else if (aMove < 10.5) {
    p = aPivot + q * (1.0 + vec3(0.02, 0.055, 0.03) * sin(t * 1.7));
  } else {
    p.y = aPivot.y + q.y * (1.0 + 0.22 * sin(t * 11.0 + p.x * 20.0) * uMotion);
    p.x += q.y * 0.12 * sin(t * 8.0) * uMotion;
  }
  vLocalY = p.y;
  vec4 w = vec4(p, 1.0);
  vec3 nw = n;
#ifdef STRAT_INST
  w = iMatrix * w;
  mat3 im = mat3(iMatrix);
  nw = im * (n / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
#endif
  w = modelMatrix * w;
  vNormalW = normalize(mat3(modelMatrix) * nw);
  vWorld = w.xyz;
  vColor = color;
  vMask = aMask;
  vSeed = anim.w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ACTOR_FRAGMENT = /* glsl */ `
#include <common>
uniform vec3 uSun;
uniform float uTime;
uniform float uSnow;
uniform float uAutumn;
uniform float uOpacity;
uniform float uSolid;
uniform sampler2D uNoise;
${FOG_GLSL}
varying vec3 vColor;
varying float vMask;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vLocalY;
varying vec4 vTeam;
varying vec4 vState;
varying float vSeed;

void main() {
  if (vLocalY > vTeam.w) discard;
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 base = vMask > 0.02 ? vColor * mix(vec3(1.0), vTeam.rgb, vMask) : vColor;
  if (uSolid > 0.5 && vMask < 0.02) {
    float leaf = smoothstep(0.02, 0.10, vColor.g - max(vColor.r, vColor.b));
    vec3 gold = mix(vec3(0.86, 0.36, 0.05), vec3(0.93, 0.62, 0.08), fract(vSeed * 3.7));
    base = mix(base, gold * (0.55 + vColor.g), leaf * uAutumn);
    // Schnee liegt auf Laub, Holz und Stein; bunte Kleinigkeiten (Blüten, Farbtöpfe) bleiben frei.
    float hi = max(vColor.r, max(vColor.g, vColor.b));
    float sat = (hi - min(vColor.r, min(vColor.g, vColor.b))) / max(hi, 0.01);
    float holds = max(leaf, 1.0 - smoothstep(0.35, 0.6, sat));
    float lay = texture2D(uNoise, vWorld.xz * 0.12).b;
    base = mix(base, vec3(0.90, 0.95, 1.0), uSnow * holds * smoothstep(0.55, 0.8, n.y + (lay - 0.5) * 0.5) * 0.9);
  } else if (uSolid > 0.5) {
    // Auf Teamdächern nur einzelne größere Schneefelder, damit die Teamfarbe führt.
    float lay = texture2D(uNoise, vWorld.xz * 0.055 + 0.31).r;
    base = mix(base, vec3(0.92, 0.96, 1.0), uSnow * smoothstep(0.60, 0.64, lay) * smoothstep(0.35, 0.55, n.y) * 0.9);
  }
  vec3 view = normalize(cameraPosition - vWorld);
  float wrap = clamp(dot(n, uSun) * 0.62 + 0.38, 0.0, 1.0);
  vec3 light = mix(vec3(0.42, 0.44, 0.60), vec3(1.10, 1.05, 0.97), wrap) + vec3(0.10, 0.12, 0.15) * (n.y * 0.5 + 0.5);
  vec3 c = base * light;
  float rim = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 3.0);
  c += rim * 0.16 * vec3(0.9, 0.95, 1.0) * (0.4 + base);
  // Heller Kantensaum der Figuren wie in den Welten (figur3d/effekte); Gebäude und Dinge bleiben ruhig.
  if (uSolid < 0.5) c += smoothstep(0.36, 0.88, 1.0 - abs(dot(n, view))) * (c * 0.3 + base * 0.05);
  vec3 h = normalize(view + uSun);
  float shine = pow(clamp(dot(n, h), 0.0, 1.0), 40.0);
  c += shine * mix(0.16, 0.9, vState.x);
  // Nass: blau getönt und glänzend; ausgebremst: Reif von oben; aus der Erinnerung: grau.
  c = mix(c, c * vec3(0.32, 0.58, 0.95) + vec3(0.03, 0.12, 0.26), vState.x * 0.85);
  float ice = vState.z * (0.35 + 0.65 * smoothstep(0.1, 0.8, n.y));
  c = mix(c, vec3(0.62, 0.88, 1.0) * (0.6 + 0.4 * wrap), ice * 0.7);
  c = mix(c, vec3(1.0), vState.y * 0.62);
  float grey = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, vec3(grey) * vec3(0.72, 0.78, 0.92), vState.w * 0.8);
  // Frisch gebaute Kante leuchtet warm.
  c = mix(c, vec3(1.0, 0.85, 0.45), step(vTeam.w, 900.0) * smoothstep(vTeam.w - 0.06, vTeam.w, vLocalY) * 0.8);
  c = stratFog(c, vWorld.xz, 0.85);
  gl_FragColor = vec4(c, uOpacity);
  #include <colorspace_fragment>
}`;

/** Werkstoff für Figuren (`solid: false`), Gebäude und Dinge (`solid: true`: Schnee und Herbstlaub). */
export function actorMaterial(shared: SharedUniforms, solid: boolean, ghost = false): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      ...shared,
      uSolid: { value: solid ? 1 : 0 },
      uOpacity: { value: ghost ? 0.6 : 1 },
      uGhostTeam: { value: [1, 1, 1, 999] },
    },
    vertexShader: ACTOR_VERTEX,
    fragmentShader: ACTOR_FRAGMENT,
    transparent: ghost,
    defines: ghost ? {} : { STRAT_INST: 1 },
  });
}

let dressed = 0;

/**
 * Hängt Nebel, Schnee und Herbstlaub an den Werkstoff der verschmolzenen Kenney-Landschaft (`MeshStandardMaterial` mit
 * Farbe je Ecke), ohne den Baukasten selbst zu ändern.
 */
export function dressScenery(material: Material, shared: SharedUniforms): void {
  const m = material as MeshStandardMaterial;
  if (m.userData.strat === shared) return;
  m.userData.strat = shared;
  // Eigener Schlüssel je Bühne: Sonst behielte three nach einem Kartenwechsel die alten Uniforms.
  dressed += 1;
  const key = `strat-scenery-${dressed}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    for (const key of ['uGround', 'uHasFog', 'uHalf', 'uSnow', 'uAutumn', 'uNoise'] as const) shader.uniforms[key] = shared[key]!;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStratPos;\nvarying vec3 vStratN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStratPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvStratN = mat3(modelMatrix) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vStratPos;\nvarying vec3 vStratN;\nuniform float uSnow;\nuniform float uAutumn;\nuniform sampler2D uNoise;\n${FOG_GLSL}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float stratLeaf = smoothstep(0.02, 0.10, diffuseColor.g - max(diffuseColor.r, diffuseColor.b * 0.9));
        float stratPick = texture2D(uNoise, floor(vStratPos.xz * 0.4) * 0.173).a;
        // Die Grüntöne der Pakete gehen ins Bläuliche; hier wärmer, passend zu Boden und eigenen Bäumen.
        float stratTeal = smoothstep(0.03, 0.12, diffuseColor.g - diffuseColor.r) * step(diffuseColor.b, diffuseColor.g * 1.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(diffuseColor.r + diffuseColor.g * 0.26, diffuseColor.g * 1.12, diffuseColor.b * 0.42), stratTeal * (1.0 - 0.6 * uSnow));
        stratLeaf = max(stratLeaf, stratTeal * step(diffuseColor.b, diffuseColor.g * 0.42));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.80, 0.28, 0.05), vec3(0.90, 0.60, 0.08), stratPick) * (0.45 + diffuseColor.g), stratLeaf * uAutumn);
        float stratLay = texture2D(uNoise, vStratPos.xz * 0.12).b;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.95, 1.0), uSnow * 0.92 * smoothstep(0.45, 0.75, normalize(vStratN).y + (stratLay - 0.5) * 0.5));`,
      )
      .replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = stratFog(gl_FragColor.rgb, vStratPos.xz, 1.0);\n#include <colorspace_fragment>');
  };
  m.needsUpdate = true;
}

export const linear = (hex: string): Color => new Color(hex);
