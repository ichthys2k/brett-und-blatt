/*
 * Grafik-Extras für „Sammelfieber“: Lichthöfe unter den Mutscheln, ein Leuchtfeuer um jeden Korb, Lichtsaum auf dem
 * Gebäck und blankes Eis. Rein optisch; in der Brille und bei „Sparsam“ aus, `?sfvschick=0` in der Adresse (auch hinter dem
 * `#`) schaltet ab. Je Sorte ein Zeichenaufruf.
 */
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, MeshBasicMaterial, type MeshLambertMaterial } from 'three';

export const sfvSchickGewuenscht = (adresse: string): boolean => !/[?&]sfvschick=0(?![0-9])/.test(adresse);

/** Gilt für diese Ansicht: nicht in der Brille, nicht bei „Sparsam“, nicht abgeschaltet. */
export function useSfvSchick(vr: boolean): boolean {
  const { sparsam } = useGrafik();
  return useMemo(() => !vr && !sparsam && sfvSchickGewuenscht(window.location.search + window.location.hash), [vr, sparsam]);
}

const SEGMENTE = 28;

/** Kreisringe mit Deckkraft je Ring: `ringe` als [Radius, Höhe, Deckkraft]; mehrere Bänder in einem Netz. */
function ringNetz(...baender: (readonly (readonly [number, number, number])[])[]): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  const reihe = SEGMENTE + 1;
  for (const ringe of baender) {
    const start = pos.length / 3;
    for (const [r, h, a] of ringe) {
      for (let i = 0; i <= SEGMENTE; i += 1) {
        const w = (i / SEGMENTE) * Math.PI * 2;
        pos.push(Math.cos(w) * r, h, Math.sin(w) * r);
        farbe.push(1, 1, 1, a);
      }
    }
    for (let k = 0; k < ringe.length - 1; k += 1) {
      for (let i = 0; i < SEGMENTE; i += 1) {
        const p = start + k * reihe + i;
        index.push(p, p + reihe, p + 1, p + 1, p + reihe, p + reihe + 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 4));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

/** Weicher Lichthof auf dem Boden, Radius 1. Deckend gemischt, damit man ihn auch auf Schnee sieht. */
export function hofNetz(): { geo: BufferGeometry; mat: MeshBasicMaterial } {
  return {
    geo: ringNetz([
      [0.001, 0, 0.3],
      [0.55, 0, 0.45],
      [0.75, 0, 0.9],
      [1, 0, 0],
    ]),
    mat: new MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }),
  };
}

/** Leuchtfeuer um einen Korb: Ring am Boden und eine zarte Säule darüber, Radius 1. */
export function feuerNetz(): { geo: BufferGeometry; mat: MeshBasicMaterial } {
  const geo = ringNetz(
    [
      [0.88, 0.02, 0],
      [0.98, 0.03, 0.6],
      [1.04, 0.03, 0.6],
      [1.18, 0.02, 0],
    ],
    [
      [1, 0, 0.16],
      [0.96, 1.1, 0.05],
      [0.9, 3.2, 0],
    ],
  );
  const mat = new MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, opacity: 0.8 });
  return { geo, mat };
}

/** Warmer Lichtsaum am Rand des Gebäcks, damit es sich vom Boden abhebt. */
export function mitGoldsaum(m: MeshLambertMaterial): MeshLambertMaterial {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{
  float saum = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
  totalEmissiveRadiance += vec3(1.0, 0.82, 0.35) * saum * 0.9;
}`,
    );
  };
  m.customProgramCacheKey = () => 'sfv-goldsaum';
  m.userData.glut = 1.5;
  return m;
}

/** Blankes Eis über den Eisfeldern: schräge Glanzbahnen, Risse aus Rauschen und heller Rand. */
export function eisStoff(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vEis;\nvarying vec2 vEisMass;\nvarying vec3 vEisOrt;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEis = uv;\nvEisMass = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));\nvEisOrt = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vEis;\nvarying vec2 vEisMass;\nvarying vec3 vEisOrt;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 p = vEisOrt.xz;
  float px = length(fwidth(p));
  /* Glanzbahnen wandern mit dem Blick, wie bei einer Spiegelung. */
  float lauf = p.x * 0.9 + p.y * 0.45 + (cameraPosition.x - p.x) * 0.25;
  float glanz = smoothstep(0.55, 1.0, sin(lauf * 1.7)) * 0.6 + smoothstep(0.85, 1.0, sin(lauf * 4.3 + 1.0)) * 0.4;
  vec2 q = p * 0.8 + 0.5 * vec2(sin(p.y * 1.7), sin(p.x * 1.3));
  float riss = (1.0 - smoothstep(0.0, 0.04 + px * 1.5, abs(sin(q.x * 2.1 + sin(q.y * 1.4)) + sin(q.y * 1.6)) * 0.5)) * (1.0 - smoothstep(0.05, 0.2, px));
  vec2 rand = min(vEis, 1.0 - vEis) * vEisMass;
  float kante = 1.0 - smoothstep(0.06, 0.06 + max(px, 0.02), min(rand.x, rand.y));
  diffuseColor.rgb = mix(vec3(0.55, 0.8, 0.93), vec3(1.0), clamp(glanz + riss * 0.7 + kante, 0.0, 1.0));
  diffuseColor.a = clamp(0.3 + glanz * 0.55 + riss * 0.35 + kante * 0.6, 0.0, 0.92);
}`,
      );
  };
  m.customProgramCacheKey = () => 'sfv-eis';
  return m;
}
