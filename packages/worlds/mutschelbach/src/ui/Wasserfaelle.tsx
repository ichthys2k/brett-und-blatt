import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Object3D, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { WASSERFAELLE, wandZ } from '../geo/tafelberge';
import type { Relief } from '../relief';
import { hash2 } from '../rng';

/*
 * Wasserfälle und Wolken der Tafelberge: je Fall ein Band, das der Wand folgt, mit ziehenden Streifen, Gischt am Fuß und
 * ein Wolkenkranz um die Gipfel. Reine Zierde, ohne Kollision.
 */

const BREIT = 16;

/*
 * Wasser und Gischt verlieren sich im Dunst: Bis zur ersten Entfernung (Meter) sind sie ganz zu sehen, ab der zweiten gar
 * nicht mehr. Ohne das leuchten sie als weiße Striche vom anderen Ende der Karte.
 */
const SICHT = [260, 620] as const;
const VERBLASSEN = `(1.0 - smoothstep(${SICHT[0].toFixed(1)}, ${SICHT[1].toFixed(1)}, vFogDepth))`;

/** Das Band eines Wasserfalls: dem Relief von der Kante bis zum Fuß nach, ein Stück vor der Wand. */
function band(relief: Pick<Relief, 'y'>, x: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const fuss = wandZ(x);
  const punkte: [number, number][] = [];
  for (let w = 46; w >= -6; w -= 2) punkte.push([fuss - w, relief.y(x, fuss - w)]);
  let lauf = 0;
  for (let i = 0; i + 1 < punkte.length; i += 1) {
    const [za, ya] = punkte[i]!;
    const [zb, yb] = punkte[i + 1]!;
    const laenge = Math.hypot(zb - za, yb - ya);
    const ecke = (z: number, y: number, s: number, u: number): void => {
      positions.push(x + s * BREIT * 0.5, y + 1.6, z + 1.2);
      uvs.push(u, s < 0 ? 0 : 1);
    };
    ecke(za, ya, -1, lauf);
    ecke(za, ya, 1, lauf);
    ecke(zb, yb, -1, lauf + laenge);
    ecke(za, ya, 1, lauf);
    ecke(zb, yb, 1, lauf + laenge);
    ecke(zb, yb, -1, lauf + laenge);
    lauf += laenge;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.computeBoundingSphere();
  return geo;
}

function baue(relief: Pick<Relief, 'y'>): { gruppe: Group; wasser: ShaderMaterial; raeumen: () => void } {
  const gruppe = new Group();
  const wasser = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog, { uZeit: { value: 0 } }]),
    vertexShader: `varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `uniform float uZeit;
varying vec2 vUv;
#include <fog_pars_fragment>
void main() {
  float spur = floor(vUv.y * 9.0);
  float zug = fract(vUv.x * 0.05 - uZeit * (0.5 + 0.13 * mod(spur * 7.0, 5.0)) + spur * 0.37);
  float hell = 0.55 + 0.45 * smoothstep(0.0, 0.6, zug);
  float rand = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
  gl_FragColor = vec4(mix(vec3(0.62, 0.79, 0.9), vec3(0.97), hell), rand * 0.92);
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.a *= ${VERBLASSEN};
}`,
  });
  const puff = new IcosahedronGeometry(1, 1);
  const gischt = new MeshLambertMaterial({ color: '#f4f8fb', transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending });
  gischt.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>\n  gl_FragColor.a *= ${VERBLASSEN};`);
  };
  gischt.customProgramCacheKey = () => 'wasserfall-gischt';
  const wolke = new MeshLambertMaterial({ color: '#f4f6fa', transparent: true, opacity: 0.72, depthWrite: false });
  const geos: BufferGeometry[] = [puff];
  // Alle Ballen eines Stoffs in einem Zeichenaufruf.
  const ballen = new Map<MeshLambertMaterial, Matrix4[]>([[gischt, []], [wolke, []]]);
  const lage = new Object3D();
  const setze = (m: MeshLambertMaterial, x: number, y: number, z: number, gx: number, gy: number, gz: number): void => {
    lage.position.set(x, y, z);
    lage.scale.set(gx, gy, gz);
    lage.updateMatrix();
    ballen.get(m)!.push(lage.matrix.clone());
  };
  WASSERFAELLE.forEach((x, n) => {
    const geo = band(relief, x);
    geos.push(geo);
    gruppe.add(new Mesh(geo, wasser));
    const z = wandZ(x) + 6;
    for (let i = 0; i < 4; i += 1) setze(gischt, x + (hash2(9311, n, i) - 0.5) * 22, relief.y(x, z) + 3 + 4 * hash2(9312, n, i), z + 4 * hash2(9313, n, i), 7, 5, 6);
  });
  for (let x = -2900, i = 0; x <= 2900; x += 190, i += 1) {
    const z = wandZ(x) - 70 - 90 * hash2(9314, i, 0);
    const y = relief.y(x, z) - 6 + 30 * hash2(9315, i, 1);
    for (let k = 0; k < 3; k += 1) setze(wolke, x + (k - 1) * 34, y - Math.abs(k - 1) * 4, z + 20 * hash2(9316, i, k), 44 - Math.abs(k - 1) * 14, 13 - Math.abs(k - 1) * 3, 26);
  }
  const netze = [...ballen].map(([stoff, lagen]) => {
    const netz = new InstancedMesh(puff, stoff, lagen.length);
    lagen.forEach((lagebild, i) => netz.setMatrixAt(i, lagebild));
    netz.computeBoundingSphere();
    gruppe.add(netz);
    return netz;
  });
  return {
    gruppe,
    wasser,
    raeumen: () => {
      for (const netz of netze) netz.dispose();
      for (const g of geos) g.dispose();
      wasser.dispose();
      gischt.dispose();
      wolke.dispose();
    },
  };
}

export function Wasserfaelle({ relief }: { relief: Pick<Relief, 'y'> }) {
  const bild = useMemo(() => (NEUE_LANDSCHAFT ? baue(relief) : null), [relief]);
  useEffect(() => () => bild?.raeumen(), [bild]);
  useFrame((_, dt) => {
    if (bild) bild.wasser.uniforms.uZeit!.value += Math.min(dt, 0.1);
  });
  return bild && <primitive object={bild.gruppe} />;
}
