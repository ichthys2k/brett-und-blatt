import type { MeshStandardMaterial } from 'three';

/*
 * Struktur für flache Böden ohne Textur: Pflaster auf grauen, Grashalme auf grünen Flächen, sonst ein feines Korn.
 * Alles entsteht im Shader aus der Weltposition (keine Bilddatei, kein Zeichenaufruf) und blendet in der Ferne aus,
 * damit nichts flimmert. Kostet Rechenzeit je Bildpunkt und bleibt deshalb in VR aus.
 */

/** Wie weit die Struktur reicht (Faktor der Detailstufe), für alle Böden gemeinsam. */
export const BODEN_WEITE = { value: 1 };
export const setzeBodenWeite = (faktor: number): void => {
  BODEN_WEITE.value = faktor;
};

const VERTEX_KOPF = /* glsl */ `#include <common>
varying vec3 vBodenOrt;
varying vec3 vBodenNormale;`;

const VERTEX = /* glsl */ `#include <begin_vertex>
vBodenOrt = (modelMatrix * vec4(position, 1.0)).xyz;
vBodenNormale = normalize(mat3(modelMatrix) * normal);`;

const FRAGMENT_KOPF = /* glsl */ `#include <common>
uniform float uBodenWeite;
varying vec3 vBodenOrt;
varying vec3 vBodenNormale;
// Schneedecke (0…1), die ein eigener Shader vorher aufgetragen hat: Schnee ist grau, aber kein Pflaster.
float bodenSchnee = 0.0;
vec2 bodenZufall(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float bodenRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bodenZufall(i).x, bodenZufall(i + vec2(1.0, 0.0)).x, f.x), mix(bodenZufall(i + vec2(0.0, 1.0)).x, bodenZufall(i + 1.0).x, f.x), f.y);
}
// Unregelmäßige Steine: x = Abstand zur Fuge, y = Helligkeit des Steins.
vec2 bodenStein(vec2 p) {
  vec2 i = floor(p - 0.5);
  float a = 8.0, b = 8.0, ton = 0.0;
  for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    vec2 g = i + vec2(x, y);
    vec2 o = bodenZufall(g);
    float d = length(g + 0.5 + (o - 0.5) * 0.7 - p);
    if (d < a) { b = a; a = d; ton = o.x; } else if (d < b) b = d;
  }
  return vec2(b - a, ton);
}`;

const FRAGMENT = /* glsl */ `#include <color_fragment>
{
  float nah = 1.0 - smoothstep(18.0 * uBodenWeite, 55.0 * uBodenWeite, length(cameraPosition - vBodenOrt));
  // Weiter als sonst nur, solange ein Bildpunkt kleiner als die Struktur bleibt (sonst flimmert es).
  if (uBodenWeite > 1.0) nah *= max(1.0 - smoothstep(0.1, 0.3, length(fwidth(vBodenOrt.xz))), 1.0 - smoothstep(18.0, 55.0, length(cameraPosition - vBodenOrt)));
  if (nah > 0.0) {
    vec3 c = diffuseColor.rgb;
    bool oben = vBodenNormale.y > 0.9;
    bool gruen = c.r * 1.08 <= c.g && c.b * 1.15 <= c.g;
    bool grau = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)) < 0.24 && c.g >= 0.12;
    if (oben && gruen) {
      float halme = bodenRauschen(vBodenOrt.xz * vec2(9.0, 3.5)) * 0.6 + bodenRauschen(vBodenOrt.xz * vec2(3.5, 11.0)) * 0.4;
      diffuseColor.rgb *= 1.0 + ((bodenRauschen(vBodenOrt.xz * 0.23) - 0.5) * 0.3 + (halme - 0.5) * 0.7) * nah;
    } else if (oben && grau) {
      vec2 s = bodenStein(vBodenOrt.xz * 1.5);
      float fuge = 1.0 - smoothstep(0.03, 0.12, s.x);
      float schnee = smoothstep(0.0, 0.4, bodenSchnee);
      diffuseColor.rgb *= mix(1.0, mix((0.87 + s.y * 0.25) * (1.0 - fuge * 0.42), 0.94 + bodenRauschen(vBodenOrt.xz * 5.0) * 0.12, schnee), nah);
    } else {
      vec2 p = oben ? vBodenOrt.xz : vec2(vBodenOrt.x + vBodenOrt.z, vBodenOrt.y);
      diffuseColor.rgb *= 1.0 + (bodenRauschen(p * 6.0) - 0.5) * 0.2 * nah;
    }
  }
}`;

/** Hängt die Bodenstruktur an ein Material und gibt es zurück; ohne `struktur` nur Ort, Normale und `bodenRauschen` für eigene Shader. */
export function mitBodenDetail<M extends MeshStandardMaterial>(material: M, struktur = true): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBodenWeite = BODEN_WEITE;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_KOPF).replace('#include <begin_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_KOPF);
    if (struktur) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', FRAGMENT);
  };
  material.customProgramCacheKey = () => (struktur ? 'boden-detail' : 'boden-ort');
  return material;
}
