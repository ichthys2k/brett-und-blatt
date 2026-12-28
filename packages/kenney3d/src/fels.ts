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
#define ST_FELS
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
if (vFels > 2.5) {}
else if (vFels > 1.5) totalEmissiveRadiance += diffuseColor.rgb * 0.12;
else if (vFels > 0.5) totalEmissiveRadiance += diffuseColor.rgb * 0.3 * smoothstep(0.9, 1.05, vColor.r);`;

/*
 * Kalksteinmauerwerk (`aFels` = 2): Quader im Verband aus Weltposition und Flächenrichtung, heller Weißer Jura mit leichtem
 * Gelbstich. Jeder Stein hat eine behauene Oberfläche (Relief aus dem Rauschen), feines Korn, kleine Löcher und wenige
 * Haarrisse; verwittert ist er nur leicht. Jedes Detail blendet erst aus, wenn es kleiner als ein Bildpunkt würde – so bleibt
 * der Stein auf jedem Bildschirm so scharf wie möglich, ohne zu flimmern.
 */
const MAUER_KOPF = /* glsl */ `
float mauerDetail(float px, float groesse) { return 1.0 - smoothstep(0.35, 0.9, px / groesse); }
float mauerHoehe(vec3 p, float fein) { return felsRauschen(p * vec3(5.0, 9.0, 5.0)) + 0.5 * fein * felsRauschen(p * 19.0); }
vec3 mauerFarbe(vec3 p) {
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  bool oben = abs(n.y) > 0.7;
  vec2 q = oben ? p.xz : vec2(abs(n.x) > abs(n.z) ? p.z : p.x, p.y);
  float px = max(length(fwidth(p)) * 0.6, 0.0005);
  float hoch = 0.42;
  float reihe = floor(q.y / hoch);
  float breit = 0.72 + 0.42 * felsZufall(vec3(reihe, 3.0, 1.0));
  float lauf = q.x / breit + felsZufall(vec3(reihe, 7.0, 2.0)) * 5.0;
  lauf += (felsRauschen(vec3(q.x * 1.3, reihe * 4.0, 0.5)) - 0.5) * 0.45;
  float stein = floor(lauf);
  float wahl = felsZufall(vec3(stein, reihe, 5.0));
  float ton = felsZufall(vec3(stein, reihe, 9.0));
  // Alle Steine aus demselben Bruch: nah beieinander, manche etwas gelblicher oder grauer.
  vec3 c = vec3(0.845, 0.815, 0.725);
  if (wahl < 0.22) c = vec3(0.852, 0.800, 0.670);
  else if (wahl < 0.40) c = vec3(0.800, 0.785, 0.725);
  else if (wahl > 0.80) c = vec3(0.885, 0.865, 0.795);
  c *= 0.96 + 0.08 * ton;
  vec3 o = p + vec3(ton * 17.0, wahl * 13.0, ton * 7.0);
  // Wolkige Zeichnung im Stein, leicht waagrecht geschichtet.
  float wolke = felsRauschen(o * vec3(2.2, 4.5, 2.2));
  c = mix(c * vec3(0.95, 0.94, 0.91), c * vec3(1.04, 1.04, 1.03), smoothstep(0.3, 0.7, wolke));
  // Behauene Oberfläche: Licht von oben auf das Relief.
  float d1 = mauerDetail(px, 0.06);
  if (d1 > 0.0) {
    float fein = mauerDetail(px, 0.02);
    float relief = mauerHoehe(o, fein) - mauerHoehe(o + vec3(0.012, 0.022, 0.012), fein);
    c *= 1.0 + clamp(relief * 0.75, -0.14, 0.12) * d1;
  }
  // Korn und kleine dunkle Löcher, wie sie im Jurakalk typisch sind.
  float d2 = mauerDetail(px, 0.018);
  if (d2 > 0.0) c *= 1.0 + d2 * (felsRauschen(o * 55.0) - 0.5) * 0.16;
  float d3 = mauerDetail(px, 0.007);
  if (d3 > 0.0) c *= 1.0 + d3 * (felsRauschen(o * 140.0) - 0.5) * 0.14;
  float loecher = felsRauschen(o * 24.0) * 0.65 + felsRauschen(o * 57.0) * 0.35;
  float kante = clamp(px * 14.0, 0.015, 0.09);
  c = mix(c, c * vec3(0.74, 0.71, 0.64), smoothstep(0.765 - kante, 0.765 + kante, loecher) * mauerDetail(px, 0.03));
  float riss = abs(felsRauschen(o * vec3(2.6, 1.1, 2.6) + wolke) - 0.5);
  c *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.006 + px * 1.5, riss)) * smoothstep(0.55, 0.75, felsRauschen(o * 1.4 + 5.0)) * d1;
  // Schmale Fuge mit hellem Mörtel, an den Steinkanten eine Fase: oben Licht, unten Schatten.
  float u = fract(lauf), v = fract(q.y / hoch);
  float fx = min(u, 1.0 - u) * breit;
  float fy = min(v, 1.0 - v) * hoch;
  float rand = min(fx, fy) + (felsRauschen(p * 17.0) - 0.5) * 0.008;
  float fase = (1.0 - smoothstep(0.012, 0.034, rand)) * mauerDetail(px, 0.03);
  c *= 1.0 + fase * (v > 0.5 && fy < fx ? 0.10 : -0.09);
  float fuge = 1.0 - smoothstep(0.008 - px * 0.5, 0.008 + px * 0.5, rand);
  vec3 moertel = vec3(0.70, 0.665, 0.575) * (0.92 + 0.16 * felsRauschen(p * 45.0));
  c = mix(c, moertel, fuge * mix(0.35, 0.95, mauerDetail(px, 0.02)));
  // Nur leicht verwittert: ein Hauch Ocker, blasse Regenschlieren, selten ein Moosfleck.
  float ocker = smoothstep(0.62, 0.85, felsRauschen(p * 0.4 + 11.0));
  c = mix(c, c * vec3(1.02, 0.94, 0.77), ocker * 0.45);
  float schliere = oben ? 0.0 : smoothstep(0.6, 0.9, felsRauschen(vec3(q.x * 3.1, q.y * 0.25, 4.0))) * felsRauschen(vec3(q.x * 0.4, q.y * 0.4, 8.0));
  c *= 1.0 - 0.14 * schliere;
  float moos = smoothstep(0.76, 0.86, felsRauschen(p * 0.6 + 57.0) * 0.7 + felsRauschen(p * 9.0) * 0.2 + felsRauschen(p * 37.0) * 0.1);
  c = mix(c, vec3(0.50, 0.52, 0.33), moos * 0.3);
  return pow(c, vec3(2.2));
}`;

/*
 * Golffilz (`aFels` = 3): Schnittstreifen und Flor aus der Weltposition. Jedes Detail blendet aus, bevor es kleiner als ein
 * Bildpunkt würde.
 */
const FILZ_KOPF = /* glsl */ `
vec3 filzFarbe(vec3 p, vec3 grund) {
  float px = max(length(fwidth(p.xz)) * 0.7, 0.0005);
  // Kräftiges Rasengrün statt des blassen Palettentons.
  vec3 c = grund * vec3(0.78, 1.0, 0.62);
  // Schnittstreifen schräg zu den Kacheln, mit einer Kante von einem Bildpunkt.
  float lauf = (p.x * 0.8 + p.z * 0.6) / 0.42;
  float kante = clamp(px / 0.42, 0.01, 0.5);
  float streifen = smoothstep(-kante, kante, abs(fract(lauf * 0.5) - 0.5) - 0.25);
  c *= mix(1.0, mix(0.84, 1.14, streifen), mauerDetail(px, 0.3));
  float fleck = felsRauschen(vec3(p.x * 2.3, 0.0, p.z * 2.3));
  c *= mix(1.0, 0.86 + 0.28 * fleck, mauerDetail(px, 0.2));
  float d = mauerDetail(px, 0.035);
  if (d > 0.0) c *= 1.0 + d * (felsRauschen(vec3(p.x * 34.0, p.y * 34.0, p.z * 34.0)) - 0.5) * 0.5;
  float fein = mauerDetail(px, 0.012);
  if (fein > 0.0) c += fein * smoothstep(0.72, 0.95, felsRauschen(vec3(p.x * 90.0, p.y, p.z * 90.0))) * vec3(0.03, 0.07, 0.02);
  return c;
}`;

const FRAGMENT = /* glsl */ `if (vFels > 2.5) {
  diffuseColor.rgb = filzFarbe(vFelsOrt, diffuseColor.rgb);
} else if (vFels > 1.5) {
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
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_KOPF + MAUER_KOPF + FILZ_KOPF).replace('#include <normal_fragment_begin>', FRAGMENT).replace('#include <emissivemap_fragment>', LEUCHTEN);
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
