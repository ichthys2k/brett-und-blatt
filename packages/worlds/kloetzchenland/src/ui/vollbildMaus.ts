/**
 * Vollbild und Maus-Fang (Pointer Lock) für die 3D-Welt (#1676).
 * Rückfall: `?maus=0` (oder gespeichert `0` unter `brett-und-blatt:maus`) blendet beide Knöpfe aus.
 */
import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import { MausFang, type FangZustand } from './mausFang';

export function vollbildMausEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const i = search.lastIndexOf('?');
  const q = i < 0 ? null : new URLSearchParams(search.slice(i)).get('maus');
  if (q === '0' || q === 'aus') return false;
  if (q === '1') return true;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:maus') !== '0';
  } catch {
    return true;
  }
}

interface WebkitEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}
interface WebkitDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

const fsElement = (): Element | null => {
  const d = document as WebkitDoc;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
};

export interface VollbildMaus {
  vollbild: boolean;
  maus: boolean;
  /** Genauer Zustand des Maus-Fangs für die Statusanzeige. */
  mausZustand: FangZustand;
  mausMeldung: string;
  mausMoeglich: boolean;
  toggleVollbild: () => void;
  toggleMaus: () => void;
}

export function useVollbildMaus(shellRef: RefObject<HTMLElement | null>): VollbildMaus {
  const [nativ, setNativ] = useState(false);
  const [rueckfall, setRueckfall] = useState(false);
  const [, setTick] = useState(0);

  const canvas = useCallback(() => shellRef.current?.querySelector('canvas') ?? null, [shellRef]);
  const fang = useMemo(
    () =>
      new MausFang({
        doc: document,
        canvas: () => (shellRef.current?.querySelector('canvas') as (HTMLCanvasElement & object) | null) ?? null,
      }),
    [shellRef],
  );

  useEffect(() => {
    const unsub = fang.subscribe(() => setTick((t) => t + 1));
    const shell = shellRef.current;
    const onLock = () => fang.lockGeaendert();
    const onError = () => fang.fehlgeschlagen();
    const onFocusIn = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) fang.unterbrechen();
    };
    const onHidden = () => {
      if (document.hidden) fang.unterbrechen();
    };
    // Klick aufs Spielfeld nach Verlust fängt neu und zählt nicht als Abbauen/Setzen.
    const onDown = (e: Event) => {
      const c = canvas();
      if (c && e.target === c && fang.klickAufsFeld()) e.stopPropagation();
    };
    // Der angeklickte Knopf behält den Fokus: Leertaste (Springen) würde ihn sonst „drücken“ und die Maus wieder freigeben.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (fang.zustand !== 'gefangen' && fang.zustand !== 'angefragt') return;
      const a = document.activeElement as HTMLElement | null;
      if (a && shell?.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'A')) {
        a.blur();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerlockchange', onLock);
    document.addEventListener('pointerlockerror', onError);
    document.addEventListener('visibilitychange', onHidden);
    const onBlur = () => fang.unterbrechen();
    window.addEventListener('blur', onBlur);
    shell?.addEventListener('focusin', onFocusIn);
    shell?.addEventListener('pointerdown', onDown, true);
    return () => {
      unsub();
      document.removeEventListener('pointerlockchange', onLock);
      document.removeEventListener('pointerlockerror', onError);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown, true);
      shell?.removeEventListener('focusin', onFocusIn);
      shell?.removeEventListener('pointerdown', onDown, true);
      fang.dispose();
    };
  }, [fang, shellRef, canvas]);

  useEffect(() => {
    const sync = () => {
      setNativ(Boolean(shellRef.current && fsElement() === shellRef.current));
    };
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, sync);
    return () => {
      for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(ev, sync);
    };
  }, [shellRef]);

  useEffect(() => {
    if (!rueckfall) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRueckfall(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rueckfall]);

  const toggleVollbild = useCallback(() => {
    const el = shellRef.current as WebkitEl | null;
    if (!el) return;
    if (nativ || rueckfall) {
      setRueckfall(false);
      if (fsElement() === el) {
        const d = document as WebkitDoc;
        void Promise.resolve(document.exitFullscreen ? document.exitFullscreen() : d.webkitExitFullscreen?.()).catch(() => undefined);
      }
      return;
    }
    try {
      const res = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.();
      if (res === undefined && !el.requestFullscreen) setRueckfall(true);
      else void Promise.resolve(res).catch(() => setRueckfall(true));
    } catch {
      setRueckfall(true);
    }
  }, [shellRef, nativ, rueckfall]);

  const toggleMaus = useCallback(() => {
    if (fang.zustand === 'gefangen' || fang.zustand === 'angefragt') fang.freigeben();
    else {
      fang.fangen();
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
  }, [fang]);

  // Beim Verlassen des Bildschirms das Vollbild beenden (die Maus gibt `fang.dispose` frei).
  useEffect(
    () => () => {
      if (fsElement()) void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
    },
    [],
  );

  const mausMoeglich =
    typeof document !== 'undefined' &&
    'pointerLockElement' in document &&
    (typeof matchMedia !== 'function' || matchMedia('(pointer: fine)').matches);
  return { vollbild: nativ || rueckfall, maus: fang.zustand === 'gefangen', mausZustand: fang.zustand, mausMeldung: fang.meldung, mausMoeglich, toggleVollbild, toggleMaus };
}
