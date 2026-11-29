/**
 * Spiele aus dem Tisch-Baukasten (S1, #964) in der VR-App: `TableView` aus `packages/tisch3d` mit den
 * Bausteinen der VR-App als Gastgeber – Greifen mit Hand und Strahl (`useGrab`), Umwerfen
 * (`Knockable`), Knöpfe (`Button3D`), Schale und Vibration.
 */
import { withSet } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { TableHostProvider, TableView, type GrabOptions, type TableHost } from '@brett-und-blatt/tisch3d';
import { useMemo } from 'react';
import { pulse } from '../haptics';
import { tableFor } from '../tables';
import { Bowl, useGrab } from './grab';
import { Knockable } from './Knockable';
import { TABLE_CENTER } from './Tavern';
import { Button3D } from './ui3d';

const host: TableHost = {
  useGrab: (options: GrabOptions) => useGrab<string>(options),
  Knock: Knockable,
  Button: Button3D,
  Bowl,
  hover: () => void pulse('hover'),
};

/** Höhe der Brettunterkante über der Tischplatte wie bei den bisherigen Brettern. */
const TOP = TABLE_CENTER[1] + 0.002;

export function BaukastenTable({ game, onMove }: { game: GameMessage; onMove: (move: unknown) => void }) {
  const spec = useMemo(() => tableFor(game), [game]);
  if (!spec) return null;
  return (
    <TableHostProvider value={host}>
      <group position={[TABLE_CENTER[0], TOP, TABLE_CENTER[2]]}>
        <TableView spec={spec} labels={spec.secretMoves ? undefined : game.moveLabels} onMove={(i, set) => onMove(set ? withSet(game.legalMoves[i], set) : game.legalMoves[i])} />
      </group>
    </TableHostProvider>
  );
}
