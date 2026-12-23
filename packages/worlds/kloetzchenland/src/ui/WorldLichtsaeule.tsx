import { useFrame } from '@react-three/fiber';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useRef, type RefObject } from 'react';
import type { Mesh } from 'three';

/*
 * Lichtsäule am aktiven Wegpunkt: ein offener Zylinder ohne Nebel und ohne Licht (ein Zeichenaufruf). Weiter entfernte
 * Ziele rückt sie auf `REICHWEITE` Blöcke in ihre Richtung heran, damit Sichtweite und Kameraebene sie nicht abschneiden.
 */

const REICHWEITE = 64;
/** Reicht über die höchsten Berge, bleibt aber auch am Rand der Reichweite vor der Kameraebene (180). */
const HOEHE = 130;

export interface Lichtsaeule {
  x: number;
  z: number;
  color: string;
}

export function WorldLichtsaeule({ punkt, playerPoseRef, tisch }: { punkt: Lichtsaeule; playerPoseRef: RefObject<AvatarPoseRefState>; /** Modell auf dem Tisch: kurz. */ tisch: boolean }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const [x, , z] = playerPoseRef.current.pos;
    const dx = punkt.x - x;
    const dz = punkt.z - z;
    const dist = Math.hypot(dx, dz);
    const k = dist > REICHWEITE ? REICHWEITE / dist : 1;
    const hoehe = tisch ? 40 : HOEHE;
    mesh.position.set(x + dx * k, hoehe / 2, z + dz * k);
    // Mit der Entfernung breiter, damit sie auch weit weg ein paar Bildpunkte behält.
    const breite = Math.max(0.2, Math.min(dist, REICHWEITE) * 0.01);
    mesh.scale.set(breite, hoehe, breite);
  });
  return (
    <mesh ref={ref} name="wegpunkt-saeule" frustumCulled={false}>
      <cylinderGeometry args={[1, 1, 1, 8, 1, true]} />
      <meshBasicMaterial color={punkt.color} transparent opacity={0.55} depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
  );
}
