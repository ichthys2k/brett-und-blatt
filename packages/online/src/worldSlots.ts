/*
 * Eigene Welt-Plätze (WA-I2, #1850, Schalter `welten-speichern`): Eine Welt bleibt über den Raum hinaus auf dem Server,
 * je Pass in einer eigenen Welt-Kiste (Kennung aus einem Geheimnis des Passes) bzw. je Klasse als Klassenwelt im Speicher
 * der Klasse. Reine Logik ohne Anbieterbindung; den Speicher reicht der Adapter als `WorldSlotStorage` herein.
 *
 * Gespeichert wird nur, was die Welt ausmacht: Welt-Art, Startwert, Generator-Version, Chunk-Abbilder aus WA-I1
 * (`worldChunks.ts`) und Kisteninhalt. Unbekannte Felder werden nie übernommen – also keine Namen, keine Chat-Texte, kein
 * Verlauf und kein „wer hat was gebaut“. Plätze haben keine Namen (nur „Platz 1“ bis „Platz 3“), damit kein Freitext entsteht.
 * Löschen geht immer, auch wenn der Schalter aus ist. Ein Platz ist an Nummer und Stand (`at`) erkennbar; das Freigeben eines
 * Platzes (eigener Schritt) kann darauf aufsetzen.
 */
import type { ClassState } from './classroom';
import { parseOefen, parseWerkbaenke, type Oefen, type Werkbaenke } from './worldOfen';
import { WORLD_CHUNKS_MAX, decodeWorldChunk, parseWorldChunkKey } from './worldChunks';

/** Welt-Plätze je Pass bzw. Klassenwelten je Klasse. */
export const WORLD_SLOTS_PER_PASS = 10;
export const WORLD_SLOTS_PER_CLASS = 3;
/** Kennung einer Welt-Kiste eines Passes: 128 Bit als Hexadezimalzahl (abgeleitet aus dem Geheimnis des Passes). */
export const WORLD_BOX_ID_PATTERN = /^[0-9a-f]{32}$/;
/** Höchstgröße einer Anfrage zum Sichern (als Text). */
export const WORLD_SLOT_MAX_CHARS = 1_000_000;
/** Ein einzelnes Chunk-Abbild als JSON höchstens so lang (ein bunt umgebauter Chunk hat ≈ 32 KB). */
export const WORLD_SLOT_CHUNK_MAX_CHARS = 48_000;
/** Unbenutzte Welt-Kisten eines Passes werden nach rund 13 Monaten gelöscht (wie Sicherungen). */
export const WORLD_BOX_TTL_MS = 400 * 24 * 60 * 60 * 1000;
/** Welt-Arten, die einen Platz belegen dürfen. */
export const WORLD_SLOT_WORLDS = ['kloetzchenland'] as const;
export type WorldSlotWorld = (typeof WORLD_SLOT_WORLDS)[number];
/** Schlüssel-Präfix im Speicher: `welt:<platz>` (Kopf) und `welt:<platz>:chunk:<cx>,<cy>,<cz>`. */
export const WORLD_SLOT_PREFIX = 'welt:';
/** Kisten wie in Klötzchenland (`KISTEN_MAX`, `KISTEN_SLOTS`, `KISTEN_STACK_MAX`). */
const KISTEN_MAX = 128;
const KISTEN_SLOTS = 9;
const KISTEN_STACK_MAX = 99;
const ITEM = /^[a-z][a-z0-9-]{0,31}$/;
const SEED = /^[a-z0-9-]{1,48}$/;
const KISTE_KEY = /^-?\d{1,5},-?\d{1,5},-?\d{1,5}$/;
const CHUNK_SPAN = 64;
const CHUNK_MAX_CY = 3;

export type WorldKiste = ({ item: string; count: number } | null)[];

/** Inhalt eines Platzes, so wie er gespeichert und zurückgegeben wird. */
export interface WorldSlotData {
  world: WorldSlotWorld;
  seed: string;
  gen: 1 | 2 | 3;
  /** Chunk-Abbilder, Schlüssel „cx,cy,cz“. */
  chunks: Record<string, number[]>;
  kisten?: Record<string, WorldKiste>;
  /** Öfen und Werkbankstufen (#1802); fehlt ohne Einträge. */
  oefen?: Oefen;
  werkbaenke?: Werkbaenke;
  /** Spielmodus (#2230); fehlt = friedlich. */
  modus?: 'ueberleben';
}

