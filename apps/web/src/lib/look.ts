import { useSyncExternalStore } from 'react';

/*
 * Aussehen der App, je Gerät: „Sticker“ (Standard, seit 23.12.2026) oder „Schlicht“. Die Farben
 * stehen in look.css bzw. sticker.css und hängen am Attribut data-look auf <html>. Wer erhöhten
 * Kontrast eingestellt hat, bekommt immer „Schlicht“.
 */
export type Look = 'plain' | 'sticker';
/** Helligkeit: wie das Gerät oder fest gewählt. Gilt je Gerät und wandert nicht mit dem Pass. */
export type Theme = 'auto' | 'light' | 'dark';

const LOOK_KEY = 'brett-und-blatt:aussehen';
const THEME_KEY = 'brett-und-blatt:helligkeit';

/**
 * Einmalig je Pass (Entscheidung Cornelius, 22.11.2026): Eine vor diesem Tag gespeicherte Wahl
 * „Schlicht“ wird beim ersten Start danach entfernt; wer danach wieder „Schlicht“ wählt, behält es. Der Merker
 * wandert mit dem Pass (`SCOPED_KEYS` in `passes.ts`); das Entfernen gleicht der Pass-Abgleich auf andere Geräte ab.
 */
export const LOOK_RESET_KEY = 'brett-und-blatt:aussehen-taverne';

export function resetPlainOnce(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): void {
  if (storage.getItem(LOOK_RESET_KEY)) return;
  if (storage.getItem(LOOK_KEY) === 'plain') storage.removeItem(LOOK_KEY);
  storage.setItem(LOOK_RESET_KEY, '1');
}

function loadLook(): Look {
  try {
    resetPlainOnce(window.localStorage);
    const stored = window.localStorage.getItem(LOOK_KEY);
    // Auch ein früher gespeichertes, inzwischen entferntes Aussehen führt zu „Sticker“.
    return stored === 'plain' ? 'plain' : 'sticker';
  } catch {
    return 'sticker';
  }
}

function loadTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'auto';
  } catch {
    return 'auto';
  }
}

// Ohne Browser (Tests in Node) gibt es kein `matchMedia`; der Konsolen-Rahmen lädt dieses Modul auch dort.
const contrastQuery = typeof window === 'undefined' || !window.matchMedia ? { matches: false, addEventListener: () => {} } : window.matchMedia('(prefers-contrast: more)');
const listeners = new Set<() => void>();
let chosen = loadLook();
let chosenTheme = loadTheme();

/** Ob gerade dunkle Farben gelten: die eigene Wahl, sonst die des Geräts. */
export function prefersDark(): boolean {
  if (chosenTheme !== 'auto') return chosenTheme === 'dark';
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** Das Aussehen, das gerade wirklich gilt. */
export function activeLook(): Look {
  return contrastQuery.matches ? 'plain' : chosen;
}

/** Farbe der Browserleiste; `dark` entspricht dem zweiten Eintrag in index.html. */
const BAR_COLORS: Record<Look, { light: string; dark: string }> = {
  plain: { light: '#1f6f5c', dark: '#121417' },
  sticker: { light: '#f3efe6', dark: '#1c1916' },
};

function apply(): void {
  const look = activeLook();
  document.documentElement.dataset.look = look;
  if (chosenTheme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = chosenTheme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const shade = chosenTheme === 'auto' ? (meta.media.includes('dark') ? 'dark' : 'light') : chosenTheme;
    meta.content = BAR_COLORS[look][shade];
  }
  for (const listener of listeners) listener();
}

export function setLook(next: Look): void {
  chosen = next;
  try {
    window.localStorage.setItem(LOOK_KEY, next);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  apply();
}

export function setTheme(next: Theme): void {
  chosenTheme = next;
  try {
    window.localStorage.setItem(THEME_KEY, next);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  apply();
}

export function subscribeLook(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useChosenLook = (): Look => useSyncExternalStore(subscribeLook, () => chosen);
export const useActiveLook = (): Look => useSyncExternalStore(subscribeLook, activeLook);
export const useChosenTheme = (): Theme => useSyncExternalStore(subscribeLook, () => chosenTheme);
export const contrastForcesPlain = (): boolean => contrastQuery.matches;

contrastQuery.addEventListener('change', apply);
if (typeof document !== 'undefined') apply();
