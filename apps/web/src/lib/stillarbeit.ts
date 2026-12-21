import { DEFAULT_CALM_SETTINGS, MAX_ANIMALS, STILL_MEADOW, sanitizeSettings, type CalmSettings } from '@brett-und-blatt/quests';
import { countQuestEvent } from './questStore';
import { passBook } from './passes';

/*
 * Stillarbeits-Tiere (#1771): Stand der Wiese je Klasse auf diesem Gerät. Gespeichert werden nur die Einstellungen und je Klasse die Zahl der
 * Tiere (eine Zahl, nie Lautstärke, Namen oder Aufnahmen) und der Schalter für die Begleittiere. Der Stand liegt nur im Browser (`brett-und-blatt:stillarbeit`), nicht im Pass und
 * nicht auf dem Server. Nichts verfällt; „Neue Stunde“ beginnt eine leere Wiese, nur auf Wunsch der Lehrkraft.
 */

const KEY = 'brett-und-blatt:stillarbeit';
/** Schlüssel der Wiese, wenn keine Klasse gewählt ist. */
export const FREE_MEADOW = 'frei';

export interface StillState {
  settings: CalmSettings;
  /** Gewählte Klasse (Klassencode) oder `FREE_MEADOW`. */
  current: string;
  /** Tiere je Klasse. */
  animals: Record<string, number>;
  /** Begleittiere der zuletzt benutzten Pässe auf der Wiese zeigen (Vorgabe an); sonst die einfachen Wiesentiere. */
  companions: boolean;
}

const clampAnimals = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(MAX_ANIMALS, Math.floor(n))) : 0);

export function loadStill(): StillState {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<StillState> | null;
    const animals: Record<string, number> = {};
    if (raw?.animals && typeof raw.animals === 'object') {
      for (const [key, value] of Object.entries(raw.animals).slice(0, 50)) animals[key.slice(0, 40)] = clampAnimals(value);
    }
    return {
      settings: sanitizeSettings(raw?.settings),
      current: typeof raw?.current === 'string' && raw.current.length > 0 ? raw.current.slice(0, 40) : FREE_MEADOW,
      animals,
      companions: raw?.companions !== false,
    };
  } catch {
    return { settings: DEFAULT_CALM_SETTINGS, current: FREE_MEADOW, animals: {}, companions: true };
  }
}

export function saveStill(state: StillState): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

/** Tiere der gewählten Wiese. */
export const animalsOf = (state: StillState, meadow: string): number => clampAnimals(state.animals[meadow]);

/** Ein Tier kommt auf die Wiese: Stand fortschreiben und der Quest melden (nur mit Pass, kein Gast). */
export function addAnimals(state: StillState, meadow: string, count: number, at = Date.now()): StillState {
  const before = animalsOf(state, meadow);
  const after = Math.min(MAX_ANIMALS, before + Math.max(0, count));
  const next: StillState = { ...state, animals: { ...state.animals, [meadow]: after } };
  saveStill(next);
  if (after > before && !passBook.activeIsGuest()) {
    try {
      for (let i = 0; i < after - before; i++) countQuestEvent(null, { kind: 'animalCame', at: at + i, meadow: STILL_MEADOW });
    } catch {
      // Quests sind Zugabe und dürfen die Wiese nie stören.
    }
  }
  return next;
}

/** Scheue Tiere verlassen die Wiese (Fluchtwelle bei anhaltendem Lärm); die Quest behält, was sie schon gezählt hat. */
export function removeAnimals(state: StillState, meadow: string, count: number): StillState {
  const after = Math.max(0, animalsOf(state, meadow) - Math.max(0, Math.floor(count)));
  const next: StillState = { ...state, animals: { ...state.animals, [meadow]: after } };
  saveStill(next);
  return next;
}

/** Eine neue Stunde: leere Wiese (freiwillig, die Quest behält ihren Fortschritt). */
export function clearMeadow(state: StillState, meadow: string): StillState {
  const next: StillState = { ...state, animals: { ...state.animals, [meadow]: 0 } };
  saveStill(next);
  return next;
}
