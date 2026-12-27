/*
 * Das Wasser aller Welten: bewegte Wellennormale, Spiegelung des Himmels nach Blickwinkel, gezeichnete Wellenstriche,
 * Glanzflecken und Schaum mit Tuschelinie, flach wie die übrigen Welten. Selbst gerechnet statt beleuchtet, alle Farben
 * hängen an der Himmelshelligkeit: Nachts leuchtet nichts. Keine zusätzlichen Zeichenaufrufe, Dateien oder Zielbilder.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, MeshLambertMaterial } from 'three';
import { bodenKachel } from '../boden/kachel';
import { GLSL_HIMMEL, HIMMEL_SPIEGEL, type HimmelUniforms } from './himmel';
import { GLSL_SCHAUM } from './schaum';
import { GLSL_WELLEN } from './wellen';

/**
 * Braucht `GLSL_HIMMEL`. `stDaemmer(farbe)`: Farbe bei der Himmelshelligkeit, nachts kühl und dunkel.
 * `stWasser(…)`: xyz = Wasserfarbe mit Wellen (`welle` aus `stWellen`), Himmel und Glanz; w = Anteil der Spiegelung.
 * `stSchaumAuf(farbe, schaum)`: Schaum und Tuschelinie aus `stSchaum` darauf. `stFernWasser`: dasselbe ohne Wellen für
 * ferne Flüsse, ohne Texturzugriff.
 */
export const GLSL_WASSER = /* glsl */ `
vec3 stDaemmer(vec3 c) {
  return c * mix(vec3(0.5, 0.65, 1.0), vec3(1.0), uHimmelLicht) * uHimmelLicht;
}
vec4 stWasser(sampler2D kachel, vec3 grund, vec3 blick, vec4 welle, vec2 ort, float zeit, float fern) {
  vec3 n = welle.xyz;
  vec3 c = stDaemmer(grund * (1.0 + welle.w * 0.3));
  /* Himmel darin, flach gesehen mehr als von oben; dazu gespiegelte Wolkenflecken. */
  vec3 r = reflect(-blick, n);
  r.y = abs(r.y);
  vec3 himmel = stHimmel(r);
  float wolke = texture2D(kachel, r.xz / (r.y + 0.35) * 0.3 + vec2(zeit * 0.004, 0.0)).a;
  himmel = mix(himmel, himmel * 1.25 + 0.04 * uHimmelLicht, smoothstep(0.53, 0.63, wolke) * (1.0 - uHimmelGrau * 0.7));
  float spiegel = stSpiegelung(dot(blick, n));
  c = mix(c, himmel, spiegel);
  /* Gezeichnete Wellenstriche in Gruppen. */
  float fleck = smoothstep(-0.02, 0.1, texture2D(kachel, ort / 29.0 + vec2(0.0, zeit * 0.012)).a - 0.5);
  float breit = clamp(fwidth(welle.w), 0.004, 0.05);
  float strich = (1.0 - smoothstep(0.018, 0.018 + breit, abs(welle.w - 0.09))) * fleck * fern;
  c = mix(c, himmel * 1.15 + vec3(0.16) * uHimmelLicht, strich * 0.75);
  c += stGlanz(r, 130.0) * 0.55 * fern;
  return vec4(c, spiegel);
}
vec3 stSchaumAuf(vec3 c, vec2 schaum) {
  c = mix(c, c * 0.45, schaum.y * 0.8);
  return mix(c, stDaemmer(vec3(0.87, 0.94, 0.97)), schaum.x);
}
vec3 stFernWasser(vec3 grund, vec3 blick) {
  /* Mittlere Tiefe wie bei wasserStoff ohne Ufer. */
  return mix(stDaemmer(grund * vec3(0.69, 0.8, 0.87)), stHimmel(vec3(-blick.x, abs(blick.y), -blick.z)), stSpiegelung(abs(blick.y)) * 0.85);
}
`;

export interface WasserOptionen {
  /** Himmel zum Spiegeln: ohne Angabe der der `Atmosphaere`, sonst `eigenerHimmel(…)`. */
  himmel?: HimmelUniforms;
  /** Schaum und Tiefe aus dem Attribut `ufer` je Ecke (Abstand zum Ufer in Metern, siehe `uferNetz`). */
  ufer?: boolean;
  /** Steilheit der Wellen; ruhige Flüsse liegen darunter. */
  wellen?: number;
  /** Auch von unten sichtbar (Tauchende). */
  beidseitig?: boolean;
}

const WASSER = /* glsl */ `#include <color_fragment>
{
  vec3 blick = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  float fern = 1.0 - smoothstep(25.0, 80.0, vViewPosition.z);
  vec4 welle = stWellen(uKachel, vOrt, uZeit, uSteil * (0.35 + 0.65 * fern));
  float gross = texture2D(uKachel, vOrt / 41.0 - vec2(uZeit * 0.008, uZeit * 0.005)).a - 0.5;
  #ifdef ST_UFER
    float tief = smoothstep(2.0, 11.0, vRand + gross * 9.0);
  #else
    float tief = smoothstep(-0.12, 0.16, gross);
  #endif
  vec3 grund = mix(uFarbe, uFarbe * vec3(0.3, 0.55, 0.72), tief);
  vec4 w = stWasser(uKachel, grund, blick, welle, vOrt, uZeit, fern);
  /* Von unten: nur das gedämpfte Blau. */
  if (!gl_FrontFacing) w = vec4(stDaemmer(grund), 0.0);
  float deck = uDeckung;
  #ifdef ST_UFER
    vec2 schaum = stSchaum(vRand, texture2D(uKachel, vOrt / 5.5 + vec2(uZeit * 0.02, 0.0)).a - 0.5, uZeit);
    w.rgb = stSchaumAuf(w.rgb, schaum);
    deck = max(uDeckung * mix(0.92, 1.08, smoothstep(0.0, 7.0, vRand)), schaum.x);
  #endif
  diffuseColor.rgb = w.rgb;
  diffuseColor.a = max(deck, w.a);
}`;

