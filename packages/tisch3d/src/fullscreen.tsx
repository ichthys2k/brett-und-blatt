/**
 * Optionaler Vollbildmodus für 3D-Spielfelder (`Table3D` und `Chess3D`).
 * Nutzt die native Browser-Fullscreen-API (`requestFullscreen`) und fällt auf Geräten ohne
 * Fullscreen-Unterstützung (z. B. iPhone Safari) nahtlos auf ein randloses Viewport-Vollbild
 * (`data-fullscreen="1"`, CSS `position: fixed; inset: 0`) zurück.
 */
import { useCallback, useEffect, useState, type RefObject } from 'react';

interface WebkitFullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

/** Prüft, ob das Element eine native Fullscreen-Methode anbietet. */
export function canUseNativeFullscreen(el: HTMLElement | null): boolean {
  if (!el) return false;
  const wEl = el as WebkitFullscreenElement;
  return typeof el.requestFullscreen === 'function' || typeof wEl.webkitRequestFullscreen === 'function';
}

/** Liest das aktuell im Browser-Vollbild befindliche Element (inkl. WebKit-Präfix). */
export function currentFullscreenElement(doc: Document | undefined = typeof document !== 'undefined' ? document : undefined): Element | null {
  if (!doc) return null;
  const wDoc = doc as WebkitDocument;
  return doc.fullscreenElement ?? wDoc.webkitFullscreenElement ?? null;
}

export interface Fullscreen3DHandle {
  /** Ob das 3D-Spielfeld aktuell im Vollbild ist (nativ oder CSS-Fallback). */
  active: boolean;
  /** Ob echtes Browser-Vollbild aktiv ist. */
  native: boolean;
  /** Wechselt zwischen Vollbild und normaler Ansicht. */
  toggle: () => void;
  /** Beendet das Vollbild (falls aktiv). */
  exit: () => void;
}

export function useFullscreen3D(ref: RefObject<HTMLElement | null>): Fullscreen3DHandle {
  const [native, setNative] = useState(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => {
      const el = ref.current;
      const isElFull = Boolean(el && currentFullscreenElement(document) === el);
      setNative(isElFull);
      if (isElFull) setFallback(false);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [ref]);

  // Im CSS-Fallback beendet Escape das Vollbild; außerdem Scroll-Sperre auf dem Dokument.
  useEffect(() => {
    if (!fallback || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFallback(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fallback]);

  const exit = useCallback(() => {
    setFallback(false);
    if (typeof document === 'undefined') return;
    const el = ref.current;
    if (el && currentFullscreenElement(document) === el) {
      const wDoc = document as WebkitDocument;
      const p = typeof document.exitFullscreen === 'function' ? document.exitFullscreen() : wDoc.webkitExitFullscreen?.();
      Promise.resolve(p).catch(() => undefined);
    }
  }, [ref]);

  const enter = useCallback(() => {
    const el = ref.current as WebkitFullscreenElement | null;
    if (!el) return;
    if (canUseNativeFullscreen(el)) {
      try {
        const res = typeof el.requestFullscreen === 'function' ? el.requestFullscreen() : el.webkitRequestFullscreen?.();
        Promise.resolve(res).catch(() => {
          // Wenn der Browser natives Vollbild ablehnt (z. B. iOS/iframe), sauber auf Viewport-Vollbild ausweichen.
          setFallback(true);
        });
        return;
      } catch {
        setFallback(true);
        return;
      }
    }
    setFallback(true);
  }, [ref]);

  const active = native || fallback;
  const toggle = useCallback(() => {
    if (active) exit();
    else enter();
  }, [active, enter, exit]);

  return { active, native, toggle, exit };
}

/** Scharfes Vollbild-Symbol (Expand / Compress) für die 3D-Werkzeugleiste. */
export function FullscreenIcon({ active }: { active: boolean }) {
  return active ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}
