/**
 * Die Taverne (#339, umgebaut in VR-Taverne T0 #907): Seit T0 steht der Schankraum fest in der
 * Welt (`TavernRoom`, Raumplan in `world.ts`), der Spieltisch ist ein eigenes Objekt
 * (`GameTable`), das sich wie bisher drehen, verschieben und in Mixed Reality skalieren lässt.
 * Stil nach docs/grafik/STILBIBEL.md: warmes Kerzenlicht, Holzbraun, Gold; ohne Alkohol.
 */
import { useFrame } from '@react-three/fiber';
import { useXR } from '@react-three/xr';
import { Suspense, lazy, useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, ConeGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, RepeatWrapping, Vector3, type BufferGeometry, type Mesh, type PointLight } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { woodTexture } from './text';
import { FIREPLACE, GAME_TABLE, ROOM, SIDE_TABLES, chairPosition, type TableSpot } from '../world';
// GLTF-Lader und meshopt-Decoder erst mit dem ersten Modell laden (hält das Hauptpaket klein).
const Model = lazy(() => import('./Model').then((m) => ({ default: m.Model })));

/** Mitte der Tischplatte (Meter). Der eigene Platz liegt Richtung +z, zum Betrachter hin. */
export const TABLE_CENTER = GAME_TABLE.center;
export const TABLE_RADIUS = GAME_TABLE.radius;

/** Kerze am Spieltisch mit eigenem flackerndem Punktlicht. */
function Candle({ position, phase }: { position: [number, number, number]; phase: number }) {
  const light = useRef<PointLight>(null);
  const flame = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 7 + phase;
    // Flackern aus zwei Sinuswellen: lebendig, aber ohne Zufall.
    const flicker = 0.85 + Math.sin(t) * 0.08 + Math.sin(t * 2.7) * 0.05;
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

function Fireplace() {
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 3;
    if (light.current) light.current.intensity = 6 + Math.sin(t) * 1.2 + Math.sin(t * 2.3) * 0.8;
  });
  const { position, yaw, width, height, depth } = FIREPLACE;
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#6d6458" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.45, 0.2]}>
        <boxGeometry args={[0.9, 0.7, 0.2]} />
        <meshBasicMaterial color="#2a120a" />
      </mesh>
      <mesh position={[0, 0.3, 0.26]}>
        <sphereGeometry args={[0.22, 16, 12]} />
        <meshBasicMaterial color="#ff8a2a" transparent opacity={0.85} />
      </mesh>
      <pointLight ref={light} position={[0, 0.5, 0.7]} color="#ff8a3d" intensity={6} distance={7} decay={2} />
    </group>
  );
}

function Chair({ table, angle, highlight }: { table: TableSpot; angle: number; highlight: boolean }) {
  const [x, , z] = chairPosition(table, angle);
  const color = highlight ? '#7a5230' : '#4a3020';
  return (
    <group position={[x, 0, z]} rotation={[0, angle, 0]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[0.44, 0.05, 0.42]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.75, 0.19]}>
        <boxGeometry args={[0.44, 0.6, 0.05]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      {[-0.18, 0.18].flatMap((dx) =>
        [-0.17, 0.17].map((dz) => (
          <mesh key={`${dx}${dz}`} position={[dx, 0.22, dz]}>
            <boxGeometry args={[0.04, 0.45, 0.04]} />
            <meshStandardMaterial color={color} />
          </mesh>
        )),
      )}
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

/** Legt eine Geometrie an ihren Platz (Verschiebung, Drehung um die Hochachse) für das Zusammenfassen. */
function placed(geometry: BufferGeometry, at: [number, number, number], yaw = 0, local: [number, number, number] = [0, 0, 0]): BufferGeometry {
  const q = new Quaternion().setFromEuler(new Euler(0, yaw, 0));
  const offset = new Vector3(...local).applyQuaternion(q);
  return geometry.applyMatrix4(new Matrix4().compose(new Vector3(at[0] + offset.x, at[1] + offset.y, at[2] + offset.z), q, new Vector3(1, 1, 1)));
}

/**
 * Tische, Stühle und Kerzen der Nebentische als je eine Geometrie pro Material (T0, #907): Einzeln
 * wären es gut 60 Körper und damit über 120 Zeichenaufrufe für beide Augen, zusammengefasst sind es sechs.
 * Die Kerzen der Nebentische flackern nicht und haben kein eigenes Licht.
 */
function SideFurniture() {
  const parts = useMemo(() => {
    const tops: BufferGeometry[] = [];
    const dark: BufferGeometry[] = [];
    const chairs: BufferGeometry[] = [];
    const wax: BufferGeometry[] = [];
    const brass: BufferGeometry[] = [];
    const flames: BufferGeometry[] = [];
    for (const t of SIDE_TABLES) {
      const [x, y, z] = t.center;
      tops.push(placed(new CylinderGeometry(t.radius, t.radius, t.top, 48), [x, y - t.top / 2, z]));
      dark.push(placed(new CylinderGeometry(0.07, 0.1, y - t.top, 12), [x, (y - t.top) / 2, z]));
      dark.push(placed(new CylinderGeometry(0.28, 0.32, 0.04, 24), [x, 0.02, z]));
      brass.push(placed(new CylinderGeometry(0.045, 0.05, 0.012, 16), [x, y + 0.006, z]));
      wax.push(placed(new CylinderGeometry(0.018, 0.02, 0.12, 12), [x, y + 0.07, z]));
      flames.push(placed(new ConeGeometry(0.008, 0.03, 8), [x, y + 0.145, z]));
      for (const a of t.chairs) {
        const c = chairPosition(t, a);
        chairs.push(placed(new BoxGeometry(0.44, 0.05, 0.42), c, a, [0, 0.45, 0]));
        chairs.push(placed(new BoxGeometry(0.44, 0.6, 0.05), c, a, [0, 0.75, 0.19]));
        for (const dx of [-0.18, 0.18]) for (const dz of [-0.17, 0.17]) chairs.push(placed(new BoxGeometry(0.04, 0.45, 0.04), c, a, [dx, 0.22, dz]));
      }
    }
    const merge = (list: BufferGeometry[]) => {
      const merged = mergeGeometries(list.map((g) => g.toNonIndexed()));
      list.forEach((g) => g.dispose());
      return merged;
    };
    return { tops: merge(tops), dark: merge(dark), chairs: merge(chairs), wax: merge(wax), brass: merge(brass), flames: merge(flames) };
  }, []);
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts]);
  const top = woodTexture();
  return (
    <group>
      <mesh geometry={parts.tops} receiveShadow>
        <meshStandardMaterial map={top} color="#a07850" roughness={0.6} />
      </mesh>
      <mesh geometry={parts.dark}>
        <meshStandardMaterial color="#3f2a18" />
      </mesh>
      <mesh geometry={parts.chairs}>
        <meshStandardMaterial color="#4a3020" roughness={0.8} />
      </mesh>
      <mesh geometry={parts.brass}>
        <meshStandardMaterial color="#b8892f" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh geometry={parts.wax}>
        <meshStandardMaterial color="#f3e7c9" roughness={0.8} />
      </mesh>
      <mesh geometry={parts.flames}>
        <meshBasicMaterial color="#ffcf6b" />
      </mesh>
    </group>
  );
}

