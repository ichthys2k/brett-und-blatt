import { setBoard3D, setBoard3DUnavailable, useBoard3D, useBoard3DUnavailable, useInputIntent } from '@brett-und-blatt/ui';
import { lazy, Suspense, useRef, useState, useSyncExternalStore } from 'react';
import { beiSchauplatz, schauplatzFuer, setzeSchauplatz } from '@brett-und-blatt/tisch3d/schauplatzwahl';
import type { Chess3DProps } from '@brett-und-blatt/schach3d';
import { stepCursor } from '@brett-und-blatt/schach3d/choreo';

/**
 * 3D-Brett im Schach (#710, Prototyp): Ein Knopf neben der Zeitmaschine schaltet das Brett in 3D mit
 * animierten Figuren um (ebenso der Schalter in Optionen und „Partie einstellen“). Das 3D-Paket (three.js und
 * Modelle) wird erst beim Einschalten geladen; die Wahl gilt je Gerät (`useBoard3D` in `@brett-und-blatt/ui`).
 */
export function useChess3D(): boolean {
  const on = useBoard3D('chess');
  const unavailable = useBoard3DUnavailable('chess');
  // Testschalter Schachgarten: Die Miniaturwelt gibt es nur in 3D, ohne die gespeicherte Wahl zu ändern.
  const ort = useSyncExternalStore(beiSchauplatz, () => schauplatzFuer('chess'), () => null);
  return on || (ort !== null && !unavailable);
}

export function Toggle3D({ on }: { on: boolean }) {
  const unavailable = useBoard3DUnavailable('chess');
  const label = unavailable ? '3D ging auf diesem Gerät nicht, es bleibt beim flachen Brett. Tippen versucht es noch einmal.' : on ? 'Zurück zum flachen Brett' : '3D-Brett mit animierten Figuren';
  const click = () => {
    if (unavailable) {
      // Neuer Versuch, etwa nachdem andere Tabs geschlossen wurden.
      setBoard3DUnavailable('chess', false);
      setBoard3D('chess', true);
    } else {
      // Ausschalten beendet auch die Ansicht des Schachgartens.
      if (on) setzeSchauplatz(null);
      setBoard3D('chess', !on);
    }
  };
  return (
    <button type="button" className={`ch-3d-toggle ${on ? 'ch-3d-on' : ''} ${unavailable ? 'ch-3d-off' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={click}>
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
    if (!root.current || !active || !root.current.contains(active) || active.closest('[aria-modal="true"]')) return false;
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
        <Chess3D onUnavailable={() => setBoard3DUnavailable('chess', true)} {...props} cursor={cursor} skipRef={skip} onBusyChange={(b) => (busy.current = b)} />
      </Suspense>
    </div>
  );
}
