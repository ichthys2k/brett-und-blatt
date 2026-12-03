/**
 * Eigene Stube (#1123): Tür an der vorderen Wand (im Schankraum „in meine Stube“, in der Stube „zurück“) und das
 * Pokalregal mit Pokalen und Stempeln. Inhalt und Lage aus `stube.ts`.
 */
import { STUBE_DOOR, STUBE_SHELF, shelfLines, type Showcase } from '../stube';
import { labelTexture } from './text';
import { Button3D } from './ui3d';

export function StubeDoor({ label, onPress }: { label: string; onPress: () => void }) {
  const { width, height, position, yaw } = STUBE_DOOR;
  return (
    <group position={position} rotation={[0, yaw, 0]} name="stuben-tuer">
      {/* Türblatt mit Rahmen; der Knopf darauf öffnet sie. */}
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[width + 0.1, height + 0.05, 0.03]} />
        <meshStandardMaterial color="#3a2616" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0, 0.004]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#6b4423" roughness={0.75} />
      </mesh>
      <mesh position={[width * 0.36, -0.05, 0.02]}>
        <sphereGeometry args={[0.025, 12, 8]} />
        <meshStandardMaterial color="#c9a227" metalness={0.6} roughness={0.35} />
      </mesh>
      <Button3D label={label} position={[0, 0.35, 0.02]} width={width - 0.1} height={0.12} onPress={onPress} />
    </group>
  );
}

export function TrophyShelf({ showcase }: { showcase: Showcase }) {
  const { width, height, position, yaw } = STUBE_SHELF;
  const lines = shelfLines(showcase);
  const pixelsW = 1024;
  const pixelsH = Math.round((pixelsW * height) / width);
  const texture = labelTexture(lines, { width: pixelsW, height: pixelsH, background: '#2b1d14', color: '#f3e7c9', border: null, align: 'left', font: Math.round((pixelsH / Math.max(lines.length + 1, 10)) * 0.6) });
  return (
    <group position={position} rotation={[0, yaw, 0]} name="pokalregal">
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry args={[width + 0.1, height + 0.1, 0.04]} />
        <meshStandardMaterial color="#4a2f1c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
