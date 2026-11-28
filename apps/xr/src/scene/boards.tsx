/**
 * Gemeinsame Bausteine der handgebauten Bretter und die Schachfigur für die geschlagenen Figuren am Rand
 * (`Captured.tsx`). Die Brettspiele ziehen nach und nach in den Tisch-Baukasten (`BaukastenTable.tsx`):
 * S1 Tic-Tac-Toe, Vier in einer Reihe, Mühle; S3a Steinspiele; S3b Schach, Dame, Vierer-Schach, Sternhalma.
 * Ohne Regeln: Gezeigt wird die Sicht (`view`), anklickbar sind nur Ziele aus `legalMoves`,
 * und geschickt wird immer der passende Eintrag aus `legalMoves` selbst.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import { useState, type ReactNode } from 'react';
import { TABLE_CENTER } from './Tavern';
import { GOLD } from './text';
import { pulse } from '../haptics';

export interface BoardProps {
  game: GameMessage;
  onMove: (move: unknown) => void;
}

const TOP = TABLE_CENTER[1] + 0.002;
const IVORY = '#efe3c8';
const EBONY = '#2b1b10';

/** Indizes der Züge, die ein Brett selbst anbietet; der Rest kommt ins 2D-Fenster. */
export function boardMoveIndexes(gameId: string, moves: unknown[]): Set<number> {
  const handled = new Set<number>();
  moves.forEach((m, i) => {
    const t = (m as { type?: string; t?: string }).type ?? (m as { t?: string }).t;
    if (gameId === 'factor-grid' && t === 'pick') handled.add(i);
    if (gameId === 'battleship' && t === 'shoot') handled.add(i);
    if (gameId === 'ludo' && (t === 'roll' || t === 'move')) handled.add(i);
    if (gameId === 'dominoes' && (t === 'play' || t === 'draw')) handled.add(i);
    if ((gameId === 'scrabble' || gameId === 'color-and-shape' || gameId === 'grafschaft') && (t === 'play' || t === 'place')) handled.add(i);
    if (gameId === 'kniffel' && (t === 'roll' || t === 'hold' || t === 'unhold' || t === 'toggleHold')) handled.add(i);
    if (gameId === 'maexle' && t === 'roll') handled.add(i);
    if (gameId === 'pairs' && t === 'flip') handled.add(i);
    if (gameId === 'low-flight' && (t === 'draw' || t === 'takeDiscard' || t === 'reveal' || t === 'swap' || t === 'flip')) handled.add(i);
  });
  return handled;
}

/** Mindest-Trefferradius eines Ziels (#585): Mit Hand und Pinch trifft man kleiner als 1,5 cm nicht verlässlich. */
export const MIN_TARGET_HIT = 0.016;

/** Ein leuchtendes Ziel auf dem Brett: Zeigen, Antippen oder Greifen löst den Zug aus. */
export function Target({ position, size, onPress, label }: { position: [number, number, number]; size: number; onPress: () => void; label?: string }) {
  const [hover, setHover] = useState(false);
  return (
    <group
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        pulse('hover');
      }}
      onPointerOut={() => setHover(false)}
      userData={{ label }}
    >
      <mesh>
        <circleGeometry args={[size, 32]} />
        <meshBasicMaterial color={GOLD} transparent opacity={hover ? 0.85 : 0.45} toneMapped={false} />
      </mesh>
      {/* Größere, unsichtbare Trefferfläche für kleine Ziele */}
      {size < MIN_TARGET_HIT && (
        <mesh visible={false}>
          <circleGeometry args={[MIN_TARGET_HIT, 16]} />
        </mesh>
      )}
    </group>
  );
}

export function Plate({ size, children, color = '#7a5230' }: { size: [number, number]; children?: ReactNode; color?: string }) {
  return (
    <group position={[TABLE_CENTER[0], TOP, TABLE_CENTER[2]]}>
      <mesh position={[0, 0.008, 0]}>
        <boxGeometry args={[size[0], 0.016, size[1]]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {children}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Schach: Figuren aus einfachen Körpern, Stellung aus dem FEN-Text der Sicht



export function Piece({ type, white, tint }: { type: string; white: boolean; tint?: string }) {
  const color = tint ?? (white ? IVORY : EBONY);
  const mat = <meshStandardMaterial color={color} roughness={0.45} metalness={0.05} />;
  const body = type === 'p' ? 0.028 : type === 'k' || type === 'q' ? 0.05 : 0.04;
  return (
    <group>
      <mesh position={[0, 0.005, 0]}>
        <cylinderGeometry args={[0.016, 0.019, 0.01, 20]} />
        {mat}
      </mesh>
      <mesh position={[0, 0.01 + body / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.014, body, 20]} />
        {mat}
      </mesh>
      {type === 'p' && (
        <mesh position={[0, 0.01 + body + 0.006, 0]}>
          <sphereGeometry args={[0.011, 16, 12]} />
          {mat}
        </mesh>
      )}
      {type === 'r' && (
        <mesh position={[0, 0.01 + body + 0.006, 0]}>
          <boxGeometry args={[0.024, 0.014, 0.024]} />
          {mat}
        </mesh>
      )}
      {type === 'b' && (
        <mesh position={[0, 0.01 + body + 0.01, 0]}>
          <coneGeometry args={[0.011, 0.026, 16]} />
          {mat}
        </mesh>
      )}
      {type === 'n' && (
        <mesh position={[0, 0.01 + body + 0.008, 0.004]} rotation={[0.5, 0, 0]}>
          <boxGeometry args={[0.014, 0.026, 0.02]} />
          {mat}
        </mesh>
      )}
      {type === 'q' && (
        <mesh position={[0, 0.01 + body + 0.008, 0]}>
          <sphereGeometry args={[0.013, 16, 12]} />
          <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} />
        </mesh>
      )}
      {type === 'k' && (
        <group position={[0, 0.01 + body + 0.012, 0]}>
          <mesh>
            <boxGeometry args={[0.006, 0.026, 0.006]} />
            <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.004, 0]}>
            <boxGeometry args={[0.018, 0.006, 0.006]} />
            <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  );
}

