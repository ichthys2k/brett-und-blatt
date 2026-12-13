/**
 * Kulisse „Wirtsstube“ (#1498 K4): warme Gaststube in Brezelbach für Würfel- und Kartenspiele. Der Tisch ist
 * ein runder Wirtshaustisch; dahinter Kamin mit Feuer, an den Seiten Schanktresen und Wandregal, darüber ein
 * Wagenrad-Leuchter, rundum Stühle, Fässer und Kisten, am Kamin sitzt die Tavernenkatze (antippbar).
 *
 * Maße in Metern wie eine echte Stube (Tischplatte bei y = 0, Boden 0,75 m darunter). Requisiten kommen aus
 * dem Figurenkatalog (`wirtsstube.*`, `arena.*`); fehlt ein Modell, steht eine einfache Ersatzform da.
 * Drei Punktlichter: Kaminfeuer, Leuchter und Tischkerze. Keine VR-Fassung (der VR-Raum ist selbst eine Taverne).
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Group, type PointLight } from 'three';
import { useSurfaceMaps } from '../bausteine/platten';
import { tableKindOf } from '../tischart';
import { FigureModel } from '../../figures/FigureModel';
import { getFigureModel } from '../../figures/catalog';
import type { Vec3 } from '../../layout';
import { TableBursts } from '../bausteine/Funken';
import { flickerIntensity, reducedMotion, scalePointLight } from '../bausteine/licht';
import type { BackdropProps, Footprint } from '../types';

/** Radius der Tischplatte: mindestens der bisherige Holztisch (0,62 m), sonst Grundfläche plus Rand. */
export const tavernTableRadius = (footprint: Footprint): number => Math.max(0.62, footprint.radius + 0.12);

/** Wie weit die Stube für große Tische auseinanderrückt (1 = Tisch mit 0,62 m Radius). */
export const tavernSpread = (footprint: Footprint): number => tavernTableRadius(footprint) / 0.62;

/** Höhe der Tischplatte über dem Boden. */
export const TAVERN_TABLE_HEIGHT = 0.75;
const FLOOR = -TAVERN_TABLE_HEIGHT;
/** Modellhöhe des Tresens (mit Fässchen); die Tischfläche liegt bei 61 % davon. */
const COUNTER_MODEL = 1.35;
const COUNTER_TOP = COUNTER_MODEL * 0.61;

let cachedFloor: CanvasTexture | null = null;
/** Dielenboden als Leinwand-Textur (einmal erzeugt). */
function floorTexture(): CanvasTexture | null {
  if (cachedFloor) return cachedFloor;
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const boards = 8;
  const w = size / boards;
  for (let i = 0; i < boards; i += 1) {
    const shade = 0.82 + ((i * 37) % 11) / 50;
    ctx.fillStyle = `rgb(${Math.round(112 * shade)}, ${Math.round(74 * shade)}, ${Math.round(44 * shade)})`;
    ctx.fillRect(i * w, 0, w, size);
    // Maserung
    ctx.strokeStyle = 'rgba(40, 24, 12, 0.18)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g += 1) {
      const x = i * w + 6 + ((g * 13 + i * 7) % (w - 12));
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 4, size * 0.3, x - 4, size * 0.7, x + 2, size);
      ctx.stroke();
    }
    // Fuge und Stoß
    ctx.fillStyle = 'rgba(25, 14, 6, 0.75)';
    ctx.fillRect(i * w, 0, 2, size);
    ctx.fillRect(i * w, ((i * 173) % size) | 0, w, 2);
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = SRGBColorSpace;
  cachedFloor = tex;
  return tex;
}

/** Requisit aus dem Figurenkatalog mit Ersatzform. */
function Prop({
  model,
  position,
  rotY = 0,
  height,
  diameter,
  children,
}: {
  model: string;
  position: Vec3;
  rotY?: number;
  height: number;
  diameter?: number;
  children: ReactNode;
}) {
  const spec = getFigureModel(model);
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {spec ? (
        <FigureModel spec={spec} targetHeight={height} maxDiameter={diameter} color="#ffffff" castShadow fallback={<>{children}</>} />
      ) : (
        children
      )}
    </group>
  );
}

function Box({ at, size, color, rough = 0.85 }: { at: Vec3; size: Vec3; color: string; rough?: number }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
  );
}

