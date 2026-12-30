import { Color, DoubleSide, MeshStandardMaterial, ShaderChunk } from 'three';
import { mitBodenDetail, SPIEGELN_GLSL } from '@brett-und-blatt/kenney3d';
import { BODEN_WETTER } from '@brett-und-blatt/welt3d/atmosphaere';
import { BODEN_KACHEL_GLSL, bodenKachel } from '@brett-und-blatt/welt3d/boden';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { FRISCH, SAND_FARBE, WEG_FARBE } from '../gelaende';
import { WASSER_Y } from '../relief';
import { mitFernDunst } from './fernDunst';

/*
 * Material des Geländes. Mit `detail` mischt der Shader die Bodenarten je Bildpunkt aus den Feldern des Netzes und
 * verschiebt ihre Grenzen mit Rauschen, dazu große, sanfte Farbflecken; darauf liegt die Bodenstruktur aus `mitBodenDetail`.
 * Ohne `detail` (VR) bleibt es bei den weich verlaufenden Punktfarben.
 */

/** So weit nach Süden zeigt die Alb ihre Felsbänke. */
const ALB_BIS = NEUE_LANDSCHAFT ? '1900.0' : '1420.0';

/** 0 auf Gegrabenem und Geschüttetem (`FRISCH`), sonst 1. */
const UNBERUEHRT = `smoothstep(${(FRISCH + 0.9).toFixed(1)}, ${(FRISCH + 1.2).toFixed(1)}, vFelder.w - grobA * 0.75)`;

/** Schmaler heller Saum, wo das Gelände den Wasserspiegel schneidet; beleuchtet wie der Boden, leuchtet also nachts nicht. */
const SAUM = /* glsl */ `  {
    // Die Ufer fallen steil ab: Der Saum ist deshalb mindestens zwei Bildpunkte breit.
    float w = max(fwidth(vBodenOrt.y), 0.004);
    float ab = abs(vBodenOrt.y - (${WASSER_Y.toFixed(2)}) - 0.05 + grobA * 0.08);
    float breite = max(0.09, w * 2.0);
    // Der ebene Grund einer Grube läge sonst ganz darin und wäre weiß.
    float ufer = ${UNBERUEHRT};
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.93, 0.95), ufer * (1.0 - smoothstep(breite, breite + w, ab)) * (1.0 - smoothstep(45.0, 90.0, length(vViewPosition))));
  }
`;

const VERTEX_KOPF = /* glsl */ `attribute vec3 aWiese;
attribute vec3 aAcker;
attribute vec3 aFels;
attribute vec4 aFelder;
varying vec3 vWiese;
varying vec3 vAcker;
varying vec3 vFels;
varying vec4 vFelder;
varying float vFlach;
`;