/** Wasserfläche mit Himmelsspiegelung in der Farbe `color`; `zeit.value` in Sekunden weiterzählen (bei „weniger Bewegung“ nicht). */
export function wasserStoff(color: string, opacity: number, zeit: { value: number }, o: WasserOptionen = {}): MeshLambertMaterial {
  const { himmel = HIMMEL_SPIEGEL, ufer = false, beidseitig = false, wellen = 1.5 } = o;
  const material = new MeshLambertMaterial({ color: '#000000', transparent: true, depthWrite: false, toneMapped: false, side: beidseitig ? DoubleSide : FrontSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uKachel: { value: bodenKachel() }, uZeit: zeit, uFarbe: { value: new Color(color) }, uDeckung: { value: opacity }, uSteil: { value: wellen } }, himmel);
    const attribut = ufer ? '\nattribute float ufer;\nvarying float vRand;' : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${attribut}\nvarying vec2 vOrt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOrt = (modelMatrix * vec4(position, 1.0)).xz;${ufer ? '\nvRand = ufer;' : ''}`);
    const kopf = `varying vec2 vOrt;\nuniform sampler2D uKachel;\nuniform float uZeit;\nuniform vec3 uFarbe;\nuniform float uDeckung;\nuniform float uSteil;\n${ufer ? '#define ST_UFER\nvarying float vRand;\n' : ''}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${kopf}${GLSL_HIMMEL}${GLSL_WELLEN}${GLSL_SCHAUM}${GLSL_WASSER}`)
      .replace('#include <color_fragment>', WASSER)
      .replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => (ufer ? 'wasser-ufer' : 'wasser');
  return material;
}

/** So weit zählt der Abstand zum Ufer höchstens. */
const UFER_MAX = 20;

/**
 * Ebene Wasserfläche als Gitter in Höhe 0 (Lage x/z in der Welt, das Netz auf den Wasserspiegel setzen) mit dem Attribut
 * `ufer`: Abstand in Metern zum nächsten Punkt, an dem `hoehe` über den `spiegel` reicht. Felder ganz an Land fallen weg.
 */
export function uferNetz(x0: number, z0: number, x1: number, z1: number, schritt: number, hoehe: (x: number, z: number) => number, spiegel: number): BufferGeometry {
  const nx = Math.ceil((x1 - x0) / schritt);
  const nz = Math.ceil((z1 - z0) / schritt);
  const [dx, dz] = [(x1 - x0) / nx, (z1 - z0) / nz];
  const reihe = nx + 1;
  const anzahl = reihe * (nz + 1);
  const pos = new Float32Array(anzahl * 3);
  const normalen = new Float32Array(anzahl * 3);
  const tiefe = new Float32Array(anzahl);
  for (let k = 0; k <= nz; k += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const p = k * reihe + i;
      pos.set([x0 + i * dx, 0, z0 + k * dz], p * 3);
      normalen[p * 3 + 1] = 1;
      tiefe[p] = spiegel - hoehe(x0 + i * dx, z0 + k * dz);
    }
  }
  const ufer = new Float32Array(anzahl).fill(UFER_MAX);
  // Am Rand zwischen nass und trocken liegt die Uferlinie dort, wo die Höhe den Spiegel schneidet.
  const rand = (p: number, q: number, weit: number): void => {
    if (tiefe[p]! > 0 === tiefe[q]! > 0) return;
    const [nass, land] = tiefe[p]! > 0 ? [p, q] : [q, p];
    ufer[land] = 0;
    ufer[nass] = Math.min(ufer[nass]!, (weit * tiefe[nass]!) / (tiefe[nass]! - tiefe[land]!));
  };
  for (let k = 0; k <= nz; k += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const p = k * reihe + i;
      if (tiefe[p]! <= 0) ufer[p] = 0;
      if (i < nx) rand(p, p + 1, dx);
      if (k < nz) rand(p, p + reihe, dz);
    }
  }
  // Abstand in zwei Durchgängen weitertragen (vorwärts, dann rückwärts).
  const schraeg = Math.hypot(dx, dz);
  for (const r of [1, -1]) {
    for (let b = 0; b <= nz; b += 1) {
      const k = r > 0 ? b : nz - b;
      for (let a = 0; a <= nx; a += 1) {
        const i = r > 0 ? a : nx - a;
        const p = k * reihe + i;
        const nimm = (j: number, l: number, weit: number): void => {
          if (j < 0 || j > nx || l < 0 || l > nz) return;
          ufer[p] = Math.min(ufer[p]!, ufer[l * reihe + j]! + weit);
        };
        nimm(i - r, k, dx);
        nimm(i, k - r, dz);
        nimm(i - r, k - r, schraeg);
        nimm(i + r, k - r, schraeg);
      }
    }
  }
  const index: number[] = [];
  for (let k = 0; k < nz; k += 1) {
    for (let i = 0; i < nx; i += 1) {
      const p = k * reihe + i;
      const ecken = [p, p + 1, p + reihe, p + reihe + 1];
      if (ecken.every((e) => tiefe[e]! <= 0)) continue;
      index.push(p, p + reihe, p + 1, p + 1, p + reihe, p + reihe + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('normal', new BufferAttribute(normalen, 3));
  geo.setAttribute('ufer', new BufferAttribute(ufer, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}