/** Kaminfeuer: Punktlicht flackert, Glut leuchtet. */
function Fireplace({ z, env }: { z: number; env: number }) {
  const light = useRef<PointLight>(null);
  const fire = scalePointLight(1.6, 3.2, env);
  useFrame(({ clock }) => {
    if (!light.current) return;
    light.current.intensity = (reducedMotion() ? 1.6 : flickerIntensity(1.6, clock.getElapsedTime(), 0.7) + Math.sin(clock.getElapsedTime() * 23) * 0.06) * env * env;
  });
  return (
    <group position={[0, FLOOR, z]}>
      <Prop model="wirtsstube.kamin" position={[0, 0, 0]} height={1.35} diameter={1.4}>
        <Box at={[0, 0.55, 0]} size={[1.3, 1.1, 0.45]} color="#6b625a" rough={0.95} />
        <Box at={[0, 1.15, 0.05]} size={[1.45, 0.12, 0.55]} color="#4a2f1c" />
        <Box at={[0, 0.38, 0.1]} size={[0.7, 0.55, 0.3]} color="#1a120c" />
        <mesh position={[0, 0.2, 0.15]}>
          <coneGeometry args={[0.18, 0.3, 7]} />
          <meshStandardMaterial color="#ffb347" emissive="#ff7a1a" emissiveIntensity={2.2} />
        </mesh>
      </Prop>
      <pointLight ref={light} position={[0, 0.35, 0.45]} color="#ff8a33" intensity={fire.intensity} distance={fire.distance} decay={2} castShadow={false} />
    </group>
  );
}

/** Wagenrad-Leuchter über dem Tisch, leicht pendelnd. */
function Chandelier({ env }: { env: number }) {
  const grp = useRef<Group>(null);
  const lamp = scalePointLight(1.4, 2.8, env);
  useFrame(({ clock }) => {
    if (grp.current && !reducedMotion()) grp.current.rotation.z = Math.sin(clock.getElapsedTime() * 0.6) * 0.012;
  });
  return (
    <group ref={grp} position={[0, 1.05, 0]}>
      <Prop model="wirtsstube.leuchter" position={[0, -0.05, 0]} height={0.32} diameter={0.95}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.42, 0.025, 8, 36]} />
          <meshStandardMaterial color="#3a2616" roughness={0.8} />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42]}>
              <cylinderGeometry args={[0.015, 0.015, 0.09, 8]} />
              <meshStandardMaterial color="#f4ead2" emissive="#ffc46b" emissiveIntensity={0.9} />
            </mesh>
          );
        })}
      </Prop>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 1, 6]} />
        <meshStandardMaterial color="#2a2520" metalness={0.5} roughness={0.5} />
      </mesh>
      <pointLight position={[0, -0.05, 0]} color="#ffd59a" intensity={lamp.intensity} distance={lamp.distance} decay={2} />
    </group>
  );
}

/** Kerze am Tischrand mit kleinem Flackerlicht. */
function TableCandle({ position, env }: { position: Vec3; env: number }) {
  const light = useRef<PointLight>(null);
  const flame = scalePointLight(0.12, 0.9, env);
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = (reducedMotion() ? 0.12 : flickerIntensity(0.12, clock.getElapsedTime(), 2.4)) * env * env;
  });
  return (
    <group position={position}>
      <Prop model="wirtsstube.kerze" position={[0, 0, 0]} height={0.17} diameter={0.08}>
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.035, 0.04, 0.02, 12]} />
          <meshStandardMaterial color="#b88a3a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.013, 0.013, 0.11, 10]} />
          <meshStandardMaterial color="#f6efe0" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.138, 0]}>
          <coneGeometry args={[0.007, 0.022, 8]} />
          <meshStandardMaterial color="#ffd27a" emissive="#ffae3b" emissiveIntensity={2.5} />
        </mesh>
      </Prop>
      <pointLight ref={light} position={[0, 0.17, 0]} color="#ffb85c" intensity={flame.intensity} distance={flame.distance} decay={2} />
    </group>
  );
}

