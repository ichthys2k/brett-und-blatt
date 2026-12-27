/*
 * Aussehen der Rumpelpfad-Strecke ohne Bilddateien: Bohlen mit gefasten Fugen, Maserung und Nägeln, blankes Eis, ein
 * zweifarbiger Randstreifen, Schatten am Geländer und Steinquader mit feuchtem Saum am Sockel. Alles aus der Lage in der
 * Welt gerechnet; Feines blendet aus, sobald es kleiner als ein Bildpunkt wird. Drei Stufen wie beim Schnee: `voll` am
 * Rechner mit verbogener Normale, `handy` ohne sie, `schlicht` (Brille und „Sparsam“) nur Fugen, Rand und Quader.
 */
import type { DetailStufe } from '@brett-und-blatt/welt3d/boden';
import { GLSL_SCHNEE } from '@brett-und-blatt/welt3d/stoffe';
import { MeshLambertMaterial } from 'three';
import { RUMPEL_HALF_WIDTH, RUMPEL_WATER_Y } from './rumpelCourse';

/** `?pfadgrafik=0` zeigt zum Vergleich die Strecke, das Wasser und die Schatten wie früher. */
export const pfadgrafikAus = (): boolean => typeof window !== 'undefined' && /[?&]pfadgrafik=0\b/.test(window.location.href);

const DEFINES: Record<DetailStufe, string> = {
  voll: '#define RMP_KORN\n#define RMP_FEIN\n#define RMP_NORMALE\n',
  handy: '#define RMP_KORN\n',
  schlicht: '',
};

const KOPF = /* glsl */ `
varying vec3 vRmpOrt;
varying vec3 vRmpNormale;
float rHoehe = 0.0;
/* Fuge: 1 auf der Linie, weich über einen Bildpunkt. */
float rFuge(float abstand, float breit, float fuss) {
  return (1.0 - smoothstep(breit, breit + max(fuss, 0.004) * 1.3, abstand)) * sDa(fuss, 0.9);
}
`;

const FARBE = /* glsl */ `#include <color_fragment>
{
  vec3 o = vRmpOrt;
  vec3 c = diffuseColor.rgb;
  float halb = ${RUMPEL_HALF_WIDTH.toFixed(2)};
  if (vRmpNormale.y > 0.6) {
    vec2 breit = fwidth(o.xz);
    float fuss = max(breit.x, breit.y);
    // Eis: hellblau, spiegelglatt mit langen Schlieren.
    float eis = step(c.r * 1.2, c.b) * step(c.g, c.b * 1.001) * step(c.r * 1.15, c.g);
    // Bohlen quer zur Laufrichtung, je einen Meter breit, Stöße versetzt.
    float reihe = floor(o.x);
    float t = fract(o.x);
    float lang = (o.z + sHash(vec2(reihe, 3.0)) * 5.3) / 5.3;
    float quer = min(t, 1.0 - t);
    float stoss = min(fract(lang), 1.0 - fract(lang)) * 5.3;
    float fuge = max(rFuge(quer, 0.014, breit.x), rFuge(stoss, 0.012, breit.y));
    float fern = sDa(fuss, 1.0);
    float ton = (sHash(vec2(reihe, floor(lang))) - 0.5) * 0.17 * fern;
    // Fase: die Kante zur Sonne hell, die abgewandte dunkel.
    float fase = (smoothstep(0.02, 0.04, t) * (1.0 - smoothstep(0.07, 0.12, t)) * 0.13 - smoothstep(0.86, 0.95, t) * 0.11) * sDa(fuss, 4.0);
    float korn = 0.0;
    #ifdef RMP_KORN
    korn = (sRausch(vec2(o.x * 11.0, o.z * 1.1 + reihe * 7.0)) - 0.5) * 0.16 * sDa(fuss, 11.0);
    korn += (sRausch(o.xz * 0.45) - 0.5) * 0.14;
    float nagel = (1.0 - smoothstep(0.035, 0.035 + fuss, length(vec2(abs(t - 0.5) - 0.3, stoss - 0.16)))) * sDa(fuss, 8.0);
    #endif
    #ifdef RMP_FEIN
    korn += (sRausch(vec2(o.x * 38.0, o.z * 7.0)) - 0.5) * 0.09 * sDa(fuss, 38.0);
    #endif
    vec3 holz = c * (1.0 + ton + fase + korn);
    holz = mix(holz, c * vec3(0.55, 0.48, 0.45), fuge * 0.85);
    #ifdef RMP_KORN
    holz = mix(holz, c * 0.35, nagel * 0.8);
    #endif
    float schliere = sRausch(vec2(o.x * 0.22 + o.z * 0.1, o.z * 1.7)) - 0.5;
    vec3 glatt = c * (1.0 + schliere * 0.22) + vec3(0.22) * smoothstep(0.16, 0.34, sRausch(vec2(o.x * 0.5 - o.z * 0.8, o.z * 3.0 + o.x * 0.6)) - 0.5) * sDa(fuss, 3.0);
    c = mix(holz, glatt, eis);
    rHoehe = (1.0 - eis) * (korn * 0.02 - fuge * 0.025);

    // Randstreifen in zwei Farben, davor ein weicher Schatten: so liest man den Weg auch bei Tempo.
    float rand = halb - abs(o.z);
    if (rand > -0.02) {
      float streifen = step(0.5, fract(o.x / 2.4));
      vec3 borte = mix(vec3(0.82, 0.74, 0.56), vec3(0.6, 0.11, 0.06), streifen);
      float w = max(breit.y, 0.01);
      c = mix(c, borte, (1.0 - smoothstep(0.55 - w, 0.55 + w, rand)) * 0.92);
      c *= 1.0 - 0.2 * smoothstep(0.55, 0.6, rand) * (1.0 - smoothstep(0.6, 1.15, rand));
    }
  } else {
    // Sockel und Geländer: versetzte Quader.
    float u = abs(vRmpNormale.x) > abs(vRmpNormale.z) ? o.z : o.x;
    vec2 breit = vec2(fwidth(u), fwidth(o.y));
    float fuss = max(breit.x, breit.y);
    float zeile = floor(o.y / 0.46);
    float s = u / 1.25 + zeile * 0.47;
    float fuge = max(rFuge(min(fract(o.y / 0.46), 1.0 - fract(o.y / 0.46)) * 0.46, 0.018, breit.y), rFuge(min(fract(s), 1.0 - fract(s)) * 1.25, 0.018, breit.x));
    float ton = (sHash(vec2(floor(s), zeile)) - 0.5) * 0.3 * sDa(fuss, 1.6);
    float oben = smoothstep(0.62, 0.92, fract(o.y / 0.46)) * 0.14 * sDa(fuss, 4.0);
    #ifdef RMP_KORN
    ton += (sRausch(vec2(u, o.y) * 9.0) - 0.5) * 0.2 * sDa(fuss, 9.0);
    #endif
    c *= 1.0 + ton + oben;
    c = mix(c, c * 0.5, fuge * 0.8);
    // Feucht und bemoost knapp über dem Wasser.
    float nass = 1.0 - smoothstep(0.25, 0.95, o.y - (${RUMPEL_WATER_Y.toFixed(2)}) + (sRausch(vec2(u * 1.7, 1.0)) - 0.5) * 0.5);
    c = mix(c, c * vec3(0.42, 0.68, 0.45), nass);
  }
  diffuseColor.rgb = c;
}`;

