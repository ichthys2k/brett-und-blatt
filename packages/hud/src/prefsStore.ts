import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_HUD_PREFS, HUD_PREFS_KEY, parseHudPrefs, type HudPrefs } from './light';

/*
 * Layout-Einstellung je Gerät (H2 #1805): Größe und Linkshänder liegen im Browser-Speicher dieses Geräts
 * (`brett-und-blatt:hud-layout`), nicht im Spielerpass. Alle HUD-Wurzeln und Auswahlfelder sehen Änderungen sofort.
 */

const EVENT = 'bub-hud-prefs';

export function loadHudPrefs(): HudPrefs {
  if (typeof window === 'undefined') return DEFAULT_HUD_PREFS;
  try {
    return parseHudPrefs(window.localStorage.getItem(HUD_PREFS_KEY));
  } catch {
    return DEFAULT_HUD_PREFS;
  }
}

export function saveHudPrefs(prefs: HudPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HUD_PREFS_KEY, JSON.stringify(parseHudPrefs(prefs)));
  } catch {
    // Speicher voll oder gesperrt: gilt dann nur bis zum Neuladen.
  }
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** Aktuelle Einstellung und Setzer; folgt Änderungen aus anderen Bausteinen und anderen Tabs. */
export function useHudPrefs(): [HudPrefs, (next: HudPrefs) => void] {
  const [prefs, setPrefs] = useState<HudPrefs>(() => loadHudPrefs());
  useEffect(() => {
    const update = () => setPrefs(loadHudPrefs());
    const onStorage = (event: StorageEvent) => {
      if (event.key === HUD_PREFS_KEY) update();
    };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const set = useCallback((next: HudPrefs) => {
    setPrefs(next);
    saveHudPrefs(next);
  }, []);
  return [prefs, set];
}