/** Tavernenkatze am Kamin: atmet, streckt sich beim Antippen. */
function TavernCat({ position, rotY, onInteract }: { position: Vec3; rotY: number; onInteract?: () => void }) {
  const grp = useRef<Group>(null);
  const woke = useRef(-10);
  const poked = useRef(false);
  useFrame(({ clock }) => {
    if (!grp.current) return;
    const t = clock.getElapsedTime();
    if (poked.current) {
      poked.current = false;
      woke.current = t;
    }
    const since = t - woke.current;
    const stretch = since < 1.4 ? Math.sin((since / 1.4) * Math.PI) : 0;
    const breathe = reducedMotion() ? 0 : Math.sin(t * 1.6) * 0.025;
    grp.current.scale.set(1 + stretch * 0.25, 1 + breathe + stretch * 0.15, 1 - stretch * 0.08);
  });
  return (
    <group
      position={position}
      rotation={[0, rotY, 0]}
      onPointerDown={(e) => {
        e.stopPropagation();
        poked.current = true;
        onInteract?.();
      }}
    >
      <group ref={grp}>
        <Prop model="wirtsstube.katze" position={[0, 0, 0]} height={0.2} diameter={0.42}>
          <mesh position={[0, 0.08, 0]} scale={[1.4, 0.75, 1]}>
            <sphereGeometry args={[0.12, 16, 12]} />
            <meshStandardMaterial color="#d0843d" roughness={0.9} />
          </mesh>
          <mesh position={[0.15, 0.1, 0.04]}>
            <sphereGeometry args={[0.065, 14, 10]} />
            <meshStandardMaterial color="#d98f47" roughness={0.9} />
          </mesh>
        </Prop>
      </group>
    </group>
  );
}

