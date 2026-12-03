/**
 * Die Taverne (#339; T0 #907: Welt statt Tisch; T1 #908: richtige Taverne). Der Schankraum steht
 * fest in der Welt (`TavernRoom`, Raumplan in `world.ts`): Raumhülle mit CC0-Texturen, Kamin mit
 * Feuer, Wanduhr, Einrichtung aus der Modell-Leitung, Raumklang. Der Spieltisch (`GameTable`) dreht,
 * verschiebt und skaliert sich wie bisher. Stil nach docs/grafik/STILBIBEL.md: warmes Kerzenlicht,
 * Holzbraun, Gold; ohne Alkohol.
 */
import { useFrame } from '@react-three/fiber';
import { useXR } from '@react-three/xr';
import { Suspense, lazy, useRef } from 'react';
import type { Mesh, PointLight } from 'three';
import { woodTexture } from './text';
import { CHANDELIER, GAME_TABLE, type TableSpot } from '../world';
import { candleFlicker } from './tavern/flicker';
import { RoomShell } from './tavern/RoomShell';
import { Fire } from './tavern/Fire';
import { WallClock } from './tavern/WallClock';
import { EasterNest } from './tavern/EasterNest';
import { Ambience } from './tavern/Ambience';
import { StillToys } from './Toys';

// GLTF-Lader und meshopt-Decoder erst mit der Einrichtung laden (hält das Hauptpaket klein).
const Furnishings = lazy(() => import('./tavern/Furnishings'));
const GameChairs = lazy(() => import('./tavern/Furnishings').then((m) => ({ default: m.GameChairs })));

/** Mitte der Tischplatte (Meter). Der eigene Platz liegt Richtung +z, zum Betrachter hin. */
export const TABLE_CENTER = GAME_TABLE.center;
export const TABLE_RADIUS = GAME_TABLE.radius;

/** Kerze am Spieltisch mit eigenem flackerndem Punktlicht. */
function Candle({ position, phase }: { position: [number, number, number]; phase: number }) {
  const light = useRef<PointLight>(null);
  const flame = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const flicker = candleFlicker(clock.elapsedTime, phase);
    if (light.current) light.current.intensity = 1.6 * flicker;
    if (flame.current) flame.current.scale.y = flicker;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.045, 0.05, 0.012, 24]} />
        <meshStandardMaterial color="#b8892f" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.018, 0.02, 0.12, 16]} />
        <meshStandardMaterial color="#f3e7c9" roughness={0.8} />
      </mesh>
      <mesh ref={flame} position={[0, 0.145, 0]}>
        <coneGeometry args={[0.008, 0.03, 12]} />
        <meshBasicMaterial color="#ffcf6b" />
      </mesh>
      <pointLight ref={light} position={[0, 0.17, 0]} color="#ffb35c" intensity={1.6} distance={2.5} decay={2} />
    </group>
  );
}

/** Runder Holztisch mit Mittelfuß; `topOnly` zeigt nur die Platte (Mixed Reality). */
function RoundTable({ table, topOnly = false }: { table: TableSpot; topOnly?: boolean }) {
  const top = woodTexture();
  const [x, y, z] = table.center;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, y - table.top / 2, 0]} receiveShadow>
        <cylinderGeometry args={[table.radius, table.radius, table.top, 64]} />
        <meshStandardMaterial map={top} color="#a07850" roughness={0.6} />
      </mesh>
      {!topOnly && (
        <>
          <mesh position={[0, (y - table.top) / 2, 0]}>
            <cylinderGeometry args={[0.07, 0.1, y - table.top, 16]} />
            <meshStandardMaterial color="#3f2a18" />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.32, 0.36, 0.04, 32]} />
            <meshStandardMaterial color="#3f2a18" />
          </mesh>
        </>
      )}
    </group>
  );
}

/**
 * Der Schankraum in Weltkoordinaten. Lichter (Richtwert 4, siehe `perf.ts`): Kamin, Kronleuchter
 * und die zwei Kerzen am Spieltisch; Laternen leuchten nur selbst. In Mixed Reality (#369) nur das
 * Grundlicht und der Kronleuchter-Schein, die echte Umgebung bleibt über Passthrough sichtbar.
 */
export function TavernRoom() {
  const mixed = useXR((state) => state.mode) === 'immersive-ar';
  return (
    <group>
      <ambientLight color="#ffd9a8" intensity={0.18} />
      {/* Himmel kühl (Nacht durch die Fenster), Boden warm (Feuerschein) */}
      <hemisphereLight args={['#8a90b8', '#3a2010', 0.25]} />
      {/* Licht des Kronleuchters über dem Spieltisch, von oben wie in der Stilbibel */}
      <pointLight position={[CHANDELIER[0], CHANDELIER[1] - 0.7, CHANDELIER[2]]} color="#ffc27a" intensity={3.2} distance={7} decay={1.8} />
      {!mixed && (
        <>
          <RoomShell />
          <Fire />
          <EasterNest />
          <WallClock />
          <Ambience />
          <Suspense fallback={null}>
            <Furnishings />
          </Suspense>
          <StillToys />
        </>
      )}
    </group>
  );
}

/**
 * Der Spieltisch im Tischsystem (dreht und skaliert mit, #370, #387): Platte, Fuß, Kerzen und die
 * Stühle der anderen Plätze. In Mixed Reality (#369) nur Platte und Kerzen.
 */
export function GameTable({ chairs }: { chairs: { angle: number; mine: boolean }[] }) {
  const mixed = useXR((state) => state.mode) === 'immersive-ar';
  const [x, y, z] = GAME_TABLE.center;
  return (
    <group>
      <RoundTable table={GAME_TABLE} topOnly={mixed} />
      <Candle position={[x - 0.42, y, z - 0.3]} phase={0} />
      <Candle position={[x + 0.42, y, z - 0.3]} phase={2.1} />
      {!mixed && (
        <Suspense fallback={null}>
          <GameChairs angles={chairs.map((c) => c.angle)} />
        </Suspense>
      )}
    </group>
  );
}
