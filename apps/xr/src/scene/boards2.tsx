/**
 * Dame mit 3D-Steinen (#349). Mühle (S1, #964) sowie Reversi, Gomoku und Go (S3a, #966) kommen aus dem
 * Tisch-Baukasten. Wie in boards.tsx gilt: Gezeigt wird nur die Sicht,
 * anklickbar sind nur Ziele aus `legalMoves`, geschickt wird der Eintrag selbst.
 */
import { Knockable } from './Knockable';
import { useState, type ReactNode } from 'react';
import { TABLE_CENTER } from './Tavern';
import { GOLD } from './text';
import type { BoardProps } from './boards';
import { pulse } from '../haptics';
import { Bowl, movesFor, useGrab } from './grab';

const TOP = TABLE_CENTER[1] + 0.002;
const BOARD = 0.42;
const DARK = '#1f1712';
const LIGHT = '#efe3c8';

function Plate({ size, color, children }: { size: number; color: string; children?: ReactNode }) {
  return (
    <group position={[TABLE_CENTER[0], TOP, TABLE_CENTER[2]]}>
      <mesh position={[0, 0.008, 0]}>
        <boxGeometry args={[size, 0.016, size]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {children}
    </group>
  );
}

/** Ein anklickbares, leuchtendes Ziel; flach auf dem Brett. */
function Spot({ x, z, r, onPress, y = 0.019 }: { x: number; z: number; r: number; onPress: () => void; y?: number }) {
  const [hover, setHover] = useState(false);
  return (
    <mesh
      position={[x, y, z]}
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
    >
      <circleGeometry args={[r, 24]} />
      <meshBasicMaterial color={GOLD} transparent opacity={hover ? 0.95 : 0.6} toneMapped={false} />
    </mesh>
  );
}

function Stone({ x, z, r, white, glow = false, knockId }: { x: number; z: number; r: number; white: boolean; glow?: boolean; knockId?: string }) {
  const mesh = (
    <mesh position={[x, 0.016 + r * 0.25, z]} scale={[1, 0.38, 1]}>
      <sphereGeometry args={[r, 20, 12]} />
      <meshStandardMaterial color={white ? LIGHT : DARK} roughness={0.35} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.5 : 0} />
    </mesh>
  );
  // Steine auf dem Brett lassen sich umwerfen (T7); gehaltene Steine nicht.
  return knockId ? <Knockable id={knockId}>{mesh}</Knockable> : mesh;
}

// ---------------------------------------------------------------------------
// Dame: Steine wählen, dann Ziel; Mehrfachsprünge kommen als ein Zug aus legalMoves

interface CheckersMove {
  type: string;
  from: number;
  to: number;
  san: string;
}

export function CheckersBoard({ game, onMove }: BoardProps) {
  const view = game.view as { size: number; cells: ({ seat: number; king: boolean } | null)[] };
  const [selected, setSelected] = useState<number | null>(null);
  const size = view.size;
  const cell = BOARD / size;
  const flip = game.yourSeat === 1;
  const at = (index: number): [number, number] => {
    const x = ((index % size) - (size - 1) / 2) * cell;
    const z = (Math.floor(index / size) - (size - 1) / 2) * cell;
    return flip ? [-x, -z] : [x, z];
  };
  const moves = (game.legalMoves as CheckersMove[]).filter((m) => m.type === 'move');
  const movable = new Set(moves.map((m) => m.from));
  const grab = useGrab<number>({
    size: BOARD,
    radius: cell * 0.7,
    targets: (from) => [...new Set(moves.filter((m) => m.from === from).map((m) => m.to))].map((to) => ({ id: to, x: at(to)[0], z: at(to)[1] })),
    onTap: (from) => setSelected(from === selected ? null : from),
    onDrop: (from, to) => {
      if (to === null) return;
      const options = movesFor(moves, (m) => m.from, (m) => m.to, from, to);
      // Gleiches Ziel über verschiedene Sprungwege: erst einen der Wege antippen.
      if (options.length === 1) {
        onMove(options[0]);
        setSelected(null);
      } else setSelected(from);
    },
  });
  const source = grab.held?.id ?? selected;
  const targets = source === null ? [] : moves.filter((m) => m.from === source);
  const squares: ReactNode[] = [];
  for (let i = 0; i < size * size; i++) {
    const dark = ((i % size) + Math.floor(i / size)) % 2 === 1;
    const [x, z] = at(i);
    const piece = view.cells[i];
    squares.push(
      <group key={i} position={[x, 0, z]}>
        <mesh
          position={[0, 0.017, 0]}
          onClick={(e) => {
            e.stopPropagation();
            if (movable.has(i)) setSelected(i === selected ? null : i);
          }}
        >
          <boxGeometry args={[cell, 0.002, cell]} />
          <meshStandardMaterial color={i === selected ? '#2f5d3a' : dark ? '#6b4728' : '#d9b98a'} />
        </mesh>
        {piece && grab.held?.id !== i && (
          <group
            onPointerDown={(e) => {
              if (!movable.has(i)) return;
              e.stopPropagation();
              grab.begin(i, x, z, e);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (movable.has(i)) setSelected(i === selected ? null : i);
            }}
          >
            <Knockable id={`dame-${i}-${piece.seat}${piece.king ? 'k' : ''}`}>
              <mesh position={[0, 0.024, 0]}>
                <cylinderGeometry args={[cell * 0.38, cell * 0.4, 0.012, 24]} />
                <meshStandardMaterial color={piece.seat === 0 ? LIGHT : DARK} roughness={0.4} />
              </mesh>
              {piece.king && (
                <mesh position={[0, 0.036, 0]}>
                  <cylinderGeometry args={[cell * 0.32, cell * 0.36, 0.012, 24]} />
                  <meshStandardMaterial color={GOLD} metalness={0.5} roughness={0.35} />
                </mesh>
              )}
            </Knockable>
          </group>
        )}
      </group>,
    );
  }
  // Mehrere Züge mit gleichem Ziel (verschiedene Sprungwege): jeder bekommt ein eigenes Ziel, leicht versetzt.
  const byTarget = new Map<number, CheckersMove[]>();
  for (const m of targets) byTarget.set(m.to, [...(byTarget.get(m.to) ?? []), m]);
  return (
    <Plate size={BOARD + 0.03} color="#3f2a18">
      {squares}
      {grab.held && view.cells[grab.held.id] && (
        <group position={[grab.held.x, 0.04, grab.held.z]}>
          <mesh position={[0, 0.024, 0]}>
            <cylinderGeometry args={[cell * 0.38, cell * 0.4, 0.012, 24]} />
            <meshStandardMaterial color={view.cells[grab.held.id]!.seat === 0 ? LIGHT : DARK} roughness={0.4} />
          </mesh>
          {view.cells[grab.held.id]!.king && (
            <mesh position={[0, 0.036, 0]}>
              <cylinderGeometry args={[cell * 0.32, cell * 0.36, 0.012, 24]} />
              <meshStandardMaterial color={GOLD} metalness={0.5} roughness={0.35} />
            </mesh>
          )}
        </group>
      )}
      {grab.layer}
      {[...byTarget.entries()].flatMap(([to, list]) => {
        const [x, z] = at(to);
        return list.map((m, k) => (
          <Spot
            key={m.san}
            x={x + (k - (list.length - 1) / 2) * cell * 0.3}
            z={z}
            r={cell * (list.length > 1 ? 0.14 : 0.25)}
            y={0.032}
            onPress={() => {
              onMove(m);
              setSelected(null);
            }}
          />
        ));
      })}
    </Plate>
  );
}
