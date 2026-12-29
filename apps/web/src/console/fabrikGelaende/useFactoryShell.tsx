/*
 * Die Fabrik als Gast der offenen Stadt (#2577): ihre Körper und ihr Bild, „Bauen“ in der Nähe und der Baumodus von oben.
 * Gemeinsam für die eigene Fabrik (`FactoryWorld.tsx`) und die einer Gruppe (`gruppen/GroupWorld.tsx`).
 */
import { topModal, useInputIntent, useInputSource } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createBuildSlot } from './buildSlot';
import { FactoryInWorld } from './FactoryInWorld';
import type { Runner } from './runner';
import { WorldBuild } from './WorldBuild';
import { HANG, TAL } from './works';
import { factorySolids } from './worldSolids';
import '../echazwerk/echazwerk.css';
import './hillFactory.css';

/** Auf den Bauplätzen wächst nichts. */
export const CLEARED = [HANG, TAL].map(({ corner, side }) => ({ x0: corner.x - 2, z0: corner.z - 2, x1: corner.x + side + 2, z1: corner.z + side + 2 }));
/** So heißt „Bauen“ je Eingabe: auf der Tastatur B, am Controller die Kontexttaste LT. */
const KEY_HINT = { pointer: '', keyboard: ' (B)', gamepad: ' (LT)' } as const;

/**
 * `loaded`: die laufende Fabrik, noch `null`, solange es keine gibt. `generation` steigt, wenn eine neue die alte ablöst.
 * `warning`: etwa eine abgerissene Verbindung.
 */
export function useFactoryShell(loaded: { runner: Runner; generation: number } | null, note: string, warning?: string) {
  const [near, setNear] = useState(false);
  const [wanted, setBuilding] = useState(false);
  const building = wanted && loaded !== null;
  const current = useRef(loaded);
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

  const overlay: ReactNode = (
    <>
      {offered && (
        <div className="ezw-zu-fuss hill-zu-fuss">
          <span className="ezw-schild" role="status">{warning ?? note}</span>
          <button type="button" className="ezw-knopf" data-haupt="" onClick={build}>Bauen{KEY_HINT[inputSource]}</button>
        </div>
      )}
      {building && loaded && <WorldBuild key={loaded.generation} runner={loaded.runner} note={note} warning={warning} slot={slot} onDone={done} />}
    </>
  );
  return { solids, inhalt, building, overlay };
}
