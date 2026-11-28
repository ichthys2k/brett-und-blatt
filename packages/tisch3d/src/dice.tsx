/**
 * Würfel und Becher im Tisch-Baukasten (S3c, #966): Würfel mit Augen, kurze Rollanimation bei jedem Wurf
 * (reine Optik, das Ergebnis kommt vom Server), gehaltene Würfel stehen höher und leuchten; der Becher
 * würfelt beim Antippen bzw. Loslassen und deckt bei Mäxle die Würfel der anderen zu.
 */
import type { CupZone, DiceZone } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { CanvasTexture, SRGBColorSpace, type Group } from 'three';
import type { Vec3 } from './layout';

const GOLD = '#e6b450';
export const DIE = 0.05;
const ROLL_MS = 650;
const STEP = 1.6;

/** Lage von Würfel i (Tischkoordinaten, Mitte der Unterseite). */
export function dieSpot(zone: DiceZone, i: number): Vec3 {
  const size = zone.size ?? DIE;
  return [zone.at[0] + (i - (zone.values.length - 1) / 2) * size * STEP, 0, zone.at[1]];
}

const pipTextures = new Map<string, CanvasTexture>();
const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

/** Oberseite mit Augen (1–6), sonst mit Zahl bzw. „?“. */
function faceTexture(value: number | null, held: boolean): CanvasTexture {
  const key = `${value}:${held}`;
  const hit = pipTextures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = held ? '#f6e3a8' : '#fbf5e6';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1d1510';
  const pips = value === null ? undefined : PIPS[value];
  if (pips)
    for (const [x, y] of pips) {
      ctx.beginPath();
      ctx.arc(x * 128, y * 128, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 70px system-ui, sans-serif';
    ctx.fillText(value === null ? '?' : String(value), 64, 70);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  pipTextures.set(key, texture);
  return texture;
}

/** Ein Würfel; `tick` neu = einmal rollen. */
export function DieMesh({ value, position, size = DIE, held = false, lit = false, tick, onPress, hover }: { value: number | null; position: Vec3; size?: number; held?: boolean; lit?: boolean; tick?: string; onPress?: () => void; hover?: () => void }) {
  const spin = useRef<Group>(null);
  const born = useRef(-1);
  const seen = useRef(tick);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (tick !== seen.current) {
      seen.current = tick;
      if (!held && value !== null) born.current = performance.now();
    }
  }, [tick, held, value]);
  useFrame(() => {
    const g = spin.current;
    if (!g) return;
    const k = born.current < 0 ? 0 : Math.max(0, 1 - (performance.now() - born.current) / ROLL_MS);
    if (k === 0) {
      born.current = -1;
      g.rotation.set(0, 0, 0);
      g.position.y = size / 2;
      return;
    }
    g.rotation.set(k * 7, k * 9, k * 5);
    g.position.y = size / 2 + Math.abs(Math.sin((1 - k) * Math.PI * 3)) * 0.06 * k;
  });
  return (
    <group
      position={[position[0], position[1] + (held ? 0.012 : 0), position[2]]}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: value === null ? 'Würfel' : `Würfel ${value}` }}
    >
      <group ref={spin} position={[0, size / 2, 0]}>
        {/* Reihenfolge der Seiten bei BoxGeometry: +x, −x, +y (oben), −y, +z, −z */}
        <mesh>
          <boxGeometry args={[size, size, size]} />
          <meshStandardMaterial attach="material-0" color={held ? '#f6e3a8' : '#fbf5e6'} roughness={0.35} emissive={lit || on ? GOLD : '#000000'} emissiveIntensity={lit ? (on ? 0.45 : 0.25) : 0} />
          <meshStandardMaterial attach="material-1" color={held ? '#f6e3a8' : '#fbf5e6'} roughness={0.35} emissive={lit || on ? GOLD : '#000000'} emissiveIntensity={lit ? (on ? 0.45 : 0.25) : 0} />
          <meshStandardMaterial attach="material-2" map={faceTexture(value, held)} roughness={0.35} emissive={lit ? GOLD : '#000000'} emissiveIntensity={lit ? 0.2 : 0} />
          <meshStandardMaterial attach="material-3" color={held ? '#f6e3a8' : '#fbf5e6'} roughness={0.35} />
          <meshStandardMaterial attach="material-4" color={held ? '#f6e3a8' : '#fbf5e6'} roughness={0.35} emissive={lit || on ? GOLD : '#000000'} emissiveIntensity={lit ? (on ? 0.45 : 0.25) : 0} />
          <meshStandardMaterial attach="material-5" color={held ? '#f6e3a8' : '#fbf5e6'} roughness={0.35} emissive={lit || on ? GOLD : '#000000'} emissiveIntensity={lit ? (on ? 0.45 : 0.25) : 0} />
        </mesh>
      </group>
    </group>
  );
}

/** Würfelbecher; `covering`: steht umgedreht über den Würfeln. */
export function CupMesh({ position, lit = false, covering = false, onPress, hover }: { position: Vec3; lit?: boolean; covering?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const h = covering ? 0.09 : 0.1;
  return (
    <group
      position={position}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: 'Würfeln' }}
    >
      <mesh position={[0, h / 2, 0]} rotation={covering ? [Math.PI, 0, 0] : [0, 0, 0]}>
        <cylinderGeometry args={[covering ? 0.075 : 0.05, covering ? 0.06 : 0.062, h, 28, 1, !covering]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.6} emissive={lit ? GOLD : '#000000'} emissiveIntensity={lit ? (on ? 0.45 : 0.25) : 0} side={2} />
      </mesh>
    </group>
  );
}

/** Glocke (Obstglocke): Messingkuppel auf einem Fuß mit Knopf; läutet beim Antippen. */
export function BellMesh({ position, lit = false, onPress, hover }: { position: Vec3; lit?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const glow = lit || on;
  return (
    <group
      position={position}
      scale={on && onPress ? 1.08 : 1}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: 'Glocke läuten' }}
    >
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.05, 0.055, 0.012, 32]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.032, 0]}>
        <sphereGeometry args={[0.042, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={glow ? '#ffd76a' : '#d9a441'} metalness={0.7} roughness={0.28} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.35 : 0} />
      </mesh>
      <mesh position={[0, 0.078, 0]}>
        <sphereGeometry args={[0.008, 14, 10]} />
        <meshStandardMaterial color="#d9a441" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}
