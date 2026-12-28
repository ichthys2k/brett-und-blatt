import { stampTerrainBook } from '@brett-und-blatt/hud/light';
import {
  WORLD_BAU_STAND,
  WORLD_CHUNKS_MAX,
  decodeWorldChunk,
  hasOfenContent,
  encodeWorldChunk,
  parseWorldChunkKey,
  worldCellValue,
  worldChunkKey,
  type WorldSlotData,
  type WorldSlotMeta,
} from '@brett-und-blatt/online';
import { GAME_SERVER } from './server';
import { storage } from './storage';
import { WORLD_SECRET_KEY, loadWorldKeys } from './worldKeys';

export { WORLD_SECRET_KEY } from './worldKeys';

/*
 * Eigene Welt-Plätze (WA-I2, #1850, Schalter `welten-speichern`): Klötzchenland auf dem Server sichern, laden und löschen –
 * auf drei Plätzen je Pass (`POST /welten/<Kennung>`) oder als Klassenwelt (`POST /klassen/<Code>`). Gesichert wird nur, was
 * die Welt ausmacht (Startwert, Generator-Version, Blöcke als Chunk-Abbilder, Kisten); keine Namen, keine Tiere mit Besitzer,
 * kein Verlauf. Die Kennung der Welt-Kiste ist der Prüfwert eines zufälligen Geheimnisses, das mit dem Pass reist
 * (Pass-Block `welten`, `worldKeys.ts`); ohne Geheimnis hat der Pass auf dem Server nichts.
 */

/** Lokaler Speicher der Klötzchenland-Welt (wie `KLOETZCHEN_STORAGE_KEY` im Weltpaket). */
export const KLOETZCHEN_LOCAL_KEY = 'brett-und-blatt:welt:kloetzchenland:v1';
/** Tiefe Welten liegen daneben (wie `deepStorageKey` im Weltpaket); es gibt immer nur eine von beiden. */
export const KLOETZCHEN_DEEP_KEY = `${KLOETZCHEN_LOCAL_KEY}:tief`;

/** Welten mit Öfen liegen für sich (wie `ofenStorageKey` im Weltpaket): ältere App-Fassungen lassen sie in Ruhe. */
export const KLOETZCHEN_OFEN_KEY = `${KLOETZCHEN_LOCAL_KEY}:ofen`;

/** Text der Klötzchenland-Welt auf diesem Gerät. */
export const readLocalWorldText = (): string | null =>
  window.localStorage.getItem(KLOETZCHEN_OFEN_KEY) ?? window.localStorage.getItem(KLOETZCHEN_DEEP_KEY) ?? window.localStorage.getItem(KLOETZCHEN_LOCAL_KEY);

const textHasOefen = (text: string): boolean => {
  try {
    return hasOfenContent(JSON.parse(text) as Parameters<typeof hasOfenContent>[0]);
  } catch {
    return false;
  }
};

/** Ersetzt die Klötzchenland-Welt auf diesem Gerät; wirft, wenn der Speicher voll ist (dann bleibt die alte). */
export function writeLocalWorldText(text: string, gen: WorldSlotData['gen'], slot?: number | string): void {
  const [own, other] = gen === 3 ? [KLOETZCHEN_DEEP_KEY, KLOETZCHEN_LOCAL_KEY] : [KLOETZCHEN_LOCAL_KEY, KLOETZCHEN_DEEP_KEY];
  if (window.localStorage.getItem(KLOETZCHEN_OFEN_KEY) !== null || textHasOefen(text)) window.localStorage.setItem(KLOETZCHEN_OFEN_KEY, text);
  else {
    window.localStorage.setItem(own, text);
    window.localStorage.removeItem(other);
  }
  // Merkzettel „Raum aus dieser Welt“ (`roomOfWorldKey` im Weltpaket): gilt für die ersetzte Welt nicht mehr.
  window.localStorage.removeItem(`${KLOETZCHEN_LOCAL_KEY}:raum`);
  // Geländekarte: Die geladene Welt bekommt ihr eigenes Blatt im Kartenbuch, damit sich Welten nicht mischen.
  if (slot !== undefined) stampTerrainBook(window.localStorage, KLOETZCHEN_LOCAL_KEY, `platz-${slot}`, () => crypto.randomUUID());
}

/** `secret`: eine weitere Welt-Kiste desselben Passes; ohne Angabe gilt der Hauptschlüssel. */
export type WorldSlotTarget = { kind: 'pass'; secret?: string } | { kind: 'class'; code: string };
export interface WorldSlotReply {
  ok: boolean;
  status: number;
  value: Record<string, unknown>;
}

const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Hat dieser Pass schon einmal Welten auf dem Server gesichert (dann gibt es ein Geheimnis)? */
export function hasWorldSecret(): boolean {
  return loadWorldKeys().keys.length > 0;
}

function worldSecret(create: boolean): string | null {
  const [main] = loadWorldKeys().keys;
  if (main) return main;
  if (!create) return null;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const secret = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  window.localStorage.setItem(WORLD_SECRET_KEY, secret);
  return secret;
}

/** Kennung der Welt-Kiste: die ersten 128 Bit von SHA-256 über das Geheimnis (das Geheimnis selbst geht nie an den Server). */
export async function worldBoxId(secret: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`bub-welten:${secret}`)));
  return [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Eine Aktion an die Welt-Plätze schicken. `null`, wenn es (ohne Server oder ohne Geheimnis) nichts zu fragen gibt. */
export async function worldSlotRequest(target: WorldSlotTarget, body: Record<string, unknown>): Promise<WorldSlotReply | null> {
  if (!GAME_SERVER) return null;
  let url: string;
  let payload: Record<string, unknown> = body;
  if (target.kind === 'pass') {
    const secret = target.secret ?? worldSecret(body.action === 'worldSave');
    if (!secret) return null;
    url = `${GAME_SERVER}/welten/${await worldBoxId(secret)}`;
  } else {
    url = `${GAME_SERVER}/klassen/${encodeURIComponent(target.code)}`;
    payload = { token: storage.deviceToken(), ...body };
  }
  try {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, bau: WORLD_BAU_STAND }) });
    const value = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, status: response.status, value };
  } catch {
    return { ok: false, status: 0, value: { error: 'Der Server ist gerade nicht erreichbar.' } };
  }
}

