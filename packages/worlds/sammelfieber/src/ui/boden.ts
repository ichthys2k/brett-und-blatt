/*
 * Scharfer Boden für „Sammelfieber“. Früher steckte die Bodenfarbe nur in den Ecken des Geländenetzes (alle 0,7 m eine): In
 * der Draufsicht verlief jede Grenze über gut 50 Bildpunkte. Jetzt trägt eine Bodenkarte je Insel Abstände statt Farben
 * (Wegrand, Uferlinie, Schatten), aus denen der Shader je Bildpunkt eine scharfe Kante zieht, und eine nahtlose Kachel
 * (`welt3d/boden`, für alle Welten dieselbe) liefert Halme, Kiesel und Sandkörner. Beides rechnet das Gerät einmal selbst: keine Bilddatei, kein weiterer Zeichenaufruf.
 */
import { KACHEL_M, KANTE_GLSL, bodenKachel } from '@brett-und-blatt/welt3d/boden';
import { GLSL_HIMMEL, GLSL_SCHAUM, GLSL_WASSER, GLSL_WELLEN, eigenerHimmel } from '@brett-und-blatt/welt3d/stoffe';
import {
  Color,
  DataTexture,
  LinearFilter,
  MeshLambertMaterial,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import { BASE_RADIUS, WATER_Y, canonical, nearStream, terrainHeight, type Field } from '../field';

export interface Tones {
  sand: string;
  grass: string;
  high: string;
  path: string;
  bed: string;
  water: string;
}

/** Halbe Kantenlänge (m) der Bodenkarte, Bildpunkte je Seite und die Wertebereiche (m) ihrer Kanäle. */
export const MAP_HALF = 29;
export const MAP_SIZE = 512;
const PATH_RANGE = 1.5;
const SHORE_RANGE = 0.6;
const SHADE_RANGE = 1;
/** Schattenversatz je Meter Höhe; passt zum Sonnenlicht der Bühne bei (10, 18, 8). */
const SUN = [-10 / 18, -8 / 18] as const;

/** Abstand (m) zum Rand von Karrenweg und Plätzen, innen positiv. */
export function pathDistance(field: Field, x: number, z: number): number {
  const [cx, cz] = canonical(field, x, z);
  const lane = (1.1 - Math.abs(cz + Math.sin(cx * 0.8) * 0.25)) / Math.hypot(1, 0.2 * Math.cos(cx * 0.8));
  let d = Math.max(Math.min(lane, 14 - Math.abs(cx)), BASE_RADIUS - Math.hypot(x, z));
  for (const [bx, bz] of field.bases) d = Math.max(d, BASE_RADIUS - Math.hypot(x - bx, z - bz));
  return d;
}

const byte = (v: number, range: number): number => Math.round(Math.max(0, Math.min(1, 0.5 + v / (2 * range))) * 255);
const boxGap = (x: number, z: number, cx: number, cz: number, hx: number, hz: number): number => {
  const dx = Math.abs(x - cx) - hx;
  const dz = Math.abs(z - cz) - hz;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
};

/** Bodenkarte: R Abstand zum Wegrand, G Höhe über dem Wasserspiegel, B Schlagschatten, A Nähe zu festen Dingen. */
export function groundMapData(field: Field, size = MAP_SIZE): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(size * size * 4);
  const cell = (MAP_HALF * 2) / size;
  const at = (i: number): number => (i + 0.5) * cell - MAP_HALF;
  for (let k = 0; k < size; k += 1) {
    const z = at(k);
    for (let i = 0; i < size; i += 1) {
      const x = at(i);
      const o = (k * size + i) * 4;
      data[o] = byte(pathDistance(field, x, z), PATH_RANGE);
      // Weit weg von Bach und Strand genügt „hoch genug“; das spart die teure Höhenrechnung.
      const wet = x * x + z * z > 529 || nearStream(field, x, z);
      data[o + 1] = wet ? byte(terrainHeight(field, x, z) - WATER_Y, SHORE_RANGE) : 255;
    }
  }
  /** Trägt die Form mit dem Randabstand `gap` in ihren Umkreis ein (größter Wert gewinnt). */
  const stamp = (x: number, z: number, reach: number, channel: 2 | 3, gap: (x: number, z: number) => number): void => {
    const lo = (v: number) => Math.max(0, Math.floor((v - reach + MAP_HALF) / cell));
    const hi = (v: number) => Math.min(size - 1, Math.ceil((v + reach + MAP_HALF) / cell));
    for (let k = lo(z); k <= hi(z); k += 1) {
      for (let i = lo(x); i <= hi(x); i += 1) {
        const o = (k * size + i) * 4 + channel;
        data[o] = Math.max(data[o]!, byte(-gap(at(i), at(k)), SHADE_RANGE));
      }
    }
  };
  for (const ob of field.obstacles) {
    const tree = ob.kind === 'tree';
    const r = tree ? 1.05 : 0.85;
    const h = tree ? 2.1 : 0.5;
    const cx = ob.x + SUN[0] * h;
    const cz = ob.z + SUN[1] * h;
    // Laubkronen sind buckelig, Felsen kantig.
    stamp(cx, cz, r + 1.4, 2, (x, z) => Math.hypot(x - cx, z - cz) - r * (1 + 0.09 * Math.sin(Math.atan2(z - cz, x - cx) * (tree ? 7 : 5) + ob.seed)));
    if (tree) {
      for (let s = 0; s <= 1.5; s += 0.25) stamp(ob.x + SUN[0] * s, ob.z + SUN[1] * s, 1.2, 2, (x, z) => Math.hypot(x - ob.x - SUN[0] * s, z - ob.z - SUN[1] * s) - 0.17);
    }
    stamp(ob.x, ob.z, 2, 3, (x, z) => Math.hypot(x - ob.x, z - ob.z) - (tree ? 0.25 : 0.8));
  }
  for (const p of field.podiums) {
    for (let s = 0; s <= p.top; s += 0.25) stamp(p.x + SUN[0] * s, p.z + SUN[1] * s, 3.4, 2, (x, z) => boxGap(x, z, p.x + SUN[0] * s, p.z + SUN[1] * s, p.hx, p.hz));
    stamp(p.x, p.z, 3.4, 3, (x, z) => boxGap(x, z, p.x, p.z, p.hx, p.hz));
  }
  for (const b of [...field.belts, ...field.ice]) stamp(b.x, b.z, Math.max(b.hx, b.hz) + 1.4, 3, (x, z) => boxGap(x, z, b.x, b.z, b.hx, b.hz) + 0.25);
  for (const p of field.pads) stamp(p.x, p.z, p.r + 1.4, 3, (x, z) => Math.hypot(x - p.x, z - p.z) - p.r);
  return data;
}

