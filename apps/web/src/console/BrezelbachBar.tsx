import { balance, click, formatPretzels } from '@brett-und-blatt/brezelbach';
import { Suspense, lazy, useRef, useState } from 'react';
import pretzelUrl from '../assets/mutschel/mutschel.webp';
import { updateBrezelbach, useBrezelbach } from '../lib/brezelbachStore';
import { deviceCounterId } from '../lib/deviceCounter';
import { passSyncSoon } from '../lib/playerPass';
import { navigate, paths } from '../lib/router';
import { sound } from '../lib/sound';
import { useBrezelbachAllowed } from '../lib/useBrezelbachAllowed';
import { LiveStockText } from './LiveStock';
import { useSeasonEvent } from '../lib/useSeasonEvent';
import { StarOfBethlehem } from './StarOfBethlehem';

// Die Brezelstube als Fenster über der Partie wird erst bei Bedarf geladen (und vermeidet einen Importkreis mit dem Rahmen).
// Die Brezel mit Zipfelmütze (#887) gibt es nur, wenn das Bild da ist.
const FESTIVE_FILES = import.meta.glob<string>('../assets/mutschel/mutschel-weihnacht.webp', { eager: true, query: '?url', import: 'default' });
const FESTIVE_PRETZEL: string | undefined = Object.values(FESTIVE_FILES)[0];

const BrezelbachWindow = lazy(() => import('./brezelbach/BrezelbachWindow'));

/*
 * Brezelzähler in der Kopfleiste (#850): der Vorrat von Brezelbach live neben dem Profilbild, die Brezel daneben
 * schlingt beim Antippen eine Brezel, ein Tipp auf die Zahl öffnet die Brezelstube (Seite `#/brezelbach`, dort werden Gebäude gekauft).
 * Auch in der Partie sichtbar (`inGame`): dort öffnet die Zahl die Brezelstube als Fenster über der Partie (`BrezelbachWindow`), damit ein Tipp nie aus der Partie führt.
 * Der Vorrat wird hier nur hochgerechnet (`liveStock`, nichts wird gespeichert); gutgeschrieben wird weiter auf der Seite, damit
 * „Während du weg warst“ dort erhalten bleibt.
 */

/** Bei schnellem Tippen nicht jeden Klick vertonen. */
const POP_GAP_MS = 120;

export function BrezelbachBar({ inGame = false, stacked = false }: { inGame?: boolean; stacked?: boolean }) {
  const state = useBrezelbach();
  const device = useRef(deviceCounterId()).current;
  const allowed = useBrezelbachAllowed();
  const season = useSeasonEvent();
  const festive = season === 'weihnacht' && FESTIVE_PRETZEL !== undefined;
  const [pulse, setPulse] = useState(0);
  const [stubeOpen, setStubeOpen] = useState(false);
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
      <button
        type="button"
        className="kns-status-stube"
        data-kns-id="header-stube"
        aria-label={`Mutschelstube öffnen, Vorrat: ${text} Mutscheln`}
        aria-haspopup={inGame ? 'dialog' : undefined}
        onClick={() => (inGame ? setStubeOpen(true) : navigate(paths.brezelbach))}
      >
        <span className="kns-status-count" aria-hidden="true">
          {count}
        </span>
      </button>
      <button type="button" className="kns-status-pretzel" data-kns-id="header-pretzel" aria-label="Mutschel schlingen" onClick={knead}>
        <span key={pulse} className={pulse > 0 ? 'kns-status-pretzel-art kns-status-pretzel-pop' : 'kns-status-pretzel-art'} aria-hidden="true">
          <img src={festive ? FESTIVE_PRETZEL : pretzelUrl} alt="" decoding="async" draggable={false} />
        </span>
      </button>
      <StarOfBethlehem state={state} device={device} enabled={season === 'weihnacht'} />
      {inGame && stubeOpen && (
        <Suspense fallback={null}>
          <BrezelbachWindow onClose={() => setStubeOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
