import type { GroupCard, GroupView } from '@brett-und-blatt/werkort/group';
import { addToPassBlock } from '@brett-und-blatt/ui/sync';
import { passBook } from './passes';
import { passServer } from './playerPass';
import { GAME_SERVER } from './server';
import { storage } from './storage';

/*
 * Gruppen im Aufbauspiel (#2577, Schalter `aufbau-gruppen`): zu welchen dieser Pass gehört und die Aufrufe am Server. Regeln in
 * `packages/werkort/src/group.ts`; am Werkort einer Gruppe baut `groupLive.ts`.
 */

/** Reist mit dem Pass (Block `aufbau-gruppen`), damit ein zweites Gerät dieselbe Person ist. */
export const GROUPS_KEY = 'brett-und-blatt:aufbau-gruppen';

export interface GroupEntry {
  key: string;
  /** Eigene Kennung in der Gruppe, zugleich der Name des eigenen Werkorts dort. */
  you: string;
  /** Verlassen: bleibt als Vermerk, damit ein anderes Gerät sie nicht wiederbringt. */
  gone?: boolean;
}
export type GroupList = Record<string, GroupEntry>;

const TOKEN = /^[0-9a-f]{32}$/;
const MEMBER = /^[0-9a-f]{8}$/;

export function sanitizeGroups(raw: unknown): GroupList {
  const out: GroupList = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, Partial<GroupEntry> | null>).slice(0, 64)) {
    if (!TOKEN.test(id) || !value || typeof value.key !== 'string' || !TOKEN.test(value.key) || typeof value.you !== 'string' || !MEMBER.test(value.you)) continue;
    out[id] = { key: value.key, you: value.you, ...(value.gone ? { gone: true } : {}) };
  }
  return out;
}

/** „Verlassen“ gewinnt gegen denselben Schlüssel; wer neu beitritt, bekommt einen neuen. */
export function mergeGroups(a: GroupList, b: GroupList): GroupList {
  const out: GroupList = { ...a };
  for (const [id, entry] of Object.entries(b)) {
    const known = out[id];
    if (!known) out[id] = entry;
    else if (known.key === entry.key) out[id] = known.gone ? known : entry;
    else if (Boolean(known.gone) === Boolean(entry.gone) ? entry.key < known.key : known.gone) out[id] = entry;
  }
  return Object.fromEntries(Object.entries(out).sort(([x], [y]) => (x < y ? -1 : 1)));
}

export const sameGroups = (a: GroupList, b: GroupList): boolean => JSON.stringify(mergeGroups(a, {})) === JSON.stringify(mergeGroups(b, {}));

export function loadGroups(): GroupList {
  try {
    return sanitizeGroups(JSON.parse(window.localStorage.getItem(GROUPS_KEY) ?? 'null'));
  } catch {
    return {};
  }
}
export const saveGroups = (list: GroupList): void => window.localStorage.setItem(GROUPS_KEY, JSON.stringify(list));

export async function pullGroups(): Promise<void> {
  const passKey = storage.loadPassKey();
  if (!passKey || !passServer() || passBook.activeIsGuest()) return;
  const active = passBook.activeId();
  try {
    await addToPassBlock<GroupList>(
      passKey,
      {
        name: 'aufbau-gruppen',
        value: loadGroups(),
        sanitize: sanitizeGroups,
        merge: (remote, local) => {
          const merged = mergeGroups(remote, local);
          if (passBook.activeId() === active) saveGroups(merged);
          return merged;
        },
        same: sameGroups,
      },
      passServer,
    );
  } catch {
    // Der nächste Abgleich versucht es wieder.
  }
}

export interface GroupAnswer {
  ok: boolean;
  status: number;
  value: Record<string, unknown>;
}

