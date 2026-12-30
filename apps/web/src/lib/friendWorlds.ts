import { FRIEND_KEY, FRIENDS_ID, type FriendView } from '@brett-und-blatt/werkort/friends';
import { addToPassBlock } from '@brett-und-blatt/ui/sync';
import { cityRequest, friendWorldCreate } from './cityWork';
import { newToken, type GroupAnswer } from './groupLive';
import { passBook } from './passes';
import { passServer } from './playerPass';
import { storage } from './storage';

/*
 * Private Welten mit Freunden (#2577, Schalter `freundeswelt`): zu welchen dieser Pass gehört und die Aufrufe am Server. Rechte in
 * `packages/werkort/src/friends.ts`; gebaut wird darin wie in einer Klassenstadt (`cityWork.ts`).
 */

/** Reist mit dem Pass (Block `freundeswelten`), damit ein zweites Gerät dieselbe Person ist. */
export const FRIEND_WORLDS_KEY = 'brett-und-blatt:freundeswelten';

export interface FriendWorldEntry {
  key: string;
  /** Verlassen: bleibt als Vermerk, damit ein anderes Gerät sie nicht wiederbringt. */
  gone?: boolean;
}
export type FriendWorldList = Record<string, FriendWorldEntry>;

/** Mehr als so viele, samt verlassener, merkt sich ein Pass nicht. */
const MAX_WORLDS = 64;

export function sanitizeFriendWorlds(raw: unknown): FriendWorldList {
  const out: FriendWorldList = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, Partial<FriendWorldEntry> | null>).slice(0, MAX_WORLDS)) {
    if (!FRIENDS_ID.test(id) || !value || typeof value.key !== 'string' || !FRIEND_KEY.test(value.key)) continue;
    out[id] = { key: value.key, ...(value.gone ? { gone: true } : {}) };
  }
  return out;
}

/** „Verlassen“ gewinnt gegen denselben Schlüssel; wer neu beitritt, bekommt einen neuen. */
export function mergeFriendWorlds(a: FriendWorldList, b: FriendWorldList): FriendWorldList {
  const out: FriendWorldList = { ...a };
  for (const [id, entry] of Object.entries(b)) {
    const known = out[id];
    if (!known) out[id] = entry;
    else if (known.key === entry.key) out[id] = known.gone ? known : entry;
    else if (Boolean(known.gone) === Boolean(entry.gone) ? entry.key < known.key : known.gone) out[id] = entry;
  }
  return Object.fromEntries(Object.entries(out).sort(([x], [y]) => (x < y ? -1 : 1)));
}

export const sameFriendWorlds = (a: FriendWorldList, b: FriendWorldList): boolean => JSON.stringify(mergeFriendWorlds(a, {})) === JSON.stringify(mergeFriendWorlds(b, {}));

export function loadFriendWorlds(): FriendWorldList {
  try {
    return sanitizeFriendWorlds(JSON.parse(window.localStorage.getItem(FRIEND_WORLDS_KEY) ?? 'null'));
  } catch {
    return {};
  }
}
export const saveFriendWorlds = (list: FriendWorldList): void => window.localStorage.setItem(FRIEND_WORLDS_KEY, JSON.stringify(list));

/** Kennungen der Welten, in denen dieser Pass mitbaut. */
export const friendWorldIds = (): string[] => Object.entries(loadFriendWorlds()).filter(([, { gone }]) => !gone).map(([id]) => id);

/** `null`: gehört nicht dazu. */
export function friendWorldKey(id: string): string | null {
  const entry = loadFriendWorlds()[id];
  return entry && !entry.gone ? entry.key : null;
}

export async function pullFriendWorlds(): Promise<void> {
  const passKey = storage.loadPassKey();
  if (!passKey || !passServer() || passBook.activeIsGuest()) return;
  const active = passBook.activeId();
  try {
    await addToPassBlock<FriendWorldList>(
      passKey,
      {
        name: 'freundeswelten',
        value: loadFriendWorlds(),
        sanitize: sanitizeFriendWorlds,
        merge: (remote, local) => {
          const merged = mergeFriendWorlds(remote, local);
          if (passBook.activeId() === active) saveFriendWorlds(merged);
          return merged;
        },
        same: sameFriendWorlds,
      },
      passServer,
    );
  } catch {
    // Der nächste Abgleich versucht es wieder.
  }
}

async function remember(id: string, entry: FriendWorldEntry): Promise<void> {
  saveFriendWorlds({ ...loadFriendWorlds(), [id]: entry });
  await pullFriendWorlds();
}

/** Eine Aktion als Mitglied; `null`: Diese Welt kennt der Pass nicht, oder es gab keine Verbindung. */
export async function friendWorldAction(id: string, action: string, more: Record<string, unknown> = {}): Promise<GroupAnswer | null> {
  const key = friendWorldKey(id);
  return key ? cityRequest({ freunde: id }, key, action, more) : null;
}

/** `false`: Server nicht erreicht. */
export async function createFriendWorld(name: string): Promise<boolean> {
  const key = newToken();
  const answer = await friendWorldCreate(key, name);
  const id = answer?.ok ? answer.value.id : null;
  if (typeof id !== 'string') return false;
  await remember(id, { key });
  return true;
}

const INVITE = /([0-9a-f]{32})\.([0-9a-f]{32})/;
export const friendInviteCode = (id: string, invite: string): string => `${id}.${invite}`;

/** Aus einem eingefügten Link oder Code. */
export function parseFriendInvite(text: string): { id: string; invite: string } | null {
  const match = INVITE.exec(text.trim());
  return match ? { id: match[1]!, invite: match[2]! } : null;
}

/** `full`: Es passt niemand mehr hinein. `expired`: Der Link gilt nicht (mehr). */
export async function joinFriendWorld(text: string, name: string): Promise<'ok' | 'code' | 'full' | 'expired' | 'offline'> {
  const parsed = parseFriendInvite(text);
  if (!parsed) return 'code';
  const { id, invite } = parsed;
  await pullFriendWorlds();
  const key = friendWorldKey(id) ?? newToken();
  const answer = await cityRequest({ freunde: id }, key, 'join', { name, invite });
  if (!answer || answer.status >= 500 || answer.status === 429) return 'offline';
  if (!answer.ok) return answer.value.error === 'full' ? 'full' : 'expired';
  await remember(id, { key });
  return 'ok';
}

export const friendViewIn = (answer: GroupAnswer | null): FriendView | null => (answer?.ok ? ((answer.value.circle as FriendView | undefined) ?? null) : null);

/** Verlässt die Welt; Beutel und Werkzeug dort werden sofort gelöscht. `false`: Server nicht erreicht. */
export async function leaveFriendWorld(id: string): Promise<boolean> {
  const key = friendWorldKey(id);
  if (!key) return true;
  const answer = await cityRequest({ freunde: id }, key, 'leave');
  // 403: schon herausgenommen, oder die Welt gibt es nicht mehr.
  if (!answer || (!answer.ok && answer.status !== 403)) return false;
  await remember(id, { key, gone: true });
  return true;
}

/** Beim Löschen des Passes. */
export async function leaveAllFriendWorlds(): Promise<boolean> {
  await pullFriendWorlds();
  let all = true;
  for (const id of friendWorldIds()) if (!(await leaveFriendWorld(id))) all = false;
  return all;
}
