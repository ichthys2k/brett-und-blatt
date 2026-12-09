/**
 * 3D-Spielarena für Dame: Tavernen-Gasse „Brezelbach bei Abendlicht“ (#1482).
 * Orientiert an den Miniatur-Diorama-Arenen aus Dota Underlords (z. B. Streets of White Spire):
 * - Gestuftes Kopfsteinpflaster-Diorama mit abgeschrägtem Holz-/Steinsockel, Messing-Ecken und
 *   eingelassenen Steinschalen für geschlagene Steine.
 * - Warm-Kalt-Abendlicht (Mondlicht + flackernde Laternen + Tiefennebel) und 1-Draw-Call-Glühwürmchen.
 * - Wehende Brezelbach-Wimpel, anklickbares Maskottchen (Rabe) am Rand sowie Spiel-Reaktionen
 *   (goldener Lichtimpuls & aufsteigende Funken bei Krönung zur Dame, Staubstoß bei Schlagzug).
 * - Nutzt übernommene 3D-Props aus dem Katalog (`arena.laterne`, `arena.fass`, `arena.rabe`, `arena.pfeiler`),
 *   fällt bis zur Übernahme nahtlos auf liebevolle Grundformen zurück.
 */
import { isPiece, type PieceObject, type TableSpec } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, DoubleSide, InstancedMesh, Matrix4, Object3D, PointLight, RepeatWrapping, SRGBColorSpace, type Group } from 'three';
import { FigureModel } from '../figures/FigureModel';
import { getFigureModel } from '../figures/catalog';
import { BOARD_TOP, spotPosition, type Vec3 } from '../layout';

const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Erzeugt eine warme, stilisierte Kopfsteinpflaster-Textur für das Brezelbach-Diorama. */
let cachedCobble: CanvasTexture | null = null;
function cobblestoneTexture(): CanvasTexture {
  if (cachedCobble) return cachedCobble;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#262120';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rh = size / rows;
  const cw = size / cols;
  const shades = ['#4e4743', '#5a514b', '#443e3b', '#635952', '#4c4646', '#564d47'];
  let s = 1337;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 2;
      const y = r * rh + 2;
      const w = cw - 4;
      const h = rh - 4;
      ctx.fillStyle = shades[Math.floor(rand() * shades.length)]!;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,195,0.09)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(5.5, 5.5);
  cachedCobble = tex;
  return tex;
}

export type MarketBuildingKind = 'haus-taverne' | 'haus-giebel' | 'haus-laden' | 'haus-turm' | 'marktstand' | 'brunnen';

export interface MarketBuildingPlacement {
  kind: MarketBuildingKind;
  position: Vec3;
  rotY: number;
  height: number;
  maxDiameter: number;
  smoke?: boolean;
}

/**
 * Modulare Häuser, Marktstände und Brunnen rund um den Dame-Marktplatz (#1482).
 * Vorne mittig bleibt eine Gassenöffnung (|x| < 0,35 bei z > 0,55), damit die Standardkamera
 * das Damebrett nie durch ein Dach verdeckt.
 */
