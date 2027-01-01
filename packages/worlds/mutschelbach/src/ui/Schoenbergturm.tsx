/*
 * Zeichnet den Schönbergturm bei Pfullingen (`schoenberg/bauen.ts`): außen ein Netz, das Innere (Stufen) nur aus der Nähe,
 * damit schwache Geräte aus der Ferne wenig zeichnen. Über der Tür steht der Name.
 */
import { mitWetter } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace, type Mesh } from 'three';
import type { Relief } from '../relief';
import { bauSchoenbergturm } from '../schoenberg/bauen';
import { M, SCHOENBERG, turmBoden } from '../schoenberg/plan';
import { fachwerkAtlas } from './fachwerkAtlas';
import { geometrie } from './Fachwerk';

/** Bis zu diesem Abstand (m) werden die Treppen gezeichnet. */
const INNEN_WEITE = 30;
const INNEN_WEITE_SPARSAM = 14;

function schild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9dfc4';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#33281f';
  g.font = 'bold 38px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Schönberg-Turm 793 m', 256, 34);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function Schoenbergturm({ relief, sparsam }: { relief: Relief; sparsam: boolean }) {
  const y = useMemo(() => turmBoden(relief), [relief]);
  const { aussen, innen, stoff, tafel } = useMemo(() => {
    const netze = bauSchoenbergturm(SCHOENBERG.x, y, SCHOENBERG.z);
    return {
      aussen: geometrie([netze.aussen]),
      innen: geometrie([netze.innen]),
      stoff: mitWetter(new MeshStandardMaterial({ map: fachwerkAtlas(), vertexColors: true, side: DoubleSide, roughness: 1 })),
      tafel: new MeshBasicMaterial({ map: schild() }),
    };
  }, [y]);
  useEffect(
    () => () => {
      aussen.dispose();
      innen.dispose();
      stoff.dispose();
      tafel.map?.dispose();
      tafel.dispose();
    },
    [aussen, innen, stoff, tafel],
  );
  const drin = useRef<Mesh>(null);
  useFrame(({ camera }) => {
    if (drin.current) drin.current.visible = Math.hypot(camera.position.x - SCHOENBERG.x, camera.position.z - SCHOENBERG.z) < (sparsam ? INNEN_WEITE_SPARSAM : INNEN_WEITE);
  });
  return (
    <group name="schoenbergturm">
      <mesh geometry={aussen} material={stoff} castShadow receiveShadow />
      <mesh ref={drin} geometry={innen} material={stoff} receiveShadow />
      <mesh position={[SCHOENBERG.x, y + 2.65, SCHOENBERG.z + M.vorn + 0.125]} material={tafel}>
        <planeGeometry args={[2.4, 0.3]} />
      </mesh>
    </group>
  );
}
