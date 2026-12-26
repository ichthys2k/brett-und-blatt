import type { Material } from 'three';

/*
 * Eigener, schwächerer Dunst für die Ferne (Probe): Bei klarer Sicht verblassen Gelände, Kulisse und Silhouetten am Ende
 * des Nebels nur zu etwa 70 % und bis in gut drei Kilometern zu rund 94 %. Bei dichtem Wetter (kurzer Nebel) gilt der
 * gewöhnliche Nebel. `?fern=0` schaltet zum Vergleich auf den alten Stand.
 */
export const FERNSICHT = typeof window === 'undefined' || !window.location.href.includes('fern=0');

const DUNST = /* glsl */ `#ifdef USE_FOG
  {
    float klar = clamp((fogFar - 600.0) / 400.0, 0.0, 1.0);
    float nah = smoothstep(fogNear, fogFar, vFogDepth) * (1.0 - 0.3 * klar);
    float weit = 0.24 * klar * smoothstep(fogFar, fogFar * 3.2, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, nah + weit);
  }
#endif`;

export function mitFernDunst<T extends Material>(material: T): T {
  if (!FERNSICHT) return material;
  const vorher = material.onBeforeCompile.bind(material);
  const schluessel = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', DUNST);
  };
  material.customProgramCacheKey = () => `${schluessel}|ferndunst`;
  return material;
}
