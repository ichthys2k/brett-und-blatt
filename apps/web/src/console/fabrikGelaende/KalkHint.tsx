/* Sagt Bescheid, bevor der Kalkstein am Hang ausgeht (#2577): Sonst merkt man es erst, wenn ein Steinbruch stillsteht. */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { useSyncExternalStore } from 'react';
import type { Runner } from './runner';

const FEW = 150;

export function KalkHint({ runner }: { runner: Runner }) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const hang = runner.works.hills[0];
  if (!hang || hang.stock >= FEW || ![...hang.site.buildings.values()].some((b) => b.type.id === BUILDING.quarry)) return null;
  return (
    <span className="ezw-schild" role="status">
      {hang.stock > 0 ? `Am Hang liegt nur noch ${hang.stock} Kalkstein.` : 'Der Kalkstein am Hang ist zu Ende.'} Such Kalk an einer anderen Stelle und wähle dort „Bauplatz hier anlegen“.
    </span>
  );
}
