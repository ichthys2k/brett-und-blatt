/*
 * Die eigene Bahn als Gast neben der Fabrik (D7): „Bahn“ in der Nähe, das Bedienfeld zum Abstecken und die Gleise in der Welt.
 * Nur allein und nur mit `?fabrik=1&bahn=1`; ohne fertige Fabrik (`loaded === null`) geschieht nichts.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Runner } from '../fabrikGelaende/runner';
import { placeAt, survey } from './railModel';
import { RailLayer } from './RailLayer';
import { RailPanel } from './RailPanel';
import { createRailStore, type RailStore } from './railStore';
import { Sticker } from '../fabrikGelaende/sticker';

const NONE: readonly { x0: number; z0: number; x1: number; z1: number }[] = [];

/** Der Speicher der Bahn; Mats braucht die Zahl der Gleise schon, bevor es die Fabrik-Hülle gibt. */
export function useRailStore(loaded: { runner: Runner } | null, scope: string, shared = false) {
  const current = useRef(loaded);
  current.current = loaded;
  const store = useMemo(() => createRailStore(scope, () => current.current?.runner.works ?? null, shared), [scope, shared]);
  const runner = loaded?.runner ?? null;
  useEffect(() => {
    if (!shared || !runner) return undefined;
    const sync = () => store.sync(runner.works.rails);
    sync();
    return runner.subscribe(sync);
  }, [store, runner, shared]);
  const rails = useSyncExternalStore(store.subscribe, () => store.get().rails.length);
  return { store, rails };
}

export function useRail(loaded: { runner: Runner } | null, store: RailStore, offered: boolean) {
  const planning = useSyncExternalStore(store.subscribe, () => store.get().planning);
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
  const layer = useMemo(() => (runner ? <RailLayer runner={runner} store={store} /> : null), [runner, store]);
  const overlay: ReactNode = runner && (planning ? <RailPanel runner={runner} store={store} /> : offered && (
    <div className="ezw-zu-fuss rail-angebot">
      <button type="button" className="hfa-werkzeug" data-knopf="gleise" onClick={store.open}>
        <Sticker art="bahn" size={40} />
        Gleise verlegen
      </button>
    </div>
  ));
  return { layer, overlay, planning: runner !== null && planning, cleared };
}