export function Wirtsstube({ spec, footprint, onInteract, vr = false, worldScale = 1, yOffset = 0 }: BackdropProps) {
  const floor = useMemo(() => floorTexture(), []);
  // Tischrand aus MaterialCraft (#1559).
  const rim = useSurfaceMaps('nussbaum', 24, 1);
  // Kartentische bekommen Filz (#1550), alle anderen Eiche (#1549).
  const felt = spec !== undefined && tableKindOf(spec) === 'karten';
  const surface = useSurfaceMaps(felt ? 'filz' : 'eiche');
  const dark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  if (vr) return null;
  const s = Math.max(0.1, worldScale);
  const k = tavernSpread(footprint);
  const env = s * k;
  const tableR = tavernTableRadius(footprint);
  const chairR = tableR / k + 0.28;
  // Kerze hinten links am Tischrand (z < 0 ist hinten), weg von der eigenen Hand vorn.
  const candleA = -Math.PI * 0.28;
  // Stube in Metern, wächst mit großen Tischen
  const wallZ = -2.0;
  const wallX = 2.1;
  const ceiling = 1.6;
  return (
    <>
      <color attach="background" args={['#120c08']} />
      <fog attach="fog" args={['#140d08', 2.6 * env, 6 * env]} />
      <hemisphereLight args={['#7a6248', '#1a110a', 0.5]} />
      <directionalLight position={[1.2 * env, 2.2 * env, 1.4 * env]} intensity={0.35} color="#ffd8a8" />

      {/* Umgebung */}
      <group position={[0, yOffset, 0]} scale={env}>
        {/* Dielenboden */}
        <mesh position={[0, FLOOR, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[wallX * 2, 4.4]} />
          <meshStandardMaterial map={floor ?? undefined} color={floor ? '#ffffff' : '#6a452a'} roughness={0.88} />
        </mesh>
        {/* Wände: Holzvertäfelung unten, Putz oben */}
        {[
          { at: [0, 0, wallZ] as Vec3, rot: 0, w: wallX * 2 },
          { at: [-wallX, 0, 0.2] as Vec3, rot: Math.PI / 2, w: 4.4 },
          { at: [wallX, 0, 0.2] as Vec3, rot: -Math.PI / 2, w: 4.4 },
          { at: [0, 0, 2.4] as Vec3, rot: Math.PI, w: wallX * 2 },
        ].map((wall, i) => (
          <group key={i} position={wall.at} rotation={[0, wall.rot, 0]}>
            <mesh position={[0, FLOOR + 0.45, 0]} receiveShadow>
              <planeGeometry args={[wall.w, 0.9]} />
              <meshStandardMaterial color="#4b2f1b" roughness={0.8} />
            </mesh>
            <mesh position={[0, FLOOR + 0.92, 0.01]}>
              <boxGeometry args={[wall.w, 0.05, 0.04]} />
              <meshStandardMaterial color="#35200f" roughness={0.8} />
            </mesh>
            <mesh position={[0, (FLOOR + 0.9 + ceiling) / 2, 0]} receiveShadow>
              <planeGeometry args={[wall.w, ceiling - FLOOR - 0.9]} />
              <meshStandardMaterial color="#c9b38e" roughness={0.97} />
            </mesh>
          </group>
        ))}
        {/* Decke mit Balken */}
        <mesh position={[0, ceiling, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[wallX * 2, 4.4]} />
          <meshStandardMaterial color="#2e1d10" roughness={0.9} />
        </mesh>
        {[-1.4, -0.45, 0.5, 1.45].map((z) => (
          <Box key={z} at={[0, ceiling - 0.08, z]} size={[wallX * 2, 0.16, 0.18]} color="#3a2414" />
        ))}

        <Fireplace z={wallZ + 0.24} env={env} />

        {/* Schanktresen links, mit Laterne */}
        <group position={[-wallX + 0.38, FLOOR, -0.35]} rotation={[0, Math.PI / 2, 0]}>
          <Prop model="wirtsstube.tresen" position={[0, 0, 0]} height={COUNTER_MODEL} diameter={1.8}>
            <Box at={[0, 0.5, 0]} size={[1.7, 1.0, 0.5]} color="#4a2c17" />
            <Box at={[0, 1.02, 0]} size={[1.8, 0.06, 0.6]} color="#2f1b0d" />
            <mesh position={[0.5, 1.17, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.13, 0.13, 0.28, 14]} />
              <meshStandardMaterial color="#7a4b28" roughness={0.75} />
            </mesh>
          </Prop>
        </group>
        <Prop model="arena.laterne" position={[-wallX + 0.4, FLOOR + COUNTER_TOP, -0.92]} height={0.32} diameter={0.12}>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.04, 0.035, 0.15, 6]} />
            <meshStandardMaterial color="#ffcf70" emissive="#ff9f30" emissiveIntensity={1.6} />
          </mesh>
        </Prop>

        {/* Wandregal rechts */}
        <group position={[wallX - 0.16, FLOOR + 0.55, -0.5]} rotation={[0, -Math.PI / 2, 0]}>
          <Prop model="wirtsstube.regal" position={[0, 0, 0]} height={1.5} diameter={1.3}>
            {[0, 0.45, 0.9, 1.35].map((y) => (
              <Box key={y} at={[0, y, 0]} size={[1.2, 0.04, 0.3]} color="#5a3a20" />
            ))}
            {[-0.4, -0.1, 0.25].map((x, i) => (
              <mesh key={x} position={[x, 0.55 + (i % 2) * 0.45, 0]}>
                <cylinderGeometry args={[0.06, 0.05, 0.16, 10]} />
                <meshStandardMaterial color={i === 1 ? '#8e5a35' : '#b9a27c'} roughness={0.7} />
              </mesh>
            ))}
          </Prop>
        </group>

        {/* Milchkrug und Brezel auf dem Tresen */}
        <Prop model="wirtsstube.krug" position={[-wallX + 0.4, FLOOR + COUNTER_TOP, -0.28]} rotY={0.6} height={0.2} diameter={0.16}>
          <mesh position={[0, 0.09, 0]}>
            <cylinderGeometry args={[0.06, 0.07, 0.18, 12]} />
            <meshStandardMaterial color="#d9cbb0" roughness={0.6} />
          </mesh>
        </Prop>
        <Prop model="wirtsstube.brezel" position={[-wallX + 0.42, FLOOR + COUNTER_TOP, -0.56]} rotY={-0.3} height={0.08} diameter={0.3}>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.13, 0.1, 0.1, 14]} />
            <meshStandardMaterial color="#a77b45" roughness={0.9} />
          </mesh>
        </Prop>

        {/* Holzbank an der Rückwand links vom Kamin, Kuckucksuhr rechts davon */}
        <Prop model="wirtsstube.bank" position={[-1.25, FLOOR, wallZ + 0.3]} rotY={Math.PI / 2} height={0.48} diameter={1.3}>
          <Box at={[0, 0.44, 0]} size={[1.2, 0.06, 0.32]} color="#5b3a20" />
          <Box at={[-0.5, 0.21, 0]} size={[0.08, 0.42, 0.28]} color="#4a2f19" />
          <Box at={[0.5, 0.21, 0]} size={[0.08, 0.42, 0.28]} color="#4a2f19" />
        </Prop>
        <Prop model="wirtsstube.wanduhr" position={[1.15, FLOOR + 1.3, wallZ + 0.08]} height={0.6} diameter={0.35}>
          <Box at={[0, 0.3, 0]} size={[0.3, 0.45, 0.1]} color="#5a3a20" />
        </Prop>

        {/* Kräuterbündel unter dem Deckenbalken über dem Tresen */}
        {[-0.45, 0.5].map((z, i) => (
          <Prop key={z} model="wirtsstube.kraeuter" position={[-wallX + 0.5, ceiling - 0.16 - 0.42, z]} rotY={i * 1.3} height={0.42} diameter={0.25}>
            <mesh position={[0, 0.2, 0]}>
              <coneGeometry args={[0.08, 0.36, 8]} />
              <meshStandardMaterial color="#6f7a3c" roughness={0.95} />
            </mesh>
          </Prop>
        ))}

        {/* Fässer und Kisten in den Ecken */}
        <Prop model="arena.fass" position={[-wallX + 0.45, FLOOR, 0.75]} rotY={0.4} height={0.6} diameter={0.5}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.22, 0.24, 0.6, 14]} />
            <meshStandardMaterial color="#6e4427" roughness={0.8} />
          </mesh>
        </Prop>
        <Prop model="arena.fass" position={[-wallX + 0.4, FLOOR, 1.3]} rotY={1.7} height={0.52} diameter={0.44}>
          <mesh position={[0, 0.26, 0]}>
            <cylinderGeometry args={[0.2, 0.21, 0.52, 14]} />
            <meshStandardMaterial color="#6e4427" roughness={0.8} />
          </mesh>
        </Prop>
        <Prop model="arena.kisten" position={[wallX - 0.45, FLOOR, 0.9]} rotY={-0.5} height={0.75} diameter={0.6}>
          <Box at={[0, 0.25, 0]} size={[0.5, 0.5, 0.5]} color="#7d5634" />
        </Prop>

        {/* Stühle rund um den Tisch (vorn frei für den Blick) */}
        {[-0.5, 0.5, Math.PI / 2 + 0.15, -Math.PI / 2 - 0.15, Math.PI - 0.55, Math.PI + 0.55].map((a) => (
          <Prop key={a} model="wirtsstube.stuhl" position={[Math.sin(a) * chairR, FLOOR, -Math.cos(a) * chairR]} rotY={-a} height={0.95} diameter={0.5}>
            <Box at={[0, 0.45, 0]} size={[0.42, 0.05, 0.42]} color="#5b3a20" />
            <Box at={[0, 0.72, -0.19]} size={[0.42, 0.5, 0.04]} color="#5b3a20" />
            {[
              [-0.18, -0.18],
              [0.18, -0.18],
              [-0.18, 0.18],
              [0.18, 0.18],
            ].map(([x, z]) => (
              <Box key={`${x}${z}`} at={[x!, 0.22, z!]} size={[0.04, 0.45, 0.04]} color="#4a2f19" />
            ))}
          </Prop>
        ))}

        {/* Die Katze sitzt auf einem Fass neben dem Kamin – am Boden verdeckte sie der Tisch */}
        <Prop model="arena.fass" position={[0.95, FLOOR, wallZ + 0.45]} rotY={0.9} height={0.5} diameter={0.42}>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.5, 16]} />
            <meshStandardMaterial color="#6b4322" roughness={0.85} />
          </mesh>
        </Prop>
        <TavernCat position={[0.95, FLOOR + 0.5, wallZ + 0.45]} rotY={-0.4} onInteract={onInteract} />
        <Chandelier env={env} />
      </group>

      {/* Tisch im Maßstab des Spiels */}
      <group position={[0, yOffset, 0]} scale={s}>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0, -0.02, 0]} receiveShadow>
          <cylinderGeometry args={[tableR, tableR, 0.04, 64]} />
          <meshStandardMaterial {...surface} color={felt ? (dark ? '#2e5c40' : '#a4d0ae') : '#b9a48e'} roughness={felt ? 1 : 0.85} />
        </mesh>
        <mesh position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[tableR, 0.018, 8, 64]} />
          <meshStandardMaterial {...rim} color="#6a4226" roughness={0.65} />
        </mesh>
        {/* Mittelfuß bis zum Boden */}
        <mesh position={[0, (FLOOR * k) / 2, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.1, -FLOOR * k - 0.04, 12]} />
          <meshStandardMaterial color="#4c2f19" roughness={0.8} />
        </mesh>
        <mesh position={[0, FLOOR * k + 0.03, 0]}>
          <cylinderGeometry args={[0.32, 0.36, 0.06, 20]} />
          <meshStandardMaterial color="#3f2715" roughness={0.85} />
        </mesh>
        <TableCandle position={[Math.sin(candleA) * (tableR - 0.07), 0, -Math.cos(candleA) * (tableR - 0.07)]} env={s} />
        <TableBursts spec={spec} />
      </group>
    </>
  );
}
