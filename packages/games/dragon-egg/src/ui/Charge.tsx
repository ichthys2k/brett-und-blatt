/** Das Aufladefenster: der gemeinsame Baustein `ChargeBody` im Fenster des Spiels. */
import type { ChargeMove, RechargeView } from '@brett-und-blatt/engine';
import { ChargeBody } from '@brett-und-blatt/ui';
import { Panel } from './cards';

export function ChargePanel({ charge, seat, onMove, onClose }: { charge: RechargeView; seat: number; onMove: (move: ChargeMove) => void; onClose: () => void }) {
  return (
    <Panel title="Aufladen" onClose={onClose}>
      <ChargeBody charge={charge} seat={seat} onMove={onMove} gain={(n) => `+${n} Tatendrang`} full="In dieser Runde ist genug geladen." />
    </Panel>
  );
}
