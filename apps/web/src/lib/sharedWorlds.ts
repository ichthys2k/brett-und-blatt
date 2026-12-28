import { applyWorldChanges, diffWorld, type SharedWorldView, type WorldSlotData } from '@brett-und-blatt/online';
import { addToPassBlock } from '@brett-und-blatt/ui/sync';
import { passBook } from './passes';
import { passServer } from './playerPass';
import { GAME_SERVER } from './server';
import { storage } from './storage';
import { docTextFromSlotData, readLocalWorldText, slotDataFromDocText, type WorldSlotReply } from './worldSlots';
import { WORLD_RESET_KEY, loadWorldLink, playElsewhere } from './worldSync';

/*
 * Freigegebene Welten (#1850, Schalter `welten-teilen`): Mitgliedschaften, Einladen und der Abgleich der geteilten Welt. Regeln am
 * Server in `packages/online/src/sharedWorld.ts`.
 */

/** Zu welchen geteilten Welten dieser Pass gehört; reist mit dem Pass (Block `welten-geteilt`). */
export const SHARED_LIST_KEY = 'brett-und-blatt:welten-geteilt';
/** Stand der geteilten Welt, auf dem die Welt dieses Geräts beruht; je Pass, nur auf dem Gerät. */
export const SHARED_BASE_KEY = 'brett-und-blatt:welten-geteilt-stand';

export interface SharedEntry {
  key: string;
  /** Selbst gewählter Name der Besitzerin oder des Besitzers. */
  owner: string;
  mine: boolean;
  /** Verlassen oder beendet: bleibt als Vermerk, damit ein anderes Gerät sie nicht wiederbringt. */
  gone?: boolean;
}
export type SharedList = Record<string, SharedEntry>;

const ID = /^[0-9a-f]{32}$/;

export function sanitizeSharedList(raw: unknown): SharedList {
  const out: SharedList = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, Partial<SharedEntry> | null>).slice(0, 64)) {
    if (!ID.test(id) || !value || typeof value.key !== 'string' || !ID.test(value.key)) continue;
    out[id] = { key: value.key, owner: typeof value.owner === 'string' ? value.owner.slice(0, 40) : '', mine: value.mine === true, ...(value.gone ? { gone: true } : {}) };
  }
  return out;
}

export function mergeSharedLists(a: SharedList, b: SharedList): SharedList {
  const out: SharedList = { ...a };
  for (const [id, entry] of Object.entries(b)) out[id] = out[id]?.gone ? out[id]! : entry;
  return Object.fromEntries(Object.entries(out).sort(([x], [y]) => (x < y ? -1 : 1)));
}

export const sameSharedLists = (a: SharedList, b: SharedList): boolean => JSON.stringify(mergeSharedLists(a, {})) === JSON.stringify(mergeSharedLists(b, {}));

export function loadSharedList(): SharedList {
  try {
    return sanitizeSharedList(JSON.parse(window.localStorage.getItem(SHARED_LIST_KEY) ?? 'null'));
  } catch {
    return {};
  }
}
export const saveSharedList = (list: SharedList): void => window.localStorage.setItem(SHARED_LIST_KEY, JSON.stringify(list));

export async function pullSharedList(): Promise<void> {
  const passKey = storage.loadPassKey();
  if (!passKey || !passServer() || passBook.activeIsGuest()) return;
  const active = passBook.activeId();
  try {
    await addToPassBlock<SharedList>(
      passKey,
      {
        name: 'welten-geteilt',
        value: loadSharedList(),
        sanitize: sanitizeSharedList,
        merge: (remote, local) => {
          const merged = mergeSharedLists(remote, local);
          if (passBook.activeId() === active) saveSharedList(merged);
          return merged;
        },
        same: sameSharedLists,
      },
      passServer,
    );
  } catch {
    // Der nächste Abgleich versucht es wieder.
  }
}

