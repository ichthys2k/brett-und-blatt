import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Vector3, Vector4 } from 'three';
import { KULISSE, kulissenPunkt } from '../gelaende';
import { ECHAZ, NECKAR, NECKAR_BREITER } from '../geografie';
import { WASSER_Y, type Relief } from '../relief';

/*
 * Die grobe Kulisse hinter den Gelände-Kacheln: ein einziges Netz (ein Zeichenaufruf) über die ganze Welt, das innerhalb
 * der geladenen Kacheln ausgespart bleibt. Flüsse zeichnet der Shader als durchgehende Bänder. Aufgebaut wird es
 * nebenbei, ein paar Millisekunden je Bild.
 */

const BUDGET_MS = 3;
/** Sichtbare halbe Breite der Echaz in Metern. */
const FLUSS_HALB = 7;

const strecken = (linie: readonly (readonly [number, number])[]): Vector4[] => linie.slice(1).map(([x, z], i) => new Vector4(linie[i]![0], linie[i]![1], x, z));

function stoff(ort: Vector3): MeshLambertMaterial {
  const echaz = strecken(ECHAZ);
  const fluesse = [...echaz, ...strecken(NECKAR)];
  const material = new MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOrt = { value: ort };
    shader.uniforms.uFluss = { value: fluesse };
    shader.uniforms.uWasser = { value: new Color('#4688ad') };
    shader.vertexShader = `varying vec2 vKulisse;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKulisse = position.xz;')}`;
    shader.fragmentShader = `uniform vec3 uOrt;
uniform vec4 uFluss[${fluesse.length}];
uniform vec3 uWasser;
varying vec2 vKulisse;
${shader.fragmentShader.replace(
  '#include <color_fragment>',
  `#include <color_fragment>
if (distance(vKulisse, uOrt.xy) < uOrt.z) discard;
for (int i = 0; i < ${fluesse.length}; i++) {
  vec2 a = uFluss[i].xy;
  vec2 ab = uFluss[i].zw - a;
  float t = clamp(dot(vKulisse - a, ab) / dot(ab, ab), 0.0, 1.0);
  if (distance(vKulisse, a + ab * t) < (i < ${echaz.length} ? ${FLUSS_HALB.toFixed(1)} : ${(FLUSS_HALB + NECKAR_BREITER).toFixed(1)})) diffuseColor.rgb = uWasser;
}`,
)}`;
  };
  return material;
}

/** `zeige(x, z, r)`: Im Umkreis `r` um `(x, z)` liegen Kacheln, dort bleibt die Kulisse weg. */
export function useKulisse(relief: Relief, seed: number, an: boolean): { mesh: Mesh | null; zeige: (x: number, z: number, r: number) => void } {
  const [mesh, setMesh] = useState<Mesh | null>(null);
  const bau = useMemo(() => {
    const n = (2 * KULISSE.halb) / KULISSE.schritt;
    return { n, zeile: 0, ort: new Vector3(), positions: new Float32Array((n + 1) ** 2 * 3), colors: new Float32Array((n + 1) ** 2 * 3) };
  }, [relief, seed]);

  useEffect(
    () => () => {
      mesh?.geometry.dispose();
      (mesh?.material as MeshLambertMaterial | undefined)?.dispose();
    },
    [mesh],
  );

  useFrame(() => {
    const { n, positions, colors } = bau;
    if (!an || bau.zeile > n) return;
    const start = performance.now();
    while (bau.zeile <= n && performance.now() - start < BUDGET_MS) {
      const z = -KULISSE.halb + bau.zeile * KULISSE.schritt;
      for (let i = 0; i <= n; i += 1) {
        const x = -KULISSE.halb + i * KULISSE.schritt;
        const p = bau.zeile * (n + 1) + i;
        const { y, farbe } = kulissenPunkt(relief, seed, x, z);
        positions.set([x, y, z], p * 3);
        colors.set(farbe, p * 3);
      }
      bau.zeile += 1;
    }
    if (bau.zeile <= n) return;
    const indices: number[] = [];
    // Dreiecke, die ganz unter Wasser liegen, spart sich die Grafikkarte.
    const tri = (a: number, b: number, c: number): void => {
      if ([a, b, c].some((p) => positions[p * 3 + 1]! > WASSER_Y)) indices.push(a, b, c);
    };
    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const p = j * (n + 1) + i;
        tri(p, p + n + 1, p + 1);
        tri(p + 1, p + n + 1, p + n + 2);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('color', new BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    setMesh(new Mesh(geo, stoff(bau.ort)));
  });

  return { mesh: an ? mesh : null, zeige: (x, z, r) => bau.ort.set(x, z, r) };
}