export const MARKET_SQUARE_BUILDINGS: readonly MarketBuildingPlacement[] = [
  // Hintere Häuserzeile (Blickfang hinter dem Brett)
  { kind: 'haus-taverne', position: [0, -0.01, -0.96], rotY: 0, height: 0.36, maxDiameter: 0.42, smoke: true },
  { kind: 'haus-giebel', position: [-0.46, -0.01, -0.88], rotY: 0.3, height: 0.38, maxDiameter: 0.32, smoke: true },
  { kind: 'haus-laden', position: [0.46, -0.01, -0.86], rotY: -0.32, height: 0.30, maxDiameter: 0.34 },
  { kind: 'haus-turm', position: [-0.84, -0.01, -0.60], rotY: 0.65, height: 0.43, maxDiameter: 0.30 },
  { kind: 'haus-turm', position: [0.84, -0.01, -0.58], rotY: -0.68, height: 0.40, maxDiameter: 0.30 },
  // Linke & rechte Marktplatz-Flanken
  { kind: 'haus-laden', position: [-0.98, -0.01, -0.14], rotY: Math.PI / 2 - 0.1, height: 0.30, maxDiameter: 0.34 },
  { kind: 'haus-giebel', position: [-0.95, -0.01, 0.32], rotY: Math.PI / 2 + 0.22, height: 0.34, maxDiameter: 0.30, smoke: true },
  { kind: 'haus-taverne', position: [0.98, -0.01, -0.10], rotY: -Math.PI / 2 + 0.1, height: 0.34, maxDiameter: 0.40 },
  { kind: 'haus-laden', position: [0.94, -0.01, 0.36], rotY: -Math.PI / 2 - 0.22, height: 0.29, maxDiameter: 0.32 },
  // Vordere Ecken (flankieren die Kameragasse, schließen den Platz beim Drehen)
  { kind: 'haus-giebel', position: [-0.74, -0.01, 0.86], rotY: 2.6, height: 0.30, maxDiameter: 0.28 },
  { kind: 'haus-laden', position: [0.74, -0.01, 0.86], rotY: -2.6, height: 0.28, maxDiameter: 0.30 },
  // Marktstände & Dorfbrunnen am Platzrand
  { kind: 'marktstand', position: [-0.62, -0.01, 0.56], rotY: 2.25, height: 0.19, maxDiameter: 0.24 },
  { kind: 'marktstand', position: [0.62, -0.01, 0.56], rotY: -2.25, height: 0.19, maxDiameter: 0.24 },
  { kind: 'marktstand', position: [0.62, -0.01, -0.44], rotY: -0.75, height: 0.19, maxDiameter: 0.24 },
  { kind: 'brunnen', position: [-0.62, -0.01, -0.44], rotY: 0.4, height: 0.16, maxDiameter: 0.20 },
];