/** Kopf eines Platzes für die Liste (ohne Blöcke). */
export interface WorldSlotMeta {
  slot: number;
  world: WorldSlotWorld;
  seed: string;
  gen: 1 | 2 | 3;
  /** Zuletzt gesichert (ms). */
  at: number;
  /** Anzahl geänderter Chunks. */
  chunks: number;
}

/** Was der Adapter bereitstellt (Durable Object: `ctx.storage`, Tests: eine Zuordnung). */
export interface WorldSlotStorage {
  get<T>(key: string): Promise<T | undefined>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(keys: string[]): Promise<void>;
  list(prefix: string): Promise<Map<string, unknown>>;
}

const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isWorld = (v: unknown): v is WorldSlotWorld => typeof v === 'string' && (WORLD_SLOT_WORLDS as readonly string[]).includes(v);

export const worldSlotMetaKey = (slot: number): string => `${WORLD_SLOT_PREFIX}${slot}`;
export const worldSlotChunkPrefix = (slot: number): string => `${WORLD_SLOT_PREFIX}${slot}:chunk:`;

/** Platznummer aus einer Anfrage (0 bis `max - 1`) oder `null`. */
export function parseWorldSlot(raw: unknown, max: number): number | null {
  return int(raw) && raw >= 0 && raw < max ? raw : null;
}

/**
 * Prüft eine Anfrage zum Sichern und baut daraus einen sauberen Platzinhalt; nur bekannte Felder kommen hinein.
 * Fehler als kurzer deutscher Satz.
 */
export function parseWorldSlotData(body: Record<string, unknown>): WorldSlotData | { error: string } {
  if (!isWorld(body.world)) return { error: 'Diese Welt lässt sich nicht sichern.' };
  if (typeof body.seed !== 'string' || !SEED.test(body.seed)) return { error: 'Der Startwert der Welt stimmt nicht.' };
  const gen = body.gen === 2 || body.gen === 3 ? body.gen : body.gen === 1 || body.gen === undefined ? 1 : null;
  if (gen === null) return { error: 'Die Version der Welt stimmt nicht.' };
  const raw = body.chunks;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Die Blöcke der Welt fehlen.' };
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > WORLD_CHUNKS_MAX) return { error: 'Diese Welt ist zu groß zum Sichern.' };
  const chunks: Record<string, number[]> = {};
  for (const [key, runs] of entries) {
    const coord = parseWorldChunkKey(key);
    if (!coord || Math.abs(coord[0]) > CHUNK_SPAN || Math.abs(coord[2]) > CHUNK_SPAN || coord[1] > CHUNK_MAX_CY) return { error: 'Die Blöcke der Welt stimmen nicht.' };
    const cells = decodeWorldChunk(runs);
    if (!cells || JSON.stringify(runs).length > WORLD_SLOT_CHUNK_MAX_CHARS) return { error: 'Die Blöcke der Welt stimmen nicht.' };
    // Ein Abbild ohne Änderung braucht keinen Platz.
    if (cells.size > 0) chunks[`${coord[0]},${coord[1]},${coord[2]}`] = (runs as number[]).slice();
  }
  const kisten = parseWorldKisten(body.kisten);
  if (kisten === null) return { error: 'Der Inhalt der Kisten stimmt nicht.' };
  return { world: body.world, seed: body.seed, gen, chunks, ...(Object.keys(kisten).length > 0 ? { kisten } : {}), ...slotOefen(body), ...slotMode(body) };
}

/** Spielmodus übernehmen (#2230); alles außer „ueberleben“ heißt friedlich und bleibt weg. */
const slotMode = (from: { modus?: unknown }): { modus?: 'ueberleben' } => (from.modus === 'ueberleben' ? { modus: 'ueberleben' } : {});

/** Öfen und Werkbankstufen übernehmen (bereinigt, leer bleibt weg). */
function slotOefen(from: { oefen?: unknown; werkbaenke?: unknown }): { oefen?: Oefen; werkbaenke?: Werkbaenke } {
  const oefen = parseOefen(from.oefen);
  const werkbaenke = parseWerkbaenke(from.werkbaenke);
  return { ...(Object.keys(oefen).length > 0 ? { oefen } : {}), ...(Object.keys(werkbaenke).length > 0 ? { werkbaenke } : {}) };
}

