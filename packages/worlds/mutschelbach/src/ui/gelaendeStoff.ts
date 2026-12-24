import { Color, DoubleSide, MeshStandardMaterial, ShaderChunk } from 'three';
import { mitBodenDetail } from '@brett-und-blatt/kenney3d';
import { SAND_FARBE, WEG_FARBE } from '../gelaende';

/*
 * Material des Geländes. Mit `detail` mischt der Shader die Bodenarten je Bildpunkt aus den Feldern des Netzes und
 * verschiebt ihre Grenzen mit Rauschen, dazu große, sanfte Farbflecken; darauf liegt die Bodenstruktur aus `mitBodenDetail`.
 * Ohne `detail` (VR) bleibt es bei den weich verlaufenden Punktfarben.
 */

const VERTEX_KOPF = /* glsl */ `attribute vec3 aWiese;
attribute vec3 aAcker;
attribute vec3 aFels;
attribute vec4 aFelder;
varying vec3 vWiese;
varying vec3 vAcker;
varying vec3 vFels;
varying vec4 vFelder;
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
}`;

/*
 * Das Gelände wird doppelseitig gezeichnet (Röckchen). three kippt dabei die Normale der Rückseite; die Normalen gehören
 * hier aber zum Gelände, gekippt würde das Röckchen dunkel und zeichnete Striche an die Kachelgrenzen.
 */
const NORMALE_OHNE_KIPPEN = ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');

export function gelaendeStoff(detail: boolean): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: DoubleSide });
  if (detail) mitBodenDetail(material);
  const vorher = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', NORMALE_OHNE_KIPPEN);
    if (!detail) return;
    shader.uniforms.uSand = { value: new Color(...SAND_FARBE) };
    shader.uniforms.uWeg = { value: new Color(...WEG_FARBE) };
    shader.vertexShader = VERTEX_KOPF + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWiese = aWiese;\nvAcker = aAcker;\nvFels = aFels;\nvFelder = aFelder;');
    // Vor der Bodenstruktur, die auf der gemischten Farbe Gras und Steine erkennt.
    shader.fragmentShader =
      'uniform vec3 uSand;\nuniform vec3 uWeg;\nvarying vec3 vWiese;\nvarying vec3 vAcker;\nvarying vec3 vFels;\nvarying vec4 vFelder;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', MISCHUNG);
  };
  material.customProgramCacheKey = () => (detail ? 'gelaende-detail' : 'gelaende');
  return material;
}