/** Prozeduraler Fachwerk-Platzhalter für ein Marktplatz-Gebäude (bis das 3D-GLB im Katalog steht). */
function BuildingFallback({ kind, height }: { kind: MarketBuildingKind; height: number }) {
  if (kind === 'brunnen') {
    return (
      <group>
        <mesh position={[0, 0.032, 0]} receiveShadow>
          <cylinderGeometry args={[0.072, 0.08, 0.064, 10]} />
          <meshStandardMaterial color="#67605a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.056, 0]}>
          <cylinderGeometry args={[0.058, 0.058, 0.018, 10]} />
          <meshStandardMaterial color="#3c6b8e" roughness={0.22} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <cylinderGeometry args={[0.016, 0.02, 0.09, 8]} />
          <meshStandardMaterial color="#58524c" roughness={0.9} />
        </mesh>
      </group>
    );
  }
  if (kind === 'marktstand') {
    return (
      <group>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[0.16, 0.08, 0.09]} />
          <meshStandardMaterial color="#6b4426" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.145, 0]} rotation={[0.22, 0, 0]}>
          <boxGeometry args={[0.18, 0.018, 0.12]} />
          <meshStandardMaterial color="#a4382c" roughness={0.8} />
        </mesh>
      </group>
    );
  }
  const w = kind === 'haus-taverne' ? 0.26 : kind === 'haus-turm' ? 0.15 : 0.19;
  const d = kind === 'haus-turm' ? 0.15 : 0.17;
  const wallH = height * 0.62;
  const roofH = height * 0.38;
  return (
    <group>
      <mesh position={[0, wallH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, wallH, d]} />
        <meshStandardMaterial color={kind === 'haus-turm' ? '#6a625b' : '#c9b79c'} roughness={0.88} />
      </mesh>
      <mesh position={[0, wallH + roofH / 2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[Math.max(w, d) * 0.78, roofH, 4]} />
        <meshStandardMaterial color={kind === 'haus-giebel' ? '#58392a' : '#7b3828'} roughness={0.86} />
      </mesh>
      {/* Warm leuchtende Fenster */}
      {[-w * 0.24, w * 0.24].map((wx, i) => (
        <mesh key={i} position={[wx, wallH * 0.56, d / 2 + 0.002]}>
          <planeGeometry args={[0.032, 0.042]} />
          <meshStandardMaterial color="#ffd580" emissive="#ff9f38" emissiveIntensity={1.4} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** Ein einzelnes 3D-Gebäude am Marktplatz (lädt `arena.<kind>` aus dem Figurenkatalog). */
function MarketBuilding({ placement }: { placement: MarketBuildingPlacement }) {
  const spec = getFigureModel(`arena.${placement.kind}`);
  const fallback = <BuildingFallback kind={placement.kind} height={placement.height} />;
  return (
    <group position={placement.position} rotation={[0, placement.rotY, 0]}>
      {spec ? (
        <FigureModel spec={spec} targetHeight={placement.height} maxDiameter={placement.maxDiameter} color="#ffffff" fallback={fallback} />
      ) : (
        fallback
      )}
    </group>
  );
}

/** Sanft aufsteigende Kaminrauch-Wölkchen über den Marktplatz-Dächern in einem Draw-Call. */
function ChimneySmoke() {
  const meshRef = useRef<InstancedMesh>(null);
  const chimneys = useMemo(
    () =>
      MARKET_SQUARE_BUILDINGS.filter((b) => b.smoke).map((b) => ({
        x: b.position[0],
        y: b.position[1] + b.height + 0.02,
        z: b.position[2],
      })),
    [],
  );
  const puffsPerChimney = 7;
  const count = chimneys.length * puffsPerChimney;
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(({ clock }) => {
    const inst = meshRef.current;
    if (!inst || count === 0) return;
    const t = reducedMotion() ? 0.3 : clock.getElapsedTime();
    let idx = 0;
    for (let c = 0; c < chimneys.length; c++) {
      const ch = chimneys[c]!;
      for (let p = 0; p < puffsPerChimney; p++) {
        const life = ((t * 0.22 + p / puffsPerChimney + c * 0.31) % 1 + 1) % 1;
        const driftX = Math.sin(life * 3.2 + c) * 0.025 + life * 0.035;
        const driftZ = Math.cos(life * 2.5 + c) * 0.018;
        const s = 0.01 + Math.sin(life * Math.PI) * 0.022;
        dummy.position.set(ch.x + driftX, ch.y + life * 0.22, ch.z + driftZ);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  if (count === 0) return null;
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 7, 6]} />
      <meshBasicMaterial color="#aeb9cf" transparent opacity={0.22} depthWrite={false} />
    </instancedMesh>
  );
}

/** Bunte Wimpelkette zwischen zwei Marktplatz-Häusern, schwingt sanft im Abendwind. */
function FestivePennantLine({ from, to }: { from: Vec3; to: Vec3 }) {
  const grpRef = useRef<Group>(null);
  const flags = 9;
  const colors = ['#b43b2c', '#d8a23d', '#2f638d', '#4f7d47'];
  const points = useMemo(
    () =>
      Array.from({ length: flags }, (_, i) => {
        const k = (i + 0.5) / flags;
        const sag = Math.sin(k * Math.PI) * 0.055;
        return {
          x: from[0] + (to[0] - from[0]) * k,
          y: from[1] + (to[1] - from[1]) * k - sag,
          z: from[2] + (to[2] - from[2]) * k,
          color: colors[i % colors.length]!,
        };
      }),
    [from, to],
  );
  const angleY = Math.atan2(to[0] - from[0], to[2] - from[2]);

  useFrame(({ clock }) => {
    const g = grpRef.current;
    if (!g || reducedMotion()) return;
    g.rotation.z = Math.sin(clock.getElapsedTime() * 1.7 + from[0] * 3) * 0.025;
  });

  return (
    <group ref={grpRef}>
      {points.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, p.z]} rotation={[0, angleY + Math.PI / 2, Math.PI]}>
          <coneGeometry args={[0.016, 0.036, 3]} />
          <meshStandardMaterial color={p.color} roughness={0.85} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/** Berechnet flackernde Laternen-Intensität (rein deterministisch, testbar). */
export function flickerIntensity(base: number, timeSec: number, phase = 0): number {
  return base + Math.sin(timeSec * 4.3 + phase) * 0.08 + Math.sin(timeSec * 11.7 + phase * 1.9) * 0.04;
}

/** 36 schwebende Glühwürmchen / warme Lichtstäubchen in einem einzigen Draw-Call. */
function EveningFireflies() {
  const meshRef = useRef<InstancedMesh>(null);
  const count = 36;
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
        const r = 0.28 + ((i * 37) % 100) / 100 * 0.42;
        return {
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          y: 0.05 + ((i * 53) % 100) / 100 * 0.24,
          speed: 0.45 + ((i * 29) % 100) / 100 * 0.55,
          phase: i * 1.37,
          scale: 0.0032 + ((i * 19) % 10) * 0.00028,
        };
      }),
    [],
  );

  useFrame(({ clock }) => {
    const inst = meshRef.current;
    if (!inst) return;
    const t = reducedMotion() ? 0 : clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const p = seeds[i]!;
      const bob = Math.sin(t * p.speed + p.phase) * 0.024;
      const driftX = Math.cos(t * p.speed * 0.6 + p.phase) * 0.018;
      const driftZ = Math.sin(t * p.speed * 0.5 + p.phase * 1.3) * 0.018;
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + p.phase * 2);
      dummy.position.set(p.x + driftX, p.y + bob, p.z + driftZ);
      dummy.scale.setScalar(p.scale * pulse);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#ffd580" transparent opacity={0.82} toneMapped={false} />
    </instancedMesh>
  );
}

/** Wehender Brezelbach-Wimpel an einer Holzstange. */
function TavernBanner({ position, rotationY = 0, color = '#9c2d24' }: { position: Vec3; rotationY?: number; color?: string }) {
  const clothRef = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = clothRef.current;
    if (!g || reducedMotion()) return;
    const t = clock.getElapsedTime();
    g.rotation.z = Math.sin(t * 2.1 + position[0] * 4) * 0.09;
    g.rotation.y = Math.cos(t * 1.6 + position[2] * 3) * 0.07;
  });
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.004, 0.005, 0.18, 10]} />
        <meshStandardMaterial color="#4a311e" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.182, 0]}>
        <sphereGeometry args={[0.008, 10, 8]} />
        <meshStandardMaterial color="#d4a043" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.025, 0.168, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.003, 0.003, 0.05, 8]} />
        <meshStandardMaterial color="#4a311e" roughness={0.8} />
      </mesh>
      <group ref={clothRef} position={[0.026, 0.166, 0]}>
        <mesh position={[0, -0.042, 0]}>
          <planeGeometry args={[0.044, 0.082]} />
          <meshStandardMaterial color={color} roughness={0.85} side={DoubleSide} />
        </mesh>
        <mesh position={[0, -0.028, 0.001]}>
          <ringGeometry args={[0.007, 0.011, 14]} />
          <meshStandardMaterial color="#e6b450" metalness={0.4} roughness={0.4} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/** Flackernde Tavernen-Laterne (nutzt `arena.laterne` falls im Katalog, sonst stilisierte Laterne). */
