import type { MeshStandardMaterial } from 'three';

/*
 * Gesteinsstruktur für erzeugte Felsen (Ecken mit `aFels` = 1): Flecken, Korn, Schichtlinien und Risse aus der
 * Weltposition, ohne Bilddatei und ohne zusätzlichen Zeichenaufruf. Risse und Korn blenden in der Ferne aus, damit
 * nichts flimmert. Alles andere im selben Netz bleibt, wie es ist. Ersetzt für Felsen die Bodenstruktur (Pflaster).
 */
const VERTEX_KOPF = /* glsl */ `#include <common>
attribute float aFels;
varying float vFels;
varying vec3 vFelsOrt;`;

const VERTEX = /* glsl */ `#include <project_vertex>
vFels = aFels;
vFelsOrt = (modelMatrix * vec4(position, 1.0)).xyz;`;

const FRAGMENT_KOPF = /* glsl */ `#include <common>
varying float vFels;
varying vec3 vFelsOrt;
float felsZufall(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float felsRauschen(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(felsZufall(i), felsZufall(i + vec3(1, 0, 0)), f.x), mix(felsZufall(i + vec3(0, 1, 0)), felsZufall(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(felsZufall(i + vec3(0, 0, 1)), felsZufall(i + vec3(1, 0, 1)), f.x), mix(felsZufall(i + vec3(0, 1, 1)), felsZufall(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

/** Sehr helles Gestein (Weißer Jura, Vertex-Farbe um und über 1) leuchtet etwas selbst, damit es im Schatten kalkweiß bleibt. */
const LEUCHTEN = /* glsl */ `#include <emissivemap_fragment>
if (vFels > 0.5) totalEmissiveRadiance += diffuseColor.rgb * 0.3 * smoothstep(0.9, 1.05, vColor.r);`;

const FRAGMENT = /* glsl */ `if (vFels > 0.5) {
  vec3 p = vFelsOrt;
  vec3 c = vColor.rgb;
  float fleck = felsRauschen(p * 0.7);
  float bank = felsRauschen(vec3(p.x * 0.2, p.y * 2.2, p.z * 0.2));
  c *= (0.8 + 0.4 * fleck) * (0.88 + 0.24 * bank);
  float nah = 1.0 - smoothstep(25.0, 80.0, length(cameraPosition - p));
  if (nah > 0.0) {
    float riss = abs(felsRauschen(p * vec3(1.3, 0.7, 1.3) + fleck * 2.0) * 2.0 - 1.0);
    c *= mix(1.0, mix(0.68, 1.0, smoothstep(0.0, 0.07, riss)) * (0.9 + 0.2 * felsRauschen(p * 7.0)), nah);
  }
  diffuseColor.rgb = c;
}
#include <normal_fragment_begin>`;

/** Hängt die Gesteinsstruktur an ein Material mit Vertex-Farben; bestehende Shader-Erweiterungen bleiben. */
export function mitFels<M extends MeshStandardMaterial>(material: M): M {
  const vorher = material.onBeforeCompile.bind(material);
  const schluessel = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_KOPF).replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_KOPF).replace('#include <normal_fragment_begin>', FRAGMENT).replace('#include <emissivemap_fragment>', LEUCHTEN);
  };
  material.customProgramCacheKey = () => `${schluessel()}|fels`;
  return material;
}
