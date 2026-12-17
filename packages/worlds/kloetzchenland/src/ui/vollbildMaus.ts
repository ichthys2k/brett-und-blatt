/**
 * Vollbild und Maus-Fang (Pointer Lock) für die 3D-Welt (#1676).
 * Rückfall: `?maus=0` (oder gespeichert `0` unter `brett-und-blatt:maus`) blendet beide Knöpfe aus.
 */
import { useCallback, useEffect, useState, type RefObject } from 'react';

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
  mausMoeglich: boolean;
  toggleVollbild: () => void;
  toggleMaus: () => void;
}

export function useVollbildMaus(shellRef: RefObject<HTMLElement | null>): VollbildMaus {
  const [nativ, setNativ] = useState(false);
  const [rueckfall, setRueckfall] = useState(false);
  const [maus, setMaus] = useState(false);

  const canvas = useCallback(() => shellRef.current?.querySelector('canvas') ?? null, [shellRef]);

  useEffect(() => {
    const sync = () => {
      setNativ(Boolean(shellRef.current && fsElement() === shellRef.current));
      setMaus(Boolean(document.pointerLockElement && document.pointerLockElement === canvas()));
    };
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange', 'pointerlockchange']) document.addEventListener(ev, sync);
    return () => {
      for (const ev of ['fullscreenchange', 'webkitfullscreenchange', 'pointerlockchange']) document.removeEventListener(ev, sync);
    };
  }, [shellRef, canvas]);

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
    const c = canvas();
    if (!c) return;
    if (document.pointerLockElement === c) {
      document.exitPointerLock();
      return;
    }
    try {
      void Promise.resolve(c.requestPointerLock?.()).catch(() => undefined);
    } catch {
      /* Pointer Lock nicht erlaubt (z. B. iframe): Knopf bleibt ohne Wirkung */
    }
  }, [canvas]);

  // Beim Verlassen des Bildschirms Maus und Vollbild freigeben.
  useEffect(
    () => () => {
      if (document.pointerLockElement) document.exitPointerLock();
      if (fsElement()) void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
    },
    [],
  );

  const mausMoeglich = typeof document !== 'undefined' && 'pointerLockElement' in document;
  return { vollbild: nativ || rueckfall, maus, mausMoeglich, toggleVollbild, toggleMaus };
}
