/*
 * Der Himmel für Spiegelungen: gemeinsame Uniforms, die `Atmosphaere` je Bild schreibt (Tageszeit und Wetter), und der
 * passende GLSL-Baustein. Die Farben rechnen wie die Himmelskuppel (`atmosphaere/Himmel.tsx`), linear.
 * Welten ohne `Atmosphaere` nehmen `eigenerHimmel`: Dort stünde sonst der letzte Stand einer anderen Welt, auch eine Nacht.
 */
import { Color, Vector3 } from 'three';

export const HIMMEL_SPIEGEL = {
  uHimmelHorizont: { value: new Color('#bfe3f2') },
  /** Faktor je Kanal auf die Horizontfarbe am Zenit. */
  uHimmelZenit: { value: new Vector3(0.42, 0.66, 1) },
  /** 0 heiter bis 1 bedeckt. */
  uHimmelGrau: { value: 0 },
  /** Schein der Sonne; schwarz, wenn keine zu sehen ist. */
  uSonnenSchein: { value: new Color('#fff2cc') },
  uSonnenOrt: { value: new Vector3(0.3, 0.6, 0.74).normalize() },
  uMondOrt: { value: new Vector3(0, -1, 0) },
  /** Stärke des Mondglanzes (klare Nacht 1). */
  uMondGlanz: { value: 0 },
  /** Wie hell es ist (0…1): Damit leuchtet nachts nichts. */
  uHimmelLicht: { value: 1 },
};

/** Horizonthelligkeit (linear) eines klaren Tages. */
const TAG_HELL = 0.72;
/** So viel bleibt in tiefster Nacht, damit man die Dinge noch erkennt. */
export const NACHT_LICHT = 0.1;

export type HimmelUniforms = typeof HIMMEL_SPIEGEL;

/** Fester, heiterer Himmel einer Welt ohne `Atmosphaere`: Horizont in ihrer eigenen Himmelsfarbe, ein dunkler dunkelt das Wasser. */
export function eigenerHimmel(horizont: Color | string): HimmelUniforms {
  const farbe = new Color(horizont);
  return {
    uHimmelHorizont: { value: farbe },
    uHimmelZenit: { value: new Vector3(0.42, 0.66, 1) },
    uHimmelGrau: { value: 0 },
    uSonnenSchein: { value: new Color('#fff2cc') },
    uSonnenOrt: { value: new Vector3(0.3, 0.6, 0.74).normalize() },
    uMondOrt: { value: new Vector3(0, -1, 0) },
    uMondGlanz: { value: 0 },
    uHimmelLicht: { value: himmelLicht(farbe) },
  };
}

/** Helligkeit 0…1 aus der linearen Horizontfarbe. */
export function himmelLicht({ r, g, b }: { r: number; g: number; b: number }): number {
  const hell = 0.3 * r + 0.6 * g + 0.1 * b;
  return Math.min(1, Math.max(NACHT_LICHT, NACHT_LICHT + ((1 - NACHT_LICHT) * hell) / TAG_HELL));
}

/**
 * `stHimmel(richtung)`: Himmelsfarbe in eine Weltrichtung. `stSpiegelung(cos)`: Anteil der Spiegelung (Fresnel, für den
 * flachen Stil kräftiger als physikalisch). `stGlanz(gespiegelt, haerte)`: Farbe des Sonnen- bzw. Mondflecks.
 */
export const GLSL_HIMMEL = /* glsl */ `
uniform vec3 uHimmelHorizont;
uniform vec3 uHimmelZenit;
uniform float uHimmelGrau;
uniform vec3 uSonnenSchein;
uniform vec3 uSonnenOrt;
uniform vec3 uMondOrt;
uniform float uMondGlanz;
uniform float uHimmelLicht;

vec3 stHimmel(vec3 r) {
  vec3 oben = uHimmelHorizont * mix(uHimmelZenit, vec3(0.55, 0.6, 0.68), uHimmelGrau);
  return mix(uHimmelHorizont, oben, clamp(r.y * 2.2, 0.0, 1.0));
}
float stSpiegelung(float cosBlick) {
  float flach = 1.0 - clamp(cosBlick, 0.0, 1.0);
  return 0.06 + 0.82 * flach * flach * flach;
}
/* Kleine Flecken mit fester Kante statt eines weichen Scheins. */
vec3 stGlanz(vec3 r, float haerte) {
  float sonne = smoothstep(0.45, 0.6, pow(max(dot(r, uSonnenOrt), 0.0), haerte)) * step(0.0, uSonnenOrt.y) * (1.0 - uHimmelGrau);
  float mond = smoothstep(0.45, 0.6, pow(max(dot(r, uMondOrt), 0.0), haerte)) * step(0.0, uMondOrt.y) * uMondGlanz;
  return uSonnenSchein * sonne + vec3(0.11, 0.15, 0.27) * mond;
}
`;
