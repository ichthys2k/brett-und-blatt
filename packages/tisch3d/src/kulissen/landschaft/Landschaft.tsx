/**
 * Kulisse „Miniatur-Landschaft“: eine Modellwelt mit echten Höhen (Hügel, Täler, Berge mit Schneekappen, Fluss in der
 * Schlucht, Straße mit Holzbrücke) aus Kenney-Teilen (CC0, vor allem Nature Kit). Sie beginnt unmittelbar am Spielfeld und
 * endet am Rand der runden Tischplatte. Anordnung und Höhenraster stehen in `gelaende.ts`; hier werden sie gezeichnet.
 * Alles instanziert (je Modell ein Zeichenaufruf), keine VR-Fassung.
 */
import { KenneyParts } from '@brett-und-blatt/kenney3d';
import { Suspense } from 'react';
import { TableBursts } from '../bausteine/Funken';
import type { Backdrop, BackdropCamera, BackdropProps, Footprint } from '../types';
import { LANDSCHAFT, LAND_FREE, LAND_PLATE, LAND_U } from './gelaende';

/** Freier Radius um das Spielfeld in Metern. */
export const LAND_FREE_RADIUS = LAND_FREE * LAND_U;

/** Die Landschaft wächst mit dem Spiel, damit sie unmittelbar ums Brett beginnt. */
export const landSpread = (footprint: Footprint): number => Math.max(1, footprint.radius / LAND_FREE_RADIUS);

export function landCamera(footprint: Footprint): BackdropCamera {
  const k = landSpread(footprint);
  return { polar: 0.8, radius: 1.7 * k, lookY: 0.04, lookZ: 0.0, minPolar: 0.3, maxPolar: 1.3, minRadius: 0.45 * k, maxRadius: 3 * k };
}

export function Landschaft({ spec, footprint, worldScale = 1, yOffset = 0 }: BackdropProps) {
  const s = Math.max(0.1, worldScale);
  const env = s * landSpread(footprint);
  const extent = (LAND_PLATE + 1) * LAND_U;
  return (
    <>
      <color attach="background" args={['#bfe0f5']} />
      <fog attach="fog" args={['#bfe0f5', 2.2 * env, 6 * env]} />
      <hemisphereLight args={['#e6f2ff', '#a9b38a', 1.3]} />
      <group position={[0, yOffset, 0]} scale={env}>
        <directionalLight
          position={[0.7, 1.7, 0.9]}
          intensity={2.2}
          color="#fff2d6"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-extent}
          shadow-camera-right={extent}
          shadow-camera-top={extent}
          shadow-camera-bottom={-extent}
          shadow-camera-near={0.2}
          shadow-camera-far={4}
          shadow-bias={-0.0004}
          shadow-normalBias={0.004}
        />
        <group scale={LAND_U}>
          {/* Tischplatte und Holzrahmen der Landschaft, in u */}
          <mesh position={[0, -2.25, 0]} receiveShadow>
            <cylinderGeometry args={[LAND_PLATE + 1.1, LAND_PLATE + 1.1, 0.7, 64]} />
            <meshStandardMaterial color="#6b4a2e" roughness={0.85} />
          </mesh>
          <mesh position={[0, -1.75, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <torusGeometry args={[LAND_PLATE + 0.55, 0.42, 12, 96]} />
            <meshStandardMaterial color="#7a5434" roughness={0.8} />
          </mesh>
          {/* Wasserfarbe unter den durchscheinenden Wasserkacheln des Flusses (Flussbett liegt bei y = −0,5 u) */}
          <mesh position={[0, -0.97, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[LAND_PLATE - 0.2, 64]} />
            <meshStandardMaterial color="#3a9be0" roughness={0.3} />
          </mesh>
          <Suspense fallback={null}>
            <KenneyParts placements={LANDSCHAFT} castShadow receiveShadow />
          </Suspense>
        </group>
      </group>
      <group position={[0, yOffset, 0]} scale={s}>
        <TableBursts spec={spec} />
      </group>
    </>
  );
}

export const landschaft: Backdrop = {
  id: 'landschaft',
  name: 'Miniatur-Landschaft',
  description: 'Eine Miniaturwelt mit Hügeln, Tälern, schneebedeckten Bergen, Fluss, Straße und Brücke aus Kenney-Teilen, die gleich am Spielfeld beginnt.',
  kinds: ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf'],
  camera: landCamera,
  budget: { pointLights: 0 },
  Component: Landschaft,
};
