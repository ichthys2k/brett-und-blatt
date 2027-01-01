/*
 * Die Fabrik im Gelände zu Fuß (#2577): die offene Stadt, allein, unter `#/welt/mutschelbach?fabrik=1` („Meine Fabrik“: Kachel und
 * Eintrag im Menü der Stadt). In der Nähe führt
 * „Bauen“ in den Baumodus von oben (`useFactoryShell.tsx`); gespeichert wird wie in der Probe `#/fabrik-gelaende`. Mit `graben=1`
 * läuft daneben das Graben, beide teilen sich den Boden.
 */
import type { DigWork, OrderGround } from '@brett-und-blatt/graben';
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RailMats } from '../bahn/RailMats';
import type { RailEarth } from '../bahn/railEarth';
import { useRail, useRailGoods, useRailGround, useRailStore } from '../bahn/useRail';
import type { RailStore } from '../bahn/railStore';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { homeFactory, homeId } from '../graben/homeSite';
import { useFactorySave } from './useFactorySave';
import { Erdarbeit } from '@brett-und-blatt/fabrik-gelaende/erdarbeit';
import { taken } from '@brett-und-blatt/fabrik-gelaende/plots';
import { NO_PURSE } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { FACTORY_SPOT } from './cleared';
import { useFactoryShell } from './useFactoryShell';

const TO_FACTORY = { id: 'fabrik', label: 'Zur Fabrik', ...FACTORY_SPOT };
const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** `rail`: eigene Bahn (`bahn=1`); neben dem Graben entsteht ihr Boden mit `auftrag=1` und Anlieferung als Geländeauftrag. `dig`: daneben graben (`?graben=1` bzw. `?abbauberg=`); `mine`: Berg, an dem es losgeht; `home`: beides am festen Stand dieses Passes. `planning`: Geländeaufträge planen (`auftrag=1`). */
export function FactoryWorld({ dig = false, mine, home = false, rail = false, planning = false }: { dig?: boolean; mine?: string | undefined; home?: boolean; rail?: boolean; planning?: boolean | undefined }) {
  // Die Gleise stehen auf dem Gerät und nennen Plätze über ihre Nummer.
  const rails = useRef<RailStore | null>(null);
  const { loaded, note } = useFactorySave(true, false, home ? homeFactory : undefined, (area) => rails.current?.forget(area));
  const [work, setWork] = useState<DigWork | null>(null);
  // Mit dem Graben daneben kostet Bauen Material; ohne Beutel (`?fabrik=1` allein) bleibt es frei.
  const runner = loaded?.runner;
  useLayoutEffect(() => {
    if (runner) runner.purse = !dig ? null : work ? { count: (key) => work.goods(key), take: (key, n) => work.takeGoods(key, n), give: (key, n) => work.giveGoods(key, n) } : NO_PURSE;
  }, [runner, dig, work]);
  // Geländeaufträge arbeiten die Träger ab (nur mit Anlieferung); am gemeinsamen Berg sind andere dabei, dort nicht.
  useLayoutEffect(() => {
    if (!runner || !work) return undefined;
    const { works } = runner;
    works.nearOpenLand = (tx, tz) => work.nearLand(tx, tz);
    works.erdarbeit = mine === undefined ? new Erdarbeit(works, work) : null;
    return () => {
      works.erdarbeit = null;
    };
  }, [runner, work, mine]);
  const helpers = useMemo(() => runner && ((i: number, j: number) => runner.works.erdarbeit?.reicht(i, j) ?? null), [runner]);
  // Auch wo die Fabrik den Boden lässt, darf über dem Platz kein offenes Land entstehen. Ist ihr Stand nicht lesbar, nirgends.
  const plotAt = useMemo(() => runner && ((tx: number, tz: number) => runner.locked !== null || taken(runner.works.hills.map(({ area }) => area), tx, tz) !== null), [runner]);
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
  const scope = home ? homeId() : loaded?.scope ?? 'solo';
  const railEarth = useRef<RailEarth | null>(null);
  const tracks = useRailStore(loaded, scope, false, railEarth);
  rails.current = tracks.store;
  const goods = useRailGoods(runner ?? null, tracks.store);
  const ground = useRailGround(runner ?? null, work, tracks.store, rail, planning && mine === undefined, goods);
  railEarth.current = ground?.earth ?? null;
  const guide = rail && loaded ? (building: boolean) => <RailMats runner={loaded.runner} rails={tracks.rails} building={building} earth={() => ground?.earth.line(tracks.store.get().plans, goods) ?? null} /> : undefined;
  const { solids, inhalt, baut, building, overlay, near, context, benutzen, cleared, travel, reise, tasten } = useFactoryShell(loaded, note, scope, undefined, false, guide);
  // Das ganze Fabrikspiel (fester Stand mit Graben) hat zu Fuß eine Leiste; sie bringt auch hin und her.
  const digSpot = useRef<{ x: number; z: number; yaw: number } | null>(null);
  const railway = useRail(rail && (!dig || ground) ? loaded : null, tracks.store, near && !building && !baut, ground, goods);
  // Eine neue Liste pflanzt die Ferne neu, darum getrennt vom Rest.
  const frei = useMemo(() => [...cleared, ...railway.cleared], [cleared, railway.cleared]);
  const werk = useMemo(
    () => ({
      start: FACTORY_SPOT, frei, solids, reise, tasten, benutzen, baut, inhalt: <>{inhalt(false)}{railway.layer}</>,
      // Der erste Weg steht auch als Knopf in der Welt: der dorthin, wo man gerade nicht ist.
      ...(travel.length > 0 ? { travel: near ? [...travel, TO_FACTORY] : [TO_FACTORY, ...travel] } : {}),
    }),
    [inhalt, solids, frei, travel, near, reise, railway.layer, tasten, benutzen, baut],
  );
  const gast = useCallback((digging: boolean) => <>{inhalt(digging)}{railway.layer}</>, [inhalt, railway.layer]);
  return (
    <>
      {dig ? (
        <Suspense fallback={null}>
          <DigWorld mine={mine} home={home} planning={planning} guest={{ depot, helpers, grounds, plotAt, inhalt: gast, solids, frei, travel, reise, field: loaded?.runner.works.field ?? null, shown: rail ? ground?.shown : undefined, covered: building || railway.planning, spot: FACTORY_SPOT, dig: home ? digSpot : undefined, near, context, benutzen, tasten, baut, onWork: setWork }} />
        </Suspense>
      ) : <ConsoleWorld worldId={LOBBY_WORLD_ID} factory werk={werk} covered={building || railway.planning} />}
      {railway.planning ? null : overlay(railway.offer, home ? { dig: digSpot, hasRail: rail } : undefined)}
      {railway.overlay}
    </>
  );
}
