/*
 * Freigegebene Welt-Plätze (#1850, Schalter `welten-teilen`): Eine Klötzchenland-Welt, an der bis zu acht Personen auf Einladung
 * bauen, auch wenn die Besitzerin oder der Besitzer nicht da ist. Reine Logik ohne Anbieterbindung.
 *
 * Gesichert werden nur die Änderungen gegenüber dem Stand, den das Gerät geladen hat, und der Server führt sie Block für Block
 * zusammen: Bauen zwei an verschiedenen Stellen, geht beides ein; beim selben Block gilt, was zuletzt ankommt. Kisten, Öfen und
 * Werkbänke werden je Ort nur übernommen, wenn dort noch steht, wovon das Gerät ausging, damit sich nichts verdoppelt.
 *
 * Nur die Besitzerin oder der Besitzer lädt ein und nimmt heraus; die Bauten bleiben (Entscheidung Cornelius 28.12.2026).
 */
import { decodeWorldChunk, encodeWorldChunk, parseWorldChunkKey } from './worldChunks';
import { parseWorldSlotData, type WorldSlotData, type WorldSlotStorage } from './worldSlots';

export const SHARED_WORLD_MAX_MEMBERS = 8;
export const SHARED_WORLD_INVITE_MS = 24 * 60 * 60 * 1000;
export const SHARED_WORLD_TTL_MS = 400 * 24 * 60 * 60 * 1000;
export const SHARED_WORLD_ID = /^[0-9a-f]{32}$/;
/** Schlüssel eines Mitglieds und Einladung. */
export const SHARED_WORLD_TOKEN = /^[0-9a-f]{32}$/;

const HEAD = 'geteilt';
const CHUNK = 'geteilt:chunk:';
const BATCH = 128;
const PLACED = ['kisten', 'oefen', 'werkbaenke'] as const;
type Placed = (typeof PLACED)[number];

/** `from`: wovon das Gerät ausging; `to`: was jetzt dort ist (`null`: nichts). */
export interface PlacedChange {
  from: unknown;
  to: unknown;
}

export interface WorldChanges {
  /** Je Gegend nur die geänderten Blöcke (Lauflängen, `-1` = unverändert). */
  chunks: Record<string, number[]>;
  kisten?: Record<string, PlacedChange>;
  oefen?: Record<string, PlacedChange>;
  werkbaenke?: Record<string, PlacedChange>;
}

const stable = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? 'null';

/** Kisten ohne leere Plätze am Ende; eine leere Kiste ist keine. */
const placedValue = (name: Placed, value: unknown): unknown => {
  if (name !== 'kisten' || !Array.isArray(value)) return value ?? null;
  const slots = [...(value as unknown[])];
  while (slots.length > 0 && !slots[slots.length - 1]) slots.pop();
  return slots.length > 0 ? slots : null;
};

const placedMap = (data: Partial<WorldSlotData>, name: Placed): Record<string, unknown> => (data[name] ?? {}) as Record<string, unknown>;

/** Was sich von `base` zu `next` geändert hat; `null`, wenn nichts. */
export function diffWorld(base: Pick<WorldSlotData, 'chunks' | Placed>, next: Pick<WorldSlotData, 'chunks' | Placed>): WorldChanges | null {
  const changes: WorldChanges = { chunks: {} };
  let any = false;
  for (const [key, runs] of Object.entries(next.chunks)) {
    const before = decodeWorldChunk(base.chunks[key] ?? []) ?? new Map<number, number>();
    const changed = new Map([...(decodeWorldChunk(runs) ?? [])].filter(([cell, value]) => before.get(cell) !== value));
    if (changed.size === 0) continue;
    changes.chunks[key] = encodeWorldChunk(changed);
    any = true;
  }
  for (const name of PLACED) {
    const before = placedMap(base, name);
    const after = placedMap(next, name);
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const from = placedValue(name, before[key]);
      const to = placedValue(name, after[key]);
      if (stable(from) === stable(to)) continue;
      (changes[name] ??= {})[key] = { from, to };
      any = true;
    }
  }
  return any ? changes : null;
}

