/**
 * Kurzer Einstieg in die Bedienung: eine Tafel mit den Tasten. Sie steht beim ersten Betreten der
 * Brille anstelle des Fensters und lässt sich später wieder aufrufen („❓ Tasten“).
 */
import { useXR } from '@react-three/xr';
import type { ReactNode } from 'react';
import { closeIntro, isIntroShown } from '../ui-state';
import { TABLE_CENTER } from './Tavern';
import { WOOD_DARK, labelTexture } from './text';
import { Button3D } from './ui3d';

export const INTRO_LINES = [
  'So bedienst du die Taverne',
  '👆 Abzug: antippen; halten: Figuren und Karten greifen',
  '🕹 Linker Stick vor: teleportieren oder gehen',
  '🪑 Linker Stick zurück: vom Stuhl aufstehen',
  '↻ Rechter Stick: drehen',
  '✊ Griff-Taste am Tischrand: Tisch schieben und drehen',
  '⌚ Handfläche zum Gesicht drehen: kleines Menü',
  '🤏 Ohne Controller: Daumen und Zeigefinger zusammen',
  '⭕ Meta-Taste halten: neu ausrichten',
];

const SIZE = { w: 1200, h: 720 };

/** Zeigt die Tafel mit den Tasten, sonst das, was sonst dort steht. */
export function IntroGate({ children }: { children: ReactNode }) {
  const inSession = useXR((state) => Boolean(state.session));
  if (!isIntroShown(inSession)) return <>{children}</>;
  const texture = labelTexture(['', ...INTRO_LINES, ''], { width: SIZE.w, height: SIZE.h, background: WOOD_DARK, font: 40, align: 'left' });
  return (
    <group position={[TABLE_CENTER[0], 1.3, TABLE_CENTER[2] - 0.3]}>
      <mesh renderOrder={10}>
        <planeGeometry args={[0.92, (0.92 * SIZE.h) / SIZE.w]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} depthTest={false} />
      </mesh>
      <Button3D label="✓ Verstanden" position={[0, -(0.46 * SIZE.h) / SIZE.w - 0.055, 0]} width={0.36} height={0.075} overlay active onPress={closeIntro} />
    </group>
  );
}
