import type { SeasonEvent } from '@brett-und-blatt/brezelbach';
import { useEffect, useState } from 'react';
import { onClassFlags } from './classFlags';
import { currentSeasonEvent, onSeasonSetting } from './seasonEvent';

/** So oft prüft die Oberfläche, ob ein Event begonnen oder geendet hat (ms): nach Mitternacht soll es umspringen. */
const RECHECK_MS = 60_000;

/** Das Jahreszeiten-Event, das jetzt läuft (#886), neu bei geänderter Einstellung, Klassen-Schalter und Tageswechsel. */
export function useSeasonEvent(): SeasonEvent | null {
  const [event, setEvent] = useState<SeasonEvent | null>(() => currentSeasonEvent());
  useEffect(() => {
    const update = () => setEvent(currentSeasonEvent());
    update();
    const offSetting = onSeasonSetting(update);
    const offFlags = onClassFlags(update);
    const id = window.setInterval(update, RECHECK_MS);
    return () => {
      offSetting();
      offFlags();
      window.clearInterval(id);
    };
  }, []);
  return event;
}