/** Führt Änderungen in einen Stand ein; `null` bei falscher Form. */
export function applyWorldChanges(data: WorldSlotData, raw: unknown): WorldSlotData | null {
  if (!raw || typeof raw !== 'object') return null;
  const changes = raw as Partial<WorldChanges>;
  if (!changes.chunks || typeof changes.chunks !== 'object' || Array.isArray(changes.chunks)) return null;
  const chunks = { ...data.chunks };
  for (const [key, runs] of Object.entries(changes.chunks)) {
    const added = parseWorldChunkKey(key) ? decodeWorldChunk(runs) : null;
    if (!added) return null;
    const cells = decodeWorldChunk(chunks[key] ?? []) ?? new Map<number, number>();
    for (const [cell, value] of added) cells.set(cell, value);
    if (cells.size > 0) chunks[key] = encodeWorldChunk(cells);
  }
  const next: Record<string, unknown> = { ...data, chunks };
  for (const name of PLACED) {
    const entries = changes[name];
    if (entries === undefined) continue;
    if (!entries || typeof entries !== 'object') return null;
    const map = { ...placedMap(data, name) };
    for (const [key, change] of Object.entries(entries)) {
      if (!change || typeof change !== 'object') return null;
      if (stable(placedValue(name, map[key])) !== stable(change.from ?? null)) continue;
      if (change.to === null || change.to === undefined) delete map[key];
      else map[key] = change.to;
    }
    next[name] = map;
  }
  const checked = parseWorldSlotData(next);
  return 'error' in checked ? null : checked;
}

interface Member {
  id: string;
  name: string;
  /** Prüfwert des Schlüssels. */
  key: string;
}

interface Head extends Omit<WorldSlotData, 'chunks'> {
  owner: string;
  members: Member[];
  invite: { key: string; until: number } | null;
  /** Steigt mit jeder Änderung an der Welt. */
  rev: number;
  usedAt: number;
}

export interface SharedWorldView {
  you: string;
  owner: string;
  members: { id: string; name: string }[];
  rev: number;
  /** Nur für die Besitzerin oder den Besitzer: bis wann der laufende Einladungslink gilt. */
  inviteUntil: number | null;
}

export interface SharedWorldDeps {
  now(): number;
  hash(text: string): Promise<string>;
  random(bytes: number): string;
  cleanName(raw: string): string | null;
}

export interface SharedWorldReply {
  status: number;
  value: Record<string, unknown>;
}

const ok = (value: Record<string, unknown>, status = 200): SharedWorldReply => ({ status, value });
const refuse = (status: number, error: string): SharedWorldReply => ({ status, value: { error } });
const MISSING = refuse(404, 'missing');

/** Verlassen und Beenden gehen auch bei ausgeschaltetem Schalter: Niemand soll auf seinen Daten sitzen bleiben. */
export const sharedWorldAlwaysAllowed = (action: unknown): boolean => action === 'leave' || action === 'end';

const view = (head: Head, you: Member, now: number): SharedWorldView => ({
  you: you.id,
  owner: head.owner,
  members: head.members.map(({ id, name }) => ({ id, name })),
  rev: head.rev,
  inviteUntil: head.owner === you.id && head.invite && head.invite.until > now ? head.invite.until : null,
});

async function person(body: Record<string, unknown>, deps: SharedWorldDeps): Promise<Member | null> {
  const name = typeof body.name === 'string' && body.name.length <= 80 ? deps.cleanName(body.name) : null;
  if (!name || typeof body.key !== 'string' || !SHARED_WORLD_TOKEN.test(body.key)) return null;
  return { id: deps.random(4), name, key: await deps.hash(body.key) };
}

async function writeChunks(storage: WorldSlotStorage, chunks: Record<string, number[]>, keys: readonly string[]): Promise<void> {
  const entries = keys.filter((key) => chunks[key]).map((key) => [CHUNK + key, chunks[key]] as const);
  for (let i = 0; i < entries.length; i += BATCH) await storage.put(Object.fromEntries(entries.slice(i, i + BATCH)));
}

async function readWorld(storage: WorldSlotStorage, head: Head): Promise<WorldSlotData> {
  const chunks: Record<string, number[]> = {};
  for (const [key, runs] of await storage.list(CHUNK)) chunks[key.slice(CHUNK.length)] = runs as number[];
  const { world, seed, gen, kisten, oefen, werkbaenke, modus } = head;
  return { world, seed, gen, chunks, ...(kisten ? { kisten } : {}), ...(oefen ? { oefen } : {}), ...(werkbaenke ? { werkbaenke } : {}), ...(modus ? { modus } : {}) };
}

/** Löscht die ganze geteilte Welt. */
export async function sharedWorldErase(storage: WorldSlotStorage): Promise<void> {
  const keys = [...(await storage.list(CHUNK)).keys(), HEAD];
  for (let i = 0; i < keys.length; i += BATCH) await storage.delete(keys.slice(i, i + BATCH));
}

/** Wann die Welt ohne weiteren Zugriff gelöscht wird; `null`, wenn es keine gibt. */
export async function sharedWorldDue(storage: WorldSlotStorage): Promise<number | null> {
  const head = await storage.get<Head>(HEAD);
  return head ? head.usedAt + SHARED_WORLD_TTL_MS : null;
}

