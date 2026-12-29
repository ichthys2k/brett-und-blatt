/*
 * Die Fabrik im Gelände zu Fuß (#2577): die offene Stadt, allein und nur über `#/welt/mutschelbach?fabrik=1`. In der Nähe führt
 * „Bauen“ in den Baumodus von oben (`WorldBuild.tsx`); gespeichert wird wie in der Probe `#/fabrik-gelaende`. Mit `graben=1` läuft
 * daneben das Graben, beide teilen sich den Boden. Ohne den Link ändert sich in der Stadt nichts.
 */
import { topModal, useInputIntent, useInputSource } from '@brett-und-blatt/ui';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { createBuildSlot } from './buildSlot';
import { FactoryInWorld } from './FactoryInWorld';
import { homeFactory } from '../graben/homeSite';
import { useFactorySave, type Loaded } from './useFactorySave';
import { WorldBuild } from './WorldBuild';
import { HANG, TAL } from './works';
import { factorySolids } from './worldSolids';
import '../echazwerk/echazwerk.css';
import './hillFactory.css';

const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** Südlich der Beispielfabrik am Hang, Blick nach Norden auf sie. */
const START = { x: HANG.corner.x + 52, z: HANG.corner.z + 82, yaw: 0 } as const;
/** Auf den Bauplätzen wächst nichts. */
const CLEARED = [HANG, TAL].map(({ corner, side }) => ({ x0: corner.x - 2, z0: corner.z - 2, x1: corner.x + side + 2, z1: corner.z + side + 2 }));
/** So heißt „Bauen“ je Eingabe: auf der Tastatur B, am Controller die Kontexttaste LT. */
const KEY_HINT = { pointer: '', keyboard: ' (B)', gamepad: ' (LT)' } as const;

/** `dig`: daneben graben (`?graben=1` bzw. `?abbauberg=`); `mine`: Berg, an dem es losgeht; `home`: beides am festen Stand dieses Passes. */
export function FactoryWorld({ dig = false, mine, home = false }: { dig?: boolean; mine?: string | undefined; home?: boolean }) {
  const [near, setNear] = useState(false);
  const [building, setBuilding] = useState(false);
  const { loaded, note } = useFactorySave(true, false, home ? homeFactory : undefined);
  const current = useRef<Loaded | null>(null);
  current.current = loaded;
  const [slot] = useState(createBuildSlot);
  const { inputSource } = useInputSource();
  const offered = near && !building && loaded !== null;
  const build = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    setBuilding(true);
  }, []);
  const done = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    setBuilding(false);
  }, []);
  useEffect(() => {
    if (!offered) return undefined;
    const key = (e: KeyboardEvent): void => {
      if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || topModal()) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      build();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [offered, build]);
  // LT; die Tastatur meldet dieselbe Absicht für andere Tasten, darum nur vom Controller.
  useInputIntent((intent, source) => {
    if (!offered || intent !== 'scrollUp' || source !== 'gamepad' || topModal()) return false;
    build();
    return true;
  }, 25);

  const solids = useCallback((feet: () => { x: number; z: number }, size: number) => factorySolids(() => current.current?.runner.works ?? null, feet, size, () => current.current?.runner.changes ?? 0), []);
  const inhalt = useCallback((digging: boolean) => (loaded ? <FactoryInWorld key={loaded.generation} runner={loaded.runner} onNear={setNear} slot={slot} ownsGround={!digging} /> : null), [loaded, slot]);
  const werk = useMemo(() => ({ start: START, frei: CLEARED, solids, inhalt: inhalt(false) }), [inhalt, solids]);
  return (
    <>
      {dig ? (
        <Suspense fallback={null}>
          <DigWorld mine={mine} home={home} guest={{ inhalt, solids, frei: CLEARED, field: loaded?.runner.works.field ?? null, covered: building }} />
        </Suspense>
      ) : <ConsoleWorld worldId={LOBBY_WORLD_ID} werk={werk} covered={building} />}
      {offered && (
        <div className="ezw-zu-fuss hill-zu-fuss">
          <span className="ezw-schild" role="status">{note}</span>
          <button type="button" className="ezw-knopf" data-haupt="" onClick={build}>Bauen{KEY_HINT[inputSource]}</button>
        </div>
      )}
      {building && loaded && <WorldBuild key={loaded.generation} runner={loaded.runner} note={note} slot={slot} onDone={done} />}
    </>
  );
}
