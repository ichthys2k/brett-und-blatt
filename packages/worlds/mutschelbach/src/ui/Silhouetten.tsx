import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshLambertMaterial, Vector2 } from 'three';
import { fernStuecke, type FernFarbe, type FernSchicht } from '../silhouetten';
import { mitFernDunst } from './fernDunst';

const FARBEN: Readonly<Record<FernFarbe, string>> = { putz: '#e6dcc6', holz: '#a07c58', dach: '#b35a45', stein: '#b9b6ae', helm: '#8f4a43' };

/** Alle fernen Häuser als ein Netz (ein Zeichenaufruf); der Shader blendet aus, was gerade als echtes Haus dasteht. */
function baue(schichten: readonly FernSchicht[]): { mesh: Mesh; fokus: Vector2 } {
  const stuecke = fernStuecke(schichten);
  const punkte = stuecke.reduce((n, s) => n + s.dreiecke.length * 3, 0);
  const positions = new Float32Array(punkte * 3);
  const colors = new Float32Array(punkte * 3);
  const zellen = new Float32Array(punkte * 3);
  const farbe = new Color();
  const toene = new Map(Object.entries(FARBEN).map(([k, v]) => [k, new Color(v)]));
  let p = 0;
  for (const s of stuecke) {
    for (const d of s.dreiecke) {
      if (d.eigen) farbe.setRGB(d.eigen[0] / 255, d.eigen[1] / 255, d.eigen[2] / 255, 'srgb');
      else farbe.copy(toene.get(d.farbe)!);
      for (const ecke of [d.a, d.b, d.c]) {
        positions.set(ecke, p * 3);
        farbe.toArray(colors, p * 3);
        zellen.set([s.mitteX, s.mitteZ, s.reichweite], p * 3);
        p += 1;
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.setAttribute('aZelle', new BufferAttribute(zellen, 3));
  geo.computeVertexNormals();

  const fokus = new Vector2();
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFokus = { value: fokus };
    shader.vertexShader = `attribute vec3 aZelle;\nuniform vec2 uFokus;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
if (distance(aZelle.xy, uFokus) <= aZelle.z) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
    )}`;
  };
  material.customProgramCacheKey = () => 'mutschel-silhouetten';
  const mesh = new Mesh(geo, mitFernDunst(material));
  mesh.name = 'mutschel-silhouetten';
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  return { mesh, fokus };
}

export function Silhouetten({ schichten, focusRef }: { schichten: readonly FernSchicht[]; focusRef: RefObject<{ pos: readonly [number, number, number] }> }) {
  const { mesh, fokus } = useMemo(() => baue(schichten), [schichten]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
    },
    [mesh],
  );
  useFrame(() => {
    const at = focusRef.current;
    if (at) fokus.set(at.pos[0], at.pos[2]);
  });
  return <primitive object={mesh} />;
}
