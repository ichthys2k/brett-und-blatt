/**
 * Plättchen im Tisch-Baukasten (S3d, #966): quadratische Zahl- und Buchstabenplättchen, Sechsecke mit Landschaft
 * (Besitzer als farbiger Rand) und die Bank vor dem eigenen Platz. Lage-Rechnung rein (`benchSlot`).
 */
import type { TileObject } from '@brett-und-blatt/engine';
import { useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Vec3 } from './layout';

const GOLD = '#e6b450';
export const BENCH_Z = 0.4;
export const BENCH_STEP = 0.09;

/** Plättchen i von n in der Bank (Tischkoordinaten) und seine Neigung. */
export function benchSlot(i: number, n: number): { position: Vec3; rotation: Vec3 } {
  return { position: [(i - (n - 1) / 2) * BENCH_STEP, 0.07, BENCH_Z], rotation: [0.7, 0, 0] };
}

const textures = new Map<string, CanvasTexture>();

function labelTexture(label: string, background: string | null, color: string): CanvasTexture {
  const key = `${label}|${background}|${color}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 128, 128);
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...label].length;
  ctx.font = `700 ${chars > 2 ? 40 : chars === 2 ? 62 : 84}px system-ui, "Noto Color Emoji", sans-serif`;
  ctx.fillText(label, 64, 70);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (textures.size > 300) textures.clear();
  textures.set(key, texture);
  return texture;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
};

/** Dominostein: zwei Hälften mit Augen (bis 6), darüber nur die Zahl. Breite 2 : 1. */
function dominoTexture(a: number, b: number): CanvasTexture {
  const key = `domino:${a}:${b}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fbf5e6';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#7a6a55';
  ctx.fillRect(126, 14, 4, 100);
  ctx.fillStyle = '#1d1510';
  [a, b].forEach((n, half) => {
    const pips = PIPS[n];
    if (pips)
      for (const [x, y] of pips) {
        ctx.beginPath();
        ctx.arc(half * 128 + x * 128, y * 128, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 64px system-ui, sans-serif';
      ctx.fillText(String(n), half * 128 + 64, 68);
    }
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

/** Ein Plättchen flach in der Ebene; Unterkante bei y = 0. `size`: Kantenlänge bzw. Durchmesser. */
export function TileMesh({ tile, size, position, rotation, lit = false, selected = false, onPress, hover }: { tile: TileObject; size: number; position: Vec3; rotation?: Vec3; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const hex = tile.shape === 'hex';
  const domino = tile.shape === 'domino';
  const glow = lit || on || selected || tile.mark === 'win';
  const r = size / 2;
  return (
    <group
      position={position}
      rotation={rotation}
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
      userData={{ label: tile.label }}
    >
      {hex ? (
        <mesh position={[0, 0.006, 0]} rotation={[0, Math.PI / 6, 0]}>
          <cylinderGeometry args={[r, r, 0.012, 6]} />
          <meshStandardMaterial color={glow ? GOLD : tile.background} roughness={0.8} />
        </mesh>
      ) : domino ? (
        <mesh position={[0, 0.006, 0]}>
          <boxGeometry args={[size * 0.96, 0.012, size * 0.48]} />
          <meshStandardMaterial color={selected ? '#2f5d3a' : glow ? GOLD : '#fbf5e6'} roughness={0.5} />
        </mesh>
      ) : (
        <mesh position={[0, 0.006, 0]}>
          <boxGeometry args={[size * 0.92, 0.012, size * 0.92]} />
          <meshStandardMaterial color={selected ? '#2f5d3a' : glow ? GOLD : tile.background} roughness={0.6} />
        </mesh>
      )}
      <mesh position={[0, 0.0125, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={domino ? [size * 0.92, size * 0.46] : [size * 0.8, size * 0.8]} />
        <meshBasicMaterial map={domino && tile.halves ? dominoTexture(tile.halves[0], tile.halves[1]) : labelTexture(tile.label, hex ? null : tile.background, tile.color ?? '#1d1510')} transparent={hex} toneMapped={false} />
      </mesh>
      {tile.ring && (
        <mesh position={[0, 0.0128, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r * 0.78, r * 0.92, hex ? 6 : 4, 1, hex ? Math.PI / 6 : Math.PI / 4]} />
          <meshBasicMaterial color={tile.ring} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
