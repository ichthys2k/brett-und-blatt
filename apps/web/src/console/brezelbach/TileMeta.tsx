import { totalEarned } from '@brett-und-blatt/brezelbach';
import { useRef, type ReactNode } from 'react';
import { useBrezelbach } from '../../lib/brezelbachStore';
import { deviceCounterId } from '../../lib/deviceCounter';
import { LiveStockText } from '../LiveStock';

/** Zwei Zeilen (Vorrat, Ertrag), jede für sich ohne Umbruch – die Kachel ist schmal. */
const LINE = { display: 'block', whiteSpace: 'nowrap' } as const;

/**
 * Untertitel der Kachel „Brezelbach blüht“ auf Startseite und in der Bibliothek: der aktuelle Stand des Dorfs, live
 * (Vorrat wächst flüssig, Ertrag je Sekunde). Solange noch nichts gebacken wurde, steht `fallback` da.
 */
export function BrezelbachTileMeta({ fallback }: { fallback: ReactNode }) {
  const state = useBrezelbach();
  const device = useRef(deviceCounterId()).current;
  if (totalEarned(state) <= 0) return <>{fallback}</>;
  return (
    <>
      <span style={LINE}>
        <LiveStockText state={state} device={device} /> <span aria-hidden="true">🥨</span>
      </span>
      <span style={LINE}>
        <LiveStockText state={state} device={device} view="rate" />
      </span>
    </>
  );
}
