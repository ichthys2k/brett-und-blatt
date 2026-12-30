/*
 * „Vorleser prüfen“ (nur für den Betreiber, je Gerät eingeschaltet auf `#/betreiber`): merkt sich, was vorgelesen wurde,
 * und schickt angetippte Sätze an den Spieleserver. Ohne Markier-Schlüssel auf dem Gerät passiert hier nichts.
 * Die Schlüssel stehen nicht im Spielerpass und in keiner Sicherung.
 */
import { voiceReviewToken, type VoiceMark } from '@brett-und-blatt/online';
import { GAME_SERVER } from './server';

const TOKEN_KEY = 'brett-und-blatt:vorleser-pruefung';
const MARKS_KEY = 'brett-und-blatt:vorleser-markiert';

export type SpokenKind = VoiceMark['kind'];
export interface Spoken {
  id: string;
  kind: SpokenKind;
  text: string;
  files: string[];
  page: string;
}
export interface LocalMark extends VoiceMark {
  /** Noch nicht beim Server angekommen. */
  pending?: boolean;
  /** Zurückgenommen, der Server weiß es noch nicht. */
  removed?: boolean;
}

const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};
export const subscribeVoiceReview = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const voiceReviewVersion = (): number => version;

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Speicher gesperrt: Die Markierung geht dann nur direkt an den Server.
  }
};

export const voiceReviewOn = (): boolean => GAME_SERVER !== null && read(TOKEN_KEY) !== null;

/** Die zuletzt vorgelesenen Sätze, neueste zuerst. */
let log: Spoken[] = [];
export const spokenLog = (): readonly Spoken[] => log;

/** 16 Hexzeichen (FNV-1a) aus Art, Dateien und Text. */
function markId(kind: SpokenKind, files: readonly string[], text: string): string {
  let h = 0xcbf29ce484222325n;
  for (const c of `${kind}\n${files.join(',')}\n${text}`) h = ((h ^ BigInt(c.codePointAt(0)!)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}

export function noteSpoken(kind: SpokenKind, text: string, files: string[]): void {
  if (!voiceReviewOn() || !text) return;
  const id = markId(kind, files, text);
  const page = (window.location.hash.split('?')[0] ?? '').slice(0, 200);
  log = [{ id, kind, text, files, page }, ...log.filter((s) => s.id !== id)].slice(0, 40);
  changed();
}

let marks: Record<string, LocalMark> | null = null;
function loadMarks(): Record<string, LocalMark> {
  if (!marks) {
    try {
      marks = JSON.parse(read(MARKS_KEY) ?? '{}') as Record<string, LocalMark>;
    } catch {
      marks = {};
    }
  }
  return marks;
}
function saveMarks(): void {
  write(MARKS_KEY, JSON.stringify(loadMarks()));
  changed();
}

export const markOf = (id: string): LocalMark | undefined => {
  const mark = loadMarks()[id];
  return mark?.removed ? undefined : mark;
};
export const openMarks = (): number => Object.values(loadMarks()).filter((m) => m.pending || m.removed).length;

export function markSpoken(entry: Spoken, reason: VoiceMark['reason'], note = ''): Promise<void> {
  const { id, kind, text, files, page } = entry;
  const trimmed = note.trim().slice(0, 500);
  loadMarks()[id] = { id, kind, text: text.slice(0, 4000), files: files.slice(0, 200), page, reason, ...(trimmed ? { note: trimmed } : {}), at: new Date().toISOString(), pending: true };
  saveMarks();
  return syncMarks();
}

export function unmarkSpoken(id: string): Promise<void> {
  const mark = loadMarks()[id];
  if (!mark) return Promise.resolve();
  loadMarks()[id] = { ...mark, removed: true };
  saveMarks();
  return syncMarks();
}

const call = (token: string, method: string, path = '', body?: unknown): Promise<Response> =>
  fetch(`${GAME_SERVER}/betreiber/vorleser${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });

/** Schickt, was noch aussteht. Ohne Netz bleibt es liegen und geht beim nächsten Mal mit. */
export async function syncMarks(): Promise<void> {
  const token = read(TOKEN_KEY);
  if (!token || !GAME_SERVER) return;
  for (const mark of Object.values(loadMarks())) {
    if (!mark.pending && !mark.removed) continue;
    try {
      const { pending: _pending, removed, ...data } = mark;
      const response = removed ? await call(token, 'DELETE', `/${mark.id}`) : await call(token, 'POST', '', data);
      if (!response.ok) continue;
      // Inzwischen neu markiert oder zurückgenommen: dann beim nächsten Durchlauf.
      if (loadMarks()[mark.id] !== mark) continue;
      if (removed) delete loadMarks()[mark.id];
      else loadMarks()[mark.id] = data;
      saveMarks();
    } catch {
      return;
    }
  }
}

/** Schaltet das Prüfen auf diesem Gerät ein; liefert eine Fehlermeldung oder null. Der Betreiber-Schlüssel wird nicht gespeichert. */
export async function enableVoiceReview(operatorKey: string): Promise<string | null> {
  if (!GAME_SERVER) return 'Es gibt gerade keinen Spieleserver.';
  const token = await voiceReviewToken(operatorKey.trim());
  try {
    const response = await call(token, 'GET');
    if (!response.ok) return response.status === 401 ? 'Der Schlüssel ist falsch.' : response.status === 429 ? 'Zu viele Versuche. Bitte später noch einmal.' : `Fehler ${response.status}.`;
  } catch {
    return 'Keine Verbindung zum Spieleserver.';
  }
  write(TOKEN_KEY, token);
  changed();
  return null;
}

/** Der Markier-Schlüssel dieses Geräts als Datei für `scripts/vorleser/markiert.mjs`. */
export function downloadReviewKey(): void {
  const token = read(TOKEN_KEY);
  if (!token) return;
  const url = URL.createObjectURL(new Blob([`${token}\n`], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'vorleser-pruefung.schluessel';
  link.click();
  URL.revokeObjectURL(url);
}

export function disableVoiceReview(): void {
  write(TOKEN_KEY, null);
  log = [];
  changed();
}