function StreetLantern({ position, phase = 0 }: { position: Vec3; phase?: number }) {
  const lightRef = useRef<PointLight>(null);
  const spec = getFigureModel('arena.laterne');
  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    lightRef.current.intensity = reducedMotion() ? 0.85 : flickerIntensity(0.85, clock.getElapsedTime(), phase);
  });
  const fallback = (
    <group>
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.02, 0.026, 0.028, 8]} />
        <meshStandardMaterial color="#5c534c" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.006, 0.009, 0.14, 10]} />
        <meshStandardMaterial color="#2a2725" metalness={0.55} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.168, 0]}>
        <cylinderGeometry args={[0.019, 0.014, 0.032, 6]} />
        <meshStandardMaterial color="#ffcf70" emissive="#ff9f30" emissiveIntensity={1.6} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.19, 0]}>
        <coneGeometry args={[0.024, 0.02, 6]} />
        <meshStandardMaterial color="#2a2725" metalness={0.55} roughness={0.45} />
      </mesh>
    </group>
  );
  return (
    <group position={position}>
      {spec ? (
        <FigureModel spec={spec} targetHeight={0.19} maxDiameter={0.075} color="#ffffff" fallback={fallback} />
      ) : (
        fallback
      )}
      <pointLight ref={lightRef} position={[0, 0.17, 0]} color="#ffba63" intensity={0.85} distance={1.1} decay={2} />
    </group>
  );
}

/** Eichenfass-Gruppe am Gassenrand (nutzt `arena.fass` falls im Katalog). */
function TavernBarrel({ position, scale = 1, rotY = 0 }: { position: Vec3; scale?: number; rotY?: number }) {
  const spec = getFigureModel('arena.fass');
  const fallback = (
    <group>
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.03, 0.032, 0.09, 14]} />
        <meshStandardMaterial color="#6e4427" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.022, 0]}>
        <torusGeometry args={[0.0315, 0.0025, 8, 20]} />
        <meshStandardMaterial color="#2f2c2a" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.068, 0]}>
        <torusGeometry args={[0.031, 0.0025, 8, 20]} />
        <meshStandardMaterial color="#2f2c2a" metalness={0.6} roughness={0.45} />
      </mesh>
    </group>
  );
  return (
    <group position={position} rotation={[0, rotY, 0]} scale={scale}>
      {spec ? (
        <FigureModel spec={spec} targetHeight={0.095} maxDiameter={0.075} color="#ffffff" fallback={fallback} />
      ) : (
        fallback
      )}
    </group>
  );
}

