import type { Material, Vector2 } from 'three';

/*
 * Weiches Überblenden an der Sichtgrenze: In einem Ringstreifen vor der Grenze werden Bildpunkte im Raster weggelassen,
 * draußen ganz. `gegenstueck` behält genau die übrigen Punkte (für Fern-Ersatz, der dort einblendet).
 */

/** Gemeinsames Raster im Bild (interleaved gradient noise). */
export const BLENDE_RASTER = /* glsl */ `float blendeRaster() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;

/** Breite des Ringstreifens in Metern. */
export const BLENDE_BREITE = 45;

export interface Blende {
  fokus: { value: Vector2 };
  /** Außenrand in Metern: Dahinter ist nichts mehr zu sehen. */
  grenze: { value: number };
}

export function mitBlende<T extends Material>(material: T, blende: Blende): T {
  const vorher = material.onBeforeCompile.bind(material);
  const schluessel = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    Object.assign(shader.uniforms, { uBlendeFokus: blende.fokus, uBlendeGrenze: blende.grenze });
    shader.vertexShader = `varying vec2 vBlendeOrt;\n${shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvBlendeOrt = (modelMatrix * vec4(transformed, 1.0)).xz;')}`;
    shader.fragmentShader = `uniform vec2 uBlendeFokus;\nuniform float uBlendeGrenze;\nvarying vec2 vBlendeOrt;\n${BLENDE_RASTER}\n${shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
if (blendeRaster() < (distance(vBlendeOrt, uBlendeFokus) - uBlendeGrenze) / ${BLENDE_BREITE.toFixed(1)} + 1.0) discard;`,
    )}`;
  };
  material.customProgramCacheKey = () => `${schluessel}|blende`;
  return material;
}
