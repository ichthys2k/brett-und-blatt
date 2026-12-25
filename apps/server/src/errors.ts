import { ERROR_BODY_MAX, ERROR_KEEP_DAYS, errorSignature, parseErrorReport, type ErrorReport } from '@brett-und-blatt/online';

/*
 * `POST /fehler` – technische Fehlermeldungen der App (docs/betreiber.md, „Fehler bemerken“). Gespeichert werden nur Zähler je Tag und
 * Fingerabdruck mit dem bereinigten Text, der Version, der Datei und wie oft welche Seite und Geräteart vorkam. Kein Absender, kein Pass,
 * kein Name. Nach `ERROR_KEEP_DAYS` Tagen löscht der Wecker des Speichers die Einträge.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const PREFIX = 'fehler:';
/** Höchstens so viele verschiedene Fehler je Tag; alles Weitere wird nur gezählt. */
export const ERROR_MAX_PER_DAY = 300;
/** Bei diesen Tageszahlen steht noch eine Zeile im Protokoll. */
const LOG_AT: readonly number[] = [10, 100, 1000];

/** Zähler eines Fehlers an einem Tag (UTC). */
export interface ErrorCount {
  name: string;
  text: string;
  file: string;
  version: string;
  first: number;
  last: number;
  count: number;
  /** Anzahl je Stunde des Tages, für „die letzten 24 Stunden“. */
  hours: Record<string, number>;
  routes: Record<string, number>;
  devices: Record<string, number>;
}

/** Kopf eines Tages: wie viele verschiedene Fehler es gibt und wie viele Meldungen darüber hinaus kamen. */
interface ErrorDay {
  kinds: number;
  more: number;
}

/** Der Teil des Speichers eines Durable Objects, der hier gebraucht wird (im Test nachgebildet). */
export interface ErrorStorage {
  get<T>(key: string): Promise<T | undefined>;
  get<T>(keys: string[]): Promise<Map<string, T>>;
  put<T>(entries: Record<string, T>): Promise<void>;
  delete(keys: string[]): Promise<number>;
  list<T>(options: { prefix: string; end?: string; start?: string }): Promise<Map<string, T>>;
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);
const headKey = (day: string): string => `${PREFIX}kopf:${day}`;
const countPrefix = `${PREFIX}tag:`;
const countKey = (day: string, id: string): string => `${countPrefix}${day}:${id}`;