/** `null`: keine Verbindung. */
export async function groupRequest(id: string | null, body: Record<string, unknown>): Promise<GroupAnswer | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(`${GAME_SERVER}/gruppen${id ? `/${id}` : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const value = (await response.json()) as Record<string, unknown>;
    return { ok: response.ok, status: response.status, value };
  } catch {
    return null;
  }
}

export const newToken = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

const viewIn = (answer: GroupAnswer | null): GroupView | null => (answer?.ok ? ((answer.value.group as GroupView | undefined) ?? null) : null);

/** Eine Aktion als Mitglied; `null`: Diese Gruppe kennt der Pass nicht, oder es gab keine Verbindung. */
export async function groupAction(id: string, action: string, more: Record<string, unknown> = {}): Promise<GroupAnswer | null> {
  const entry = loadGroups()[id];
  return entry && !entry.gone ? groupRequest(id, { key: entry.key, action, ...more }) : null;
}

export async function createGroup(name: string): Promise<{ id: string; group: GroupView } | null> {
  const key = newToken();
  const answer = await groupRequest(null, { key, name });
  const group = viewIn(answer);
  const id = answer?.value.id;
  if (!group || typeof id !== 'string') return null;
  saveGroups({ ...loadGroups(), [id]: { key, you: group.you } });
  await pullGroups();
  return { id, group };
}

const INVITE = /([0-9a-f]{32})\.([0-9a-f]{32})/;
export const groupInviteCode = (id: string, invite: string): string => `${id}.${invite}`;

/** Aus einem eingefügten Link oder Code. */
export function parseGroupInvite(text: string): { id: string; invite: string } | null {
  const match = INVITE.exec(text.trim());
  return match ? { id: match[1]!, invite: match[2]! } : null;
}

/** `full`: acht Personen. `expired`: Der Link gilt nicht (mehr). */
export async function joinGroup(text: string, name: string): Promise<{ id: string; group: GroupView } | 'code' | 'full' | 'expired' | 'offline'> {
  const parsed = parseGroupInvite(text);
  if (!parsed) return 'code';
  const { id, invite } = parsed;
  await pullGroups();
  const known = loadGroups()[id];
  // Mit dem alten Schlüssel gibt es nach dem Herausnehmen auch den alten Werkort wieder.
  const key = known && !known.gone ? known.key : newToken();
  const answer = await groupRequest(id, { action: 'join', key, name, invite });
  const group = viewIn(answer);
  if (!group) return !answer || answer.status >= 500 ? 'offline' : answer.status === 409 ? 'full' : 'expired';
  saveGroups({ ...loadGroups(), [id]: { key, you: group.you } });
  await pullGroups();
  return { id, group };
}

/** Klasse oder private Lobby, in der sich Gruppen zeigen. */
export interface GroupCircle {
  circle: 'class' | 'room';
  code: string;
}
export type CircleGroupEntry = GroupCard & { id: string };

const circleRequest = (at: GroupCircle, action: string, more: Record<string, unknown> = {}) => groupRequest('kreis', { ...at, token: storage.deviceToken(), action, ...more });

/** `null`: nicht zu erreichen, oder dieses Gerät gehört nicht dazu. */
export async function circleGroups(at: GroupCircle): Promise<CircleGroupEntry[] | null> {
  const answer = await circleRequest(at, 'list');
  return answer?.ok ? (answer.value.groups as CircleGroupEntry[]) : null;
}

/** Zeigt eine eigene Gruppe in der Klasse oder Lobby. `many`: Dort sind schon zu viele. */
export async function showGroup(at: GroupCircle, id: string): Promise<'ok' | 'many' | 'offline'> {
  const answer = await circleRequest(at, 'show', { id, key: loadGroups()[id]?.key });
  return answer?.ok ? 'ok' : answer?.value.error === 'many' ? 'many' : 'offline';
}

/** Beitreten ohne Link. `full`: acht Personen. `closed`: Die Leitung lässt gerade niemanden ohne Link herein. */
export async function joinCircleGroup(at: GroupCircle, id: string, name: string): Promise<'ok' | 'full' | 'closed' | 'offline'> {
  await pullGroups();
  const known = loadGroups()[id];
  const key = known && !known.gone ? known.key : newToken();
  const answer = await circleRequest(at, 'join', { id, key, name });
  const group = viewIn(answer);
  if (!group) return !answer || answer.status >= 500 ? 'offline' : answer.status === 409 ? 'full' : 'closed';
  saveGroups({ ...loadGroups(), [id]: { key, you: group.you } });
  await pullGroups();
  return 'ok';
}

const SEEN_KEY = 'brett-und-blatt:aufbau-gruppen-seite';
/**
 * Vorerst gibt es die Gruppen nur über einen Link (Cornelius, 29.12.2026): Klasse und Lobby zeigen sie erst auf Geräten, die die
 * Seite der Gruppen einmal geöffnet haben.
 */
export const groupsKnownHere = (): boolean => window.localStorage.getItem(SEEN_KEY) === '1';
export const rememberGroupsPage = (): void => window.localStorage.setItem(SEEN_KEY, '1');

/** Verlässt die Gruppe; der eigene Werkort dort wird sofort gelöscht. `false`: Server nicht erreicht. */
export async function leaveGroup(id: string): Promise<boolean> {
  const entry = loadGroups()[id];
  if (!entry || entry.gone) return true;
  const answer = await groupRequest(id, { key: entry.key, action: 'leave' });
  if (!answer || (!answer.ok && answer.status !== 404)) return false;
  saveGroups({ ...loadGroups(), [id]: { ...entry, gone: true } });
  await pullGroups();
  return true;
}

/** Beim Löschen des Passes. */
export async function leaveAllGroups(): Promise<boolean> {
  await pullGroups();
  let all = true;
  for (const [id, entry] of Object.entries(loadGroups())) if (!entry.gone && !(await leaveGroup(id))) all = false;
  return all;
}