/** Stein- und Fachwerk-Eckpfeiler (nutzt `arena.pfeiler` falls im Katalog). */
function CornerPillar({ position, rotY = 0 }: { position: Vec3; rotY?: number }) {
  const spec = getFigureModel('arena.pfeiler');
  const fallback = (
    <group>
      <mesh position={[0, 0.048, 0]}>
        <boxGeometry args={[0.065, 0.096, 0.065]} />
        <meshStandardMaterial color="#58504a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[0.076, 0.014, 0.076]} />
        <meshStandardMaterial color="#6d645d" roughness={0.85} />
      </mesh>
    </group>
  );
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {spec ? (
        <FigureModel spec={spec} targetHeight={0.11} maxDiameter={0.09} color="#ffffff" fallback={fallback} />
      ) : (
        fallback
      )}
    </group>
  );
}

/** Anklickbares Brezelbach-Maskottchen (kleiner Rabe auf Holzpfosten, wippt beim Antippen). */
function MascotRaven({ position, onInteract }: { position: Vec3; onInteract?: () => void }) {
  const grp = useRef<Group>(null);
  const hopAt = useRef(-10);
  const spec = getFigureModel('arena.rabe');

  useFrame(({ clock }) => {
    const g = grp.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    const dt = t - hopAt.current;
    if (dt >= 0 && dt < 0.55) {
      const k = dt / 0.55;
      g.position.y = Math.sin(k * Math.PI) * 0.035;
      g.rotation.y = Math.sin(k * Math.PI * 2) * 0.45;
      g.rotation.x = -Math.sin(k * Math.PI) * 0.2;
    } else {
      g.position.y = 0;
      g.rotation.x = 0;
      // Gelegentliches neugieriges Kopfdrehen im Ruhezustand
      g.rotation.y = reducedMotion() ? -0.4 : -0.4 + Math.sin(t * 0.7) * 0.18;
    }
  });

  const fallback = (
    <group>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.018, 0.022, 0.03, 12]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.044, 0]}>
        <sphereGeometry args={[0.018, 14, 12]} />
        <meshStandardMaterial color="#1f2533" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.064, 0.008]}>
        <sphereGeometry args={[0.012, 12, 10]} />
        <meshStandardMaterial color="#1f2533" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.063, 0.021]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.0045, 0.012, 8]} />
        <meshStandardMaterial color="#d49b38" roughness={0.5} />
      </mesh>
    </group>
  );

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        hopAt.current = performance.now() / 1000;
        // Synchronisiere mit R3F-Clock über eigenes Zeitfeld
        hopAt.current = -1;
        onInteract?.();
      }}
    >
      <RavenHopper hopRef={hopAt}>
        <group ref={grp}>
          {spec ? (
            <FigureModel spec={spec} targetHeight={0.078} maxDiameter={0.065} color="#ffffff" fallback={fallback} />
          ) : (
            fallback
          )}
        </group>
      </RavenHopper>
    </group>
  );
}

/** Hilfskomponente: setzt `hopRef` exakt auf die aktuelle R3F-Clock beim Auslösen. */
function RavenHopper({ hopRef, children }: { hopRef: React.RefObject<number>; children: React.ReactNode }) {
  useFrame(({ clock }) => {
    if (hopRef.current === -1) hopRef.current = clock.getElapsedTime();
  });
  return <>{children}</>;
}

/** Goldener Funkenstoß bei Krönung zur Dame oder warmer Staubstoß bei Schlagzug (#1482). */
interface BurstEvent {
  id: string;
  at: Vec3;
  kind: 'crown' | 'capture';
  bornAt: number;
}

