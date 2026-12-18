/*
 * VR-Sitzung der Welten in der Web-App (HUD H3 #1806): ein Knopf „In VR betreten“ startet eine WebXR-Sitzung
 * (`immersive-vr`, Boden als Bezug, Handtracking optional) auf dem Renderer der Bühne. Die Bühne hängt `WorldVrBridge`
 * in ihren Canvas und zeigt `WorldVrButton` in der Kopfzeile; der Knopf erscheint nur, wenn der Browser VR kann
 * (Meta Quest, Quest-Nachbau IWER der Messung `scripts/welt-vr-messung.mjs`). Ohne Fremdbibliothek: three spricht WebXR selbst.
 */
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { WebGLRenderer } from 'three';

export interface WorldVrStore {
  gl: WebGLRenderer | null;
  presenting: boolean;
  listeners: Set<() => void>;
}

export function createWorldVrStore(): WorldVrStore {
  return { gl: null, presenting: false, listeners: new Set() };
}

function emit(store: WorldVrStore): void {
  for (const fn of store.listeners) fn();
}

/** Im Canvas: meldet den Renderer und schaltet WebXR am Renderer ein (ohne Sitzung zeichnet three wie gewohnt). */
export function WorldVrBridge({ store }: { store: WorldVrStore }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.xr.enabled = true;
    store.gl = gl;
    const start = () => {
      store.presenting = true;
      emit(store);
    };
    const end = () => {
      store.presenting = false;
      emit(store);
    };
    gl.xr.addEventListener('sessionstart', start);
    gl.xr.addEventListener('sessionend', end);
    return () => {
      gl.xr.removeEventListener('sessionstart', start);
      gl.xr.removeEventListener('sessionend', end);
      if (store.gl === gl) store.gl = null;
    };
  }, [gl, store]);
  return null;
}

/** Läuft gerade eine VR-Sitzung? */
export function useWorldVrPresenting(store: WorldVrStore): boolean {
  return useSyncExternalStore(
    (fn) => {
      store.listeners.add(fn);
      return () => void store.listeners.delete(fn);
    },
    () => store.presenting,
    () => false,
  );
}

interface NavigatorXrLike {
  isSessionSupported?: (mode: string) => Promise<boolean>;
  requestSession?: (mode: string, init?: { optionalFeatures?: string[] }) => Promise<unknown>;
}

function navigatorXr(): NavigatorXrLike | null {
  if (typeof navigator === 'undefined') return null;
  return ((navigator as unknown as { xr?: NavigatorXrLike }).xr ?? null) as NavigatorXrLike | null;
}

/** Kann der Browser eine VR-Sitzung starten? (Ergebnis kommt nach dem ersten Bild.) */
export function useWorldVrSupported(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    let alive = true;
    const xr = navigatorXr();
    void xr?.isSessionSupported?.('immersive-vr').then(
      (ok) => alive && setSupported(Boolean(ok)),
      () => alive && setSupported(false),
    );
    return () => {
      alive = false;
    };
  }, []);
  return supported;
}

/** Startet die Sitzung auf dem gemeldeten Renderer; wirft, wenn der Browser ablehnt. */
export async function enterWorldVr(store: WorldVrStore): Promise<void> {
  const xr = navigatorXr();
  const gl = store.gl;
  if (!xr?.requestSession || !gl) throw new Error('VR ist hier nicht verfügbar.');
  const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  gl.xr.setReferenceSpaceType('local-floor');
  await gl.xr.setSession(session as XRSession);
}

export function exitWorldVr(store: WorldVrStore): void {
  void store.gl?.xr.getSession()?.end();
}

export interface WorldVrButtonProps {
  store: WorldVrStore;
  className?: string;
  /** Vor dem Start: z. B. auf die VR-Kamera der Welt (`WorldInfo.vrCamera`) umschalten. */
  onEnter?: () => void;
  onError?: (message: string) => void;
}

/** Knopf „In VR betreten“ bzw. „VR verlassen“; ohne VR-fähigen Browser nicht da. */
export function WorldVrButton({ store, className, onEnter, onError }: WorldVrButtonProps) {
  const supported = useWorldVrSupported();
  const presenting = useWorldVrPresenting(store);
  const toggle = useCallback(() => {
    if (presenting) {
      exitWorldVr(store);
      return;
    }
    onEnter?.();
    enterWorldVr(store).catch((e: unknown) => onError?.(e instanceof Error ? e.message : 'VR ließ sich nicht starten.'));
  }, [presenting, store, onEnter, onError]);
  if (!supported) return null;
  return (
    <button type="button" className={className} data-world-vr={presenting ? 'aktiv' : 'bereit'} aria-pressed={presenting} onClick={toggle}>
      {presenting ? 'VR verlassen' : 'In VR betreten'}
    </button>
  );
}