/**
 * Der Schankraum in Weltkoordinaten: Licht, Boden, Wände, Decke mit Balken, Kamin, die übrigen
 * Tische und das erste Modell aus der Modell-Leitung (Hocker am Kamin). In Mixed Reality (#369)
 * nur das Grundlicht, die echte Umgebung bleibt über Passthrough sichtbar.
 */
export function TavernRoom() {
  const floor = useMemo(() => {
    const t = woodTexture().clone();
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(6, 6);
    t.needsUpdate = true;
    return t;
  }, []);
  const mixed = useXR((state) => state.mode) === 'immersive-ar';
  const wallY = ROOM.height / 2;
  return (
    <group>
      <ambientLight color="#ffd9a8" intensity={0.25} />
      <hemisphereLight args={['#ffcf99', '#2a1a10', 0.35]} />
      {/* Laterne über dem Spieltisch, Licht von oben links wie in der Stilbibel */}
      <pointLight position={[GAME_TABLE.center[0] - 0.6, 2.2, GAME_TABLE.center[2] + 0.25]} color="#ffc27a" intensity={3} distance={6} decay={2} />
      {!mixed && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[ROOM.halfX * 3, ROOM.halfZ * 3]} />
            <meshStandardMaterial map={floor} color="#8a6a4a" roughness={0.9} />
          </mesh>
          {[
            { p: [0, wallY, -ROOM.halfZ] as const, r: 0, w: ROOM.halfX * 2 },
            { p: [-ROOM.halfX, wallY, 0] as const, r: Math.PI / 2, w: ROOM.halfZ * 2 },
            { p: [ROOM.halfX, wallY, 0] as const, r: -Math.PI / 2, w: ROOM.halfZ * 2 },
            { p: [0, wallY, ROOM.halfZ] as const, r: Math.PI, w: ROOM.halfX * 2 },
          ].map(({ p, r, w }, i) => (
            <mesh key={i} position={[p[0], p[1], p[2]]} rotation={[0, r, 0]}>
              <planeGeometry args={[w, ROOM.height]} />
              <meshStandardMaterial color="#4b3a2c" roughness={1} />
            </mesh>
          ))}
          <mesh position={[0, ROOM.height, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[ROOM.halfX * 2, ROOM.halfZ * 2]} />
            <meshStandardMaterial color="#2a1c12" />
          </mesh>
          {[-2, 0, 2].map((x) => (
            <mesh key={x} position={[x, ROOM.height - 0.15, 0]}>
              <boxGeometry args={[0.25, 0.25, ROOM.halfZ * 2]} />
              <meshStandardMaterial color="#3f2a18" />
            </mesh>
          ))}
          <Fireplace />
          <SideFurniture />
          <Suspense fallback={null}>
            <Model name="hocker" position={[FIREPLACE.position[0] + 1.25, 0, FIREPLACE.position[2] + 0.35]} rotation={[0, 0.4, 0]} />
          </Suspense>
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
      {!mixed && chairs.map((c, i) => <Chair key={i} table={GAME_TABLE} angle={c.angle} highlight={c.mine} />)}
    </group>
  );
}