function ArenaBurst({ burst, onDone }: { burst: BurstEvent; onDone: (id: string) => void }) {
  const instRef = useRef<InstancedMesh>(null);
  const doneRef = useRef(false);
  const count = burst.kind === 'crown' ? 18 : 10;
  const mat = useMemo(() => new Matrix4(), []);
  const dummy = useMemo(() => new Object3D(), []);
  const dirs = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return {
          dx: Math.cos(a) * (burst.kind === 'crown' ? 0.045 : 0.032),
          dz: Math.sin(a) * (burst.kind === 'crown' ? 0.045 : 0.032),
          vy: burst.kind === 'crown' ? 0.095 + (i % 3) * 0.025 : 0.045 + (i % 2) * 0.018,
        };
      }),
    [burst.kind, count],
  );
  const durationMs = burst.kind === 'crown' ? 950 : 520;

  useFrame(() => {
    if (doneRef.current) return;
    const inst = instRef.current;
    if (!inst) return;
    const elapsed = performance.now() - burst.bornAt;
    if (elapsed >= durationMs) {
      doneRef.current = true;
      onDone(burst.id);
      return;
    }
    const k = elapsed / durationMs;
    const fade = Math.max(0, 1 - k);
    for (let i = 0; i < count; i++) {
      const d = dirs[i]!;
      dummy.position.set(
        burst.at[0] + d.dx * k,
        burst.at[1] + 0.015 + d.vy * k - 0.06 * k * k,
        burst.at[2] + d.dz * k,
      );
      dummy.scale.setScalar((burst.kind === 'crown' ? 0.0055 : 0.0042) * fade);
      dummy.updateMatrix();
      mat.copy(dummy.matrix);
      inst.setMatrixAt(i, mat);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color={burst.kind === 'crown' ? '#ffe078' : '#d6c3a5'} transparent opacity={0.9} toneMapped={false} />
    </instancedMesh>
  );
}

export interface CheckersArenaProps {
  spec: TableSpec;
  onInteract?: () => void;
}

/**
 * Vollständige 3D-Dame-Arena „Brezelbach bei Abendlicht“: ersetzt Hintergrundfarbe, Licht und die
 * schlichte runde Tischplatte in `Table3D.tsx` für `gameId === 'checkers'`.
 */
export function CheckersArena({ spec, onInteract }: CheckersArenaProps) {
  const cobble = useMemo(() => cobblestoneTexture(), []);
  const [bursts, setBursts] = useState<BurstEvent[]>([]);
  const prevBoard = useRef<Map<string, { pos: Vec3; crowned: boolean }> | null>(null);

  // Erkennt neu gekrönte Damen und geschlagene Steine für Spiel-Reaktionen.
  useEffect(() => {
    const grid = spec.zones.find((z) => z.kind === 'grid');
    if (!grid) return;
    const next = new Map<string, { pos: Vec3; crowned: boolean }>();
    for (const o of spec.objects) {
      if (!isPiece(o) || o.spot.zone !== grid.id) continue;
      const p = spotPosition(grid, o.spot.at);
      next.set(o.id, { pos: [p[0], BOARD_TOP, p[2]], crowned: Boolean((o as PieceObject).crowned) });
    }
    if (prevBoard.current !== null && !reducedMotion()) {
      const added: BurstEvent[] = [];
      const now = performance.now();
      for (const [id, info] of next.entries()) {
        // Neue gekrönte Dame (entweder neue ID mit `k` oder frisch gekrönt)
        if (info.crowned && !prevBoard.current.has(id)) {
          added.push({ id: `crown-${id}-${now}`, at: info.pos, kind: 'crown', bornAt: now });
        }
      }
      // Geschlagene Steine: Anzahl auf dem Brett ist gesunken
      if (next.size < prevBoard.current.size) {
        for (const [id, info] of prevBoard.current.entries()) {
          if (!next.has(id)) {
            added.push({ id: `cap-${id}-${now}`, at: info.pos, kind: 'capture', bornAt: now });
            if (added.length >= 4) break;
          }
        }
      }
      if (added.length > 0) setBursts((cur) => [...cur, ...added]);
    }
    prevBoard.current = next;
  }, [spec]);

  return (
    <group>
      {/* Abendhimmel & Tiefennebel (wie White Spire, warmes Brezelbach-Nachtblau) */}
      <color attach="background" args={['#181c28']} />
      <fog attach="fog" args={['#181c28', 1.85, 4.8]} />

      {/* Warm-Kalt-Beleuchtung: kühles Mondlicht von oben + warmes Abendlicht mit Schatten */}
      <hemisphereLight args={['#8aa4d6', '#3b2618', 0.68]} />
      <directionalLight position={[0.65, 1.35, 0.85]} intensity={1.45} color="#ffe3b8" castShadow />
      <directionalLight position={[-0.7, 0.8, -0.6]} intensity={0.45} color="#7aa0e6" />

      {/* Erweiterter Kopfsteinpflaster-Marktplatz */}
      <mesh position={[0, -0.028, 0]} receiveShadow>
        <cylinderGeometry args={[1.35, 1.42, 0.036, 64]} />
        <meshStandardMaterial map={cobble} roughness={0.9} />
      </mesh>
      {/* Stein-Einfassung rund um den Marktplatz */}
      <mesh position={[0, -0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.34, 0.024, 10, 64]} />
        <meshStandardMaterial color="#4b443f" roughness={0.92} />
      </mesh>

      {/* Gestuftes Holz-/Stein-Podest direkt unter dem Damebrett */}
      <mesh position={[0, -0.004, 0]} receiveShadow>
        <boxGeometry args={[0.5, 0.014, 0.5]} />
        <meshStandardMaterial color="#3c2a1b" roughness={0.78} />
      </mesh>
      {/* 4 kleine Messing-Eckbeschläge am Brettsockel */}
      {[
        [-0.242, -0.242],
        [0.242, -0.242],
        [-0.242, 0.242],
        [0.242, 0.242],
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, 0.004, cz]}>
          <boxGeometry args={[0.028, 0.008, 0.028]} />
          <meshStandardMaterial color="#c99a3e" metalness={0.62} roughness={0.34} />
        </mesh>
      ))}

      {/* Zwei eingelassene Steinschalen links & rechts für geschlagene Steine */}
      {[-0.3, 0.3].map((x, idx) => (
        <group key={idx} position={[x, -0.006, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.068, 0.012, 0.44]} />
            <meshStandardMaterial color="#2f251d" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.006, 0]}>
            <boxGeometry args={[0.056, 0.004, 0.42]} />
            <meshStandardMaterial color="#221912" roughness={0.92} />
          </mesh>
        </group>
      ))}

      {/* Einzeln gerenderte 3D-Häuser, Marktstände und Brunnen rings um den Marktplatz */}
      {MARKET_SQUARE_BUILDINGS.map((b, i) => (
        <MarketBuilding key={`${b.kind}-${i}`} placement={b} />
      ))}

      {/* Bunte Wimpelketten zwischen den Marktplatz-Häusern */}
      <FestivePennantLine from={[-0.78, 0.29, -0.56]} to={[0.78, 0.28, -0.54]} />
      <FestivePennantLine from={[-0.88, 0.25, -0.10]} to={[-0.44, 0.28, -0.78]} />
      <FestivePennantLine from={[0.88, 0.26, -0.08]} to={[0.44, 0.26, -0.76]} />

      {/* Sanft aufsteigender Kaminrauch über den Fachwerk-Dächern */}
      <ChimneySmoke />

      {/* 3D-Randrequisiten rund um das Damebrett */}
      <StreetLantern position={[-0.44, -0.01, -0.36]} phase={0} />
      <StreetLantern position={[0.44, -0.01, -0.36]} phase={2.1} />
      <StreetLantern position={[-0.46, -0.01, 0.38]} phase={4.0} />
      <StreetLantern position={[0.46, -0.01, 0.38]} phase={1.1} />
      <CornerPillar position={[-0.42, -0.01, 0.30]} rotY={0.4} />
      <CornerPillar position={[0.42, -0.01, 0.30]} rotY={-0.4} />
      <TavernBarrel position={[-0.50, -0.01, -0.14]} scale={1.0} rotY={0.3} />
      <TavernBarrel position={[-0.56, -0.01, -0.04]} scale={0.86} rotY={1.4} />
      <TavernBarrel position={[0.50, -0.01, 0.14]} scale={0.92} rotY={-0.6} />

      {/* Wehende Brezelbach-Wimpel am Platzrand */}
      <TavernBanner position={[-0.28, -0.01, -0.48]} rotationY={0.12} color="#9c2d24" />
      <TavernBanner position={[0.28, -0.01, -0.48]} rotationY={-0.12} color="#27507a" />

      {/* Anklickbares Brezelbach-Maskottchen (kleiner Rabe) */}
      <MascotRaven position={[0.44, -0.01, -0.16]} onInteract={onInteract} />

      {/* Schwebende Abend-Glühwürmchen / Lichtstäubchen */}
      <EveningFireflies />

      {/* Spiel-Reaktionen (Krönungs-Funken & Schlag-Staub) */}
      {bursts.map((b) => (
        <ArenaBurst key={b.id} burst={b} onDone={(id) => setBursts((cur) => cur.filter((x) => x.id !== id))} />
      ))}
    </group>
  );
}
