/*
 * Die Fabrik im Gelände zu Fuß (#2577): die offene Stadt, allein, unter `#/welt/mutschelbach?fabrik=1` („Meine Fabrik“: Kachel und
 * Eintrag im Menü der Stadt). In der Nähe führt
 * „Bauen“ in den Baumodus von oben (`useFactoryShell.tsx`); gespeichert wird wie in der Probe `#/fabrik-gelaende`. Mit `graben=1`
 * läuft daneben das Graben, beide teilen sich den Boden.
 */
import type { DigWork, OrderGround } from '@brett-und-blatt/graben';
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RailMats } from '../bahn/RailMats';
import { useRail, useRailStore } from '../bahn/useRail';
import type { RailStore } from '../bahn/railStore';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { homeFactory, homeId } from '../graben/homeSite';
import { useFactorySave } from './useFactorySave';
import { NO_PURSE } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { FACTORY_SPOT } from './cleared';
import { useFactoryShell } from './useFactoryShell';

const TO_FACTORY = { id: 'fabrik', label: 'Zur Fabrik', ...FACTORY_SPOT };
const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** `rail`: eigene Bahn (`bahn=1`, nur ohne Graben). `dig`: daneben graben (`?graben=1` bzw. `?abbauberg=`); `mine`: Berg, an dem es losgeht; `home`: beides am festen Stand dieses Passes. */
export function FactoryWorld({ dig = false, mine, home = false, rail = false }: { dig?: boolean; mine?: string | undefined; home?: boolean; rail?: boolean }) {
  // Die Gleise stehen auf dem Gerät und nennen Plätze über ihre Nummer.
  const rails = useRef<RailStore | null>(null);
  const { loaded, note } = useFactorySave(true, false, home ? homeFactory : undefined, (area) => rails.current?.forget(area));
  const [work, setWork] = useState<DigWork | null>(null);
  // Mit dem Graben daneben kostet Bauen Material; ohne Beutel (`?fabrik=1` allein) bleibt es frei.
  const runner = loaded?.runner;
  useLayoutEffect(() => {
    if (runner) runner.purse = !dig ? null : work ? { count: (key) => work.goods(key), take: (key, n) => work.takeGoods(key, n), give: (key, n) => work.giveGoods(key, n) } : NO_PURSE;
  }, [runner, dig, work]);
  const depot = useMemo(() => runner && { count: (key: string) => runner.stored(key), take: (key: string, n: number) => runner.withdraw(key, n) }, [runner]);
  // Ändert ein Geländeauftrag einen Platz, muss die Fabrik das sichern.
  const grounds = useMemo(() => {
    if (!runner) return undefined;
    const wrapped = new WeakMap<OrderGround, OrderGround>();
    return () => runner.works.hills.flatMap((hill) => {
      const ground = hill.orderGround;
      if (!ground) return [];
      let mine = wrapped.get(ground);
      if (!mine) wrapped.set(ground, (mine = { ...ground, changed: (i, j) => (ground.changed(i, j), void runner.changes++) }));
      return [mine];
    });
  }, [runner]);
  const railed = rail && !dig;
  const scope = home ? homeId() : loaded?.scope ?? 'solo';
  const tracks = useRailStore(loaded, scope);
  rails.current = tracks.store;
  const guide = railed && loaded ? (building: boolean) => <RailMats runner={loaded.runner} rails={tracks.rails} building={building} /> : undefined;
  const { solids, inhalt, building, overlay, near, context, benutzen, cleared, travel, reise, tasten } = useFactoryShell(loaded, note, scope, undefined, false, guide);
  const railway = useRail(railed ? loaded : null, tracks.store, near && !building);
  // Eine neue Liste pflanzt die Ferne neu, darum getrennt vom Rest.
  const frei = useMemo(() => [...cleared, ...railway.cleared], [cleared, railway.cleared]);
  const werk = useMemo(
    () => ({
      start: FACTORY_SPOT, frei, solids, reise, tasten, benutzen, inhalt: <>{inhalt(false)}{railway.layer}</>,
      // Der erste Weg steht auch als Knopf in der Welt: der dorthin, wo man gerade nicht ist.
      ...(travel.length > 0 ? { travel: near ? [...travel, TO_FACTORY] : [TO_FACTORY, ...travel] } : {}),
    }),
    [inhalt, solids, frei, travel, near, reise, railway.layer, tasten, benutzen],
  );
  return (
    <>
      {dig ? (
        <Suspense fallback={null}>
          <DigWorld mine={mine} home={home} guest={{ depot, grounds, inhalt, solids, frei: cleared, travel, reise, field: loaded?.runner.works.field ?? null, covered: building, spot: FACTORY_SPOT, near, context, benutzen, tasten, onWork: setWork }} />
        </Suspense>
      ) : <ConsoleWorld worldId={LOBBY_WORLD_ID} factory werk={werk} covered={building || railway.planning} />}
      {railway.planning ? null : overlay}
      {railway.overlay}
    </>
  );
}
