/*
 * Die Fabrik im Gelände zu Fuß (#2577): die offene Stadt, allein, unter `#/welt/mutschelbach?aufbau=1` („Meine Fabrik“: Kachel
 * und Eintrag im Menü der Stadt), mit dem Graben daneben am festen Stand dieses Passes. In der Nähe führt „Bauen“ in den
 * Baumodus (`useFactoryShell.tsx`).
 */
import type { DigWork, OrderGround } from '@brett-und-blatt/graben';
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RailMats } from '../bahn/RailMats';
import type { RailEarth } from '../bahn/railEarth';
import { useRail, useRailGoods, useRailGround, useRailStore } from '../bahn/useRail';
import type { RailStore } from '../bahn/railStore';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { homeFactory, homeId } from '../graben/homeSite';
import { useFactorySave } from './useFactorySave';
import { Erdarbeit } from '@brett-und-blatt/fabrik-gelaende/erdarbeit';
import { taken } from '@brett-und-blatt/fabrik-gelaende/plots';
import { NO_PURSE } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { FACTORY_SPOT } from './cleared';
import { useFactoryShell } from './useFactoryShell';

const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** `rail`: eigene Bahn (`bahn=1`); ihr Boden entsteht mit `auftrag=1` und Anlieferung als Geländeauftrag. `mine`: Berg, an dem es losgeht (`abbauberg=`). `planning`: Geländeaufträge planen (`auftrag=1`). */
export function FactoryWorld({ mine, rail = false, planning = false }: { mine?: string | undefined; rail?: boolean; planning?: boolean | undefined }) {
  // Die Gleise stehen auf dem Gerät und nennen Plätze über ihre Nummer.
  const rails = useRef<RailStore | null>(null);
  const { loaded, note } = useFactorySave(true, false, homeFactory, (area) => rails.current?.forget(area));
  const [work, setWork] = useState<DigWork | null>(null);
  // Bauen kostet Material aus dem Beutel des Grabens.
  const runner = loaded?.runner;
  useLayoutEffect(() => {
    if (runner) runner.purse = work ? { count: (key) => work.goods(key), take: (key, n) => work.takeGoods(key, n), give: (key, n) => work.giveGoods(key, n) } : NO_PURSE;
  }, [runner, work]);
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
  const helpers = useMemo(() => runner && Object.assign((i: number, j: number) => runner.works.erdarbeit?.reicht(i, j) ?? null, { dran: (order: string) => runner.works.erdarbeit?.dran(order) ?? 0 }), [runner]);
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
  const scope = homeId();
  const railEarth = useRef<RailEarth | null>(null);
  const tracks = useRailStore(loaded, scope, false, railEarth);
  rails.current = tracks.store;
  const goods = useRailGoods(runner ?? null, tracks.store);
  const ground = useRailGround(runner ?? null, work, tracks.store, rail, planning && mine === undefined, goods);
  railEarth.current = ground?.earth ?? null;
  const guide = rail && loaded ? (building: boolean) => <RailMats runner={loaded.runner} rails={tracks.rails} building={building} earth={() => ground?.earth.line(tracks.store.get().plans, goods) ?? null} /> : undefined;
  const { solids, inhalt, feet, baut, building, overlay, near, context, benutzen, werkzeuge, cleared, travel, reise, tasten } = useFactoryShell(loaded, note, scope, undefined, false, guide, tracks.planning, rail && tracks.rails === 0);
  // Das ganze Fabrikspiel (fester Stand mit Graben) hat zu Fuß eine Leiste; sie bringt auch hin und her.
  /** „Gelände“ in der Leiste: Die Welt trägt ein, wie man das Planen öffnet. */
  const planOpener = useRef<(() => void) | null>(null);
  const digSpot = useRef<{ x: number; z: number; yaw: number } | null>(null);
  const railway = useRail(rail && ground ? loaded : null, tracks.store, near && !building && !baut, feet, ground, goods);
  // Eine neue Liste pflanzt die Ferne neu, darum getrennt vom Rest.
  const frei = useMemo(() => [...cleared, ...railway.cleared], [cleared, railway.cleared]);
  const gast = useCallback((digging: boolean) => <>{inhalt(digging)}{railway.layer}</>, [inhalt, railway.layer]);
  return (
    <>
      <Suspense fallback={null}>
        <DigWorld mine={mine} home planning={planning} guest={{ depot, helpers, planOpener, grounds, plotAt, inhalt: gast, solids, frei, travel, reise, field: loaded?.runner.works.field ?? null, shown: rail ? ground?.shown : undefined, covered: building || railway.covered, spot: FACTORY_SPOT, dig: digSpot, near, context, benutzen, werkzeuge, tasten, baut: baut || railway.baut, onWork: setWork }} />
      </Suspense>
      {railway.planning ? null : overlay(railway.offer, { dig: digSpot, hasRail: rail, openRail: tracks.store.open, plan: planning ? () => planOpener.current?.() : null })}
      {railway.overlay}
    </>
  );
}
