/*
 * Wind an den Kenney-Teilen: Bäume, Halme, Blumen und Fahnen wiegen sich im Netz selbst, ohne Arbeit je Bild auf dem
 * Rechner. Jede Ecke bekommt beim Zusammenfassen ihren Ausschlag in Metern (`aWiegen`, unten 0), die Grafikkarte verschiebt
 * sie mit dem Wind. Solange niemand `KENNEY_WIND` schreibt, steht alles still.
 */
import { Vector2, type Material } from 'three';

/** `uWind`: Richtung mal Stärke (0 = still, 1 = stürmisch); `uWindZeit` in Sekunden. */
export const KENNEY_WIND = { uWind: { value: new Vector2() }, uWindZeit: { value: 0 } };

export interface Wiegen {
  /** Ausschlag an der Spitze als Anteil der Höhe, bei Stärke 1. */
  anteil: number;
  /** Höchster Ausschlag in Metern. */
  hoechstens: number;
  /** Fahnen: Der Ausschlag wächst mit dem Abstand vom Mast statt mit der Höhe. */
  tuch?: boolean;
}

const BAUM: Wiegen = { anteil: 0.03, hoechstens: 0.3 };
const STRAUCH: Wiegen = { anteil: 0.06, hoechstens: 0.12 };
const HALM: Wiegen = { anteil: 0.22, hoechstens: 0.18 };
const FAHNE: Wiegen = { anteil: 0.18, hoechstens: 0.35, tuch: true };

/** Ob und wie sich ein Modell im Wind bewegt, nach seinem Namen. */
export function wiegenVon(model: string): Wiegen | null {
  if (/^block-|log|trunk|unit-|dirt|pot/.test(model)) return null;
  if (/^flag|-flag$/.test(model)) return FAHNE;
  if (/^(tree|palm)|^crops_bamboo/.test(model)) return BAUM;
  if (/^plant_bush/.test(model)) return STRAUCH;
  if (/^(grass($|_|-plant|-forest)|flower|crops_|plant_flat)/.test(model)) return HALM;
  return null;
}

const GLSL_KOPF = /* glsl */ `
uniform vec2 uWind;
uniform float uWindZeit;
vec3 windVersatz(vec3 p, float a) {
  float welle = sin(uWindZeit * 2.1 - dot(p.xz, vec2(0.31, 0.23)));
  float zittern = sin(uWindZeit * 5.3 + p.x * 1.7 + p.z * 1.3 + p.y * 2.0);
  vec2 v = uWind * (0.7 + 0.45 * welle) + vec2(-uWind.y, uWind.x) * zittern * 0.18;
  return vec3(v.x, 0.0, v.y) * a;
}`;

/** Hängt das Wiegen an ein Netz-Material (nach schon vorhandenen Anpassungen). */
export function mitWind<M extends Material>(material: M): M {
  const vorher = material.onBeforeCompile.bind(material);
  const schluessel = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    Object.assign(shader.uniforms, KENNEY_WIND);
    shader.vertexShader = `attribute float aWiegen;\n${GLSL_KOPF}\n` + shader.vertexShader.replace('#include <project_vertex>', 'if (aWiegen > 0.0) transformed += windVersatz(transformed, aWiegen);\n#include <project_vertex>');
  };
  material.customProgramCacheKey = () => `${schluessel}|wind`;
  return material;
}

/** Dasselbe für die Tuschekontur (`LineMaterial`), damit die Linien am Baum bleiben. */
export function mitWindKontur<M extends Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, KENNEY_WIND);
    shader.vertexShader =
      `attribute float instanceWiegenStart;\nattribute float instanceWiegenEnd;\n${GLSL_KOPF}\n` +
      shader.vertexShader
        .replace('vec4( instanceStart, 1.0 )', 'vec4( instanceStart + windVersatz( instanceStart, instanceWiegenStart ), 1.0 )')
        .replace('vec4( instanceEnd, 1.0 )', 'vec4( instanceEnd + windVersatz( instanceEnd, instanceWiegenEnd ), 1.0 )');
  };
  material.customProgramCacheKey = () => 'kontur-wind';
  return material;
}
