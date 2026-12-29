import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Fog, Mesh, ShaderMaterial } from 'three';
import { GIPFEL } from '../geo/bodensee';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { valueNoise } from '../rng';

/*
 * Die fernen Alpen hinter dem Bodensee: zwei Bergketten mit Schnee als reine Kulisse, hinter dem begehbaren und
 * gezeichneten Land. Sie nehmen nur etwas Dunst in der Farbe des Himmelsnebels an, damit man sie auch bei kurzer Sicht
 * sieht (ein Zeichenaufruf, rund tausend Dreiecke).
 */

const FELS = new Color('#5d6b7d');
const HANG = new Color('#4c6154');
const SCHNEE = new Color('#eef3f8');

/** Eine Kette: Abstand nach Süden, Höhe und wie viel Dunst sie trägt. */
const KETTEN = [
  { z: 4180, hoch: 330, spitz: 200, seed: 9201, dunst: 0.32 },
  { z: 4420, hoch: 500, spitz: 280, seed: 9202, dunst: 0.55 },
] as const;

function baue(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const dunst: number[] = [];
  const punkt = (x: number, y: number, z: number, farbe: Color, d: number): void => {
    positions.push(x, y, z);
    colors.push(farbe.r, farbe.g, farbe.b);
    dunst.push(d);
  };
  for (const k of KETTEN) {
    const kamm = (x: number): number => {
      const zacken = Math.abs(valueNoise(k.seed, x, 0, 260) - 0.5) * 2;
      let y = k.hoch * (0.55 + 0.45 * valueNoise(k.seed + 1, x, 0, 900)) + k.spitz * (zacken - 0.35);
      // Der Säntis überragt die vordere Kette.
      if (k === KETTEN[0]) y = Math.max(y, 560 * (1 - Math.abs(x - GIPFEL[0].x) / 520));
      return Math.max(90, y);
    };
    for (let x = -3900; x < 3900; x += 60) {
      const [a, b] = [kamm(x), kamm(x + 60)];
      // Drei Bänder: bewaldeter Fuß, Fels, Schnee ab der Schneegrenze.
      const baender = [
        { von: 0, bis: 0.35, unten: HANG, oben: HANG },
        { von: 0.35, bis: 0.66, unten: FELS, oben: FELS },
        { von: 0.66, bis: 1, unten: SCHNEE, oben: SCHNEE },
      ];
      for (const band of baender) {
        // Nur das unterste Band reicht in den Boden; die anderen stoßen nur aneinander, sonst flimmert es.
        const ya = [a * band.von - (band.von === 0 ? 40 : 0), a * band.bis] as const;
        const yb = [b * band.von - (band.von === 0 ? 40 : 0), b * band.bis] as const;
        punkt(x, ya[0], k.z, band.unten, k.dunst);
        punkt(x + 60, yb[0], k.z, band.unten, k.dunst);
        punkt(x, ya[1], k.z, band.oben, k.dunst);
        punkt(x + 60, yb[0], k.z, band.unten, k.dunst);
        punkt(x + 60, yb[1], k.z, band.oben, k.dunst);
        punkt(x, ya[1], k.z, band.oben, k.dunst);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geo.setAttribute('aDunst', new BufferAttribute(new Float32Array(dunst), 1));
  geo.computeBoundingSphere();
  return geo;
}

export function Alpen() {
  const mesh = useMemo(() => {
    if (!NEUE_LANDSCHAFT) return null;
    const material = new ShaderMaterial({
      uniforms: { uNebel: { value: new Color('#cde0f4') } },
      vertexColors: true,
      side: DoubleSide,
      vertexShader: `attribute float aDunst;
varying vec3 vFarbe;
varying float vDunst;
void main() {
  vFarbe = color;
  vDunst = aDunst;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: `uniform vec3 uNebel;
varying vec3 vFarbe;
varying float vDunst;
void main() {
  gl_FragColor = vec4(mix(vFarbe, uNebel, vDunst), 1.0);
  #include <colorspace_fragment>
}`,
    });
    return new Mesh(baue(), material);
  }, []);
  useEffect(
    () => () => {
      mesh?.geometry.dispose();
      (mesh?.material as ShaderMaterial | undefined)?.dispose();
    },
    [mesh],
  );
  useFrame(({ scene }) => {
    if (mesh && scene.fog instanceof Fog) (mesh.material as ShaderMaterial).uniforms.uNebel!.value.copy(scene.fog.color);
  });
  return mesh && <primitive object={mesh} />;
}
