/**
 * Körperlicher 3D-Feinschliff für den Tisch-Baukasten (P6, #1460):
 * - Vier in einer Reihe: Scheiben fallen mit Schwerkraft und klapperndem Rückprall in die Spalte
 *   (`FallingDisc` + `stepDiscDrop`); Auslöse-Hebel am Partieende leert das Gestell (`RackLever`).
 * - Go: Gefangene Steine wandern im Bogen in den Deckel (`CaptureLid`).
 * Alles bleibt reine Darstellung – kein Zug entsteht aus der Physik.
 */
import type { PieceLook } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';

const GRAVITY = 9.81;
const RESTITUTION = 0.34;
const STOP_SPEED = 0.14;

export interface DiscDropState {
  y: number;
  vy: number;
  bounces: number;
  settled: boolean;
}

/**
 * Ein Zeitschritt für das Fallen einer Vier-in-einer-Reihe-Scheibe bis auf `targetY`.
 * Deterministisch testbar; `hit` ist `true` genau beim ersten Aufprall (für Aufprallklang).
 */
export function stepDiscDrop(state: DiscDropState, targetY: number, dt: number): { next: DiscDropState; hit: boolean } {
  if (state.settled) return { next: state, hit: false };
  const step = Math.min(0.05, Math.max(0.001, dt));
  let vy = state.vy - GRAVITY * step;
  let y = state.y + vy * step;
  let bounces = state.bounces;
  let settled = false;
  let hit = false;

  if (y <= targetY) {
    y = targetY;
    if (bounces === 0 && Math.abs(vy) > 0.25) hit = true;
    bounces += 1;
    vy = -vy * RESTITUTION;
    if (bounces >= 3 || Math.abs(vy) < STOP_SPEED) {
      vy = 0;
      settled = true;
    }
  }
  return { next: { y, vy, bounces, settled }, hit };
}

/**
 * Lässt eine neu eingeworfene Scheibe in der Spalte mit Schwerkraft und Klappern fallen.
 * Beim Auslösen des Hebels (`drained`) purzelt die Scheibe nach unten aus dem Gestell heraus.
 */
export function FallingDisc({
  startY,
  targetY,
  animate,
  drained,
  drainIndex,
  onImpact,
  children,
}: {
  startY: number;
  targetY: number;
  animate: boolean;
  drained: boolean;
  drainIndex: number;
  onImpact?: () => void;
  children: ReactNode;
}) {
  const group = useRef<Group>(null);
  const state = useRef<DiscDropState>({
    y: animate ? startY : targetY,
    vy: 0,
    bounces: 0,
    settled: !animate,
  });
  const drainState = useRef<{ active: boolean; y: number; vy: number; z: number; vz: number; rot: number }>({
    active: false,
    y: 0,
    vy: 0,
    z: 0,
    vz: 0,
    rot: 0,
  });

  useEffect(() => {
    if (drained) {
      drainState.current = {
        active: true,
        y: 0,
        vy: -0.05 - (drainIndex % 5) * 0.04,
        z: 0,
        vz: ((drainIndex % 2 === 0 ? 1 : -1) * (0.08 + (drainIndex % 4) * 0.03)),
        rot: 0,
      };
    } else {
      drainState.current.active = false;
      if (group.current) {
        group.current.position.set(0, 0, 0);
        group.current.rotation.set(0, 0, 0);
        group.current.visible = true;
      }
    }
  }, [drained, drainIndex]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (drainState.current.active) {
      const d = drainState.current;
      const step = Math.min(0.05, dt);
      d.vy -= GRAVITY * step;
      d.y += d.vy * step;
      d.z += d.vz * step;
      d.rot += step * 4;
      g.position.set(0, d.y, d.z);
      g.rotation.x = d.rot;
      if (targetY + d.y < -0.18) g.visible = false;
      return;
    }
    if (state.current.settled) {
      g.position.y = 0;
      return;
    }
    const { next, hit } = stepDiscDrop(state.current, targetY, dt);
    state.current = next;
    g.position.y = next.y - targetY;
    if (hit) onImpact?.();
  });

  return (
    <group ref={group} position={[0, animate ? startY - targetY : 0, 0]}>
      {children}
    </group>
  );
}

