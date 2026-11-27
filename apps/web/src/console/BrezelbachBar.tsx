import { balance, click, formatPretzels } from '@brett-und-blatt/brezelbach';
import { useRef, useState } from 'react';
import pretzelUrl from '../assets/brezelbach/brezel.webp';
import { updateBrezelbach, useBrezelbach } from '../lib/brezelbachStore';
import { deviceCounterId } from '../lib/deviceCounter';
import { passSyncSoon } from '../lib/playerPass';
import { navigate, paths, useRoute } from '../lib/router';
import { sound } from '../lib/sound';
import { useBrezelbachAllowed } from '../lib/useBrezelbachAllowed';
import { LiveStockText } from './LiveStock';

/*
 * Brezelzähler in der Kopfleiste (#850): der Vorrat von Brezelbach live neben dem Profilbild, die Brezel daneben
 * schlingt beim Antippen eine Brezel, ein Knopf öffnet die Brezelstube (Seite `#/brezelbach`, dort werden Gebäude gekauft).
 * Der Vorrat wird hier nur hochgerechnet (`liveStock`, nichts wird gespeichert); gutgeschrieben wird weiter auf der Seite, damit
 * „Während du weg warst“ dort erhalten bleibt.
 */

/** Bei schnellem Tippen nicht jeden Klick vertonen. */
const POP_GAP_MS = 120;

export function BrezelbachBar({ compact }: { compact: boolean }) {
  const state = useBrezelbach();
  const device = useRef(deviceCounterId()).current;
  const route = useRoute();
  const allowed = useBrezelbachAllowed();
  const [pulse, setPulse] = useState(0);
  const lastPop = useRef(0);

  // Der Vorrat wächst flüssig, ohne dass die Kopfzeile neu zeichnet (`LiveStock.tsx`); das Etikett folgt dem gespeicherten Stand.
  const text = formatPretzels(balance(state));

  const knead = () => {
    updateBrezelbach((s) => click(s, device));
    setPulse((n) => n + 1);
    const t = performance.now();
    if (t - lastPop.current > POP_GAP_MS) {
      lastPop.current = t;
      sound.play('skat-druecken');
    }
    passSyncSoon(8000);
  };

  // Hat die Leitung einer Klasse Brezelbach abgeschaltet (#856), fehlt der Zähler in der Kopfzeile.
  if (!allowed) return null;
  return (
    <div className="kns-status-bake">
      <button type="button" className="kns-status-pretzel" data-kns-id="header-pretzel" aria-label={`Brezel schlingen. Vorrat: ${text} Brezeln`} onClick={knead}>
        <span className="kns-status-count" aria-hidden="true">
          <LiveStockText state={state} device={device} />
        </span>
        <span key={pulse} className={pulse > 0 ? 'kns-status-pretzel-art kns-status-pretzel-pop' : 'kns-status-pretzel-art'} aria-hidden="true">
          <img src={pretzelUrl} alt="" decoding="async" draggable={false} />
        </span>
      </button>
      {route.name !== 'brezelbach' && (
        <button type="button" className="kns-status-stube" data-kns-id="header-stube" aria-label="Brezelstube öffnen: Gebäude kaufen" onClick={() => navigate(paths.brezelbach)}>
          <span aria-hidden="true">🏠</span>
          {!compact && <span aria-hidden="true">Brezelstube</span>}
        </button>
      )}
    </div>
  );
}
