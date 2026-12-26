import { readSharedWorksheet, SHARED_WORKSHEET_MAX_BYTES, sharedWorksheetText, type Worksheet } from '@brett-und-blatt/engine';
import { KEY_PATTERN, openBytes, sealBytes, shareId } from './passShareCore';
import { GAME_SERVER } from './server';

/*
 * Ein Arbeitsblatt an Kinder geben (#2247, Etappe 6): Der Blattinhalt wird im Browser mit einem Zufallsschlüssel verschlüsselt und unter
 * `/pakete/<Kennung>` abgelegt (dieselbe Ablage wie bei geteilten Lernpaketen und Bauten, der Server sieht nur Datensalat). Der Schlüssel
 * steht nur im Link, das Schreibgeheimnis bleibt bei der Lehrkraft. Ein Jahr ohne Abruf, dann löscht der Server die Ablage. Antworten
 * werden hier nie angefasst.
 */

export const WORKSHEET_LINKS_KEY = 'brett-und-blatt:blatt-links';

interface Entry {
  key: string;
  secret: string;
}

const random = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function load(): Record<string, Entry> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(WORKSHEET_LINKS_KEY) ?? '{}');
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, Partial<Entry> | null>).filter((e): e is [string, Entry] => typeof e[1]?.key === 'string' && KEY_PATTERN.test(e[1].key) && typeof e[1].secret === 'string' && KEY_PATTERN.test(e[1].secret)),
    );
  } catch {
    return {};
  }
}

function save(links: Record<string, Entry>): void {
  try {
    window.localStorage.setItem(WORKSHEET_LINKS_KEY, JSON.stringify(links));
  } catch {
    // Ohne Speicher gilt der Link weiter, lässt sich aber nicht mehr ersetzen oder beenden.
  }
}

export const sheetLink = (key: string, version: 'A' | 'B' = 'A'): string => `${window.location.origin}${window.location.pathname}#/blatt?k=${key}${version === 'B' ? '&f=B' : ''}`;

/** Der Schlüssel, wenn dieses Blatt gerade weitergegeben ist. */
export const sharedSheetKey = (sheetId: string): string | null => load()[sheetId]?.key ?? null;

/** Alle gerade weitergegebenen Blätter (Kennungen), für „Pass überall löschen“ und den Datenexport. */
export const sharedSheetIds = (): string[] => Object.keys(load());

/** Legt das Blatt ab oder ersetzt den Stand (der Link bleibt gleich) und gibt den Schlüssel zurück. */
export async function shareWorksheet(sheet: Worksheet): Promise<string> {
  if (!GAME_SERVER) throw new Error('server');
  const current = load()[sheet.id];
  const entry: Entry = current ?? { key: random(), secret: random() };
  const response = await fetch(`${GAME_SERVER}/pakete/${await shareId(entry.key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Geheimnis': entry.secret },
    body: (await sealBytes(entry.key, new TextEncoder().encode(sharedWorksheetText(sheet)))) as BodyInit,
  });
  if (!response.ok) throw new Error(`server ${response.status}`);
  save({ ...load(), [sheet.id]: entry });
  return entry.key;
}

export async function stopWorksheetShare(sheetId: string): Promise<void> {
  const entry = load()[sheetId];
  if (!entry || !GAME_SERVER) return;
  const response = await fetch(`${GAME_SERVER}/pakete/${await shareId(entry.key)}/loeschen`, { method: 'POST', headers: { 'X-Geheimnis': entry.secret } });
  if (!response.ok && response.status !== 404) throw new Error(`server ${response.status}`);
  const { [sheetId]: _gone, ...rest } = load();
  save(rest);
}

export async function fetchSharedWorksheet(key: string): Promise<Worksheet | 'missing' | 'error'> {
  if (!KEY_PATTERN.test(key) || !GAME_SERVER) return 'missing';
  try {
    const response = await fetch(`${GAME_SERVER}/pakete/${await shareId(key)}`);
    if (response.status === 404) return 'missing';
    if (!response.ok) return 'error';
    if (Number(response.headers.get('content-length') ?? 0) > SHARED_WORKSHEET_MAX_BYTES + 64) return 'error';
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.length > SHARED_WORKSHEET_MAX_BYTES + 64) return 'error';
    const plain = await openBytes(key, body);
    return (plain && readSharedWorksheet(new TextDecoder().decode(plain))) || 'error';
  } catch {
    return 'error';
  }
}