/** Kleiner Auslöse-Hebel seitlich am Vier-in-einer-Reihe-Gestell (nur am Partieende zum Leeren). */
export function RackLever({
  x,
  y,
  z,
  pulled,
  onToggle,
}: {
  x: number;
  y: number;
  z: number;
  pulled: boolean;
  onToggle: () => void;
}) {
  const arm = useRef<Group>(null);
  const angle = useRef(pulled ? -0.95 : 0.25);

  useFrame((_, dt) => {
    const g = arm.current;
    if (!g) return;
    const goal = pulled ? -0.95 : 0.25;
    angle.current += (goal - angle.current) * Math.min(1, dt * 12);
    g.rotation.z = angle.current;
  });

  return (
    <group
      position={[x, y, z]}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      {/* Lagerbock */}
      <mesh>
        <boxGeometry args={[0.014, 0.022, 0.018]} />
        <meshStandardMaterial color="#2b4270" roughness={0.5} />
      </mesh>
      {/* Beweglicher Hebelarm mit rotem Knopf */}
      <group ref={arm} position={[0.004, 0, 0]} rotation={[0, 0, pulled ? -0.95 : 0.25]}>
        <mesh position={[0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.003, 0.003, 0.038, 12]} />
          <meshStandardMaterial color="#d8a838" metalness={0.55} roughness={0.3} />
        </mesh>
        <mesh position={[0.04, 0, 0]}>
          <sphereGeometry args={[0.009, 16, 12]} />
          <meshStandardMaterial color="#c62828" roughness={0.35} emissive={pulled ? '#000000' : '#e6b450'} emissiveIntensity={pulled ? 0 : 0.35} />
        </mesh>
      </group>
    </group>
  );
}

const CAPTURE_MS = 520;

/**
 * Einzelner gefangener Go-Stein, der beim Erscheinen im Bogen aus Richtung Brettmitte
 * in seinen Platz im Deckel wandert.
 */
function FlyingCaptureStone({
  from,
  to,
  animate,
  renderStone,
}: {
  from: [number, number, number];
  to: [number, number, number];
  animate: boolean;
  renderStone: () => ReactNode;
}) {
  const group = useRef<Group>(null);
  const born = useRef(animate ? performance.now() : -1);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    if (born.current < 0) {
      g.position.set(to[0], to[1], to[2]);
      return;
    }
    const k = Math.min(1, (performance.now() - born.current) / CAPTURE_MS);
    const e = 1 - (1 - k) * (1 - k);
    g.position.set(
      from[0] + (to[0] - from[0]) * e,
      from[1] + (to[1] - from[1]) * e + Math.sin(Math.PI * k) * 0.055,
      from[2] + (to[2] - from[2]) * e,
    );
    if (k >= 1) born.current = -1;
  });

  return (
    <group ref={group} position={animate ? from : to}>
      {renderStone()}
    </group>
  );
}

/** Go-Deckel mit gefangenen Steinen: neu gefangene Steine fliegen sichtbar aus Richtung Brett hinein. */
export function CaptureLid({
  at,
  count,
  color,
  piece,
  renderPiece,
}: {
  at: readonly [number, number];
  count: number;
  color?: string;
  piece: PieceLook;
  renderPiece: (look: PieceLook) => ReactNode;
}) {
  const n = Math.min(60, Math.max(0, count));
  const [baseline, setBaseline] = useState(n);
  const prevRef = useRef(n);

  useEffect(() => {
    // Beim Neustart (count sinkt) wieder ohne Animation aufsetzen.
    if (n < prevRef.current) setBaseline(n);
    prevRef.current = n;
  }, [n]);

  const origin: [number, number, number] = [-at[0] * 0.55, 0.04, -at[1] * 0.55];

  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.07, 0.065, 0.012, 32]} />
        <meshStandardMaterial color={color ?? '#6b4a2b'} roughness={0.8} />
      </mesh>
      {Array.from({ length: n }, (_, i) => {
        const a = i * 2.399963;
        const r = 0.05 * Math.sqrt((i + 0.5) / 60 + 0.1);
        const to: [number, number, number] = [Math.cos(a) * r, 0.014 + Math.floor(i / 24) * 0.007, Math.sin(a) * r];
        return (
          <FlyingCaptureStone
            key={i}
            from={origin}
            to={to}
            animate={i >= baseline}
            renderStone={() => renderPiece(piece)}
          />
        );
      })}
    </group>
  );
}
