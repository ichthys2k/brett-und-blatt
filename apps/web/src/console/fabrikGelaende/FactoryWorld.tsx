/*
 * Die Fabrik im Gelände zu Fuß (#2577): die offene Stadt, allein und nur über `#/welt/mutschelbach?fabrik=1`. In der Nähe führt
 * „Bauen“ in den Baumodus von oben (`useFactoryShell.tsx`); gespeichert wird wie in der Probe `#/fabrik-gelaende`. Mit `graben=1`
 * läuft daneben das Graben, beide teilen sich den Boden. Ohne den Link ändert sich in der Stadt nichts.
 */
import { lazy, Suspense, useMemo } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { homeFactory } from '../graben/homeSite';
import { useFactorySave } from './useFactorySave';
import { CLEARED, useFactoryShell } from './useFactoryShell';
import { HANG } from './works';

const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** Südlich der Beispielfabrik am Hang, Blick nach Norden auf sie. */
const START = { x: HANG.corner.x + 52, z: HANG.corner.z + 82, yaw: 0 } as const;

/** `dig`: daneben graben (`?graben=1` bzw. `?abbauberg=`); `mine`: Berg, an dem es losgeht; `home`: beides am festen Stand dieses Passes. */
export function FactoryWorld({ dig = false, mine, home = false }: { dig?: boolean; mine?: string | undefined; home?: boolean }) {
  const { loaded, note } = useFactorySave(true, false, home ? homeFactory : undefined);
  const { solids, inhalt, building, overlay } = useFactoryShell(loaded, note);
  const werk = useMemo(() => ({ start: START, frei: CLEARED, solids, inhalt: inhalt(false) }), [inhalt, solids]);
  return (
    <>
      {dig ? (
        <Suspense fallback={null}>
          <DigWorld mine={mine} home={home} guest={{ inhalt, solids, frei: CLEARED, field: loaded?.runner.works.field ?? null, covered: building }} />
        </Suspense>
      ) : <ConsoleWorld worldId={LOBBY_WORLD_ID} werk={werk} covered={building} />}
      {overlay}
    </>
  );
}
