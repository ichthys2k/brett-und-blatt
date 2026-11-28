/**
 * Gemeinsame Bausteine der handgebauten Bretter (Plättchen, Wahlknöpfe), die Paare finden noch braucht.
 * Domino, Wortgitter, Farbe & Form (S3e) sowie Grafschaft (S3d) kommen aus dem Tisch-Baukasten.
 */
import { useState } from 'react';
import { TABLE_RADIUS } from './Tavern';
import { GOLD, labelTexture } from './text';
import { Button3D } from './ui3d';
import { pulse } from '../haptics';
import { choiceOffset } from '../ui-state';

/** Vorderkante, von der Tischmitte aus: Hier stehen die Wahlknöpfe, leicht erhöht wie der Kartenfächer. */
const FRONT = TABLE_RADIUS - 0.2;

/** Ein Plättchen mit Schrift; flach (Standard) oder aufgestellt. */
export function Tile({ label, position, size, background, color = '#1d1510', onPress, glow, selected, rotation = [-Math.PI / 2, 0, 0] }: { label: string; position: [number, number, number]; size: number; background: string; color?: string; onPress?: () => void; glow?: boolean; selected?: boolean; rotation?: [number, number, number] }) {
  const [hover, setHover] = useState(false);
  const texture = labelTexture([label], { width: 128, height: 128, background, color, border: selected ? '#7fd18b' : hover && onPress ? '#ffffff' : glow ? GOLD : null, font: label.length > 2 ? 38 : label.length === 2 ? 50 : 70 });
  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={hover && onPress ? 1.08 : 1}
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
        setHover(true);
        pulse('hover');
      }}
      onPointerOut={() => setHover(false)}
    >
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
}

/** Knöpfe zur Wahl zwischen mehreren Zügen, seitenweise zu acht; liegt in einer Gruppe in der Tischmitte. */
export function Choices({ options, onPick, onClose }: { options: { move: unknown; label: string }[]; onPick: (move: unknown) => void; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const per = 8;
  const pages = Math.max(1, Math.ceil(options.length / per));
  const shown = options.slice(page * per, page * per + per);
  return (
    <group position={[choiceOffset(), 0.3, FRONT - 0.1]} rotation={[-0.35, 0, 0]}>
      {shown.map((o, i) => (
        <Button3D key={`${page}-${o.label || i}`} label={o.label} position={[0, -i * 0.042, 0]} width={0.46} height={0.038} onPress={() => onPick(o.move)} />
      ))}
      {pages > 1 && <Button3D label={`Weitere (${page + 1}/${pages})`} position={[-0.12, -shown.length * 0.042, 0]} width={0.22} height={0.034} onPress={() => setPage((page + 1) % pages)} />}
      <Button3D label="Abbrechen" position={[pages > 1 ? 0.12 : 0, -shown.length * 0.042, 0]} width={0.2} height={0.034} onPress={onClose} />
    </group>
  );
}