/** Kisteninhalt prüfen (Form wie in Klötzchenland); `null` bei falscher Form, leere Kisten fallen weg. */
function parseWorldKisten(raw: unknown): Record<string, WorldKiste> | null {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > KISTEN_MAX) return null;
  const out: Record<string, WorldKiste> = {};
  for (const [key, value] of entries) {
    if (!KISTE_KEY.test(key) || !Array.isArray(value) || value.length > KISTEN_SLOTS) return null;
    const slots: WorldKiste = [];
    for (const s of value) {
      if (s === null) {
        slots.push(null);
        continue;
      }
      if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
      const { item, count } = s as Record<string, unknown>;
      if (typeof item !== 'string' || !ITEM.test(item) || !int(count) || count < 1 || count > KISTEN_STACK_MAX) return null;
      slots.push({ item, count });
    }
    while (slots.length > 0 && slots[slots.length - 1] === null) slots.pop();
    if (slots.length > 0) out[key] = slots;
  }
  return out;
}

/** Alle Plätze (Köpfe), aufsteigend nach Nummer. */
export async function listWorldSlots(storage: WorldSlotStorage, max: number): Promise<WorldSlotMeta[]> {
  const out: WorldSlotMeta[] = [];
  for (let slot = 0; slot < max; slot += 1) {
    const meta = await storage.get<WorldSlotMeta>(worldSlotMetaKey(slot));
    if (meta) out.push({ slot: meta.slot, world: meta.world, seed: meta.seed, gen: meta.gen, at: meta.at, chunks: meta.chunks });
  }
  return out;
}

/** Ein Platz ganz oder `null`. */
export async function loadWorldSlot(storage: WorldSlotStorage, slot: number): Promise<(WorldSlotData & { at: number }) | null> {
  const meta = await storage.get<WorldSlotMeta & Pick<WorldSlotData, 'kisten' | 'modus' | 'oefen' | 'werkbaenke'>>(worldSlotMetaKey(slot));
  if (!meta) return null;
  const prefix = worldSlotChunkPrefix(slot);
  const chunks: Record<string, number[]> = {};
  for (const [key, runs] of await storage.list(prefix)) chunks[key.slice(prefix.length)] = runs as number[];
  return { world: meta.world, seed: meta.seed, gen: meta.gen, chunks, ...(meta.kisten ? { kisten: meta.kisten } : {}), ...slotOefen(meta), ...slotMode(meta), at: meta.at };
}

/** Löscht einen Platz (Kopf und alle Chunks). */
export async function deleteWorldSlot(storage: WorldSlotStorage, slot: number): Promise<boolean> {
  const keys = [...(await storage.list(worldSlotChunkPrefix(slot))).keys()];
  const had = (await storage.get(worldSlotMetaKey(slot))) !== undefined;
  keys.push(worldSlotMetaKey(slot));
  for (let i = 0; i < keys.length; i += 128) await storage.delete(keys.slice(i, i + 128));
  return had || keys.length > 1;
}

/** Sichert einen Platz (überschreibt, was dort lag). Je Aufruf höchstens 128 Schlüssel (Grenze des Durable Objects). */
export async function saveWorldSlot(storage: WorldSlotStorage, slot: number, data: WorldSlotData, now: number, bau?: number): Promise<WorldSlotMeta> {
  await deleteWorldSlot(storage, slot);
  const prefix = worldSlotChunkPrefix(slot);
  const entries = Object.entries(data.chunks).map(([key, runs]) => [prefix + key, runs] as const);
  for (let i = 0; i < entries.length; i += 128) await storage.put(Object.fromEntries(entries.slice(i, i + 128)));
  const meta: WorldSlotMeta = { slot, world: data.world, seed: data.seed, gen: data.gen, at: now, chunks: entries.length };
  // Der Kopf kommt zuletzt: Bricht das Sichern ab, gibt es keinen halben Platz in der Liste.
  await storage.put({ [worldSlotMetaKey(slot)]: { ...meta, ...(data.kisten ? { kisten: data.kisten } : {}), ...slotOefen(data), ...slotMode(data), ...(bau !== undefined ? { bau } : {}) } });
  return meta;
}

/** Aktionen der Welt-Plätze; dieselben Namen gelten in der Klasse (`/klassen/<Code>`) und in der Welt-Kiste (`/welten/<Kennung>`). */
export const WORLD_SLOT_ACTIONS = ['worldList', 'worldLoad', 'worldSave', 'worldDelete'] as const;
export type WorldSlotAction = (typeof WORLD_SLOT_ACTIONS)[number];
export const isWorldSlotAction = (v: unknown): v is WorldSlotAction => typeof v === 'string' && (WORLD_SLOT_ACTIONS as readonly string[]).includes(v);

/**
 * Führt eine Aktion aus. Die Zugangsprüfung (Pass bzw. Mitglied, Schalter) macht der Aufrufer vorher; Löschen braucht den
 * Schalter nie. Antwort als Status und Wert.
 */
