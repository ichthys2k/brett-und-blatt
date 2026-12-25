import { makeErrorReport, type ErrorDevice, type ErrorReport } from '@brett-und-blatt/online';
import { parseBuildMeta } from './buildVersion';
import { GAME_SERVER } from './server';

/*
 * Technische Fehlermeldungen: Stürzt etwas ab, geht eine kurze anonyme Meldung an den Spieleserver (`POST /fehler`), der nur zählt.
 * Bereinigt wird hier auf dem Gerät (`cleanErrorText` in `packages/online/src/errorReport.ts`): keine Namen, Codes, Adressen.
 * Bremse: höchstens fünf Meldungen je Stunde, derselbe Fehler einmal am Tag; gemerkt nur in `sessionStorage`.
 * In der Entwicklung, auf lokalen Adressen und ohne Spieleserver wird nichts gesendet.
 */

export const ERROR_REPORTS_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;
const MEMORY_KEY = 'brett-und-blatt:fehlermeldungen';

/** Meldungen ohne Aussage über einen Fehler der App. */
const IGNORED = /^(?:Script error\.?|ResizeObserver loop\b.*)$/;
const IGNORED_NAMES: ReadonlySet<string> = new Set(['AbortError']);

/**
 * Oberste Zeile des Stacks mit einer Adresse, als ganze URL (Chrome `at f (url:1:2)`, Firefox und Safari `f@url:1:2`); sonst leer.
 * Der Fehlertext am Anfang des Stacks zählt nicht mit.
 */
export function stackUrl(stack: string | undefined): string {
  for (const line of (stack ?? '').split('\n')) {
    const match = /(?:^\s*at\s.*?|@)([a-z-]+:\/\/[^\s)]+?):\d+(?::\d+)?\)?\s*$/.exec(line);
    if (match) return match[1]!;
  }
  return '';
}

/** Grobe Geräteart aus der Browserkennung. */
export function deviceKind(userAgent: string, touchPoints: number): ErrorDevice {
  if (/OculusBrowser|Quest|PicoBrowser/i.test(userAgent)) return 'vr';
  if (/SmartTV|SMART-TV|\bTV\b|Tizen|Web0S|webOS|BRAVIA|\bAFT|CrKey|GoogleTV/i.test(userAgent)) return 'tv';
  // Ein iPad gibt sich als Mac aus, hat aber einen Touchscreen.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1) || (/Android/.test(userAgent) && !/Mobile/.test(userAgent))) return 'tablet';
  if (/Mobi|iPhone|Android/.test(userAgent)) return 'handy';
  return 'rechner';
}

/** Alle Namen in einem JSON-Wert: Texte unter Schlüsseln, die auf „name“ enden, und Listen unter „names“. */
export function collectNames(value: unknown, into: Set<string> = new Set(), depth = 0): Set<string> {
  if (depth > 8 || into.size > 5000 || typeof value !== 'object' || value === null) return into;
  if (Array.isArray(value)) {
    for (const item of value) collectNames(item, into, depth + 1);
    return into;
  }
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') {
      if (/name$/i.test(key) && item.length <= 60) into.add(item);
    } else if (Array.isArray(item) && /names$/i.test(key)) {
      for (const name of item) if (typeof name === 'string' && name.length <= 60) into.add(name);
    } else collectNames(item, into, depth + 1);
  }
  return into;
}

/** Namen, die nur im Speicher der laufenden App stehen (Mitspieler im Raum, Mitglieder einer Klasse). */
const seenNames = new Set<string>();

/** Merkt sich die Namen aus einer Nachricht, nur damit sie in Fehlertexten ersetzt werden. */
export function keepNamesOut(value: unknown): void {
  if (seenNames.size > 2000) seenNames.clear();
  collectNames(value, seenNames);
}

/** Namen aus dem Speicher dieses Browsers: Pässe, Klassen, Freunde, zuletzt gespielte Plätze. */
function storedNames(): Set<string> {
  const names = new Set(seenNames);
  try {
    const store = window.localStorage;
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      const raw = key?.startsWith('brett-und-blatt:') ? store.getItem(key) : null;
      if (!raw || !/name/i.test(raw) || raw.length > 2_000_000) continue;
      try {
        collectNames(JSON.parse(raw), names);
      } catch {
        // kein JSON
      }
    }
  } catch {
    // Speicher gesperrt
  }
  return names;
}

