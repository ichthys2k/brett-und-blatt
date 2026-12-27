/*
 * Figuren-Effekte auf den Stoffen der Spielfiguren: heller Kantensaum wie beim Sticker, kurzes Aufblinken nach einem Treffer
 * und Raureif, der beim Auftauen von oben nach unten verschwindet. Alles im vorhandenen Stoff gerechnet: keine zusätzlichen
 * Zeichenaufrufe, Netze oder Bilder.
 *
 * `ruesteFigur` (Saum, Blinken, Frost) gehört zu eigenen Stoffen je Figur, nie zu geteilten; `ruesteSaum` (nur der Saum,
 * ohne Uniforms) darf auch an geteilte und instanzierte Stoffe. Jeder Stoff wird nur einmal ausgerüstet.
 */
import { Material, MeshLambertMaterial, MeshStandardMaterial, MeshToonMaterial, type Mesh, type Object3D } from 'three';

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
const SAUM = /* glsl */ `
  float stRand = smoothstep(0.36, 0.88, 1.0 - abs(dot(normal, normalize(vViewPosition))));
  outgoingLight += stRand * (outgoingLight * 0.62 + diffuseColor.rgb * 0.07);
`;

const ZUSTAENDE = /* glsl */ `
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
`;

/** Nur diese Stoffe haben `normal`, `vViewPosition` und `outgoingLight` im Fragment-Shader. */
const beleuchtet = (stoff: Material): boolean => stoff instanceof MeshToonMaterial || stoff instanceof MeshLambertMaterial || stoff instanceof MeshStandardMaterial;

const geruestet = new WeakSet<Material>();

/** Hängt den Zusatz hinter das, was der Stoff schon an `onBeforeCompile` hat (Mauerwerk, Wetter …). */
function ruesten(stoff: Material, effekte: FigurEffekte | null): void {
  if (geruestet.has(stoff) || !beleuchtet(stoff)) return;
  geruestet.add(stoff);
  const vorher = stoff.onBeforeCompile;
  const schluessel = stoff.customProgramCacheKey === Material.prototype.customProgramCacheKey ? vorher.toString() : stoff.customProgramCacheKey();
  stoff.onBeforeCompile = (shader, renderer) => {
    vorher.call(stoff, shader, renderer);
    if (effekte) {
      Object.assign(shader.uniforms, effekte);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStOrt;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvStOrt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${KOPF}`);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{${SAUM}${effekte ? ZUSTAENDE : ''}}\n#include <opaque_fragment>`);
  };
  stoff.customProgramCacheKey = () => `${effekte ? 'st-figur' : 'st-saum'}|${schluessel}`;
  stoff.needsUpdate = true;
}

export type FigurZiel = Object3D | Material | readonly Material[];

function jedenStoff(ziel: FigurZiel, mit: (stoff: Material) => void): void {
  if (ziel instanceof Material) return mit(ziel);
  if (Array.isArray(ziel)) return (ziel as readonly Material[]).forEach(mit);
  (ziel as Object3D).traverse((obj) => {
    const stoffe = (obj as Mesh).material;
    for (const stoff of Array.isArray(stoffe) ? stoffe : stoffe ? [stoffe] : []) mit(stoff);
  });
}

/** Rüstet die beleuchteten Stoffe einer Figur mit eigenen Stoffen aus; der Umriss (Tusche) bleibt, wie er ist. */
export function ruesteFigur(ziel: FigurZiel, effekte: FigurEffekte): void {
  jedenStoff(ziel, (stoff) => ruesten(stoff, effekte));
}

/** Nur der Kantensaum, ohne Treffer und Frost: auch für geteilte und instanzierte Stoffe. */
export function ruesteSaum(ziel: FigurZiel): void {
  jedenStoff(ziel, (stoff) => ruesten(stoff, null));
}
