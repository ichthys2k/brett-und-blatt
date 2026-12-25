/**
 * Bedienelemente im Raum: Schaltflächen und Schilder als Flächen mit gemalter Schrift.
 * Zeigen (Strahl des Controllers), Antippen mit dem Finger und Klicken mit der Maus lösen
 * dieselben Pointer-Ereignisse aus (@react-three/xr).
 */
import type { ThreeEvent } from '@react-three/fiber';
import { useState } from 'react';
import { GOLD, GREEN, INK, WOOD, WOOD_DARK, labelTexture } from './text';
import { pulse } from '../haptics';

export interface Button3DProps {
  label: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  width?: number;
  height?: number;
  onPress?: () => void;
  disabled?: boolean;
  active?: boolean;
  /** Immer über allem zeichnen (Menüfenster), damit der Tisch es nie verdeckt. */
  overlay?: boolean;
  /** Breite der Schrift-Leinwand in Pixeln (kleiner spart Grafikspeicher). */
  pixels?: number;
}

export function Button3D({ label, position, rotation, width = 0.3, height = 0.07, onPress, disabled, active, overlay, pixels = 512 }: Button3DProps) {
  const [hover, setHover] = useState(false);
  const pixelsW = pixels;
  const pixelsH = Math.max(64, Math.round((pixelsW * height) / width));
  const texture = labelTexture([label], {
    width: pixelsW,
    height: pixelsH,
    background: disabled ? '#3a2e24' : active ? GREEN : hover ? WOOD : WOOD_DARK,
    color: disabled ? '#9a8a74' : INK,
    border: hover && !disabled ? INK : GOLD,
    font: Math.round(pixelsH * 0.5),
  });
  const press = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (!disabled) onPress?.();
  };
  return (
    <mesh
      position={position}
      rotation={rotation}
      renderOrder={overlay ? 10 : 0}
      scale={hover && !disabled ? 1.04 : 1}
      onClick={press}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        pulse('hover');
      }}
      onPointerOut={() => setHover(false)}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthTest={!overlay} />
    </mesh>
  );
}

/** Durchlässig für Strahl, Finger und Maus: das Schild fängt kein Antippen ab, das dahinter liegt. */
const NO_RAYCAST = () => undefined;

/** Ein Schild mit mehreren Zeilen, ohne Bedienung. `passive` lässt Zeigen und Antippen hindurch. */
export function Sign({ lines, position, rotation, width = 0.4, height = 0.12, background, overlay, passive, pixelsW = 512, font }: { lines: string[]; position: [number, number, number]; rotation?: [number, number, number]; width?: number; height?: number; background?: string | null; overlay?: boolean; passive?: boolean; pixelsW?: number; font?: number }) {
  const pixelsH = Math.round((pixelsW * height) / width);
  const texture = labelTexture(lines, { width: pixelsW, height: pixelsH, font: font ?? Math.round((pixelsH / Math.max(lines.length, 1)) * 0.62), background: background === undefined ? WOOD_DARK : background });
  return (
    <mesh position={position} rotation={rotation} renderOrder={overlay ? 10 : 0} raycast={passive ? NO_RAYCAST : undefined}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthTest={!overlay} />
    </mesh>
  );
}