export interface ErrorReporterDeps {
  now(): number;
  /** Speicher dieses Tabs. */
  read(): string | null;
  write(value: string): void;
  names(): Iterable<string>;
  hash(): string;
  /** Herkunft der App; Fehler aus fremden Skripten (Browser-Erweiterungen) werden nicht gemeldet. */
  origin: string;
  version: string;
  device: ErrorDevice;
  send(report: ErrorReport): void;
}

/** Baut aus einem Fehler eine Meldung und schickt sie, wenn die Bremse frei ist. Wirft nie. */
export function createErrorReporter(deps: ErrorReporterDeps): (error: unknown) => boolean {
  let memory: { times: number[]; seen: Record<string, string> } = { times: [], seen: {} };
  try {
    const saved = JSON.parse(deps.read() ?? 'null') as Partial<typeof memory> | null;
    if (Array.isArray(saved?.times) && saved.seen && typeof saved.seen === 'object') memory = { times: saved.times.filter((t) => typeof t === 'number'), seen: saved.seen };
  } catch {
    // Neu beginnen.
  }
  let busy = false;
  return (error) => {
    // Ein Fehler beim Melden darf keine weitere Meldung auslösen.
    if (busy) return false;
    busy = true;
    try {
      const source = (typeof error === 'object' && error !== null ? error : { message: error }) as { name?: unknown; message?: unknown; stack?: unknown };
      const name = typeof source.name === 'string' ? source.name : 'Error';
      const message = typeof source.message === 'string' ? source.message : '';
      if (!message || IGNORED.test(message) || IGNORED_NAMES.has(name)) return false;
      const url = stackUrl(typeof source.stack === 'string' ? source.stack : undefined);
      if (url && !url.startsWith(`${deps.origin}/`)) return false;
      const now = deps.now();
      memory.times = memory.times.filter((t) => t <= now && now - t < HOUR_MS);
      if (memory.times.length >= ERROR_REPORTS_PER_HOUR) return false;
      const report = makeErrorReport({ name, text: message, file: url, hash: deps.hash(), version: deps.version, device: deps.device }, [...deps.names()]);
      const day = new Date(now).toISOString().slice(0, 10);
      const key = `${report.name}|${report.text}|${report.file}`;
      memory.seen = Object.fromEntries(Object.entries(memory.seen).filter(([, seen]) => seen === day));
      if (memory.seen[key]) return false;
      memory.seen[key] = day;
      memory.times.push(now);
      try {
        deps.write(JSON.stringify(memory));
      } catch {
        // Dann gilt die Bremse nur bis zum Neuladen.
      }
      deps.send(report);
      return true;
    } catch {
      return false;
    } finally {
      busy = false;
    }
  };
}

/** Wird von dieser Adresse aus gemeldet? Nur von der veröffentlichten App. */
export function reportsFrom(server: string | null, dev: boolean, hostname: string): boolean {
  return server !== null && !dev && !/^(?:localhost|127\.0\.0\.1|\[::1\]|.*\.local)$/.test(hostname);
}

function send(report: ErrorReport): void {
  const body = JSON.stringify(report);
  const url = `${GAME_SERVER}/fehler`;
  // Als Text ohne eigene Kopfzeilen, dann braucht der Browser keine Vorabfrage.
  if (navigator.sendBeacon?.(url, body)) return;
  void fetch(url, { method: 'POST', body, keepalive: true, credentials: 'omit' }).catch(() => undefined);
}

let reporter: ((error: unknown) => boolean) | null | undefined;

/** Meldet einen Fehler aus einer Fehlergrenze oder einem Ereignis; ohne Netz und in der Entwicklung geschieht nichts. */
export function reportError(error: unknown): void {
  try {
    if (reporter === undefined) {
      reporter = reportsFrom(GAME_SERVER, import.meta.env.DEV, window.location.hostname)
        ? createErrorReporter({
            now: () => Date.now(),
            read: () => window.sessionStorage.getItem(MEMORY_KEY),
            write: (value) => window.sessionStorage.setItem(MEMORY_KEY, value),
            names: storedNames,
            hash: () => window.location.hash,
            origin: window.location.origin,
            // Aus `index.html` wie in `appUpdate.ts`, ohne dessen Service Worker mitzuladen.
            version: parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'))?.id ?? 'dev',
            device: deviceKind(navigator.userAgent, navigator.maxTouchPoints ?? 0),
            send,
          })
        : null;
    }
    if (navigator.onLine !== false) reporter?.(error);
  } catch {
    // Melden darf die App nie stören.
  }
}

/** Einmal beim Start der App aufrufen: meldet auch Fehler außerhalb der Fehlergrenzen. */
export function startErrorReports(): void {
  window.addEventListener('error', (event) => reportError(event.error ?? { message: event.message }));
  window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
}
