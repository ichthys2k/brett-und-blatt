/*
 * Wetter auf dem Boden und auf allem, was darauf steht: Nässe dunkelt ab und spiegelt ein wenig Himmel, Schnee wächst auf
 * nach oben zeigenden Flächen und taut wieder. Die Werte schreibt `Atmosphaere` (welt3d); ohne sie bleibt alles 0, Welten
 * ohne Atmosphäre sehen aus wie bisher. Alles im Shader, ohne Zeichenaufruf und ohne Textur.
 */
import { Color, Vector2, type MeshStandardMaterial } from 'three';

/**
 * `uNass` und `uSchneeDecke` (0…1) ziehen dem Wetter langsam nach, dazu die ziehenden Wolkenschatten und die Himmelsfarbe.
 * `uWetterAn` ist nur 1, wo auch Gebäude und Spiegelung mitmachen: ab Grafikstufe 3 und nicht in der Brille.
 */
export const BODEN_WETTER = {
  uNass: { value: 0 },
  uSchneeDecke: { value: 0 },
  uWolkenSchatten: { value: 0 },
  uWolkenZug: { value: new Vector2() },
  uHimmelFarbe: { value: new Color() },
  uWetterAn: { value: 0 },
};

/** Ab dieser Grafikstufe liegen Nässe und Schnee auch auf Gebäuden, mit Spiegelung. */
export const WETTER_AB_STUFE = 3;

/** Streifender Blick auf Nasses zeigt mehr Himmel; braucht Ort (`ort`) und Normale (`n`) in Weltkoordinaten. */
export const SPIEGELN_GLSL = /* glsl */ `float wetterStreifen(vec3 ort, vec3 n) { return pow(1.0 - clamp(dot(normalize(cameraPosition - ort), n), 0.0, 1.0), 3.0); }`;

const VERTEX_KOPF = /* glsl */ `#include <common>
varying vec3 vWetterOrt;
varying vec3 vWetterNormale;`;

const VERTEX = /* glsl */ `#include <project_vertex>
vWetterOrt = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWetterNormale = normalize(mat3(modelMatrix) * objectNormal);`;

const FRAGMENT_KOPF = /* glsl */ `#include <common>
uniform float uNass;
uniform float uSchneeDecke;
uniform float uWetterAn;
uniform vec3 uHimmelFarbe;
varying vec3 vWetterOrt;
varying vec3 vWetterNormale;
float wetterZufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wetterRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wetterZufall(i), wetterZufall(i + vec2(1.0, 0.0)), f.x), mix(wetterZufall(i + vec2(0.0, 1.0)), wetterZufall(i + 1.0), f.x), f.y);
}
${SPIEGELN_GLSL}`;

// Nach Bodenstruktur und Gestein, vor der Beleuchtung.
const FRAGMENT = /* glsl */ `#include <emissivemap_fragment>
if (uWetterAn > 0.0 && uNass + uSchneeDecke > 0.001) {
  vec3 n = normalize(vWetterNormale);
  vec2 ort = vWetterOrt.xz;
  float flach = smoothstep(0.7, 0.95, n.y);
  vec3 grund = diffuseColor.rgb;
  // Brunnenwasser bleibt frei von Schnee; Gras spiegelt weit weniger als Stein und Holz.
  float wasser = step(grund.r * 2.2, grund.b) * step(grund.g * 1.15, grund.b) * step(grund.r * 1.8, grund.g);
  float gruen = step(grund.r * 1.08, grund.g) * step(grund.b * 1.15, grund.g);
  diffuseColor.rgb *= 1.0 - uNass * (0.16 + 0.2 * flach);
  // Flecken: Hier steht mehr Wasser und spiegelt stärker.
  float lache = smoothstep(0.52, 0.72, wetterRauschen(ort * 0.45) * 0.7 + wetterRauschen(ort * 1.6) * 0.3);
  float decke = 0.0;
  if (uSchneeDecke > 0.0) {
    // Auch schräge Dächer bekommen Schnee, Wände nicht; er wächst fleckig zusammen und taut ebenso.
    decke = (1.0 - wasser) * smoothstep(0.45, 0.75, n.y) * smoothstep(1.0 - uSchneeDecke * 1.15, 1.5 - uSchneeDecke, wetterRauschen(ort * 0.3) * 0.6 + wetterRauschen(ort * 1.7) * 0.4);
#ifdef ST_FELS
    // Die Golfbahnen (\`fels.ts\`, \`aFels\` = 3) sind freigefegt.
    decke *= 1.0 - step(2.5, vFels);
#endif
    // Fugen und Bretter scheinen noch ein wenig durch.
    vec3 schnee = vec3(0.84, 0.87, 0.93) * (0.94 + 0.12 * wetterRauschen(ort * 7.0)) * (0.84 + 0.55 * min(dot(grund, vec3(0.3, 0.6, 0.1)), 0.35));
    diffuseColor.rgb = mix(diffuseColor.rgb, schnee, decke * 0.84);
  }
  totalEmissiveRadiance += uHimmelFarbe * uNass * flach * (1.0 - decke) * (1.0 - 0.8 * gruen) * (0.025 + 0.085 * lache + wetterStreifen(vWetterOrt, n) * (0.2 + 0.25 * lache));
}`;

/** Legt Nässe und Schnee auf ein Netz-Material ohne Instanzen (nach schon vorhandenen Anpassungen). */
export function mitWetter<M extends MeshStandardMaterial>(material: M): M {
  const vorher = material.onBeforeCompile.bind(material);
  const schluessel = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    Object.assign(shader.uniforms, BODEN_WETTER);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_KOPF).replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_KOPF).replace('#include <emissivemap_fragment>', FRAGMENT);
  };
  material.customProgramCacheKey = () => `${schluessel()}|wetter`;
  return material;
}