export async function worldSlotAct(storage: WorldSlotStorage, body: Record<string, unknown>, max: number, now: number, minBau = 1): Promise<{ status: number; value: Record<string, unknown> }> {
  if (body.action === 'worldList') return { status: 200, value: { slots: await listWorldSlots(storage, max), max } };
  const slot = parseWorldSlot(body.slot, max);
  if (slot === null) return { status: 400, value: { error: 'Diesen Platz gibt es nicht.' } };
  // Ein älterer Stand wirft Unbekanntes (Öfen, #1802) weg: Was eine neue Fassung gesichert hat (`bau` am Platz), darf er
  // weder lesen noch überschreiben. Plätze aus älteren Fassungen bleiben für alle wie bisher.
  const bau = int(body.bau) ? body.bau : 1;
  if ((body.action === 'worldLoad' || body.action === 'worldSave') && bau < minBau) {
    const meta = await storage.get<{ bau?: number }>(worldSlotMetaKey(slot));
    if ((meta?.bau ?? 1) >= minBau) return { status: 409, value: { error: 'Bitte die Seite neu laden – es gibt eine neue Version.' } };
  }
  switch (body.action) {
    case 'worldLoad': {
      const data = await loadWorldSlot(storage, slot);
      // Ein älterer Stand kann tiefe Welten (Version 3, #2230) nicht lesen und würde sie beim nächsten Sichern überschreiben.
      if (data?.gen === 3 && !(int(body.maxGen) && body.maxGen >= 3)) return { status: 409, value: { error: 'Bitte neu laden, diese Welt ist neuer.' } };
      return data ? { status: 200, value: { slot, world: data } } : { status: 404, value: { error: 'Auf diesem Platz liegt keine Welt.' } };
    }
    case 'worldSave': {
      const data = parseWorldSlotData(body);
      if ('error' in data) return { status: 400, value: { error: data.error } };
      // Automatischer Abgleich: `base` ist der Stand, auf dem gebaut wurde (`null`: leerer Platz). Passt er nicht, wird nichts
      // überschrieben. Ohne `base` (Sichern von Hand) gilt wie bisher: Platz ersetzen.
      if (body.base !== undefined && ((await storage.get<WorldSlotMeta>(worldSlotMetaKey(slot)))?.at ?? null) !== body.base) {
        return { status: 409, value: { error: 'Auf diesem Platz liegt inzwischen ein anderer Stand.', conflict: true } };
      }
      return { status: 200, value: { saved: await saveWorldSlot(storage, slot, data, now, minBau > 1 && bau >= minBau ? bau : undefined) } };
    }
    case 'worldDelete':
      await deleteWorldSlot(storage, slot);
      return { status: 200, value: { deleted: slot } };
    default:
      return { status: 400, value: { error: 'action' } };
  }
}

/**
 * Zugang zu den Klassenwelten (#1850): nur Mitglieder (keine Wartenden), Speichern (Überschreiben) und Löschen nur die Leitung (Entscheidung Cornelius 19.12.2026). Der Schalter wird vorher über
 * `classFeatureBlocked` geprüft. `null` heißt erlaubt.
 */
export function classWorldDenied(state: Pick<ClassState, 'members'>, token: unknown, action: unknown): { status: number; error: string } | null {
  const member = typeof token === 'string' && Object.prototype.hasOwnProperty.call(state.members, token) ? state.members[token] : undefined;
  if (!member) return { status: 403, error: 'Du bist nicht in dieser Klasse.' };
  if ((action === 'worldDelete' || action === 'worldSave') && member.lead !== true) return { status: 403, error: 'Das darf nur die Leitung.' };
  return null;
}

/** Zuordnung als Speicher (Tests und lokale Nachbauten). */
export function memoryWorldSlotStorage(map = new Map<string, unknown>()): WorldSlotStorage & { map: Map<string, unknown> } {
  return {
    map,
    get: async <T>(key: string) => (map.has(key) ? (structuredClone(map.get(key)) as T) : undefined),
    put: async (entries) => {
      if (Object.keys(entries).length > 128) throw new Error('mehr als 128 Schlüssel');
      for (const [k, v] of Object.entries(entries)) map.set(k, structuredClone(v));
    },
    delete: async (keys) => {
      if (keys.length > 128) throw new Error('mehr als 128 Schlüssel');
      for (const k of keys) map.delete(k);
    },
    list: async (prefix) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, structuredClone(v)])),
  };
}