export async function sharedRequest(id: string | null, body: Record<string, unknown>): Promise<WorldSlotReply | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(`${GAME_SERVER}/welten-geteilt${id ? `/${id}` : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const value = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, status: response.status, value };
  } catch {
    return null;
  }
}

const newKey = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Der selbst gewählte Name aus „Ich“; leer, wenn noch keiner gewählt ist. */
export const profileName = (): string => storage.loadProfile()?.name.trim() ?? '';

function remember(id: string, entry: SharedEntry): void {
  saveSharedList(mergeSharedLists(loadSharedList(), { [id]: entry }));
}
function forget(id: string): void {
  const list = loadSharedList();
  const entry = list[id];
  if (entry) saveSharedList({ ...list, [id]: { ...entry, gone: true } });
}

/** Gibt eine Welt frei (eine Kopie; der Platz bleibt, wie er ist). */
export async function createShared(data: WorldSlotData, name: string): Promise<{ id: string } | { error: string }> {
  const key = newKey();
  const reply = await sharedRequest(null, { ...data, key, name });
  const id = reply?.ok ? reply.value.id : undefined;
  if (typeof id !== 'string') return { error: 'Freigeben hat nicht geklappt.' };
  remember(id, { key, owner: name, mine: true });
  await pullSharedList();
  return { id };
}

const INVITE = /([0-9a-f]{32})\.([0-9a-f]{32})/;
export const INVITE_PARAM = 'einladung';

/** Aus einem eingefügten Link oder Code. */
export function parseInvite(text: string): { id: string; invite: string } | null {
  const match = INVITE.exec(text.trim());
  return match ? { id: match[1]!, invite: match[2]! } : null;
}

export const inviteLink = (id: string, invite: string): string => `${window.location.origin}${window.location.pathname}#/welt/kloetzchenland?${INVITE_PARAM}=${id}.${invite}`;

export async function joinShared(text: string, name: string): Promise<{ id: string; owner: string } | { error: string }> {
  const parsed = parseInvite(text);
  if (!parsed) return { error: 'Das ist keine Einladung.' };
  await pullSharedList();
  const known = loadSharedList()[parsed.id];
  const key = known && !known.gone ? known.key : newKey();
  const reply = await sharedRequest(parsed.id, { action: 'join', key, name, invite: parsed.invite });
  const shared = reply?.ok ? (reply.value.shared as SharedWorldView | undefined) : undefined;
  if (!shared) return { error: reply?.status === 409 ? 'In dieser Welt bauen schon acht Personen.' : 'Diese Einladung gilt nicht mehr.' };
  const owner = shared.members.find((m) => m.id === shared.owner)?.name ?? '';
  // Ein neuer Schlüssel ersetzt einen Vermerk „verlassen“.
  saveSharedList({ ...loadSharedList(), [parsed.id]: { key, owner, mine: shared.you === shared.owner } });
  await pullSharedList();
  return { id: parsed.id, owner };
}

interface Base {
  id: string;
  rev: number;
  data: WorldSlotData;
}

function loadBase(id: string): Base | null {
  try {
    const base = JSON.parse(window.localStorage.getItem(SHARED_BASE_KEY) ?? 'null') as Base | null;
    return base && base.id === id ? base : null;
  } catch {
    return null;
  }
}
const saveBase = (base: Base): void => window.localStorage.setItem(SHARED_BASE_KEY, JSON.stringify(base));

/** Die geteilte Welt, die gerade auf diesem Gerät gespielt wird. */
export const activeShared = (): string | null => loadWorldLink()?.shared ?? null;

const asData = (text: string | null): WorldSlotData | null => {
  const data = slotDataFromDocText(text);
  return data && !('error' in data) ? { world: 'kloetzchenland', ...data } : null;
};

export interface SharedSyncResult {
  replaced: boolean;
  /** Alles Gebaute liegt auf dem Server. */
  safe: boolean;
  note?: string;
}

export const NOTE_NOT_MEMBER = 'Du gehörst nicht mehr zu dieser geteilten Welt. Was du zuletzt gesehen hast, bleibt auf diesem Gerät.';

/** Die geteilte Welt nicht weiter spielen; die Welt auf dem Gerät gehört danach keinem Platz. */
function detach(): void {
  const data = asData(readLocalWorldText());
  const link = loadWorldLink();
  if (data && link) playElsewhere(data, link.box);
}

/** Schickt das Gebaute und holt, wenn die Welt ersetzt werden darf, den Stand der anderen. */
export async function syncShared(mayReplace: () => boolean = () => true): Promise<SharedSyncResult> {
  const id = activeShared();
  if (!id) return { replaced: false, safe: true };
  const entry = loadSharedList()[id];
  const lost = (): SharedSyncResult => {
    forget(id);
    detach();
    return { replaced: false, safe: true, note: NOTE_NOT_MEMBER };
  };
  if (!entry || entry.gone) return lost();
  let base = loadBase(id);
  const local = asData(readLocalWorldText());
  // „Zurücksetzen“ ändert die geteilte Welt nicht: Beim nächsten Holen ist sie wieder da.
  const reset = window.localStorage.getItem(WORLD_RESET_KEY) !== null;
  let rev: number | null = null;
  const changes = !reset && base && local && local.seed === base.data.seed ? diffWorld(base.data, local) : null;
  if (changes && base) {
    const reply = await sharedRequest(id, { action: 'save', key: entry.key, changes });
    if (reply?.status === 404) return lost();
    const shared = reply?.ok ? (reply.value.shared as SharedWorldView) : null;
    if (!shared) return { replaced: false, safe: false };
    rev = shared.rev;
    const data = applyWorldChanges(base.data, changes);
    // Der gemerkte Stand enthält nur, was auch dieses Gerät hat; `rev` bleibt, damit fremde Änderungen noch geholt werden.
    if (data) saveBase((base = { ...base, data }));
  }
  if (!mayReplace()) return { replaced: false, safe: true };
  if (rev === null) {
    const reply = await sharedRequest(id, { action: 'view', key: entry.key });
    if (reply?.status === 404) return lost();
    const shared = reply?.ok ? (reply.value.shared as SharedWorldView) : null;
    if (!shared) return { replaced: false, safe: !changes };
    rev = shared.rev;
  }
  if (!reset && base && local && base.rev === rev) return { replaced: false, safe: true };
  const before = readLocalWorldText();
  const loaded = await load(id, entry.key);
  if (!loaded || !mayReplace() || readLocalWorldText() !== before) return { replaced: false, safe: true };
  window.localStorage.removeItem(WORLD_RESET_KEY);
  apply(id, loaded);
  return { replaced: true, safe: true };
}

async function load(id: string, key: string): Promise<{ data: WorldSlotData; rev: number } | null> {
  const reply = await sharedRequest(id, { action: 'load', key });
  const data = reply?.ok ? (reply.value.data as WorldSlotData | undefined) : undefined;
  return data ? { data, rev: (reply!.value.shared as SharedWorldView).rev } : null;
}

/** Setzt den geladenen Stand in den Gerätespeicher und merkt ihn als Grundlage. */
function apply(id: string, loaded: { data: WorldSlotData; rev: number }): void {
  const box = loadWorldLink()?.box ?? '';
  playElsewhere(loaded.data, box, id);
  const written = asData(docTextFromSlotData(loaded.data));
  saveBase({ id, rev: loaded.rev, data: written ?? loaded.data });
}

/** Wechselt in eine geteilte Welt. Vorher muss die jetzige sicher sein. */
export async function playShared(id: string): Promise<boolean> {
  const entry = loadSharedList()[id];
  if (!entry || entry.gone) return false;
  const loaded = await load(id, entry.key);
  if (!loaded) return false;
  window.localStorage.removeItem(WORLD_RESET_KEY);
  apply(id, loaded);
  return true;
}

export async function viewShared(id: string): Promise<SharedWorldView | null> {
  const entry = loadSharedList()[id];
  if (!entry) return null;
  const reply = await sharedRequest(id, { action: 'view', key: entry.key });
  if (reply?.status === 404) forget(id);
  return reply?.ok ? (reply.value.shared as SharedWorldView) : null;
}

export async function inviteToShared(id: string): Promise<string | null> {
  const entry = loadSharedList()[id];
  const reply = entry ? await sharedRequest(id, { action: 'invite', key: entry.key }) : null;
  return reply?.ok && typeof reply.value.invite === 'string' ? inviteLink(id, reply.value.invite) : null;
}

export async function removeFromShared(id: string, member: string): Promise<boolean> {
  const entry = loadSharedList()[id];
  return Boolean(entry && (await sharedRequest(id, { action: 'remove', key: entry.key, member }))?.ok);
}

/** Verlassen; für die Besitzerin oder den Besitzer endet damit die Freigabe. `false`: Server nicht erreicht. */
export async function leaveShared(id: string): Promise<boolean> {
  const entry = loadSharedList()[id];
  if (!entry) return true;
  const reply = await sharedRequest(id, { action: 'leave', key: entry.key });
  if (!reply || (!reply.ok && reply.status !== 404)) return false;
  forget(id);
  if (activeShared() === id) detach();
  await pullSharedList();
  return true;
}

/** Beim Löschen des Passes: alle verlassen, eigene Freigaben beenden. */
export async function leaveAllShared(): Promise<boolean> {
  await pullSharedList();
  let all = true;
  for (const [id, entry] of Object.entries(loadSharedList())) if (!entry.gone && !(await leaveShared(id))) all = false;
  return all;
}
