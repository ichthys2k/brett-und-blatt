/**
 * Optionaler Vollbildmodus für 3D-Spielfelder (`Table3D` und `Chess3D`).
 * Nutzt die native Browser-Fullscreen-API (`requestFullscreen`) und fällt auf Geräten ohne
 * Fullscreen-Unterstützung (z. B. iPhone Safari) nahtlos auf ein randloses Viewport-Vollbild
 * (`data-fullscreen="1"`, CSS `position: fixed; inset: 0`) zurück.
 */
import { useCallback, useContext, useEffect, useState, type RefObject } from 'react';
import { Fill3DContext } from './fill';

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

/** `?vollbild=0` (wie in den Welten) schaltet das Vollbild von selbst ab. */
const abgeschaltet = (): boolean => typeof location !== 'undefined' && /[?&]vollbild=(0|aus)/.test(location.search + location.hash);

export function useFullscreen3D(ref: RefObject<HTMLElement | null>): Fullscreen3DHandle {
  const [native, setNative] = useState(false);
  const [fallback, setFallback] = useState(false);
  // 3D zeigt von selbst nur das Spiel (Cornelius 24.12.2026), solange die Seite nichts Eigenes zeigen muss; wer verkleinert, behält das.
  const fill = useContext(Fill3DContext) && !abgeschaltet();
  const [left, setLeft] = useState(false);
  const auto = fill && !left;
  useAutoBrowserFullscreen(ref, !left && !abgeschaltet());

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
    setLeft(true);
    if (typeof document === 'undefined') return;
    const el = ref.current;
    if (el && [el, document.documentElement].includes(currentFullscreenElement(document) as HTMLElement)) {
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

  const active = native || fallback || auto;
  const toggle = useCallback(() => {
    if (active) exit();
    else enter();
  }, [active, enter, exit]);

  return { active, native, toggle, exit };
}

/**
 * Browser-Vollbild für die ganze Seite, ausgelöst durch den Klick, der 3D eingeschaltet hat, sonst durch die erste Geste auf
 * dem Spielfeld (Finger zählen erst beim Loslassen). Beim Verlassen der 3D-Ansicht endet es wieder.
 */
function useAutoBrowserFullscreen(ref: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || typeof document === 'undefined') return;
    let entered = false;
    const enter = (e?: Event) => {
      // Der Verkleinern-Knopf selbst holt das Vollbild nicht.
      if ((e?.target as Element | null)?.closest?.('.bub-3d-fullscreen, .s3d-fullscreen')) return;
      if (entered || currentFullscreenElement(document)) return;
      entered = true;
      void Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {
        entered = false;
      });
    };
    if ((navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive) enter();
    el.addEventListener('pointerup', enter, true);
    el.addEventListener('keydown', enter, true);
    return () => {
      el.removeEventListener('pointerup', enter, true);
      el.removeEventListener('keydown', enter, true);
    };
  }, [ref, on]);
  useEffect(
    () => () => {
      if (typeof document !== 'undefined' && currentFullscreenElement(document) === document.documentElement) {
        void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
      }
    },
    [],
  );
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
