import type { MeshStandardMaterial, MeshToonMaterial } from 'three';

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
if (vFels > 1.5) totalEmissiveRadiance += diffuseColor.rgb * 0.12;
else if (vFels > 0.5) totalEmissiveRadiance += diffuseColor.rgb * 0.3 * smoothstep(0.9, 1.05, vColor.r);`;

/*
 * Kalksteinmauerwerk (`aFels` = 2): Quader im Verband aus Weltposition und Flächenrichtung. Jeder Stein hat seinen Ton
 * (hell, gelblich, grau), dazu Fugen, Abplatzungen, Regenschlieren, ockerfarbene Flecken, dunkle Krusten und etwas Moos.
 * In der Ferne blenden Fugen und Korn aus, die großen Flecken bleiben.
 */
const MAUER_KOPF = /* glsl */ `
vec3 mauerFarbe(vec3 p) {
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  bool oben = abs(n.y) > 0.7;
  vec2 q = oben ? p.xz : vec2(abs(n.x) > abs(n.z) ? p.z : p.x, p.y);
  float nah = 1.0 - smoothstep(30.0, 110.0, length(cameraPosition - p));
  float hoch = 0.42;
  float reihe = floor(q.y / hoch);
  float breit = 0.78 + 0.3 * felsZufall(vec3(reihe, 3.0, 1.0));
  float lauf = q.x / breit + felsZufall(vec3(reihe, 7.0, 2.0)) * 5.0;
  lauf += (felsRauschen(vec3(q.x * 1.7, reihe * 4.0, 0.5)) - 0.5) * 0.5;
  float stein = floor(lauf);
  float wahl = felsZufall(vec3(stein, reihe, 5.0));
  float ton = felsZufall(vec3(stein, reihe, 9.0));
  vec3 c = vec3(0.83, 0.80, 0.71);
  if (wahl < 0.18) c = vec3(0.85, 0.75, 0.52);
  else if (wahl < 0.34) c = vec3(0.67, 0.66, 0.61);
  else if (wahl > 0.82) c = vec3(0.91, 0.89, 0.83);
  c = mix(vec3(0.80, 0.76, 0.65), c, 0.35 + 0.65 * nah) * (0.91 + 0.16 * ton);
  // Fugen mit ausgebrochenen Rändern, darüber die Oberkante jedes Steins etwas heller.
  float fx = min(fract(lauf), 1.0 - fract(lauf)) * breit;
  float fy = min(fract(q.y / hoch), 1.0 - fract(q.y / hoch)) * hoch;
  float bruch = felsRauschen(p * 9.0);
  float fuge = 1.0 - smoothstep(0.008, 0.016 + 0.03 * bruch * bruch, min(fx, fy));
  c *= 1.0 + nah * 0.08 * (smoothstep(0.7, 0.95, fract(q.y / hoch)) - smoothstep(0.3, 0.05, fract(q.y / hoch)));
  c *= 1.0 + nah * (felsRauschen(p * 6.0) - 0.5) * 0.18;
  c = mix(c, vec3(0.55, 0.51, 0.41), fuge * nah * 0.85);
  // Verwitterung: Ocker, Regenschlieren, dunkle Krusten, Moos.
  float ocker = smoothstep(0.56, 0.8, felsRauschen(p * 0.45 + 11.0));
  c = mix(c, c * vec3(1.04, 0.90, 0.62), ocker * 0.75);
  float schliere = oben ? 0.0 : smoothstep(0.55, 0.85, felsRauschen(vec3(q.x * 2.3, q.y * 0.22, 4.0))) * felsRauschen(vec3(q.x * 0.4, q.y * 0.4, 8.0));
  c *= 1.0 - 0.42 * schliere;
  float kruste = smoothstep(0.62, 0.78, felsRauschen(p * 0.9 + 31.0) * 0.7 + felsRauschen(p * 4.0) * 0.3);
  c = mix(c, vec3(0.36, 0.35, 0.31), kruste * 0.55);
  float moos = smoothstep(0.7, 0.84, felsRauschen(p * 0.6 + 57.0) * 0.75 + felsRauschen(p * 5.0) * 0.25 + (oben ? 0.1 : 0.0));
  c = mix(c, vec3(0.40, 0.45, 0.24), moos * 0.6);
  return pow(c, vec3(2.2));
}`;

const FRAGMENT = /* glsl */ `if (vFels > 1.5) {
  diffuseColor.rgb = mauerFarbe(vFelsOrt);
} else if (vFels > 0.5) {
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
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_KOPF + MAUER_KOPF).replace('#include <normal_fragment_begin>', FRAGMENT).replace('#include <emissivemap_fragment>', LEUCHTEN);
  };
  material.customProgramCacheKey = () => `${schluessel()}|fels`;
  return material;
}

/** Macht eine ganze Fläche zu Kalksteinmauerwerk, für eigene Netze ohne `aFels` (Burg im Versteckspiel). */
export function mitKalkmauer<M extends MeshStandardMaterial | MeshToonMaterial>(material: M): M {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_KOPF).replace('#include <project_vertex>', VERTEX.replace('vFels = aFels;', 'vFels = 2.0;'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_KOPF + MAUER_KOPF).replace('#include <normal_fragment_begin>', 'diffuseColor.rgb = mauerFarbe(vFelsOrt);\n#include <normal_fragment_begin>').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.12;');
  };
  material.customProgramCacheKey = () => 'kalkmauer';
  return material;
}
