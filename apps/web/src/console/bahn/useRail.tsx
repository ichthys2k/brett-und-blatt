/*
 * Die eigene Bahn als Gast neben der Fabrik (D7): „Bahn“ in der Nähe, das Bedienfeld zum Abstecken und die Gleise in der Welt.
 * In der eigenen Fabrik nur mit `bahn=1`; ohne fertige Fabrik (`loaded === null`) geschieht nichts.
 */
import type { LiveField } from '@brett-und-blatt/gelaende';
import type { DigWork } from '@brett-und-blatt/graben';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import type { Runner } from '../fabrikGelaende/runner';
import { RailEarth, layReady } from './railEarth';
import { RailGoods } from './railGoods';
import { placeAt, survey } from './railModel';
import { RailLayer } from './RailLayer';
import { RailPanel } from './RailPanel';
import { createRailStore, type RailStore } from './railStore';
import type { GroupRunner } from '../gruppen/groupRunner';
import { Sticker } from '../fabrikGelaende/sticker';

const NONE: readonly { x0: number; z0: number; x1: number; z1: number }[] = [];

/** Der Speicher der Bahn; Mats braucht die Zahl der Gleise schon, bevor es die Fabrik-Hülle gibt. */
export function useRailStore(loaded: { runner: Runner } | null, scope: string, shared = false, earth?: RefObject<RailEarth | null>) {
  const current = useRef(loaded);
  current.current = loaded;
  const store = useMemo(() => createRailStore(scope, () => current.current?.runner.works ?? null, shared, undefined, () => earth?.current ?? null), [scope, shared, earth]);
  const runner = loaded?.runner ?? null;
  useEffect(() => {
    if (!shared || !runner) return undefined;
    const sync = () => store.sync(runner.works.rails, runner.works.plans);
    sync();
    return runner.subscribe(sync);
  }, [store, runner, shared]);
  const rails = useSyncExternalStore(store.subscribe, () => store.get().rails.length);
  const planning = useSyncExternalStore(store.subscribe, () => store.get().planning);
  return { store, rails, planning: loaded !== null && planning };
}

/** Ordnet die Materialbestellungen den Planungen zu, auch wo man die Gleise nicht sieht: Was zu keiner gehört, geht ins Baulager. */
export function useRailGoods(runner: Runner | null, store: RailStore): RailGoods | null {
  const goods = useMemo(() => (runner ? new RailGoods(runner, store) : null), [runner, store]);
  useEffect(() => {
    if (!goods || !runner) return undefined;
    const sync = (): void => goods.sync();
    sync();
    const stops = [runner.subscribe(sync), store.subscribe(sync)];
    return () => stops.forEach((stop) => stop());
  }, [goods, runner, store]);
  return goods;
}

/** Der Boden der Bahn neben dem Graben: `earth` kennt die Aufträge, `shown` ist das Höhenfeld samt Erdprofilen der alten Strecken. */
export interface RailGround {
  earth: RailEarth;
  shown: LiveField;
}

/**
 * Hält Gleise und Geländeaufträge im Gleichschritt, auch wo man die Gleise nicht sieht (`visible`): Der Auftrag eines stehenden
 * Gleises darf nicht abgebrochen werden. `planned`: Es gibt Geländeaufträge. `goods`: das Material, ohne das kein Gleis entsteht.
 */
export function useRailGround(runner: Runner | null, work: DigWork | null, store: RailStore, visible: boolean, planned: boolean, goods: RailGoods | null = null): RailGround | null {
  const earth = useMemo(() => (runner && work ? new RailEarth(runner.works, work, planned) : null), [runner, work, planned]);
  const [shown, setShown] = useState<LiveField | null>(null);
  useEffect(() => {
    if (!earth || !runner) return undefined;
    let busy = false;
    const sync = (): void => {
      if (busy) return;
      busy = true;
      if (visible) layReady(runner, store, earth, goods);
      earth.sync(store.get().rails, visible);
      setShown(earth.shown);
      busy = false;
    };
    sync();
    const stops = [runner.subscribe(sync), store.subscribe(sync)];
    return () => stops.forEach((stop) => stop());
  }, [earth, runner, store, visible, goods]);
  return useMemo(() => (earth && shown ? { earth, shown } : null), [earth, shown]);
}

/** `feet`: wo die eigene Figur steht. `city`: gemeinsame Stadt, in der Gleise erst geplant und dann gebaut werden. */
export function useRail(loaded: { runner: Runner } | null, store: RailStore, offered: boolean, feet: () => { x: number; z: number } | null, ground: RailGround | null = null, goods: RailGoods | null = null, city: GroupRunner | null = null) {
  const planning = useSyncExternalStore(store.subscribe, () => store.get().planning);
  const figur = useSyncExternalStore(store.subscribe, () => store.get().figur);
  const rails = useSyncExternalStore(store.subscribe, () => store.get().rails);
  const [cleared, setCleared] = useState(NONE);
  const runner = loaded?.runner ?? null;
  // Auf der Bahn wächst nichts.
  useEffect(() => {
    if (!runner) return;
    setCleared(rails.flatMap((rail) => {
      const { line } = survey(runner.works, rail.track);
      if (!line) return [];
      return Array.from({ length: Math.ceil(line.length / 800) + 1 }, (_, i) => {
        const p = placeAt(line, i * 800);
        return { x0: p.x - 6, z0: p.z - 6, x1: p.x + 6, z1: p.z + 6 };
      });
    }));
  }, [runner, rails]);
  const layer = useMemo(() => (runner ? <RailLayer runner={runner} store={store} feet={feet} shown={ground?.shown} earth={ground?.earth ?? null} /> : null), [runner, store, feet, ground?.shown, ground?.earth]);
  const overlay: ReactNode = runner && planning ? <RailPanel runner={runner} store={store} earth={ground?.earth ?? null} goods={goods} city={city} /> : null;
  /** Der Knopf zu Fuß; die Fabrik-Hülle stellt ihn neben „Bauen“. */
  const offer: ReactNode = runner && !planning && offered ? (
    <button type="button" className="hfa-werkzeug" data-knopf="gleise" onClick={store.open}>
      <Sticker art="bahn" size={40} />
      Gleise verlegen
    </button>
  ) : null;
  const busy = runner !== null && planning;
  // Mit der Figur läuft die Welt weiter, von oben ruht sie.
  return { layer, overlay, offer, planning: busy, covered: busy && !figur, baut: busy && figur, cleared };
}
