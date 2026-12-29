/*
 * Zurückspulen einzelner Durable Objects durch den Betreiber (docs/betreiber.md, „Wiederherstellen“). Cloudflare hält für den
 * SQLite-Speicher jedes Objekts 30 Tage Verlauf vor; ein „Lesezeichen“ steht für einen Zeitpunkt darin. Es entsteht keine zweite Kopie:
 * Das Objekt selbst springt zurück, alles danach Geschriebene ist weg, bis man mit dem Lesezeichen davor wieder vorspult.
 */
import { GROUP_ID } from '@brett-und-blatt/werkort/group';
import { sharedMine } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { BACKUP_ID_PATTERN, WORLD_BOX_ID_PATTERN, logCode, parseClassCode, parseOrgCode } from '@brett-und-blatt/online';

export const REWIND_KINDS = ['klasse', 'org', 'sicherung', 'welt', 'baustelle', 'gruppe', 'abbauberg', 'stadt'] as const;
export type RewindKind = (typeof REWIND_KINDS)[number];

/** So weit reicht der Verlauf von Cloudflare zurück. */
export const REWIND_MAX_AGE_MS = 30 * 24 * 60 * 60_000;
/** Die Baustelle gibt es nur einmal; ihre Kennung ist der Name der Welt. */
export const BUILD_SITE_ID = 'mutschelbach';

/** Kennung eines Objekts prüfen und vereinheitlichen, wie es die übrigen Routen tun; `null`, wenn sie nicht passt. */
export function rewindTarget(kind: RewindKind, raw: string): string | null {
  switch (kind) {
    case 'klasse':
      return parseClassCode(raw);
    case 'org':
      return parseOrgCode(raw);
    case 'sicherung':
      return BACKUP_ID_PATTERN.test(raw) ? raw : null;
    case 'welt':
      return WORLD_BOX_ID_PATTERN.test(raw) ? raw : null;
    case 'baustelle':
      return raw === BUILD_SITE_ID ? raw : null;
    case 'gruppe':
      return GROUP_ID.test(raw) ? raw : null;
    case 'abbauberg':
      return sharedMine(raw)?.id ?? null;
    case 'stadt': {
      // `offen` oder der Code der Klasse, wahlweise schon in der Form des Objekts.
      if (raw === 'offen') return raw;
      const code = parseClassCode(raw.replace(/^klasse:/, ''));
      return code && `klasse:${code}`;
    }
  }
}

/** Codes und Kennungen sind zugleich der Zugang: nur gekürzt ins Protokoll. */
export const rewindLogTarget = (kind: RewindKind, target: string): string => (kind === 'baustelle' || kind === 'abbauberg' || target === 'offen' ? target : logCode(target));

/** Zeitpunkt mit Zeitzone (`2026-12-24T10:00:00Z` oder `…+01:00`); ohne Zeitzone wäre er mehrdeutig. */
export function rewindTime(raw: unknown, now: number): number | { error: 'zeit' | 'zu-alt' | 'zukunft' } {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(raw)) return { error: 'zeit' };
  const at = Date.parse(raw);
  if (Number.isNaN(at)) return { error: 'zeit' };
  if (at > now) return { error: 'zukunft' };
  if (at < now - REWIND_MAX_AGE_MS) return { error: 'zu-alt' };
  return at;
}

export type RewindPoint = { at: number } | { bookmark: string };

/** Auftrag zum Zurücksetzen: genau ein Ziel (`zeit` oder `lesezeichen`) und die Kennung noch einmal als `bestaetigt`. */
export function rewindOrder(kind: RewindKind, target: string, body: Record<string, unknown>, now: number): RewindPoint | { error: string } {
  if (typeof body.bestaetigt !== 'string' || rewindTarget(kind, body.bestaetigt) !== target) return { error: 'bestaetigt' };
  if ((body.zeit === undefined) === (body.lesezeichen === undefined)) return { error: 'ziel' };
  if (body.lesezeichen !== undefined) return typeof body.lesezeichen === 'string' && /^[0-9A-Za-z-]{8,200}$/.test(body.lesezeichen) ? { bookmark: body.lesezeichen } : { error: 'lesezeichen' };
  const at = rewindTime(body.zeit, now);
  return typeof at === 'number' ? { at } : at;
}