/** Fingerabdruck eines Fehlers (gekürzter SHA-256). */
export async function errorFingerprint(report: ErrorReport): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(errorSignature(report))));
  return [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Zählt eine geprüfte Meldung. `log` bekommt eine Zeile bei einem neuen Fehler und bei runden Tageszahlen. */
export async function recordError(storage: ErrorStorage, id: string, report: ErrorReport, now: number, log: (line: string) => void): Promise<void> {
  const day = dayOf(now);
  const key = countKey(day, id);
  const known = await storage.get<ErrorCount>(key);
  const entry: ErrorCount = known ?? { name: report.name, text: report.text, file: report.file, version: report.version, first: now, last: now, count: 0, hours: {}, routes: {}, devices: {} };
  let fresh = false;
  if (!known) {
    const head = (await storage.get<ErrorDay>(headKey(day))) ?? { kinds: 0, more: 0 };
    if (head.kinds >= ERROR_MAX_PER_DAY) {
      if (head.more === 0) log(JSON.stringify({ fehler: 'zu viele verschiedene', tag: day, grenze: ERROR_MAX_PER_DAY }));
      await storage.put({ [headKey(day)]: { ...head, more: head.more + 1 } });
      return;
    }
    const earlier = await storage.get<ErrorCount>(Array.from({ length: ERROR_KEEP_DAYS }, (_, i) => countKey(dayOf(now - (i + 1) * DAY_MS), id)));
    fresh = earlier.size === 0;
    await storage.put({ [headKey(day)]: { ...head, kinds: head.kinds + 1 } });
  }
  const bump = (counts: Record<string, number>, name: string) => ({ ...counts, [name]: (counts[name] ?? 0) + 1 });
  const next: ErrorCount = {
    ...entry,
    last: now,
    count: entry.count + 1,
    hours: bump(entry.hours, String(new Date(now).getUTCHours())),
    routes: bump(entry.routes, report.route),
    devices: bump(entry.devices, report.device),
  };
  await storage.put({ [key]: next });
  if (fresh || LOG_AT.includes(next.count)) {
    log(JSON.stringify({ fehler: report.name, text: report.text, datei: report.file, version: report.version, seite: report.route, geraet: report.device, heute: next.count, neu: fresh, kennung: id }));
  }
}

/** Ein Fehler in der Übersicht für den Betreiber. */
export interface ErrorSummary {
  name: string;
  text: string;
  file: string;
  version: string;
  /** Meldungen im Zeitraum. */
  count: number;
  /** Art und Text kamen in den gespeicherten Tagen vor dem Zeitraum nicht vor, auch nicht in einer anderen Version. */
  isNew: boolean;
  first: string;
  last: string;
  routes: Record<string, number>;
  devices: Record<string, number>;
  /** Meldungen je Tag im Zeitraum (UTC). */
  days: Record<string, number>;
}

export interface ErrorOverview {
  from: string;
  to: string;
  errors: ErrorSummary[];
  /** Meldungen über der Grenze verschiedener Fehler je Tag (nur gezählt). */
  more: number;
}

/** Zähler der letzten `hours` Stunden (auf ganze Stunden genau), häufigste zuerst. */
export async function errorOverview(storage: ErrorStorage, hours: number, now: number): Promise<ErrorOverview> {
  const from = now - hours * HOUR_MS;
  const all = await storage.list<ErrorCount>({ prefix: countPrefix });
  const sums = new Map<string, ErrorSummary>();
  const before = new Set<string>();
  for (const [key, entry] of all) {
    const [day, id] = key.slice(countPrefix.length).split(':') as [string, string];
    const midnight = Date.parse(`${day}T00:00:00Z`);
    let inside = 0;
    for (const [hour, n] of Object.entries(entry.hours)) {
      if (midnight + (Number(hour) + 1) * HOUR_MS > from) inside += n;
      else before.add(`${entry.name}\n${entry.text}`);
    }
    if (inside === 0) continue;
    const old = sums.get(id);
    const add = (a: Record<string, number>, b: Record<string, number>) => {
      const out = { ...a };
      for (const [name, n] of Object.entries(b)) out[name] = (out[name] ?? 0) + n;
      return out;
    };
    const first = new Date(Math.max(entry.first, Math.min(from, entry.last))).toISOString();
    const last = new Date(entry.last).toISOString();
    sums.set(id, {
      name: entry.name,
      text: entry.text,
      file: entry.file,
      version: entry.version,
      count: (old?.count ?? 0) + inside,
      isNew: false,
      first: old && old.first < first ? old.first : first,
      last: old && old.last > last ? old.last : last,
      routes: add(old?.routes ?? {}, entry.routes),
      devices: add(old?.devices ?? {}, entry.devices),
      days: { ...old?.days, [day]: inside },
    });
  }
  const heads = await storage.list<ErrorDay>({ prefix: headKey('') });
  let more = 0;
  for (const [key, head] of heads) if (Date.parse(`${key.slice(headKey('').length)}T00:00:00Z`) + DAY_MS > from) more += head.more;
  const errors = [...sums.values()].map((e) => ({ ...e, isNew: !before.has(`${e.name}\n${e.text}`) })).sort((a, b) => b.count - a.count);
  return { from: new Date(from).toISOString(), to: new Date(now).toISOString(), errors, more };
}

/** Löscht Tage, die `ERROR_KEEP_DAYS` Tage oder länger zurückliegen; `true`, solange noch etwas da ist. */
export async function sweepErrors(storage: ErrorStorage, now: number): Promise<boolean> {
  const oldest = dayOf(now - (ERROR_KEEP_DAYS - 1) * DAY_MS);
  let kept = false;
  for (const prefix of [countPrefix, headKey('')]) {
    const keys = [...(await storage.list<unknown>({ prefix })).keys()];
    const gone = keys.filter((key) => key.slice(prefix.length, prefix.length + 10) < oldest);
    for (let i = 0; i < gone.length; i += 128) await storage.delete(gone.slice(i, i + 128));
    if (keys.length > gone.length) kept = true;
  }
  return kept;
}

export interface ErrorReportDeps {
  /** Wartezeit der Bremse in Sekunden (0: frei); zählt die Meldung zugleich. */
  brake: () => Promise<number>;
  record: (id: string, report: ErrorReport) => Promise<void>;
}

/** Bearbeitet den Körper einer Meldung; die Herkunft prüft der Aufrufer. Ungültiges kostet weder Bremse noch Speicher. */
export async function handleErrorReport(bodyText: string, deps: ErrorReportDeps): Promise<{ status: 204 | 400 | 413 | 429; retryAfter?: number }> {
  if (bodyText.length > ERROR_BODY_MAX) return { status: 413 };
  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return { status: 400 };
  }
  const report = parseErrorReport(body);
  if (!report) return { status: 400 };
  const seconds = await deps.brake();
  if (seconds) return { status: 429, retryAfter: seconds };
  await deps.record(await errorFingerprint(report), report);
  return { status: 204 };
}
