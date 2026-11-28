/**
 * Schach mit 3D-Figuren (#339) und gemeinsame Bausteine der handgebauten Bretter. Tic-Tac-Toe und
 * Vier in einer Reihe kommen seit S1 (#964) aus dem Tisch-Baukasten (`BaukastenTable.tsx`).
 * Ohne Regeln: Gezeigt wird die Sicht (`view`), anklickbar sind nur Ziele aus `legalMoves`,
 * und geschickt wird immer der passende Eintrag aus `legalMoves` selbst.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import { useState, type ReactNode } from 'react';
import { TABLE_CENTER } from './Tavern';
import { GOLD } from './text';
import { Knockable } from './Knockable';
import { Button3D } from './ui3d';
import { pulse } from '../haptics';
import { movesFor, useGrab } from './grab';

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
    if (gameId === 'chess' && t === 'move') handled.add(i);
    if ((gameId === 'reversi' || gameId === 'gomoku' || gameId === 'go') && t === 'place') handled.add(i);
    if (gameId === 'checkers' && t === 'move') handled.add(i);
    if (gameId === 'ultimate-tic-tac-toe' && t === 'place') handled.add(i);
    if (gameId === 'factor-grid' && t === 'pick') handled.add(i);
    if (gameId === 'battleship' && t === 'shoot') handled.add(i);
    if (gameId === 'four-player-chess' && t === 'm') handled.add(i);
    if (gameId === 'chinese-checkers' && t === 'move') handled.add(i);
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

interface ChessView {
  fen: string;
  lastMove: { from: string; to: string } | null;
}
interface ChessMove {
  type: 'move';
  from: string;
  to: string;
  promotion?: string;
}

function parsePlacement(fen: string): Map<string, { type: string; white: boolean }> {
  const pieces = new Map<string, { type: string; white: boolean }>();
  const rows = (fen.split(' ')[0] ?? '').split('/');
  rows.forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') file += Number(ch);
      else {
        pieces.set(`${'abcdefgh'[file]}${8 - r}`, { type: ch.toLowerCase(), white: ch === ch.toUpperCase() });
        file++;
      }
    }
  });
  return pieces;
}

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

export function ChessBoard({ game, onMove }: BoardProps) {
  const view = game.view as ChessView;
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<{ moves: { move: ChessMove; label: string }[] } | null>(null);
  const s = 0.05;
  const flip = game.yourSeat === 1;
  const at = (square: string): [number, number] => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const x = (file - 3.5) * s;
    const z = (3.5 - rank) * s;
    return flip ? [-x, -z] : [x, z];
  };
  const pieces = parsePlacement(view.fen);
  const moves = (game.legalMoves as ChessMove[]).map((move, i) => ({ move, label: game.moveLabels?.[i] ?? `${move.from}–${move.to}` })).filter((m) => m.move.type === 'move');
  const movable = new Set(moves.map((m) => m.move.from));
  const last = view.lastMove ? new Set([view.lastMove.from, view.lastMove.to]) : new Set<string>();

  const grab = useGrab<string>({
    size: 8 * s,
    radius: s * 0.7,
    targets: (from) => [...new Set(moves.filter((m) => m.move.from === from).map((m) => m.move.to))].map((to) => ({ id: to, x: at(to)[0], z: at(to)[1] })),
    // Antippen (#585): wie der `onClick` der Figur, der nach dem Beginn des Greifens nicht mehr ankommt.
    onTap: (from) => {
      setPromotion(null);
      setSelected(from === selected ? null : from);
    },
    onDrop: (from, to) => {
      if (to === null) return;
      setSelected(from);
      const options = movesFor(moves, (m) => m.move.from, (m) => m.move.to, from, to);
      if (options.length === 1) {
        onMove(options[0]!.move);
        setSelected(null);
      } else if (options.length > 1) setPromotion({ moves: options });
    },
  });
  // Beim Greifen leuchten die Ziele der gegriffenen Figur, sonst die der angetippten.
  const source = grab.held?.id ?? selected;
  const targets = source ? moves.filter((m) => m.move.from === source) : [];
  const targetSquares = [...new Set(targets.map((m) => m.move.to))];
  const choose = (to: string) => {
    const options = targets.filter((m) => m.move.to === to);
    if (options.length === 1) {
      onMove(options[0]!.move);
      setSelected(null);
    } else if (options.length > 1) setPromotion({ moves: options });
  };

  const squares: ReactNode[] = [];
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const square = `${'abcdefgh'[f]}${r + 1}`;
      const [x, z] = at(square);
      const dark = (f + r) % 2 === 0;
      const piece = pieces.get(square);
      const canSelect = movable.has(square);
      squares.push(
        <group key={square} position={[x, 0, z]}>
          <mesh
            position={[0, 0.017, 0]}
            onClick={(e) => {
              e.stopPropagation();
              if (canSelect) {
                setPromotion(null);
                setSelected(square === selected ? null : square);
              }
            }}
          >
            <boxGeometry args={[s, 0.002, s]} />
            <meshStandardMaterial color={square === selected ? '#2f5d3a' : last.has(square) ? '#c49a4a' : dark ? '#6b4728' : '#d9b98a'} />
          </mesh>
          {piece && grab.held?.id !== square && (
            <group
              position={[0, 0.018, 0]}
              rotation={[0, flip ? Math.PI : 0, 0]}
              onPointerDown={(e) => {
                if (!canSelect) return;
                e.stopPropagation();
                grab.begin(square, x, z, e);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (canSelect) {
                  setPromotion(null);
                  setSelected(square === selected ? null : square);
                } else if (selected && targetSquares.includes(square)) choose(square);
              }}
            >
              <Knockable id={`schach-${square}-${piece.white ? 'w' : 's'}${piece.type}`}>
                <Piece type={piece.type} white={piece.white} />
              </Knockable>
            </group>
          )}
        </group>,
      );
    }
  }
  return (
    <Plate size={[8 * s + 0.04, 8 * s + 0.04]} color="#3f2a18">
      {squares}
      {grab.held && pieces.get(grab.held.id) && (
        <group position={[grab.held.x, 0.06, grab.held.z]} rotation={[0, flip ? Math.PI : 0, 0]}>
          <Piece type={pieces.get(grab.held.id)!.type} white={pieces.get(grab.held.id)!.white} />
        </group>
      )}
      {grab.layer}
      {targetSquares.map((to) => {
        const [x, z] = at(to);
        return <Target key={to} position={[x, 0.02, z]} size={s * 0.3} onPress={() => choose(to)} label={targets.find((m) => m.move.to === to)?.label} />;
      })}
      {promotion && (
        <group position={[0, 0.12, 8 * s * 0.5 + 0.02]} rotation={[-Math.PI / 5, 0, 0]}>
          {promotion.moves.map((m, i) => (
            <Button3D
              key={m.label}
              label={m.label}
              position={[0, 0.07 - i * 0.045, 0]}
              width={0.34}
              height={0.04}
              onPress={() => {
                onMove(m.move);
                setPromotion(null);
                setSelected(null);
              }}
            />
          ))}
        </group>
      )}
    </Plate>
  );
}
