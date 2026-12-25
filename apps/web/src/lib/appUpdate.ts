import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { formatBuildTime, isNewerBuild, parseBuildInfo, parseBuildMeta } from './buildVersion';
import { reloadHeld } from './reloadHold';
import { isTableRoute, isTextEntry } from './tableRoute';

/*
 * Aktualisierung der installierten Web-App (#175). Der Service Worker speichert die App für die Nutzung ohne
 * Internet – dadurch läuft sie sonst auf dem alten Stand weiter, bis jemand sie schließt. Darum:
 *  - regelmäßig und beim Zurückkehren in die App nach einer neuen Version fragen,
 *  - eine bereitstehende Version außerhalb einer Partie still anwenden, in einer Partie oder nach einer angefangenen
 *    Texteingabe auf der Seite (Lernstoff, KI-Entwurf, Formulare; #1383) erst auf Knopfdruck (Hinweisleiste) oder
 *    beim nächsten Seitenwechsel. Solange das Mikrofon an ist (Sprachchat), wird nie still neu geladen.
 */
// Kennung und Zeit stehen in `index.html` (`vite.config.ts`), nicht im JavaScript: So behalten unveränderte Dateien
// über Veröffentlichungen hinweg ihren Namen.
const own = typeof document === 'undefined' ? null : parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'));
export const APP_VERSION = own?.id ?? 'dev';
export const APP_TIME = own?.time ?? 0;
/** Veröffentlichungszeitpunkt in deutscher Zeit, z. B. „05.12.2026, 10:39 Uhr“ (leer in der Entwicklung). */
export const APP_STAMP = formatBuildTime(APP_TIME);

const PRELOAD_RELOAD_KEY = 'brett-und-blatt:nachladefehler';

/** So oft fragt eine offene App nach einer neuen Version. */
export const UPDATE_CHECK_MS = 15 * 60 * 1000;

/** Hat die Person auf dieser Seite etwas getippt? Dann würde ein stilles Neuladen die Eingabe verlieren (#1383). */
let typedOnPage = false;

/** Darf eine bereitstehende Version jetzt ohne Rückfrage geladen werden? */
function quietReloadAllowed(): boolean {
  return !typedOnPage && !reloadHeld() && !isTableRoute(window.location.hash);
}

let ready = false;
let registration: ServiceWorkerRegistration | undefined;
let applyUpdate: ((reload?: boolean) => Promise<void>) | undefined;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (ready === next) return;
  ready = next;
  for (const listener of listeners) listener();
}

/** Lädt neu und nimmt dabei eine wartende Version mit (Hinweis „bitte neu laden“ bei veraltetem Client). */
export function reloadForUpdate(): void {
  if (ready) applyUpdateNow();
  else window.location.reload();
}

/** Wendet eine bereitstehende Version an (lädt die Seite neu). */
export function applyUpdateNow(): void {
  void applyUpdate?.(true);
}

/**
 * Steht wirklich ein jüngerer Build bereit? Fragt `version.json` am Zwischenspeicher vorbei. Ohne Antwort (offline,
 * Datei fehlt) gilt die bereitstehende Version als neu, damit nie eine echte Aktualisierung verloren geht.
 */
async function newerBuildAvailable(): Promise<boolean> {
  if (APP_TIME === 0) return true;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return true;
    const remote = parseBuildInfo(await response.json());
    return remote ? isNewerBuild(remote, { id: APP_VERSION, time: APP_TIME }) : true;
  } catch {
    return true;
  }
}

let verifying: Promise<void> | undefined;

/** Prüft eine bereitstehende Version und meldet sie erst, wenn sie wirklich jünger ist. Gleichzeitige Aufrufe warten auf dieselbe Prüfung. */
function announceWaiting(): Promise<void> {
  if (ready) return Promise.resolve();
  verifying ??= (async () => {
    try {
      if (!(await newerBuildAvailable())) return;
      set(true);
      // Keine Partie, nichts getippt: dann still aktualisieren, sonst bleibt die Hinweisleiste.
      if (quietReloadAllowed()) applyUpdateNow();
    } finally {
      verifying = undefined;
    }
  })();
  return verifying;
}

/** Wartet, bis ein gerade geladener Worker fertig installiert ist (höchstens `limitMs`). */
function installed(reg: ServiceWorkerRegistration, limitMs = 30_000): Promise<void> {
  const worker = reg.installing;
  if (!worker) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      worker.removeEventListener('statechange', onChange);
      window.clearTimeout(timer);
      resolve();
    };
    const onChange = () => {
      if (worker.state !== 'installing') done();
    };
    const timer = window.setTimeout(done, limitMs);
    worker.addEventListener('statechange', onChange);
  });
}

/** Fragt jetzt nach einer neuen Version. `true`, wenn eine bereitsteht. */
export async function checkForUpdate(): Promise<boolean> {
  try {
    await registration?.update();
    // Sonst hieße es „neueste Version“, während die neue noch geladen wird.
    if (registration) await installed(registration);
    // Ein Worker, der früher als nicht jünger galt, wird erneut geprüft (der Zwischenspeicher kann inzwischen nachgezogen haben).
    if (!ready && registration?.waiting) await announceWaiting();
  } catch {
    // offline – dann eben später
  }
  return ready;
}

/** Löscht den Zwischenspeicher der App und lädt sie neu – Notlösung, wenn sie sich nicht aktualisiert. */
export async function resetApp(): Promise<void> {
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.map((r) => r.unregister()));
    const names = (await window.caches?.keys()) ?? [];
    await Promise.all(names.map((name) => window.caches.delete(name)));
  } catch {
    // trotzdem neu laden
  }
  window.location.reload();
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => ready,
  );
}

/** Einmal beim Start der App aufrufen. */
export function startAppUpdates(): void {
  applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      void announceWaiting();
    },
    onRegisteredSW(_url, reg) {
      registration = reg;
      if (reg) window.setInterval(() => void checkForUpdate(), UPDATE_CHECK_MS);
    },
  });
  // Nachgeladene Stücke liegen nicht mehr alle vorab im Speicher: Nach einer Veröffentlichung kann ein altes, noch
  // nie geholtes Stück fehlen. Dann einmal neu laden (höchstens alle zehn Minuten, damit keine Schleife entsteht).
  window.addEventListener('vite:preloadError', (event) => {
    if (!navigator.onLine || !quietReloadAllowed()) return;
    const last = Number(window.sessionStorage.getItem(PRELOAD_RELOAD_KEY) ?? 0);
    if (Date.now() - last < 10 * 60 * 1000) return;
    window.sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
    event.preventDefault();
    void checkForUpdate().then(reloadForUpdate);
  });
  // Wer die App wieder öffnet oder online geht, bekommt gleich die neue Version (höchstens eine Prüfung je fünf Minuten).
  let lastAutoCheck = 0;
  const autoCheck = () => {
    if (Date.now() - lastAutoCheck < 5 * 60 * 1000) return;
    lastAutoCheck = Date.now();
    void checkForUpdate();
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) autoCheck();
  });
  window.addEventListener('online', autoCheck);
  // Getippte Eingaben merken; Schalter und Regler zählen nicht.
  document.addEventListener(
    'input',
    (event) => {
      if (isTextEntry(event.target as HTMLInputElement | null)) typedOnPage = true;
    },
    true,
  );
  // Seitenwechsel: Die Eingaben der alten Seite sind weg oder gespeichert; eine wartende Version wird angewendet.
  window.addEventListener('hashchange', () => {
    typedOnPage = false;
    if (ready && quietReloadAllowed()) applyUpdateNow();
  });
}