function groundMap(field: Field): DataTexture {
  const tex = new DataTexture(groundMapData(field), MAP_SIZE, MAP_SIZE, RGBAFormat, UnsignedByteType);
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const HEAD = /* glsl */ `#include <common>
varying vec2 vOrt;
uniform sampler2D uKarte;
uniform sampler2D uKachel;
uniform vec3 uTief;
uniform float uZeit;
vec4 karte(vec2 p) { return (texture2D(uKarte, p / ${(MAP_HALF * 2).toFixed(1)} + 0.5) - 0.5) * vec4(${(PATH_RANGE * 2).toFixed(1)}, ${(SHORE_RANGE * 2).toFixed(1)}, ${(SHADE_RANGE * 2).toFixed(1)}, ${(SHADE_RANGE * 2).toFixed(1)}); }
${KANTE_GLSL}`;

const GROUND = /* glsl */ `#include <color_fragment>
{
  vec4 k = karte(vOrt);
  vec4 fein = texture2D(uKachel, vOrt / ${KACHEL_M.toFixed(1)});
  // Zweite Lage, gedreht und größer: bricht die Wiederholung der Kachel und gibt der Wiese Flecken.
  vec4 grob = texture2D(uKachel, vec2(vOrt.x * 0.8 - vOrt.y * 0.6, vOrt.x * 0.6 + vOrt.y * 0.8) / 23.0);
  float franse = fein.a - 0.5;
  float weit = length(vOrt);
  float flecken = grob.a - 0.5;

  vec3 wiese = mix(uWiese, uHoch, clamp(max(0.0, vHoehe) / 3.0 + flecken * 0.9, 0.0, 1.0));
  float halme = (fein.r - 0.5) * 0.95 + (grob.r - 0.5) * 0.22;
  wiese *= 1.0 + mix(halme, (fein.b - 0.5) * 0.6 + flecken * 0.22, uSchnee);
  vec3 sand = uSand * (1.0 + (fein.b - 0.5) * 0.42 + flecken * 0.16);
  vec3 weg = uWeg * (1.0 + (fein.g - 0.5) * 0.75 + flecken * 0.2);
  vec3 grund = uBett * (0.86 + (fein.g - 0.5) * 1.1);

  // Strand und Ufer: Sandstreifen mit bewachsener Kante, unten nass und dunkler.
  float ufer = min(22.6 - weit + franse * 1.6, (k.g - 0.27) * 1.6 + franse * 0.4);
  vec3 c = mix(sand, wiese, kante(ufer));
  c *= 1.0 - 0.2 * smoothstep(-0.14, -0.02, ufer) * (1.0 - kante(ufer));
  c *= mix(1.0, 0.74, 1.0 - smoothstep(0.05, 0.08, k.g + franse * 0.05));

  // Wege mit ausgetretenem Rand; an der Kante stehen die Halme etwas dunkler.
  float rand = k.r + franse * 0.55 + (fein.r - 0.5) * 0.16;
  c *= 1.0 - 0.22 * smoothstep(-0.16, 0.0, rand) * (1.0 - step(0.0, rand));
  c = mix(c, weg * (0.88 + 0.12 * smoothstep(0.0, 0.35, rand)), kante(rand));
  c = mix(c, grund, 1.0 - kante(k.g));

  // Schlagschatten von Bäumen, Felsen und Türmen, dazu ein weicher Fuß an allem Festen.
  float s = k.b + franse * 0.1;
  c *= mix(vec3(1.0), vec3(0.6, 0.68, 0.8), smoothstep(-0.05, 0.05, s) * step(-0.98, k.b));
  c *= 1.0 - 0.32 * smoothstep(-0.55, 0.1, k.a);
  #ifdef ST_SCHICK
    // Ziehende Wolkenschatten über der Insel, dazwischen warmes Licht.
    float wolke = texture2D(uKachel, vOrt / 47.0 + uZeit * vec2(0.007, 0.004)).a;
    c *= mix(vec3(1.06, 1.04, 0.99), vec3(0.8, 0.85, 0.93), smoothstep(0.47, 0.6, wolke));
    // Schneeglitzer: einzelne Kristalle blitzen auf; in der Ferne blenden sie aus, bevor sie flimmern.
    if (uSchnee > 0.5) {
      vec2 zelle = floor(vOrt * 11.0);
      float wahl = fract(sin(dot(zelle, vec2(127.1, 311.7))) * 43758.5453);
      float punkt = 1.0 - smoothstep(0.12, 0.42, length(fract(vOrt * 11.0) - 0.5));
      float blitz = pow(max(0.0, sin(uZeit * 1.7 + wahl * 120.0)), 6.0);
      float nah = 1.0 - smoothstep(0.03, 0.08, length(fwidth(vOrt)));
      c = mix(c * vec3(0.93, 0.96, 1.02), c, smoothstep(0.4, 0.6, fein.a));
      c += step(0.93, wahl) * punkt * blitz * nah * step(0.0, k.g) * vec3(0.55, 0.75, 1.0);
    }
  #endif
  diffuseColor.rgb = mix(c, uTief, clamp((weit - 25.0) / 2.2, 0.0, 1.0));
}`;

const WATER = /* glsl */ `#include <color_fragment>
{
  float drin = step(max(abs(vOrt.x), abs(vOrt.y)), ${(MAP_HALF - 0.5).toFixed(1)});
  vec2 zug = vec2(uZeit * 0.035, uZeit * 0.021);
  float wA = texture2D(uKachel, vOrt / 7.0 + zug).a;
  float wB = texture2D(uKachel, vec2(vOrt.y, -vOrt.x) / 5.2 - zug).a;
  float tiefe = mix(0.6, -karte(vOrt).g, drin);
  // Lichtlinien, wo sich beide Wellenlagen treffen; in der Ferne laufen sie über die Mipmaps von selbst aus.
  float welle = wA - wB;
  float netz = 1.0 - smoothstep(0.012, 0.03, abs(welle));
  float fern = 1.0 - smoothstep(20.0, 45.0, vViewPosition.z);
  diffuseColor.rgb *= 1.0 + welle * 0.5;
  diffuseColor.rgb += netz * 0.13 * fern;
  // Flach heißt durchsichtig, die Uferlinie trägt einen schmalen Schaumrand.
  float schaum = 1.0 - smoothstep(0.03, 0.045, tiefe + (wA - 0.5) * 0.05);
  float zweite = (1.0 - smoothstep(0.012, 0.022, abs(tiefe - 0.13 - sin(uZeit * 0.8) * 0.02 + welle * 0.12))) * 0.45;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 1.0), max(schaum, zweite) * 0.85);
  diffuseColor.a = mix(0.5, 0.86, smoothstep(0.0, 0.4, tiefe));
  diffuseColor.a = max(diffuseColor.a, max(schaum, zweite) * 0.92) * kante(tiefe);
}`;

/* Das feine Wasser der gemeinsamen Bausteine; die Tiefe aus der Bodenkarte ersetzt den Uferabstand. */
const WATER_FEIN = /* glsl */ `#include <color_fragment>
{
  float drin = step(max(abs(vOrt.x), abs(vOrt.y)), ${(MAP_HALF - 0.5).toFixed(1)});
  float tiefe = mix(0.6, -karte(vOrt).g, drin);
  vec3 blick = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  float fern = 1.0 - smoothstep(25.0, 80.0, vViewPosition.z);
  vec4 welle = stWellen(uKachel, vOrt, uZeit, 1.5 * (0.35 + 0.65 * fern));
  float gross = texture2D(uKachel, vOrt / 41.0 - vec2(uZeit * 0.008, uZeit * 0.005)).a - 0.5;
  vec3 grund = mix(uFarbe, uFarbe * vec3(0.3, 0.55, 0.72), smoothstep(0.12, 0.55, tiefe + gross * 0.4));
  vec4 w = stWasser(uKachel, grund, blick, welle, vOrt, uZeit, fern);
  // Flacher Strand: Der Saum folgt der Tiefe, 1 cm zählt wie 14 cm Abstand.
  vec2 schaum = stSchaum(tiefe * 14.0, texture2D(uKachel, vOrt / 5.5 + vec2(uZeit * 0.02, 0.0)).a - 0.5, uZeit);
  diffuseColor.rgb = stSchaumAuf(w.rgb, schaum);
  diffuseColor.a = max(mix(0.55, 0.9, smoothstep(0.0, 0.4, tiefe)), max(schaum.x, w.a)) * kante(tiefe);
}`;

export interface GroundMaterials {
  ground: MeshLambertMaterial;
  water: MeshLambertMaterial;
  /** Laufzeit (s) für die Wellen. */
  time: { value: number };
  dispose(): void;
}

/** `horizont`: Himmelsfarbe der Insel, die sich im Wasser spiegelt; ohne sie (Brille) das Wasser ohne Spiegelung. */
export function groundMaterials(field: Field, tones: Tones, horizont?: string, schick = false): GroundMaterials {
  const map = groundMap(field);
 
  const time = { value: 0 };
  const deep = { value: new Color(tones.water).multiplyScalar(0.9) };
  const shared = { uKarte: { value: map }, uKachel: { value: bodenKachel() }, uTief: deep, uZeit: time };
  const own = {
    uSand: { value: new Color(tones.sand) },
    uWiese: { value: new Color(tones.grass) },
    uHoch: { value: new Color(tones.high) },
    uWeg: { value: new Color(tones.path) },
    uBett: { value: new Color(tones.bed) },
    uSchnee: { value: field.island === 'winter' ? 1 : 0 },
  };
  const ground = new MeshLambertMaterial({ toneMapped: false });
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    // Lage aus dem Netz statt aus der Welt: So stimmt sie auch im verkleinerten VR-Diorama.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vOrt;\nvarying float vHoehe;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = position.xz;\nvHoehe = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${schick ? '#define ST_SCHICK\n' : ''}${HEAD}varying float vHoehe;\nuniform vec3 uSand;\nuniform vec3 uWiese;\nuniform vec3 uHoch;\nuniform vec3 uWeg;\nuniform vec3 uBett;\nuniform float uSchnee;`)
      .replace('#include <color_fragment>', GROUND);
  };
  ground.customProgramCacheKey = () => (schick ? 'sfv-boden-schick' : 'sfv-boden');
  const fein = horizont !== undefined;
  const water = new MeshLambertMaterial({ color: fein ? '#000000' : tones.water, transparent: true, depthWrite: false, toneMapped: false });
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, fein ? { uFarbe: { value: new Color(tones.water) }, ...eigenerHimmel(horizont) } : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vOrt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = vec2(position.x, -position.y);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', fein ? `${HEAD}uniform vec3 uFarbe;\n${GLSL_HIMMEL}${GLSL_WELLEN}${GLSL_SCHAUM}${GLSL_WASSER}` : HEAD)
      .replace('#include <color_fragment>', fein ? WATER_FEIN : WATER);
    if (fein) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
  };
  water.customProgramCacheKey = () => (fein ? 'sfv-wasser-fein' : 'sfv-wasser');
  return {
    ground,
    water,
    time,
    dispose() {
      map.dispose();
      ground.dispose();
      water.dispose();
    },
  };
}