/** Alle Welt-Kisten des Passes leeren. Die Antwort ist die erste gescheiterte, sonst die letzte; `null` ohne Welten. */
export async function deleteAllPassWorlds(): Promise<WorldSlotReply | null> {
  let last: WorldSlotReply | null = null;
  let failed: WorldSlotReply | null = null;
  for (const secret of loadWorldKeys().keys) {
    last = await worldSlotRequest({ kind: 'pass', secret }, { action: 'worldDeleteAll' });
    if (last && !last.ok) failed ??= last;
  }
  return failed ?? last;
}

/** Liste der belegten Plätze. */
export async function listWorldSlotsOf(target: WorldSlotTarget): Promise<{ slots: WorldSlotMeta[]; max: number } | { error: string }> {
  const reply = await worldSlotRequest(target, { action: 'worldList' });
  if (!reply) return { slots: [], max: 10 };
  if (!reply.ok) return { error: typeof reply.value.error === 'string' ? reply.value.error : 'Die Plätze sind gerade nicht erreichbar.' };
  return { slots: Array.isArray(reply.value.slots) ? (reply.value.slots as WorldSlotMeta[]) : [], max: int(reply.value.max) ? reply.value.max : 10 };
}

/**
 * Aus dem gespeicherten Klötzchenland-Dokument (Text aus dem localStorage) den Inhalt eines Platzes bauen: ältere Chunk-Abbilder
 * und jüngste Änderungen zusammen, je Chunk ein Abbild. Tiere (mit Besitzer) und Rechte kommen nicht mit. `null` ohne Welt.
 */
export function slotDataFromDocText(raw: string | null): Omit<WorldSlotData, 'world'> | { error: string } | null {
  if (!raw) return null;
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!doc || typeof doc !== 'object' || typeof doc.seed !== 'string') return null;
  const chunks = new Map<string, Map<number, number>>();
  if (doc.chunks && typeof doc.chunks === 'object' && !Array.isArray(doc.chunks)) {
    for (const [key, runs] of Object.entries(doc.chunks as Record<string, unknown>)) {
      const cells = parseWorldChunkKey(key) ? decodeWorldChunk(runs) : null;
      if (cells) chunks.set(key, cells);
    }
  }
  for (const d of Array.isArray(doc.deltas) ? doc.deltas : []) {
    if (!Array.isArray(d) || (d.length !== 5 && d.length !== 6) || !d.every(int)) continue;
    const key = worldChunkKey(d[0], d[1], d[2]);
    let cells = chunks.get(key);
    if (!cells) chunks.set(key, (cells = new Map()));
    cells.set(d[3], worldCellValue(d[4], d[5] ?? 0));
  }
  if (chunks.size > WORLD_CHUNKS_MAX) return { error: 'Diese Welt ist zu groß für einen Platz auf dem Server.' };
  const out: Record<string, number[]> = {};
  for (const [key, cells] of chunks) if (cells.size > 0) out[key] = encodeWorldChunk(cells);
  const kisten = doc.kisten && typeof doc.kisten === 'object' && !Array.isArray(doc.kisten) ? (doc.kisten as WorldSlotData['kisten']) : undefined;
  return { seed: doc.seed, gen: doc.gen === 2 || doc.gen === 3 ? doc.gen : 1, chunks: out, ...(kisten && Object.keys(kisten).length > 0 ? { kisten } : {}), ...ofenFields(doc), ...(doc.modus === 'ueberleben' ? { modus: 'ueberleben' as const } : {}) };
}

/** Öfen und Werkbankstufen (#1802) unverändert mitnehmen; geprüft wird beim Laden und am Server. */
function ofenFields(from: { oefen?: unknown; werkbaenke?: unknown }): Pick<WorldSlotData, 'oefen' | 'werkbaenke'> {
  const filled = (v: unknown): boolean => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length > 0;
  return {
    ...(filled(from.oefen) ? { oefen: from.oefen as WorldSlotData['oefen'] } : {}),
    ...(filled(from.werkbaenke) ? { werkbaenke: from.werkbaenke as WorldSlotData['werkbaenke'] } : {}),
  };
}

/** Text fürs localStorage aus einem geladenen Platz (Dokument v3: alles als Chunk-Abbilder, keine Liste). */
export function docTextFromSlotData(data: WorldSlotData, allowGuestsBuild = true): string {
  return JSON.stringify({
    v: 3,
    rev: 1,
    seed: data.seed,
    allowGuestsBuild,
    ...(data.kisten ? { kisten: data.kisten } : {}),
    ...ofenFields(data),
    ...(data.gen === 2 || data.gen === 3 ? { gen: data.gen } : {}),
    ...(data.modus === 'ueberleben' ? { modus: 'ueberleben' } : {}),
    chunks: data.chunks,
    deltas: [],
  });
}

/** Ob Gäste in der lokalen Welt mitbauen dürfen (bleibt beim Laden erhalten). */
export function localAllowGuestsBuild(raw: string | null): boolean {
  try {
    const doc = raw ? (JSON.parse(raw) as { allowGuestsBuild?: unknown }) : null;
    return typeof doc?.allowGuestsBuild === 'boolean' ? doc.allowGuestsBuild : true;
  } catch {
    return true;
  }
}
