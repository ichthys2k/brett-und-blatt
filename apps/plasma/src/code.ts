import { fromBase64, toBase64Url, utf8Decode, utf8Encode } from './bytes';

/*
 * Verbindungscode des Plasma-Widgets (#1028). Die Web-App zeigt ihn unter Brezelbach (Abschnitt „Brezel in der
 * KDE-Leiste“), das Widget nimmt ihn in seinen Einstellungen an. Er enthält den Passschlüssel und ist deshalb so geheim
 * wie der Pass selbst. Klein gehalten: Die Web-App importiert nur diese Datei und `bytes.ts`.
 */

export const CODE_PREFIX = 'bub1.';
/** Spieleserver und Seite der Produktion; im Code nur, wenn sie davon abweichen (lokale Probe). */
export const DEFAULT_SERVER = 'https://brett-und-blatt.lipponer.workers.dev';
export const DEFAULT_ORIGIN = 'https://spiele.lipponer.de';

export interface WidgetLink {
  passKey: string;
  server: string;
  origin: string;
  /** Leitungsschalter der Klassen (#856) beim Erzeugen des Codes. */
  allowed: boolean;
  /** Lieblingsspiele: nur zu ihnen gibt es Meldungen über neue Runden (leer = alle). */
  favorites: string[];
}

const URL_PATTERN = /^https?:\/\/[^\s/?#]+$/;
const GAME_PATTERN = /^[a-z0-9-]{1,40}$/;

export function makeWidgetCode(link: WidgetLink): string {
  const data: Record<string, unknown> = { k: link.passKey };
  if (link.server !== DEFAULT_SERVER) data.s = link.server;
  if (link.origin !== DEFAULT_ORIGIN) data.o = link.origin;
  if (!link.allowed) data.a = false;
  if (link.favorites.length) data.f = link.favorites.slice(0, 50);
  return CODE_PREFIX + toBase64Url(utf8Encode(JSON.stringify(data)));
}

/** Liest einen Verbindungscode; Leerzeichen und Zeilenumbrüche vom Kopieren sind egal. `null`, wenn er nicht passt. */
export function parseWidgetCode(text: string): WidgetLink | null {
  const code = text.replace(/\s+/g, '');
  if (!code.startsWith(CODE_PREFIX) || code.length > 4000) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(utf8Decode(fromBase64(code.slice(CODE_PREFIX.length)))) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || typeof data.k !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(data.k)) return null;
  const server = typeof data.s === 'string' && URL_PATTERN.test(data.s) ? data.s : DEFAULT_SERVER;
  const origin = typeof data.o === 'string' && URL_PATTERN.test(data.o) ? data.o : DEFAULT_ORIGIN;
  const favorites = Array.isArray(data.f) ? data.f.filter((g): g is string => typeof g === 'string' && GAME_PATTERN.test(g)).slice(0, 50) : [];
  return { passKey: data.k, server, origin, allowed: data.a !== false, favorites };
}
