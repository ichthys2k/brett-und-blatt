import { useInputIntent } from '@brett-und-blatt/ui';
import { lazy, Suspense, useRef, useState, useSyncExternalStore } from 'react';
import type { Chess3DProps } from '@brett-und-blatt/schach3d';
import { stepCursor } from '@brett-und-blatt/schach3d/choreo';

/**
 * 3D-Brett im Schach (#710, Prototyp): Ein Knopf neben der Zeitmaschine schaltet das Brett in 3D mit
 * animierten Figuren um. Das 3D-Paket (three.js und Modelle) wird erst beim Einschalten geladen;
 * die Wahl gilt je Gerät.
 */
const KEY = 'brett-und-blatt:schach-3d';
const listeners = new Set<() => void>();

function load(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

let current = load();

export function setChess3D(on: boolean): void {
  current = on;
  try {
    if (on) window.localStorage.setItem(KEY, '1');
    else window.localStorage.removeItem(KEY);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function useChess3D(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => false,
  );
}

export function Toggle3D({ on }: { on: boolean }) {
  const label = on ? 'Zurück zum flachen Brett' : '3D-Brett mit animierten Figuren';
  return (
    <button type="button" className={`ch-3d-toggle ${on ? 'ch-3d-on' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={() => setChess3D(!on)}>
      3D
    </button>
  );
}

const Chess3D = lazy(() => import('@brett-und-blatt/schach3d'));

/**
 * Das 3D-Brett im Schach. Steuerkreuz und Pfeiltasten kommen über die Eingabe der Konsole: Steht der Fokus auf
 * dem Brett, wandert ein Zeiger über die Felder, A bzw. Eingabe tippt das Feld an oder überspringt die Szene.
 */
export function Board3D(props: Chess3DProps) {
  const root = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const busy = useRef(false);
  const skip = useRef<() => void>(() => {});
  useInputIntent((intent) => {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (!root.current || !active || !root.current.contains(active)) return false;
    if (intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right') {
      setCursor((c) => stepCursor(c, intent, props.flipped, props.selected));
      return true;
    }
    if (intent === 'confirm') {
      if (busy.current) skip.current();
      else if (cursor !== null) props.onTap(cursor);
      return true;
    }
    return false;
  }, 5);
  return (
    <div className="ch-3d-board" ref={root} onBlur={() => setCursor(null)}>
      <Suspense fallback={<p className="ch-3d-loading">3D-Brett wird geladen …</p>}>
        <Chess3D {...props} cursor={cursor} skipRef={skip} onBusyChange={(b) => (busy.current = b)} />
      </Suspense>
    </div>
  );
}