/** Fehlermeldung der Laufzeit weiterreichen: Der lokale Server kennt den Verlauf nicht, in Produktion kann ein Lesezeichen ungültig sein. */
export interface RewindFailure {
  error: 'verlauf';
  message: string;
}
const failure = (err: unknown): RewindFailure => ({ error: 'verlauf', message: err instanceof Error ? err.message : String(err) });

/** Der Teil von `DurableObjectStorage`, der den Verlauf betrifft (eigene Beschreibung: Die Tests kennen die Cloudflare-Typen nicht). */
interface HistoryStorage {
  getCurrentBookmark(): Promise<string>;
  getBookmarkForTime(timestamp: number | Date): Promise<string>;
  onNextSessionRestoreBookmark(bookmark: string): Promise<string>;
}

/** Nur nachsehen: Lesezeichen von jetzt und vom gewünschten Zeitpunkt. */
export async function rewindLook(storage: HistoryStorage, at: number): Promise<{ current: string; then: string } | RewindFailure> {
  try {
    return { current: await storage.getCurrentBookmark(), then: await storage.getBookmarkForTime(at) };
  } catch (err) {
    return failure(err);
  }
}

/** Zurücksetzen vormerken; wirksam wird es beim Neustart des Objekts. `before` ist der Stand unmittelbar davor (Rückweg). */
export async function rewindPrepare(storage: HistoryStorage, point: RewindPoint): Promise<{ before: string; to: string } | RewindFailure> {
  try {
    const to = 'bookmark' in point ? point.bookmark : await storage.getBookmarkForTime(point.at);
    return { before: await storage.onNextSessionRestoreBookmark(to), to };
  } catch (err) {
    return failure(err);
  }
}

/** Was ein Objekt zum Zurückspulen anbietet; der Betreiber-Schlüssel ist beim Aufruf schon geprüft. */
export interface Rewindable {
  rewindLook(at: number): Promise<{ current: string; then: string } | RewindFailure>;
  rewindPrepare(point: RewindPoint): Promise<{ before: string; to: string } | RewindFailure>;
  /** Startet das Objekt neu; der Aufruf endet dabei immer mit einem Fehler. */
  rewindRestart(): Promise<void>;
  /** Nach dem Neustart: Löschfrist wieder stellen. Antwort: Gibt es Daten? */
  rewindSettle(): Promise<boolean>;
}

const HINT = 'Der Verlauf ist nicht verfügbar (der lokale Server kennt ihn nicht) oder das Lesezeichen gilt nicht. Es wurde nichts geändert.';

/** Führt eine geprüfte Anfrage aus. `stub` liefert je Aufruf eine frische Verbindung, weil der Neustart die alte abbricht. */
export async function runRewind(
  stub: () => Rewindable,
  request: { look: number } | { reset: RewindPoint },
): Promise<{ status: number; body: Record<string, unknown> }> {
  if ('look' in request) {
    const seen = await stub().rewindLook(request.look);
    if ('error' in seen) return { status: 501, body: { error: seen.error, hinweis: HINT, meldung: seen.message } };
    return { status: 200, body: { zeit: new Date(request.look).toISOString(), lesezeichen: seen.then, jetzt: seen.current } };
  }
  const prepared = await stub().rewindPrepare(request.reset);
  if ('error' in prepared) return { status: 501, body: { error: prepared.error, hinweis: HINT, meldung: prepared.message } };
  await stub()
    .rewindRestart()
    .catch(() => undefined);
  const done = { ok: true, lesezeichen: prepared.to, lesezeichenDavor: prepared.before };
  try {
    return { status: 200, body: { ...done, vorhanden: await stub().rewindSettle() } };
  } catch (err) {
    // Zurückgesetzt ist es trotzdem: Der Rückweg muss in jedem Fall beim Betreiber ankommen.
    return { status: 200, body: { ...done, vorhanden: null, meldung: err instanceof Error ? err.message : String(err) } };
  }
}
