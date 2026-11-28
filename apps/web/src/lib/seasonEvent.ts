import { eventFor, type SeasonEvent } from '@brett-und-blatt/brezelbach';
import { seasonsAllowed, storyAllowed } from './classFlags';

/*
 * Das Jahreszeiten-Event von heute (#886, Plan `docs/spiele/brezelbach-weihnacht.md`): nach dem Kalender (`eventFor`),
 * es sei denn, der Pass hat die Events abgeschaltet oder die Leitung einer Klasse des Passes (`seasonsAllowed`).
 * Zum Ausprobieren überschreibt der Adresszusatz `?saison=weihnacht` (und `?saison=aus` hebt es auf) das Datum, nur für
 * diese Sitzung des Browser-Tabs, nie gespeichert. Ohne Importe schwerer Module.
 */

const KEY = 'brett-und-blatt:jahreszeiten';
const TEST_KEY = 'bub.saison';
const STORY_KEY = 'brett-und-blatt:weihnachtsgeschichte';
const SNOW_KEY = 'brett-und-blatt:schnee';
const MUSIC_KEY = 'brett-und-blatt:weihnachtsmusik';
const listeners = new Set<() => void>();

/** Sind die Jahreszeiten-Events für diesen Pass eingeschaltet (Standard ja)? */
export function seasonEventsEnabled(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== 'aus';
  } catch {
    return true;
  }
}

export function setSeasonEventsEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, 'aus');
  } catch {
    // ohne Speicher gilt die Wahl bis zum Neuladen nicht
  }
  for (const listener of listeners) listener();
}

/** Soll die Weihnachtsgeschichte (Stall, Krippe, Könige) erzählt werden (Standard ja)? Unabhängig von der weltlichen Saison. */
export function storyEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORY_KEY) !== 'aus';
  } catch {
    return true;
  }
}

export function setStoryEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(STORY_KEY);
    else window.localStorage.setItem(STORY_KEY, 'aus');
  } catch {
    // ohne Speicher gilt die Wahl bis zum Neuladen nicht
  }
  for (const listener of listeners) listener();
}

/** Soll der Schneezauber über der Seite fallen (Standard ja)? Nur in der Saison wirksam (W9, #894). */
export function snowEnabled(): boolean {
  try {
    return window.localStorage.getItem(SNOW_KEY) !== 'aus';
  } catch {
    return true;
  }
}

export function setSnowEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(SNOW_KEY);
    else window.localStorage.setItem(SNOW_KEY, 'aus');
  } catch {
    // ohne Speicher gilt die Wahl bis zum Neuladen nicht
  }
  for (const listener of listeners) listener();
}

/** Soll auf der Brezelbach-Seite in der Weihnachtssaison die Weihnachtsmusik laufen (Standard ja, mit den gewohnten Lautstärken abschaltbar)? */
export function seasonMusicEnabled(): boolean {
  try {
    return window.localStorage.getItem(MUSIC_KEY) !== 'aus';
  } catch {
    return true;
  }
}

export function setSeasonMusicEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(MUSIC_KEY);
    else window.localStorage.setItem(MUSIC_KEY, 'aus');
  } catch {
    // ohne Speicher gilt die Wahl bis zum Neuladen nicht
  }
  for (const listener of listeners) listener();
}

/** Läuft die Weihnachtsgeschichte jetzt: Saison, vom Pass gewollt und von keiner Klasse abgeschaltet. */
export function storyActive(now = new Date()): boolean {
  return currentSeasonEvent(now) === 'weihnacht' && storyEnabled() && storyAllowed();
}

/** Überschreibung zum Ausprobieren aus der Adresse (`?saison=weihnacht`), für die Sitzung gemerkt. */
export function testSeasonEvent(): SeasonEvent | null {
  try {
    const match = /[?&]saison=([a-z]+)/.exec(`${window.location.search}${window.location.hash}`);
    if (match) {
      if (match[1] === 'weihnacht') window.sessionStorage.setItem(TEST_KEY, 'weihnacht');
      else window.sessionStorage.removeItem(TEST_KEY);
    }
    return window.sessionStorage.getItem(TEST_KEY) === 'weihnacht' ? 'weihnacht' : null;
  } catch {
    return null;
  }
}

/** Das Event, das jetzt läuft, oder `null`. */
export function currentSeasonEvent(now = new Date()): SeasonEvent | null {
  if (!seasonEventsEnabled() || !seasonsAllowed()) return null;
  return testSeasonEvent() ?? eventFor(now);
}

/** Meldung bei geänderter Einstellung (für die Oberfläche). */
export function onSeasonSetting(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