const MISCHUNG = /* glsl */ `#include <color_fragment>
{
  vec2 ort = vBodenOrt.xz;
  float grobA = bodenRauschen(ort * 0.11) * 0.65 + bodenRauschen(ort * 0.37) * 0.35 - 0.5;
  float grobB = bodenRauschen(ort * 0.095 + 17.0) * 0.65 + bodenRauschen(ort * 0.33 + 5.0) * 0.35 - 0.5;
  // Wege fransen weniger aus als Flächen, damit sie nicht reißen.
  vec4 rand = vFelder + vec4(grobA * 0.75, grobB * 0.75, grobA * 0.75, grobB * 0.5);
  vec4 weich = max(fwidth(rand), vec4(0.02));
  vec4 anteil = smoothstep(-weich, weich, rand);
  vec3 c = mix(vWiese, vAcker, anteil.x);
  c = mix(c, uSand, anteil.y);
  c = mix(c, vFels, anteil.z);
  c = mix(c, uWeg, anteil.w);
  float flecken = bodenRauschen(ort * 0.045) * 0.6 + bodenRauschen(ort * 0.013 + 3.0) * 0.4 - 0.5;
  diffuseColor.rgb = c * (1.0 + flecken * 0.28);
  // Kalkbänke: waagrechte Schichten mit dunklen Fugen, senkrechte Klüfte und Wasserstreifen (nur hoch oben).
  float kalk = anteil.z * smoothstep(20.0, 34.0, vBodenOrt.y) * max(step(700.0, vBodenOrt.z) * step(vBodenOrt.z, ${ALB_BIS}), step(vBodenOrt.x, -700.0) * step(300.0, vBodenOrt.z) * step(vBodenOrt.z, 2250.0));
  if (kalk > 0.0) {
    // In der Hochalb sind die Wände hoch: mächtigere, ruhigere Bänke.
    float hoch = step(vBodenOrt.x, -700.0) * step(1420.0 - 1120.0, vBodenOrt.z);
    float bank = vBodenOrt.y * mix(0.42, 0.16, hoch) + bodenRauschen(ort * 0.05) * mix(1.6, 1.1, hoch);
    float ton = 0.8 + 0.34 * bodenRauschen(vec2(floor(bank) * 7.3, ort.x * 0.02));
    ton *= 1.0 - 0.38 * (1.0 - smoothstep(0.0, 0.22, fract(bank)));
    ton *= 1.0 - 0.28 * smoothstep(0.56, 0.75, bodenRauschen(vec2((ort.x + ort.y * 0.3) * 0.55, vBodenOrt.y * 0.04)));
    diffuseColor.rgb *= mix(1.0, mix(ton, mix(1.0, ton, 0.6), hoch), kalk);
  }
  // Wetter: Regen dunkelt ab (auf Wegen etwas mehr), Schnee liegt fleckig auf flachen Stellen, Wolken werfen Schatten.
  diffuseColor.rgb *= 1.0 - uNass * (0.22 + anteil.w * 0.08);
  if (uSchneeDecke > 0.0) {
    float decke = smoothstep(0.8, 0.95, vFlach) * smoothstep(1.0 - uSchneeDecke * 1.3, 1.25 - uSchneeDecke, bodenRauschen(ort * 0.3) * 0.6 + bodenRauschen(ort * 1.7) * 0.4);
    // Gegrabenes und Geschüttetes (FRISCH) liegt offen auf dem Schnee.
    decke *= ${UNBERUEHRT};
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.93), decke * 0.85);
    bodenSchnee = decke;
  }
  if (uNass > 0.25 && vFlach > 0.96) {
    // Pfützen in den Senken spiegeln den Himmel; mit dem Trocknen schrumpfen sie.
    float lache = smoothstep(0.82 - uNass * 0.1, 0.85 - uNass * 0.1, bodenRauschen(ort * 0.22 + 7.0) * 0.75 + bodenRauschen(ort * 0.9) * 0.25) * smoothstep(0.96, 0.99, vFlach);
    diffuseColor.rgb = mix(diffuseColor.rgb, uHimmelFarbe * 0.45, lache * smoothstep(0.25, 0.6, uNass) * 0.65);
  }
  if (uWolkenSchatten > 0.0) {
    vec2 zieht = ort * 0.018 - uWolkenZug * 0.12;
    diffuseColor.rgb *= 1.0 - uWolkenSchatten * 0.2 * smoothstep(0.52, 0.72, bodenRauschen(zieht) * 0.7 + bodenRauschen(zieht * 2.7) * 0.3);
  }
}`;

/** Ab Grafikstufe 3 spiegelt Nasses ein wenig Himmel, auf Wegen etwas mehr. */
const SPIEGEL = /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += uHimmelFarbe * uNass * uWetterAn * smoothstep(0.85, 0.97, vFlach) * (1.0 - uSchneeDecke) * (0.015 + 0.2 * wetterStreifen(vBodenOrt, vec3(0.0, 1.0, 0.0)));`;

/** Halme, Schollen, Körner und Kiesel aus der gemeinsamen Kachel, je Bodenart gemischt; tritt an die Stelle von `mitBodenDetail`. */
const KACHEL = /* glsl */ `
  vec4 fein = kachelFein(ort);
  vec4 grob = kachelGrob(ort);
  float halme = (fein.r - 0.5) * 0.95 + (grob.r - 0.5) * 0.3;
  float struktur = mix(halme, (fein.g - 0.5) * 0.9 + (grob.r - 0.5) * 0.3, anteil.x);
  struktur = mix(struktur, (fein.b - 0.5) * 0.45 + (fein.g - 0.5) * 0.15, anteil.y);
  struktur = mix(struktur, (fein.g - 0.5) * 0.8 + (grob.g - 0.5) * 0.7, anteil.z);
  struktur = mix(struktur, (fein.g - 0.5) * 0.75, anteil.w);
  c *= 1.0 + struktur + (grob.a - 0.5) * 0.14;