/** Stoff der Strecke (Eckfarben bleiben die Grundfarben der Abschnitte). */
export function streckenStoff(stufe: DetailStufe): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRmpOrt;\nvarying vec3 vRmpNormale;')
      // Die Netze der Strecke stehen unverschoben: Ecken sind Weltmeter, auch im verkleinerten VR-Diorama.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRmpOrt = position;\nvRmpNormale = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DEFINES[stufe]}${GLSL_SCHNEE}${KOPF}`)
      .replace('#include <color_fragment>', FARBE)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef RMP_NORMALE\nnormal = sBuckel(normal, -vViewPosition, rHoehe);\n#endif');
  };
  material.customProgramCacheKey = () => `rumpel-strecke-${stufe}`;
  return material;
}

/**
 * Wasser am Handy: flach wie bisher, dazu wandernde Wellenstriche, tieferes Blau abseits der Ufer und ein Schaumsaum. Ohne
 * Texturen und Spiegelung; braucht das Attribut `ufer` aus `uferNetz`.
 */
export function handyWasser(zeit: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color: '#5fb7dc', transparent: true, opacity: 0.88 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uZeit = zeit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ufer;\nvarying float vUfer;\nvarying vec2 vOrt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUfer = ufer;\nvOrt = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uZeit;\nvarying float vUfer;\nvarying vec2 vOrt;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float fuss = max(fwidth(vOrt.x), fwidth(vOrt.y));
  float da = 1.0 - smoothstep(0.3, 1.2, fuss);
  float welle = sin(vOrt.x * 1.3 + sin(vOrt.y * 0.7 + uZeit * 0.6) * 1.6 + uZeit * 0.9) * sin(vOrt.y * 1.1 - uZeit * 0.5 + sin(vOrt.x * 0.45) * 1.4);
  diffuseColor.rgb *= mix(1.0, 0.72, smoothstep(2.0, 11.0, vUfer));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.84, 0.94), smoothstep(0.45, 0.7, welle) * 0.75 * da);
  float saum = 0.55 + 0.22 * sin(vOrt.x * 2.3 + vOrt.y * 1.9 + uZeit * 1.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.95, 0.98), (1.0 - smoothstep(saum - 0.15, saum + 0.15, vUfer)) * 0.9);
}`,
      );
  };
  material.customProgramCacheKey = () => 'rumpel-wasser-handy';
  return material;
}