/** Gibt eine Welt frei; `taken`, wenn es unter dieser Kennung schon eine gibt. */
export async function sharedWorldCreate(storage: WorldSlotStorage, body: Record<string, unknown>, deps: SharedWorldDeps): Promise<SharedWorldReply | 'taken'> {
  if (await storage.get(HEAD)) return 'taken';
  const owner = await person(body, deps);
  const data = parseWorldSlotData(body);
  if (!owner) return refuse(400, 'body');
  if ('error' in data) return refuse(400, data.error);
  const { chunks, ...rest } = data;
  const head: Head = { ...rest, owner: owner.id, members: [owner], invite: null, rev: 1, usedAt: deps.now() };
  await writeChunks(storage, chunks, Object.keys(chunks));
  await storage.put({ [HEAD]: head });
  return ok({ shared: view(head, owner, deps.now()) }, 201);
}

/** Führt eine Aktion aus. Den Schalter prüft der Aufrufer vorher. */
export async function sharedWorldAct(storage: WorldSlotStorage, body: Record<string, unknown>, deps: SharedWorldDeps): Promise<SharedWorldReply> {
  const now = deps.now();
  const head = await storage.get<Head>(HEAD);
  if (!head || typeof body.key !== 'string' || !SHARED_WORLD_TOKEN.test(body.key)) return MISSING;
  if (head.usedAt + SHARED_WORLD_TTL_MS <= now) {
    await sharedWorldErase(storage);
    return MISSING;
  }
  const hashed = await deps.hash(body.key);
  const you = head.members.find((m) => m.key === hashed);
  const save = async (value: Record<string, unknown> = {}): Promise<SharedWorldReply> => {
    head.usedAt = now;
    await storage.put({ [HEAD]: head });
    return ok({ ...value, shared: view(head, you!, now) });
  };

  if (body.action === 'join') {
    if (you) return ok({ shared: view(head, you, now) });
    const invited = head.invite !== null && head.invite.until > now && typeof body.invite === 'string' && SHARED_WORLD_TOKEN.test(body.invite) && (await deps.hash(body.invite)) === head.invite.key;
    if (!invited) return MISSING;
    if (head.members.length >= SHARED_WORLD_MAX_MEMBERS) return refuse(409, 'full');
    const added = await person(body, deps);
    if (!added) return refuse(400, 'body');
    while (head.members.some((m) => m.id === added.id)) added.id = deps.random(4);
    head.members.push(added);
    head.usedAt = now;
    await storage.put({ [HEAD]: head });
    return ok({ shared: view(head, added, now) });
  }
  // Wer nicht (mehr) dazugehört, erfährt nicht einmal, ob es die Welt gibt.
  if (!you) return MISSING;
  const isOwner = head.owner === you.id;

  switch (body.action) {
    case 'view':
      return ok({ shared: view(head, you, now) });
    case 'load':
      head.usedAt = now;
      await storage.put({ [HEAD]: head });
      return ok({ data: await readWorld(storage, head), shared: view(head, you, now) });
    case 'save': {
      const before = await readWorld(storage, head);
      const after = applyWorldChanges(before, body.changes);
      if (!after) return refuse(400, 'changes');
      const { chunks, ...rest } = after;
      await writeChunks(storage, chunks, Object.keys((body.changes as WorldChanges).chunks));
      delete head.kisten;
      delete head.oefen;
      delete head.werkbaenke;
      Object.assign(head, rest);
      head.rev += 1;
      return save();
    }
    case 'invite': {
      if (!isOwner) return refuse(403, 'denied');
      const invite = deps.random(16);
      head.invite = { key: await deps.hash(invite), until: now + SHARED_WORLD_INVITE_MS };
      return save({ invite });
    }
    case 'remove': {
      if (!isOwner) return refuse(403, 'denied');
      if (body.member === you.id || !head.members.some((m) => m.id === body.member)) return refuse(404, 'member');
      head.members = head.members.filter((m) => m.id !== body.member);
      // Sonst käme die Person mit demselben Link gleich wieder herein.
      head.invite = null;
      return save();
    }
    case 'leave':
      // Geht die Besitzerin oder der Besitzer, endet die Freigabe.
      if (isOwner) await sharedWorldErase(storage);
      else {
        head.members = head.members.filter((m) => m.id !== you.id);
        await storage.put({ [HEAD]: head });
      }
      return ok({ left: true });
    case 'end':
      if (!isOwner) return refuse(403, 'denied');
      await sharedWorldErase(storage);
      return ok({ ended: true });
    default:
      return refuse(400, 'action');
  }
}
