/*
 * Figuren-Effekte auf den Toon-Stoffen der Klötzchen-Figur: heller Kantensaum wie beim Sticker, kurzes Aufblinken nach
 * einem Treffer und Raureif, der beim Auftauen von oben nach unten verschwindet. Alles im vorhandenen Stoff gerechnet:
 * keine zusätzlichen Zeichenaufrufe, Netze oder Bilder. Gehört zu eigenen Stoffen je Figur (`buildFigure3d`), nie zu
 * geteilten.
 */
import { MeshToonMaterial, type Material, type Mesh, type Object3D } from 'three';

export interface FigurEffekte {
  /** 0…1: Figur weiß überblendet (Treffer). */
  uStBlitz: { value: number };
  /** 0…1: Raureif von den Füßen bis zu diesem Anteil der Höhe (1 = ganz vereist). */
  uStFrost: { value: number };
  /** Höhe der Füße in der Welt und Höhe der Figur dort; nur für den Raureif gebraucht. */
  uStFuss: { value: number };
  uStHoehe: { value: number };
}

export const figurEffekte = (): FigurEffekte => ({ uStBlitz: { value: 0 }, uStFrost: { value: 0 }, uStFuss: { value: 0 }, uStHoehe: { value: 1 } });

const KOPF = /* glsl */ `
uniform float uStBlitz;
uniform float uStFrost;
uniform float uStFuss;
uniform float uStHoehe;
varying vec3 vStOrt;
`;

/* Vor der Ausgabe: `outgoingLight` ist das fertig beleuchtete Licht. Alle Zusätze hängen daran, damit nachts nichts leuchtet. */
const WIRKUNG = /* glsl */ `
{
  float stRand = smoothstep(0.36, 0.88, 1.0 - abs(dot(normal, normalize(vViewPosition))));
  outgoingLight += stRand * (outgoingLight * 0.62 + diffuseColor.rgb * 0.07);
  if (uStFrost > 0.0) {
    float stHoch = (vStOrt.y - uStFuss) / uStHoehe + sin(vStOrt.x * 17.0) * sin(vStOrt.z * 19.0) * 0.035;
    float stGrenze = uStFrost * 1.15 - 0.06;
    float stEis = 1.0 - smoothstep(stGrenze - 0.025, stGrenze + 0.025, stHoch);
    float stHell = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
    vec3 stReif = vec3(0.42, 0.66, 0.95) * (0.22 + stHell * 0.95);
    float stKorn = step(0.9, fract(sin(dot(floor(vStOrt * 22.0), vec3(12.9, 78.2, 37.7))) * 43758.5));
    outgoingLight = mix(outgoingLight, stReif + stKorn * (0.12 + stHell * 0.5), stEis * 0.78);
    /* Die nasse Glanzkante, an der es gerade taut. */
    outgoingLight += (1.0 - smoothstep(0.0, 0.05, abs(stHoch - stGrenze))) * (0.08 + stHell * 0.5) * vec3(0.8, 0.93, 1.0);
  }
  outgoingLight = mix(outgoingLight, vec3(1.0), uStBlitz * 0.8);
}
`;

function ruesten(stoff: MeshToonMaterial, effekte: FigurEffekte): void {
  stoff.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, effekte);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStOrt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStOrt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${KOPF}`)
      .replace('#include <opaque_fragment>', `${WIRKUNG}#include <opaque_fragment>`);
  };
  stoff.customProgramCacheKey = () => 'st-figur';
  stoff.needsUpdate = true;
}

/** Rüstet alle Toon-Stoffe unter `wurzel` aus; der Umriss (Tusche) bleibt, wie er ist. */
export function ruesteFigur(wurzel: Object3D, effekte: FigurEffekte): void {
  const fertig = new Set<Material>();
  wurzel.traverse((obj) => {
    const stoffe = (obj as Mesh).material;
    for (const stoff of Array.isArray(stoffe) ? stoffe : stoffe ? [stoffe] : []) {
      if (!(stoff instanceof MeshToonMaterial) || fertig.has(stoff)) continue;
      fertig.add(stoff);
      ruesten(stoff, effekte);
    }
  });
}