`;
/** Auch die Schneedecke bekommt Körner, Rippeln und verwehte Platten. */
const SCHNEE = /* glsl */ `vec3(0.84, 0.87, 0.93) * (1.0 + (fein.b - 0.5) * 0.45 + (fein.a - kachelFein(ort + vec2(0.09, 0.08)).a) * 0.7 + 0.07 * (kante(grob.a - 0.5 + (fein.a - 0.5) * 0.3) - 0.5))`;
const MISCHUNG_FEIN = MISCHUNG.replace('  float flecken =', `${KACHEL}  float flecken =`).replace('vec3(0.84, 0.87, 0.93)', SCHNEE);

/*
 * Das Gelände wird doppelseitig gezeichnet (Röckchen). three kippt dabei die Normale der Rückseite; die Normalen gehören
 * hier aber zum Gelände, gekippt würde das Röckchen dunkel und zeichnete Striche an die Kachelgrenzen.
 */
const NORMALE_OHNE_KIPPEN = ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');

/** `fein`: scharfe Struktur aus der Kachel (Rechner); sonst das bisherige Rauschen (Handy, „Sparsam“). `saum`: Uferschaum. */
export function gelaendeStoff(detail: boolean, fein = false, saum = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: DoubleSide });
  if (detail) mitBodenDetail(material, !fein);
  const vorher = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', NORMALE_OHNE_KIPPEN);
    if (!detail) return;
    shader.uniforms.uSand = { value: new Color(...SAND_FARBE) };
    shader.uniforms.uWeg = { value: new Color(...WEG_FARBE) };
    Object.assign(shader.uniforms, BODEN_WETTER);
    shader.vertexShader = VERTEX_KOPF + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWiese = aWiese;\nvAcker = aAcker;\nvFels = aFels;\nvFelder = aFelder;\nvFlach = normal.y;');
    // Vor der Bodenstruktur, die auf der gemischten Farbe Gras und Steine erkennt.
    shader.fragmentShader =
      'uniform vec3 uSand;\nuniform vec3 uWeg;\nvarying vec3 vWiese;\nvarying vec3 vAcker;\nvarying vec3 vFels;\nvarying vec4 vFelder;\nvarying float vFlach;\nuniform float uNass;\nuniform float uSchneeDecke;\nuniform float uWolkenSchatten;\nuniform vec2 uWolkenZug;\nuniform vec3 uHimmelFarbe;\nuniform float uWetterAn;\n' +
      (fein
        ? shader.fragmentShader.replace('#include <common>', `#include <common>\n${BODEN_KACHEL_GLSL}`).replace('#include <color_fragment>', MISCHUNG_FEIN)
        : shader.fragmentShader.replace('#include <color_fragment>', MISCHUNG));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${SPIEGELN_GLSL}`).replace('#include <emissivemap_fragment>', SPIEGEL);
    if (saum) shader.fragmentShader = shader.fragmentShader.replace('  // Wetter: Regen', `${SAUM}  // Wetter: Regen`);
    if (fein) shader.uniforms.uKachel = { value: bodenKachel() };
  };
  material.customProgramCacheKey = () => (detail ? `${fein ? 'gelaende-fein' : 'gelaende-detail'}${saum ? '-saum' : ''}` : 'gelaende');
  return mitFernDunst(material);
}
