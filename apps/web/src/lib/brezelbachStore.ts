import { CITY_RANKS, activePastry, balance, createBrezelbach, formatPretzels, resetBrezelbach, formatRate, production, sanitizeBrezelbach, stageNow, type BrezelbachState, type Pastry } from '@brett-und-blatt/brezelbach';
import { useSyncExternalStore } from 'react';

/*
 * Speicher für Brezelbach (#823): der Dorfstand des aktiven Passes im Browser. Die Logik liegt in
 * `packages/brezelbach`; hier nur Lesen, Schreiben und Benachrichtigen (auch über andere Tabs).
 */

export const BREZELBACH_KEY = 'brett-und-blatt:brezelbach';

type Listener = () => void;
const listeners = new Set<Listener>();

let cache: { raw: string | null; state: BrezelbachState } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(BREZELBACH_KEY);
  } catch {
    return null;
  }
}

/** Liest den Stand; kaputte oder fehlende Daten ergeben ein leeres Dorf. */
export function loadBrezelbach(): BrezelbachState {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.state;
  let state = createBrezelbach();
  try {
    state = sanitizeBrezelbach(raw ? JSON.parse(raw) : null);
  } catch {
    // kaputter Stand: neu anfangen
  }
  cache = { raw, state };
  return state;
}

/** Wirft den eigenen Stand weg („Von vorn beginnen“): leeres Dorf mit Neubeginn-Zeitpunkt, damit der Abgleich es nicht zurückholt. */
export function resetBrezelbachStore(now = Date.now()): void {
  saveBrezelbach(resetBrezelbach(now));
  try {
    for (const key of [BREZELBACH_SEEN_KEY, BREZELBACH_MILESTONES_KEY]) window.localStorage.removeItem(key);
  } catch {
    // Speicher gesperrt: der Stand selbst ist schon zurückgesetzt.
  }
}

export function saveBrezelbach(state: BrezelbachState): void {
  const raw = JSON.stringify(state);
  try {
    window.localStorage.setItem(BREZELBACH_KEY, raw);
  } catch {
    // Speicher gesperrt: gilt bis zum Neuladen.
  }
  cache = { raw: readRaw() ?? raw, state };
  notifyBrezelbach();
}

/** Liest, ändert und schreibt in einem Zug; gibt den neuen Stand zurück. */
export function updateBrezelbach(change: (state: BrezelbachState) => BrezelbachState): BrezelbachState {
  const before = loadBrezelbach();
  const next = change(before);
  if (next !== before) saveBrezelbach(next);
  return next;
}

/** Benachrichtigt die Seite, wenn der Stand von außen geändert wurde (Abgleich, Gutschrift). */
export function notifyBrezelbach(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // still
    }
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === BREZELBACH_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Der aktuelle Dorfstand, neu bei jeder Änderung. */
export function useBrezelbach(): BrezelbachState {
  return useSyncExternalStore(subscribe, loadBrezelbach, createBrezelbach);
}

/** Das gewählte Klickgebäck (#2215), neu bei jeder Änderung. */
export function usePastry(): Pastry {
  return activePastry(useBrezelbach());
}

/** Kurzer Text zum Dorfstand für die Kachel auf der Startseite. */
export function brezelbachSummary(state: BrezelbachState): string {
  const rate = production(state);
  return rate > 0 ? `${formatPretzels(balance(state))} ✴ · ${formatRate(rate)}${stageNow(state) > 0 ? ` · ${CITY_RANKS[stageNow(state)]!.name}` : ''}` : 'Mutschelland blüht';
}

/** Schon gemeldete Erfolge (#837), je Pass; nur für die Meldung „Neuer Stempel“, nicht abgeglichen. */
export const BREZELBACH_SEEN_KEY = 'brett-und-blatt:brezelbach-erfolge';

export function loadSeenAchievements(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(BREZELBACH_SEEN_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, 100) : [];
  } catch {
    return [];
  }
}

export function saveSeenAchievements(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(BREZELBACH_SEEN_KEY, JSON.stringify(ids));
  } catch {
    // Speicher gesperrt: dann wird ein Stempel womöglich noch einmal gemeldet.
  }
}

/** Gewählte Kaufmenge (#876), nur je Gerät gemerkt, nicht im Pass. */
/** Wettschlingen (#957): „schnell“ oder „im Takt“; Voreinstellung „im Takt“ bei „weniger Bewegung“. */
export const BREZELBACH_RACE_MODE_KEY = 'brett-und-blatt:wettschlingen-modus';

export type RaceMode = 'fast' | 'rhythm';

export function loadRaceMode(): RaceMode {
  try {
    const raw = window.localStorage.getItem(BREZELBACH_RACE_MODE_KEY);
    if (raw === 'fast' || raw === 'rhythm') return raw;
  } catch {
    // ohne Speicher gilt die Voreinstellung
  }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'rhythm' : 'fast';
}

export function saveRaceMode(mode: RaceMode): void {
  try {
    window.localStorage.setItem(BREZELBACH_RACE_MODE_KEY, mode);
  } catch {
    // Speicher gesperrt: die Wahl gilt nur bis zum Neuladen
  }
}

/** Welche Ausrufe des Ausrufers (#953) dieses Gerät schon gezeigt hat. */
export const BREZELBACH_MILESTONES_KEY = 'brett-und-blatt:brezelbach-ausrufe';

export function loadSeenMilestones(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(BREZELBACH_MILESTONES_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSeenMilestones(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(BREZELBACH_MILESTONES_KEY, JSON.stringify(ids));
  } catch {
    // Speicher gesperrt: der Ausruf kommt dann beim nächsten Öffnen noch einmal.
  }
}

export const BREZELBACH_BULK_KEY = 'brett-und-blatt:brezelbach-menge';

export type BulkChoice = 1 | 10 | 100 | 'max';

export function loadBulk(): BulkChoice {
  try {
    const raw = window.localStorage.getItem(BREZELBACH_BULK_KEY);
    return raw === '10' ? 10 : raw === '100' ? 100 : raw === 'max' ? 'max' : 1;
  } catch {
    return 1;
  }
}

export function saveBulk(amount: BulkChoice): void {
  try {
    window.localStorage.setItem(BREZELBACH_BULK_KEY, String(amount));
  } catch {
    // Speicher gesperrt: die Wahl gilt nur bis zum Neuladen.
  }
}

/** Glöckchen, wenn eine goldene Brezel erscheint (#925); je Gerät, Standard an. */
export const BREZELBACH_GOLDEN_SOUND_KEY = 'brett-und-blatt:brezelbach-goldton';

export function goldenSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(BREZELBACH_GOLDEN_SOUND_KEY) !== 'aus';
  } catch {
    return true;
  }
}

export function setGoldenSoundEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(BREZELBACH_GOLDEN_SOUND_KEY);
    else window.localStorage.setItem(BREZELBACH_GOLDEN_SOUND_KEY, 'aus');
  } catch {
    // Speicher gesperrt: die Wahl gilt nur bis zum Neuladen.
  }
}
