import { balance, click, formatPretzels } from '@brett-und-blatt/brezelbach';
import { useRef, useState } from 'react';
import pretzelUrl from '../assets/brezelbach/brezel.webp';
import { updateBrezelbach, useBrezelbach } from '../lib/brezelbachStore';
import { deviceCounterId } from '../lib/deviceCounter';
import { passSyncSoon } from '../lib/playerPass';
import { navigate, paths } from '../lib/router';
import { sound } from '../lib/sound';
import { useBrezelbachAllowed } from '../lib/useBrezelbachAllowed';
import { LiveStockText } from './LiveStock';

/*
 * Brezelzähler in der Kopfleiste (#850): der Vorrat von Brezelbach live neben dem Profilbild, die Brezel daneben
 * schlingt beim Antippen eine Brezel, ein Tipp auf die Zahl öffnet die Brezelstube (Seite `#/brezelbach`, dort werden Gebäude gekauft).
 * Auch in der Partie sichtbar (`inGame`): dort steht die Zahl nur zur Anzeige, damit ein Tipp nie versehentlich aus der Partie führt.
 * Der Vorrat wird hier nur hochgerechnet (`liveStock`, nichts wird gespeichert); gutgeschrieben wird weiter auf der Seite, damit
 * „Während du weg warst“ dort erhalten bleibt.
 */

/** Bei schnellem Tippen nicht jeden Klick vertonen. */
const POP_GAP_MS = 120;

export function BrezelbachBar({ inGame = false, stacked = false }: { inGame?: boolean; stacked?: boolean }) {
  const state = useBrezelbach();
  const device = useRef(deviceCounterId()).current;
  const allowed = useBrezelbachAllowed();
  const [pulse, setPulse] = useState(0);
  const lastPop = useRef(0);

  // Der Vorrat wächst flüssig, ohne dass die Leiste neu zeichnet (`LiveStock.tsx`); das Etikett folgt dem gespeicherten Stand.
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

  // Hat die Leitung einer Klasse Brezelbach abgeschaltet (#856), fehlt der Zähler.
  if (!allowed) return null;
  const count = <LiveStockText state={state} device={device} />;
  return (
    <div className={`kns-status-bake${stacked ? ' kns-status-bake-stacked' : ''}`}>
      {inGame ? (
        <span className="kns-status-count kns-status-count-static" role="img" aria-label={`Vorrat: ${text} Brezeln`}>
          {count}
        </span>
      ) : (
        <button type="button" className="kns-status-stube" data-kns-id="header-stube" aria-label={`Brezelstube öffnen, Vorrat: ${text} Brezeln`} onClick={() => navigate(paths.brezelbach)}>
          <span className="kns-status-count" aria-hidden="true">
            {count}
          </span>
        </button>
      )}
      <button type="button" className="kns-status-pretzel" data-kns-id="header-pretzel" aria-label="Brezel schlingen" onClick={knead}>
        <span key={pulse} className={pulse > 0 ? 'kns-status-pretzel-art kns-status-pretzel-pop' : 'kns-status-pretzel-art'} aria-hidden="true">
          <img src={pretzelUrl} alt="" decoding="async" draggable={false} />
        </span>
      </button>
    </div>
  );
}
