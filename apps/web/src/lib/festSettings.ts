import { FEST_IDS, setDisabledFests, type FestId } from '@brett-und-blatt/brezelbach';
import { seasonsAllowed } from './classFlags';

/*
 * Schalter je Fest (#955): Jedes Fest der Brezelbach-Seite lässt sich einzeln abschalten (je Gerät, im Browser). Dazu gilt der
 * Klassenschalter für die Jahreszeiten (`seasonsAllowed`): schaltet die Leitung einer Klasse des Passes sie ab, ruhen alle
 * Feste. Abgeschaltete Feste laufen nie (`setDisabledFests` im Logikpaket): sie zählen nichts und zeigen nichts, Gefundenes bleibt.
 */

const KEY = 'brett-und-blatt:feste-aus';
const listeners = new Set<() => void>();

/** Die vom Spieler abgeschalteten Feste (ohne Klassenschalter). */
export function festsOff(): FestId[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? FEST_IDS.filter((id) => raw.includes(id)) : [];
  } catch {
    return [];
  }
}

/** Alle Feste, die gerade nicht laufen dürfen (Spielerwahl oder Klassenschalter), und setzt sie im Logikpaket. */
export function applyFestSettings(): FestId[] {
  const off = seasonsAllowed() ? festsOff() : [...FEST_IDS];
  setDisabledFests(off);
  return off;
}

export function festEnabled(id: FestId): boolean {
  return !applyFestSettings().includes(id);
}

export function setFestEnabled(id: FestId, on: boolean): void {
  const off = new Set(festsOff());
  if (on) off.delete(id);
  else off.add(id);
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...off]));
  } catch {
    // ohne Speicher gilt die Wahl nur bis zum Neuladen nicht
  }
  applyFestSettings();
  for (const listener of listeners) listener();
}

export function onFestSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Beim ersten Laden anwenden, damit auch die Gutschrift am Partieende die Wahl kennt.
if (typeof window !== 'undefined') applyFestSettings();
