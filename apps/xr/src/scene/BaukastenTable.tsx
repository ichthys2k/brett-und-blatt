/**
 * Spiele aus dem Tisch-Baukasten (S1, #964) in der VR-App: `TableView` aus `packages/tisch3d` mit den
 * Bausteinen der VR-App als Gastgeber – Greifen mit Hand und Strahl (`useGrab`), Umwerfen
 * (`Knockable`), Knöpfe (`Button3D`), Schale und Vibration.
 */
import { withSet } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { simulateDiceThrow } from '@brett-und-blatt/physik3d/dice';
import { TableHostProvider, TableView, useBackdrop, type DiceRollRequest, type DiceSimulator, type GrabOptions, type TableHost } from '@brett-und-blatt/tisch3d';
import { useMemo } from 'react';
import { pulse } from '../haptics';
import { drawnTable } from '../tables';
import { Bowl, useGrab } from './grab';
import { Knockable } from './Knockable';
import { TABLE_CENTER } from './Tavern';
import { Button3D } from './ui3d';

const xrSimulateDice: DiceSimulator = async (req: DiceRollRequest) =>
  simulateDiceThrow({
    dice: req.values.map((value, i) => ({
      value,
      size: req.size,
      still: req.held[i] ?? false,
      position: req.prevPositions?.[i],
      quaternion: req.prevQuaternions?.[i],
      targetSpot: [req.at[0] + (i - (req.values.length - 1) / 2) * req.size * 1.4, req.floorY, req.at[1]],
      delayMs: i * 35,
    })),
    floorY: req.floorY,
    cup: req.cup,
    arena: req.arena,
    unitSize: 0.05,
  });

const host: TableHost = {
  useGrab: (options: GrabOptions) => useGrab<string>(options),
  Knock: Knockable,
  Button: Button3D,
  Bowl,
  hover: () => void pulse('hover'),
  simulateDice: xrSimulateDice,
};

/** Höhe der Brettunterkante über der Tischplatte wie bei den bisherigen Brettern. */
const TOP = TABLE_CENTER[1] + 0.002;

export function BaukastenTable({ game, onMove }: { game: GameMessage; onMove: (move: unknown) => void }) {
  const spec = useMemo(() => drawnTable(game), [game]);
  // Kulisse (#1498) über die Zuordnung; in VR nur, wenn sie auf den Tavernentisch passt.
  const backdrop = useBackdrop(game.gameId, spec, { vr: true });
  if (!spec) return null;
  return (
    <TableHostProvider value={host}>
      <group position={[TABLE_CENTER[0], TOP, TABLE_CENTER[2]]}>
        {backdrop && <backdrop.backdrop.Component spec={spec} footprint={backdrop.footprint} options={backdrop.options} vr onInteract={() => void pulse('hover')} />}
        <TableView spec={spec} labels={spec.secretMoves ? undefined : game.moveLabels} onMove={(i, set) => onMove(set ? withSet(game.legalMoves[i], set) : game.legalMoves[i])} />
      </group>
    </TableHostProvider>
  );
}
