/*
 * Stoff-Zusätze der Probe `baum=neu` (`baum/`): Holz behält seine Farbe, nahes Laub bekommt gemalte Blatttupfer (nur aus
 * Rechnung, in Koordinaten der Form), und die grobe Fernform lässt die Bäume aus, die gerade fein gezeichnet werden.
 */
import { Vector2, type MeshStandardMaterial } from 'three';

/** Kreis um die Stelle der letzten Auswahl (`baumStufen.ts`), in dem die Fernform nichts zeichnet. */
export interface Loch {
  uLochMitte: { value: Vector2 };
  uLochWeit: { value: number };
}
export const neuesLoch = (): Loch => ({ uLochMitte: { value: new Vector2() }, uLochWeit: { value: 0 } });

export interface BaumStoffArt {
  /** Blatttupfer aus der Nähe. */
  muster?: boolean;
  loch?: Loch;
}

const TUPFER = /* glsl */ `
varying vec3 vBaum;
varying float vLaub;
float baumZufall(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float baumRauschen(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(baumZufall(i), baumZufall(i + vec3(1, 0, 0)), f.x), mix(baumZufall(i + vec3(0, 1, 0)), baumZufall(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(baumZufall(i + vec3(0, 0, 1)), baumZufall(i + vec3(1, 0, 1)), f.x), mix(baumZufall(i + vec3(0, 1, 1)), baumZufall(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`;

export function mitBaumFarbe<M extends MeshStandardMaterial>(m: M, { muster = false, loch }: BaumStoffArt = {}): M {
  const vorher = m.onBeforeCompile.bind(m);
  const schluessel = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    let kopf = 'attribute float aLeaf;\n';
    let farbe = '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  if (aLeaf < 0.5) vColor.rgb = color.rgb;\n#endif';
    if (muster) {
      kopf += 'varying vec3 vBaum;\nvarying float vLaub;\n';
      farbe += '\n  vBaum = position;\n  vLaub = aLeaf;';
      shader.fragmentShader = `${TUPFER}\n${shader.fragmentShader}`.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  {
    float nahe = vLaub * (1.0 - smoothstep(22.0, 40.0, length(vViewPosition)));
    if (nahe > 0.0) {
      // Leicht schräg gezogen, damit es wie hängende Blätter wirkt.
      vec3 p = vBaum * vec3(1.0, 1.35, 1.0) + vec3(0.0, vBaum.x * 0.5, 0.0);
      float a = baumRauschen(p * 7.0), b = baumRauschen(p * 15.0 + 3.1);
      float hell = smoothstep(0.54, 0.62, a * 0.55 + b * 0.45);
      float dunkel = smoothstep(0.42, 0.33, a * 0.45 + b * 0.55);
      diffuseColor.rgb *= 1.0 + nahe * (hell * vec3(0.34, 0.32, 0.12) - dunkel * 0.28);
    }
  }`,
      );
    }
    let ort = '#include <begin_vertex>';
    if (loch) {
      Object.assign(shader.uniforms, loch);
      kopf += 'uniform vec2 uLochMitte;\nuniform float uLochWeit;\n';
      ort += '\n  transformed *= step(uLochWeit, distance(uLochMitte, instanceMatrix[3].xz));';
    }
    shader.vertexShader = `${kopf}${shader.vertexShader}`.replace('#include <color_vertex>', farbe).replace('#include <begin_vertex>', ort);
  };
  m.customProgramCacheKey = () => `${schluessel()}|baum${muster ? '-muster' : ''}${loch ? '-loch' : ''}`;
  return m;
}
