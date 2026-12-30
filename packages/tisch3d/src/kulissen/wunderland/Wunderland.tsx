/**
 * Kulisse „Miniatur-Wunderland“: eine Modellwelt nur aus Kenney-Teilen (CC0) rund um den Tisch – Ringstraße mit Autos,
 * Eisenbahn mit Zug, Skyline und Berge hinten, Bauernhof rechts, Hafen mit Schiffen links, Wiese mit Zeltplatz vorn.
 * Anordnung und Wege stehen in `layout.ts`; hier werden sie gezeichnet und die beweglichen Teile animiert.
 * Alles instanziert (je Modell ein Zeichenaufruf); Tipp auf den Zug ruft `onInteract`. Keine VR-Fassung.
 */
import { KenneyParts } from '@brett-und-blatt/kenney3d';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useRef } from 'react';
import type { Group } from 'three';
import { reducedMotion } from '../bausteine/licht';
import { TableBursts } from '../bausteine/Funken';
import type { Backdrop, BackdropCamera, BackdropProps, Footprint } from '../types';
import {
  CAR_PATH_INNER,
  CAR_PATH_OUTER,
  HARBOR_SHIPS,
  TRAFFIC,
  TRAIN_CARS,
  TRAIN_GAP,
  TRAIN_PATH,
  TRAIN_SPEED,
  WUNDERLAND_STATIC,
  WUNDER_CAR_KIT,
  WUNDER_HALF,
  WUNDER_PLAZA,
  WUNDER_U,
  WUNDER_WATER,
} from './layout';
import { Stoff } from '../../stoff';

/** Drehung der Modelle gegenüber der Fahrtrichtung (Kenney zeigt je nach Paket mit +z oder −z nach vorn). */
const TRAIN_FRONT = 0;
const CAR_FRONT = 0;
const SHIP_FRONT = 0;

const single = (kit: string, model: string, scale: number): KenneyPlacement[] => [{ kit, model, pos: [0, 0, 0], scale }];
const TRAIN_PARTS = TRAIN_CARS.map((c) => single(c.kit, c.model, c.scale));
const CAR_PARTS = TRAFFIC.map((c) => single(WUNDER_CAR_KIT, c.model, c.scale));
const SHIP_PARTS = HARBOR_SHIPS.map((c) => single(c.kit, c.model, c.scale));

/** Freier Platz um den Tisch in Metern. */
export const WUNDER_FREE_RADIUS = WUNDER_PLAZA * WUNDER_U;

/** Die Welt wächst mit dem Spiel, damit der Platz unter großen Brettern reicht. */
export const wunderSpread = (footprint: Footprint): number => Math.max(1, footprint.radius / WUNDER_FREE_RADIUS);

export function wunderCamera(footprint: Footprint): BackdropCamera {
  const k = wunderSpread(footprint);
  return { polar: 0.85, radius: 3.2 * k, lookY: 0.02, lookZ: 0.05, minPolar: 0.3, maxPolar: 1.35, minRadius: 0.5 * k, maxRadius: 4 * k };
}

function Train({ onInteract }: { onInteract?: () => void }) {
  const refs = useRef<Array<Group | null>>([]);
  const still = useRef(reducedMotion());
  useFrame(({ clock }) => {
    const base = still.current ? 3 : clock.elapsedTime * TRAIN_SPEED;
    TRAIN_CARS.forEach((_, i) => {
      const g = refs.current[i];
      if (!g) return;
      const p = TRAIN_PATH.at(base - i * TRAIN_GAP);
      g.position.set(p.x, 0.1, p.z);
      g.rotation.y = p.heading + TRAIN_FRONT;
    });
  });
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onInteract?.();
      }}
    >
      {TRAIN_PARTS.map((parts, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)}>
          <KenneyParts placements={parts} castShadow receiveShadow />
        </group>
      ))}
    </group>
  );
}

