import { BLENDE_BREITE, BLENDE_RASTER } from '@brett-und-blatt/kenney3d';
import { himmelBei, STIMMUNG_STANDARD, type Stimmung } from '@brett-und-blatt/weltbau';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Fog, Mesh, MeshLambertMaterial, Points, ShaderMaterial, Vector2 } from 'three';
import { fernDreiecke, fernFenster, type FernFarbe, type FernSchicht } from '../silhouetten';
import { mitFernDunst } from './fernDunst';

const FARBEN: Readonly<Record<FernFarbe, string>> = { putz: '#e6dcc6', holz: '#a07c58', dach: '#b35a45', stein: '#b9b6ae', helm: '#8f4a43', fels: '#7c9a68' };

/** Alle fernen Häuser als ein Netz (ein Zeichenaufruf); der Shader blendet sie dort ein, wo die echten im Raster gehen. */
function baue(schichten: readonly FernSchicht[], fokus: Vector2): Mesh {
  const stuecke = schichten.map((s) => ({ sicht: s.sicht, dreiecke: fernDreiecke(s.teile) }));
  const punkte = stuecke.reduce((n, s) => n + s.dreiecke.length * 3, 0);
  const positions = new Float32Array(punkte * 3);
  const colors = new Float32Array(punkte * 3);
  const grenzen = new Float32Array(punkte);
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
        grenzen[p] = s.sicht;
        p += 1;
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.setAttribute('aGrenze', new BufferAttribute(grenzen, 1));
  geo.computeVertexNormals();

  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFokus = { value: fokus };
    shader.vertexShader = `attribute float aGrenze;\nuniform vec2 uFokus;\nvarying float vBlende;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
vBlende = (distance(position.xz, uFokus) - aGrenze) / ${BLENDE_BREITE.toFixed(1)} + 1.0;`,
    )}`;
    // Dreiecke ganz in der Nähe fallen so vollständig weg; im Ringstreifen bleiben die Punkte, die den echten Häusern fehlen.
    shader.fragmentShader = `varying float vBlende;\n${BLENDE_RASTER}\n${shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif (blendeRaster() >= vBlende) discard;',
    )}`;
  };
  material.customProgramCacheKey = () => 'mutschel-silhouetten';
  const mesh = new Mesh(geo, mitFernDunst(material));
  mesh.name = 'mutschel-silhouetten';
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  return mesh;
}

/** Warme Lichtpunkte an einem Teil der Fenster, nur nachts (ein Zeichenaufruf). */
function baueLichter(schichten: readonly FernSchicht[], fokus: Vector2): Points<BufferGeometry, ShaderMaterial> {
  const orte = schichten.flatMap((s) => fernFenster(s.teile));
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(orte.flat()), 3));
  const material = new ShaderMaterial({
    uniforms: { uFokus: { value: fokus }, uNacht: { value: 0 }, uWeit: { value: 1000 }, uGroesse: { value: 3 } },
    vertexShader: `uniform vec2 uFokus; uniform float uNacht; uniform float uWeit; uniform float uGroesse; varying float vStaerke;
void main() {
  float d = distance(position.xz, uFokus);
  vStaerke = uNacht * smoothstep(50.0, 110.0, d) * (1.0 - smoothstep(uWeit, uWeit * 3.2, d));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Ein Stück zur Kamera, damit die Wand den Punkt nicht verschluckt.
  mv.xyz *= max(0.0, 1.0 - 2.0 / max(length(mv.xyz), 2.0));
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vStaerke > 0.01 ? uGroesse : 0.0;
}`,
    fragmentShader: `varying float vStaerke;
void main() {
  if (vStaerke <= 0.01) discard;
  gl_FragColor = vec4(1.0, 0.72, 0.32, vStaerke);
}`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(geo, material);
  points.name = 'mutschel-fernlichter';
  points.frustumCulled = false;
  return points;
}

export function Silhouetten({ schichten, focusRef, stimmung }: { schichten: readonly FernSchicht[]; focusRef: RefObject<{ pos: readonly [number, number, number] }>; stimmung?: Stimmung }) {
  const fokus = useMemo(() => new Vector2(), []);
  const mesh = useMemo(() => baue(schichten, fokus), [schichten, fokus]);
  const lichter = useMemo(() => baueLichter(schichten, fokus), [schichten, fokus]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
    },
    [mesh],
  );
  useEffect(
    () => () => {
      lichter.geometry.dispose();
      lichter.material.dispose();
    },
    [lichter],
  );
  const dpr = useThree((s) => s.viewport.dpr);
  const naechste = useRef(0);
  useFrame(({ scene }) => {
    const at = focusRef.current;
    if (at) fokus.set(at.pos[0], at.pos[2]);
    const u = lichter.material.uniforms;
    u.uGroesse!.value = 2.5 * dpr;
    if (scene.fog instanceof Fog) u.uWeit!.value = scene.fog.far;
    const jetzt = Date.now();
    if (jetzt < naechste.current) return;
    naechste.current = jetzt + 1000;
    // So dunkel wie die Sterne hell sind: in der Dämmerung schwach, nachts voll.
    u.uNacht!.value = Math.min(1, himmelBei((stimmung ?? STIMMUNG_STANDARD).zeit, { wolken: 0, regen: 0, schnee: 0, nebel: 0, sand: 0 }, jetzt).sterne * 1.4);
    lichter.visible = u.uNacht!.value > 0.01;
  });
  return (
    <>
      <primitive object={mesh} />
      <primitive object={lichter} />
    </>
  );
}
