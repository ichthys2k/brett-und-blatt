/*
 * Die Fabrik als Gast der offenen Stadt (#2577): ihre Körper und ihr Bild, „Bauen“ in der Nähe und der Baumodus von oben.
 * Gemeinsam für die eigene Fabrik (`FactoryWorld.tsx`) und die einer Gruppe (`gruppen/GroupWorld.tsx`).
 */
import { topModal, useDirectGamepad, useInputSource } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createBuildSlot } from './buildSlot';
import { FactoryInWorld } from './FactoryInWorld';
import type { Runner } from './runner';
import { Sticker } from './sticker';
import { useFactoryGuide } from './useFactoryGuide';
import { WorldBuild } from './WorldBuild';
import { HANG, TAL } from './works';
import { factorySolids } from './worldSolids';
import '../echazwerk/echazwerk.css';
import './hillFactory.css';

/** Auf den Bauplätzen wächst nichts. */
export const CLEARED = [HANG, TAL].map(({ corner, side }) => ({ x0: corner.x - 2, z0: corner.z - 2, x1: corner.x + side + 2, z1: corner.z + side + 2 }));
/** Ein Platz südlich der Beispielfabrik am Hang, Blick nach Norden auf sie. */
export const FACTORY_SPOT = { x: HANG.corner.x + 52, z: HANG.corner.z + 82, yaw: 0 } as const;
/** So heißt „Bauen“ je Eingabe: auf der Tastatur N (B ist beim Graben die Werkstatt), am Controller die Kontexttaste LT. */
const KEY_HINT = { pointer: '', keyboard: ' (N)', gamepad: ' (LT)' } as const;
/** LT in der Zählung des Standard-Controllers. */
const PAD_LT = 6;

/**
 * `loaded`: die laufende Fabrik, noch `null`, solange es keine gibt. Ein neuer Runner löst den alten ab, ohne dass Bühne oder
 * Baumodus neu aufgebaut werden: Ansicht, Kamera und Werkzeug bleiben.
 * `warning`: etwa eine abgerissene Verbindung. `scope`: Stand, zu dem die Starthilfe zählt.
 */
export function useFactoryShell(
  loaded: { runner: Runner } | null, note: string, scope: string, warning?: string,
  /** Spricht an Mats' Stelle (eigene Bahn). */
  guide?: (building: boolean) => ReactNode,
) {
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
      if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || topModal()) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      build();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [offered, build]);
  // LT selbst abfragen: Die Absicht „hochrollen“ dazu meldet auch der rechte Stick, der hier nur umsieht.
  const held = useRef(false);
  useDirectGamepad(({ padIndex }) => {
    const down = (navigator.getGamepads()[padIndex]?.buttons[PAD_LT]?.value ?? 0) > 0.5;
    const pressed = down && !held.current;
    held.current = down;
    if (pressed && offered && !topModal()) build();
  });
  // Solange „Bauen“ angeboten ist, gehört LT allein ihm: Beim Graben schüttet er dann nicht.
  const starter = useFactoryGuide(loaded?.runner ?? null, scope, !guide && (offered || building), building);
  const mats = guide && loaded && (offered || building) ? guide(building) : starter;
  const offer = useRef(offered);
  offer.current = offered;
  const context = useCallback(() => offer.current, []);

  const solids = useCallback((feet: () => { x: number; z: number }, size: number) => factorySolids(() => current.current?.runner.works ?? null, feet, size, () => current.current?.runner.changes ?? 0), []);
  const inhalt = useCallback((digging: boolean) => (loaded ? <FactoryInWorld runner={loaded.runner} onNear={setNear} slot={slot} ownsGround={!digging} /> : null), [loaded, slot]);

  const overlay: ReactNode = (
    <>
      {offered && (
        <div className="ezw-zu-fuss hill-zu-fuss">
          {warning || !mats ? <span className="ezw-schild" role="status">{warning ?? note}</span> : null}
          {mats}
          <button type="button" className="hfa-werkzeug" onClick={build}>
            <Sticker art="bauen" size={40} />
            Bauen{KEY_HINT[inputSource]}
          </button>
        </div>
      )}
      {building && loaded && <WorldBuild runner={loaded.runner} note={mats ? '' : note} warning={warning} guide={mats} slot={slot} onDone={done} />}
    </>
  );
  return { solids, inhalt, building, overlay, near, context };
}
