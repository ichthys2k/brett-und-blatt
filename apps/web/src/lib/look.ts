import { useSyncExternalStore } from 'react';

/*
 * Aussehen der App, je Gerät: „Taverne“ (Standard), „Sticker“ oder „Schlicht“. Die Farben
 * stehen in look.css bzw. sticker.css und hängen am Attribut data-look auf <html>. Wer erhöhten
 * Kontrast eingestellt hat, bekommt immer „Schlicht“.
 *
 * Zusätzlich lassen sich Tischoberfläche (`data-table`) und Raumkulisse (`data-room`)
 * wählen (#107).
 */
export type Look = 'plain' | 'tavern' | 'sticker';
export type TableSurface = 'auto' | 'oak' | 'walnut' | 'green-felt' | 'red-felt' | 'slate' | 'marble';
export type RoomScene = 'tavern' | 'castle' | 'library' | 'garden';
/** Helligkeit: wie das Gerät oder fest gewählt. Gilt je Gerät und wandert nicht mit dem Pass. */
export type Theme = 'auto' | 'light' | 'dark';

/** Lichtstimmung der Taverne im Hauptmenü (#317): nach Tageszeit und Jahreszeit oder fest gewählt. */

export const TABLE_SURFACES: readonly TableSurface[] = ['auto', 'oak', 'walnut', 'green-felt', 'red-felt', 'slate', 'marble'];
export const ROOM_SCENES: readonly RoomScene[] = ['tavern', 'castle', 'library', 'garden'];

const LOOK_KEY = 'brett-und-blatt:aussehen';
const TABLE_KEY = 'brett-und-blatt:tisch';
const ROOM_KEY = 'brett-und-blatt:raum';
const SCENES_KEY = 'brett-und-blatt:kulissen';
const THEME_KEY = 'brett-und-blatt:helligkeit';

/**
 * Einmalig je Pass (Entscheidung Cornelius, 22.11.2026): „Taverne“ ist der Standard. Eine früher gespeicherte Wahl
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
    return stored === 'plain' || stored === 'sticker' ? stored : 'tavern';
  } catch {
    return 'tavern';
  }
}

function loadTable(): TableSurface {
  try {
    const val = window.localStorage.getItem(TABLE_KEY);
    return val && (TABLE_SURFACES as readonly string[]).includes(val) ? (val as TableSurface) : 'auto';
  } catch {
    return 'auto';
  }
}

function loadRoom(): RoomScene {
  try {
    const val = window.localStorage.getItem(ROOM_KEY);
    return val && (ROOM_SCENES as readonly string[]).includes(val) ? (val as RoomScene) : 'tavern';
  } catch {
    return 'tavern';
  }
}


/** Kulissen der Spiele als Seitenhintergrund (#316): Standard an. */
function loadScenes(): boolean {
  try {
    return window.localStorage.getItem(SCENES_KEY) !== 'aus';
  } catch {
    return true;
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
let chosenTable = loadTable();
let chosenRoom = loadRoom();
let chosenScenes = loadScenes();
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

/** Die Tischoberfläche, die gerade gilt. */
export function activeTable(): TableSurface {
  return chosenTable;
}

/** Die Raumkulisse, die gerade gilt. */
export function activeRoom(): RoomScene {
  return chosenRoom;
}

/** Farbe der Browserleiste; `dark` entspricht dem zweiten Eintrag in index.html. */
const BAR_COLORS: Record<Look, { light: string; dark: string }> = {
  plain: { light: '#1f6f5c', dark: '#121417' },
  tavern: { light: '#5a3b22', dark: '#1d1510' },
  sticker: { light: '#f3efe6', dark: '#1c1916' },
};

/** Vorab-Laden der gewählten Tisch-Textur (#313). */
const TABLE_TEXTURES: Record<string, { light?: string; dark?: string }> = {
  oak: {
    light: new URL('../assets/tische/oak-light.webp', import.meta.url).href,
    dark: new URL('../assets/tische/oak-dark.webp', import.meta.url).href,
  },
  walnut: {
    light: new URL('../assets/tische/walnut-light.webp', import.meta.url).href,
    dark: new URL('../assets/tische/walnut-dark.webp', import.meta.url).href,
  },
  'green-felt': {
    light: new URL('../assets/tische/green-felt-light.webp', import.meta.url).href,
    dark: new URL('../assets/tische/green-felt-dark.webp', import.meta.url).href,
  },
  'red-felt': {
    light: new URL('../assets/tische/red-felt-light.webp', import.meta.url).href,
    dark: new URL('../assets/tische/red-felt-dark.webp', import.meta.url).href,
  },
  'slate': {
    light: new URL('../assets/tische/slate-light.webp', import.meta.url).href,
    dark: new URL('../assets/tische/slate-dark.webp', import.meta.url).href,
  },
  'marble': {
    light: new URL('../assets/tische/marble-light.webp', import.meta.url).href,
    dark: new URL('../assets/tische/marble-dark.webp', import.meta.url).href,
  },
};

function preloadTable(table: TableSurface): void {
  if (typeof window === 'undefined') return;
  const target = table === 'auto' ? 'oak' : table;
  const urls = TABLE_TEXTURES[target];
  if (!urls) return;
  const isDark = prefersDark();
  const url = isDark ? (urls.dark ?? urls.light) : urls.light;
  if (url) {
    const img = new Image();
    img.src = url;
  }
}

function apply(): void {
  const look = activeLook();
  document.documentElement.dataset.look = look;
  if (chosenTable === 'auto') {
    delete document.documentElement.dataset.table;
  } else {
    document.documentElement.dataset.table = chosenTable;
  }
  document.documentElement.dataset.room = chosenRoom;
  if (chosenScenes) delete document.documentElement.dataset.scenes;
  else document.documentElement.dataset.scenes = 'off';
  if (chosenTheme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = chosenTheme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const shade = chosenTheme === 'auto' ? (meta.media.includes('dark') ? 'dark' : 'light') : chosenTheme;
    meta.content = BAR_COLORS[look][shade];
  }
  preloadTable(chosenTable);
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

export function setTableSurface(next: TableSurface): void {
  chosenTable = next;
  try {
    window.localStorage.setItem(TABLE_KEY, next);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  apply();
}

export function setRoomScene(next: RoomScene): void {
  chosenRoom = next;
  try {
    window.localStorage.setItem(ROOM_KEY, next);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  apply();
}

export function setScenes(next: boolean): void {
  chosenScenes = next;
  try {
    window.localStorage.setItem(SCENES_KEY, next ? 'an' : 'aus');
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
export const useChosenTable = (): TableSurface => useSyncExternalStore(subscribeLook, () => chosenTable);
export const useChosenRoom = (): RoomScene => useSyncExternalStore(subscribeLook, () => chosenRoom);
export const useChosenTheme = (): Theme => useSyncExternalStore(subscribeLook, () => chosenTheme);
export const useScenesOn = (): boolean => useSyncExternalStore(subscribeLook, () => chosenScenes);
export const scenesEnabled = (): boolean => chosenScenes;
export const contrastForcesPlain = (): boolean => contrastQuery.matches;

contrastQuery.addEventListener('change', apply);
if (typeof document !== 'undefined') apply();
