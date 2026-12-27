/*
 * Schnee der Schlittenbahn: Körnung aus Rauschen, Kufenrillen als verbogene Normale, glatte Eisspur, bläuliche Mulden und
 * spärliches Glitzern. Alles aus der Lage auf der Bahn (Attribut `bahn` = s, d in Metern) gerechnet, ohne Bilddateien.
 * Feines blendet aus, sobald es kleiner als ein Bildpunkt wird (kein Flimmern). Dazu der weiche Fleck unter den Schlitten.
 * Drei Stufen: `voll` am Rechner; `handy` mit weniger Rauschen, zwei Spuren und einer Lage Glitzern; `schlicht` (Brille und
 * „Sparsam“) ohne Feinkorn, Glitzern und verbogene Normale. Farben bleiben neutral (kein Tone Mapping).
 */
import { CanvasTexture, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';

const KOPF = /* glsl */ `
varying vec2 vBahn;
varying vec3 vOrtW;
float sHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float sRausch(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/* 1 = Muster gut sichtbar, 0 = feiner als ein Bildpunkt. */
float sDa(float fuss, float frequenz) {
  return 1.0 - smoothstep(0.3, 0.8, fuss * frequenz);
}
/* Eine Kufenrille samt kleinem Wulst daneben. */
float sRille(float d, float mitte, float fuss) {
  float breit = max(0.085, fuss * 1.2);
  float x = (d - mitte) / breit;
  return (exp(-x * x) - 0.35 * exp(-(abs(x) - 1.7) * (abs(x) - 1.7) * 2.0)) * (0.085 / breit);
}
float sRillen = 0.0;
float sEis = 0.0;
float sHoehe = 0.0;
float sSchnee = 1.0;
float sFuss = 0.0;
`;

export type SchneeStufe = 'voll' | 'handy' | 'schlicht';

const DEFINES: Record<SchneeStufe, string> = {
  voll: '#define SCHNEE_KORN\n#define SCHNEE_FEIN\n#define SCHNEE_SPUREN 3\n#define SCHNEE_FUNKEN 2\n',
  handy: '#define SCHNEE_KORN\n#define SCHNEE_SPUREN 2\n#define SCHNEE_FUNKEN 1\n',
  schlicht: '#define SCHNEE_SPUREN 2\n#define SCHNEE_FUNKEN 0\n',
};

const FARBE = /* glsl */ `
{
  float s = vBahn.x, d = vBahn.y;
  vec2 q = vBahn;
  vec2 breit = fwidth(q);
  sFuss = max(breit.x, breit.y);
  // Die orangen Absprungkanten bleiben, wie sie sind.
  sSchnee = 1.0 - smoothstep(0.15, 0.3, vColor.r - vColor.b);
  float fahrbahn = 1.0 - smoothstep(5.0, 6.2, abs(d));
  float wellig = sRausch(vec2(s * 0.11, d * 0.35));
  sEis = sSchnee * (1.0 - smoothstep(0.9, 2.1, abs(d + (wellig - 0.5) * 1.8)));

  // 0.5 = neutral; die Stufe entscheidet, welche Körnung gerechnet wird.
  float korn = 0.5, fein = 0.5;
  #ifdef SCHNEE_KORN
  korn = mix(0.5, sRausch(q * 4.5), sDa(sFuss, 4.5));
  #endif
  #ifdef SCHNEE_FEIN
  fein = mix(0.5, sRausch(q * 17.0), sDa(sFuss, 17.0));
  #endif

  // Schlittenspuren, die langsam hin und her ziehen.
  for (int k = 0; k < SCHNEE_SPUREN; k++) {
    float fk = float(k);
    float mitte = sin(s * (0.045 + 0.017 * fk) + fk * 2.1) * (1.3 + 0.7 * fk) + sin(s * 0.13 + fk * 4.0) * 0.35 + (fk - 1.0) * 0.9;
    float staerke = smoothstep(0.2, 0.55, sRausch(vec2(s * 0.035, fk * 7.3)));
    sRillen += (sRille(d, mitte - 0.34, breit.y) + sRille(d, mitte + 0.34, breit.y)) * staerke;
  }
  sRillen *= fahrbahn * sSchnee;

  float rau = 1.0 - 0.8 * sEis;
  #if SCHNEE_FUNKEN > 0
  float klumpen = mix(0.5, sRausch(q * vec2(0.55, 0.8)), sDa(sFuss, 0.8));
  sHoehe = sSchnee * ((klumpen - 0.5) * 0.09 * (1.0 - 0.6 * fahrbahn) + ((korn - 0.5) * 0.024 + (fein - 0.5) * 0.006) * rau) - sRillen * 0.05;
  #endif

  // Mulden, Rillen und der Fuß der Wände liegen im blauen Himmelslicht.
  float mulde = smoothstep(0.55, 0.15, sRausch(q * vec2(0.23, 0.4) + 17.0)) * 0.55;
  float fussDerWand = exp(-(abs(d) - 5.9) * (abs(d) - 5.9) * 0.9) * 0.7;
  float blau = sSchnee * clamp(mulde + fussDerWand + max(sRillen, 0.0) * 0.85, 0.0, 1.0);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.77, 1.0), blau) * (1.0 - 0.07 * sSchnee);
  diffuseColor.rgb *= 1.0 + sSchnee * ((korn - 0.5) * 0.09 + (fein - 0.5) * 0.06) * rau;
  // Eisspur: dunkler und klarer, mit feinen Kratzern längs.
  float kratzer = 0.5;
  #ifdef SCHNEE_FEIN
  kratzer = mix(0.5, sRausch(vec2(s * 0.6, d * 14.0)), sDa(sFuss, 14.0));
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.86, 1.02) + (kratzer - 0.5) * 0.09, sEis);
}
`;

const NORMALE = /* glsl */ `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(sHoehe) * r1 + dFdy(sHoehe) * r2);
  normal = normalize(abs(det) * normal - grad);
}
`;

const GLANZ = /* glsl */ `
{
  vec3 blick = normalize(vViewPosition);
  // Himmel spiegelt sich flach im Eis.
  float flach = pow(1.0 - clamp(dot(normal, blick), 0.0, 1.0), 3.0);
  #ifdef USE_FOG
  totalEmissiveRadiance += fogColor * flach * sEis * 0.3;
  #endif
  // Glitzern: einzelne Kristalle, die je nach Blickwinkel aufblitzen.
  #if SCHNEE_FUNKEN > 0
  vec3 auge = normalize(cameraPosition - vOrtW);
  float funkeln = 0.0;
  for (int k = 0; k < SCHNEE_FUNKEN; k++) {
    float dichte = k == 0 ? 17.0 : 8.0;
    vec2 p = vBahn * dichte;
    vec2 zelle = floor(p);
    float h = sHash(zelle + float(k) * 37.0);
    vec2 ort = vec2(sHash(zelle + 11.0), sHash(zelle + 23.0)) * 0.5 + 0.25;
    vec2 weg = fract(p) - ort;
    float punkt = 1.0 - smoothstep(0.08, 0.24, length(weg));
    float blitz = smoothstep(0.55, 0.95, fract(h * 31.0 + dot(auge, vec3(5.0, 9.0, 7.0))));
    funkeln += step(0.9, h) * punkt * blitz * (1.0 - smoothstep(0.45, 1.1, sFuss * dichte * 0.6));
  }
  totalEmissiveRadiance += vec3(2.4, 2.6, 3.0) * funkeln * sSchnee * (1.0 - 0.6 * sEis);
  #endif
}
`;

export function schneeStoff(stufe: SchneeStufe): MeshStandardMaterial {
  const stoff = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: DoubleSide });
  stoff.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 bahn;\nvarying vec2 vBahn;\nvarying vec3 vOrtW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBahn = bahn;\nvOrtW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DEFINES[stufe]}${KOPF}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FARBE}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.2, sEis);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${stufe === 'schlicht' ? '' : NORMALE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLANZ}`);
  };
  stoff.customProgramCacheKey = () => `mutschel-schnee-${stufe}`;
  return stoff;
}

/** `?schnee=0` zeigt zum Vergleich wieder die schlichte Bahn ohne Schattenflecken. */
export const schneeAus = (): boolean => typeof window !== 'undefined' && /[?&]schnee=0\b/.test(window.location.href);

export const schlichterStoff = (): MeshStandardMaterial => new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: DoubleSide });

/** Weicher Schattenfleck (liegt in der Ebene, Länge entlang z). */
export function fleckTeile(): { form: PlaneGeometry; stoff: MeshBasicMaterial; bild: CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 64);
  const bild = new CanvasTexture(c);
  const form = new PlaneGeometry(1.7, 2.5);
  form.rotateX(-Math.PI / 2);
  const stoff = new MeshBasicMaterial({ color: '#0c1c3a', alphaMap: bild, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return { form, stoff, bild };
}
