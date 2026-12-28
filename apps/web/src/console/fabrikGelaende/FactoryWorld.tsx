/*
 * Die Fabrik im Gelände zu Fuß (#2577): die offene Stadt, allein und nur über `#/welt/mutschelbach?fabrik=1`. Gebaut wird weiter
 * in der Probe `#/fabrik-gelaende`; hier steht und läuft, was dort gespeichert wurde. Ohne den Link ändert sich in der Stadt nichts.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { FactoryInWorld } from './FactoryInWorld';
import { useFactorySave, type Loaded } from './useFactorySave';
import { HANG, TAL } from './works';
import { factorySolids } from './worldSolids';
import '../echazwerk/echazwerk.css';
import './hillFactory.css';

/** Südlich der Beispielfabrik am Hang, Blick nach Norden auf sie. */
const START = { x: HANG.corner.x + 52, z: HANG.corner.z + 82, yaw: 0 } as const;
/** Auf den Bauplätzen wächst nichts. */
const CLEARED = [HANG, TAL].map(({ corner, side }) => ({ x0: corner.x - 2, z0: corner.z - 2, x1: corner.x + side + 2, z1: corner.z + side + 2 }));

export function FactoryWorld() {
  const [near, setNear] = useState(false);
  const { loaded, note } = useFactorySave(true, false);
  const current = useRef<Loaded | null>(null);
  current.current = loaded;
  const solids = useCallback((feet: () => { x: number; z: number }, size: number) => factorySolids(() => current.current?.runner.works ?? null, feet, size), []);
  const werk = useMemo(() => ({
    start: START,
    frei: CLEARED,
    solids,
    inhalt: loaded ? <FactoryInWorld key={loaded.generation} runner={loaded.runner} onNear={setNear} /> : null,
  }), [loaded, solids]);
  return (
    <>
      <ConsoleWorld worldId={LOBBY_WORLD_ID} werk={werk} />
      {near && (
        <div className="ezw-zu-fuss hill-zu-fuss">
          <span className="ezw-schild" role="status">{note}</span>
          <button type="button" className="ezw-knopf" data-haupt="" onClick={() => navigate(paths.hillFactory)}>Bauansicht</button>
        </div>
      )}
    </>
  );
}
