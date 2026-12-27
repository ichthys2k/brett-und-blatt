import { KnsButton, KnsDialog, useDirectGamepad, useInputIntent } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';

import { areaOf, areaSize, type MapSpec } from '../map';
import type { Figure, Vec2 } from '../types';
import type { Controller } from './controller';
import { MapCanvas } from './MapCanvas';
import type { ClientStore } from './store';

/*
 * Große Karte: antippen oder am Controller mit dem rechten Stick das Fadenkreuz führen und mit A bestätigen. An Bord und im
 * Gleitflug wählt sie das Ziel, am Boden setzt sie eine Marke.
 */

/** In so vielen Sekunden fährt das Fadenkreuz bei vollem Ausschlag über die ganze Karte. */
const SWEEP_SECONDS = 2.2;
const DEADZONE = 0.18;

export function BigMap({ map, store, controller, me, pad, onClose }: { map: MapSpec; store: ClientStore; controller: Controller; me: Figure | null; pad: boolean; onClose: () => void }) {
  const [spot, setSpot] = useState<Vec2 | null>(null);
  const last = useRef(0);
  const flying = me?.state === 'ship' || me?.state === 'gliding';
  const area = store.view?.area ?? areaOf(map);
  const span = areaSize(area);

  useDirectGamepad(({ rightStick: stick }) => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last.current) / 1000);
    last.current = now;
    if (!me || Math.hypot(stick.x, stick.y) < DEADZONE) return;
    const step = (span / SWEEP_SECONDS) * dt;
    const clamp = (v: number, mid: number) => Math.max(mid - span / 2, Math.min(mid + span / 2, v));
    setSpot((prev) => {
      const from = prev ?? controller.target ?? { x: me.x, z: me.z };
      return { x: clamp(from.x + stick.x * step, area.x), z: clamp(from.z + stick.y * step, area.z) };
    });
  });
  // Der rechte Stick gehört hier dem Fadenkreuz, das Fenster rollt nicht mit.
  useInputIntent((intent, source) => source === 'gamepad' && (intent === 'scrollUp' || intent === 'scrollDown'), 30);

  const choose = (at: Vec2) => controller.pickOnMap(at);
  const confirm = () => {
    if (spot) choose(spot);
    else if (me && !flying) choose({ x: me.x, z: me.z });
    if (me?.state === 'ship') controller.jump();
    onClose();
  };
  const word = me?.state === 'ship' ? 'Absprung' : me?.state === 'gliding' ? 'Dorthin lenken' : 'Marke setzen';
  return (
    <KnsDialog title={flying ? 'Karte: Ziel wählen' : 'Karte'} onClose={onClose} size="l" actions={<>
      {(me?.state === 'ship' || pad) && me && <KnsButton variant="primary" data-bub-autofocus="" data-sng-map-go="" onClick={confirm}>{word}</KnsButton>}
      <KnsButton onClick={onClose}>Schließen</KnsButton>
    </>}>
      <div className="sng-bigmap">
        <MapCanvas map={map} store={store} controller={controller} size={640} names label="Große Karte" cursor={spot} onPick={(at) => { setSpot(null); choose(at); }} />
      </div>
      <p className="sng-hint">
        {pad ? `Der rechte Stick führt das Fadenkreuz, A: ${word}.` : flying ? 'Tippe dein Ziel an; weiter als die Gleitweite kommst du nicht.' : `Antippen setzt eine Marke für ${store.view?.allies ? 'euer Team' : 'dein Squad'}.`}{store.view?.mode === 'vorrat' ? ' Weiße Rauten: Schneehaufen.' : store.view?.mode === 'voelkerball' ? ' Blaue Kästen: die Felder. Braune Kästen: die Außenstreifen.' : ''}{map.arena ? ' Grün: Bäume, dunkel: Wände und Deckung.' : ' Gestrichelt: der nächste Sturmkreis.'}{store.view?.friends.length ? ' Türkis: verbündete Squads.' : ''}
      </p>
    </KnsDialog>
  );
}