function Traffic() {
  const refs = useRef<Array<Group | null>>([]);
  const still = useRef(reducedMotion());
  useFrame(({ clock }) => {
    const t = still.current ? 0 : clock.elapsedTime;
    TRAFFIC.forEach((c, i) => {
      const g = refs.current[i];
      if (!g) return;
      const path = c.path === 'inner' ? CAR_PATH_INNER : CAR_PATH_OUTER;
      const p = path.at(c.offset + t * c.speed);
      g.position.set(p.x, 0.02, p.z);
      g.rotation.y = p.heading + CAR_FRONT;
    });
  });
  return (
    <>
      {CAR_PARTS.map((parts, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)}>
          <KenneyParts placements={parts} castShadow receiveShadow />
        </group>
      ))}
    </>
  );
}

function Harbor() {
  const refs = useRef<Array<Group | null>>([]);
  const still = useRef(reducedMotion());
  useFrame(({ clock }) => {
    const t = still.current ? 0 : clock.elapsedTime;
    HARBOR_SHIPS.forEach((s, i) => {
      const g = refs.current[i];
      if (!g) return;
      const [a, b] = s.z;
      const span = b - a;
      // Hin und zurück (Dreieckswelle), vor den Wenden langsam durch Glättung.
      const u = ((t * s.speed + s.phase) / span) % 2;
      const f = u < 1 ? u : 2 - u;
      const eased = f * f * (3 - 2 * f);
      g.position.set(s.x, 0.1 + Math.sin(t * 1.6 + s.phase) * 0.025, a + span * eased);
      g.rotation.set(Math.sin(t * 1.2 + s.phase) * 0.03, (u < 1 ? 0 : Math.PI) + SHIP_FRONT, Math.sin(t * 1.4 + s.phase) * 0.04);
    });
  });
  return (
    <>
      {SHIP_PARTS.map((parts, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)}>
          <KenneyParts placements={parts} castShadow receiveShadow />
        </group>
      ))}
    </>
  );
}

export function Wunderland({ spec, footprint, onInteract, worldScale = 1, yOffset = 0 }: BackdropProps) {
  const s = Math.max(0.1, worldScale);
  const env = s * wunderSpread(footprint);
  const extent = WUNDER_HALF * WUNDER_U;
  useEffect(() => undefined, []);
  return (
    <>
      <color attach="background" args={['#b9ddf5']} />
      <fog attach="fog" args={['#b9ddf5', 2.4 * env, 6.5 * env]} />
      <hemisphereLight args={['#e6f2ff', '#8a9a6a', 1.15]} />
      <group position={[0, yOffset, 0]} scale={env}>
        <directionalLight
          position={[0.9, 2.1, 1.0]}
          intensity={2.1}
          color="#fff2d6"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-extent * 1.05}
          shadow-camera-right={extent * 1.05}
          shadow-camera-top={extent * 1.05}
          shadow-camera-bottom={-extent * 1.05}
          shadow-camera-near={0.2}
          shadow-camera-far={5}
          shadow-bias={-0.0006}
        />
        {/* Holzplatte der Anlage */}
        <mesh position={[0, -0.034, 0]} receiveShadow>
          <boxGeometry args={[extent * 2 + 0.08, 0.05, extent * 2 + 0.08]} />
          <Stoff color="#6b4a2e" roughness={0.85} />
        </mesh>
        <group position={[0, -0.004, 0]} scale={WUNDER_U}>
          {/* Wasser von Meer und See als Farbfläche, in u */}
          {WUNDER_WATER.map(([x, z, w, d], i) => (
            <mesh key={i} position={[x, -0.02, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[w, d]} />
              <Stoff color="#2a8fdc" roughness={0.35} />
            </mesh>
          ))}
          <Suspense fallback={null}>
            <KenneyParts placements={WUNDERLAND_STATIC} castShadow receiveShadow />
            <Train onInteract={onInteract} />
            <Traffic />
            <Harbor />
          </Suspense>
        </group>
      </group>
      <group position={[0, yOffset, 0]} scale={s}>
        <TableBursts spec={spec} />
      </group>
    </>
  );
}

export const wunderland: Backdrop = {
  id: 'wunderland',
  name: 'Miniatur-Wunderland',
  description: 'Eine Modellwelt nur aus Kenney-Teilen: Eisenbahn, Autos, Skyline, Berge, Bauernhof, Hafen mit Schiffen und Zeltplatz rund um den Tisch.',
  kinds: ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf'],
  camera: wunderCamera,
  budget: { pointLights: 0 },
  Component: Wunderland,
};
