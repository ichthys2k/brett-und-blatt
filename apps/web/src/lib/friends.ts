/*
 * Freunde und Anwesenheit (#1120), Browser-Seite: Freundesliste im Pass, Freundescode über den Kopplungsweg,
 * verschlüsselte Zettel in den Fächern des Servers und die eigene Anwesenheit (nur wenn eingeschaltet, Standard aus).
 * Reine Logik in `friendsCore.ts`, Verschlüsselung in `friendsCrypto.ts`.
 *
 * Freundescode: Das zeigende Gerät legt einen Kopplungsvorgang an (Gerätename „Freundschaft“, nichts Persönliches).
 * Das andere tritt bei; beide sehen dasselbe Prüfbild. Das zeigende Gerät bestätigt und legt das neue gemeinsame
 * Geheimnis samt Namen verschlüsselt in den Umschlag; das andere holt ihn ab. Danach schreibt jede Seite ihren Zettel.
 */
import { registerPassBlock } from '@brett-und-blatt/ui/sync';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { activeFriends, FRIEND_DEVICE, FRIEND_MAX, INVITE_TTL_MS, PRESENCE_EVERY_MS, mergeFriends, sameFriends, sanitizeFriends, sanitizeNote, type Friend, type Invite, type Note, type Presence } from './friendsCore';
import { forgetRing, ringFriend, syncFriendPush } from './friendsPush';
import { friendKeys, newFriendId, newFriendSecret, openNote, sealNote } from './friendsCrypto';
import { GAME_SERVER } from './online';
import { onPushSubscriptionChange } from './push';
import { joinPairing, openPairingPayload, pollPairing, sendPairingPayload, sessionCheck, startPairing, PairingError, type PairingSession } from './pairing';
import { passSyncSoon } from './playerPass';
import { inviteFor } from './roomInvite';
import { storage } from './storage';
import { loadRankBook, rankTotal, sharesRankWithFriends } from './tafelRank';
import { pollWhileVisible } from './pollVisible';

export const FRIENDS_KEY = 'brett-und-blatt:freunde';
export const PRESENCE_KEY = 'brett-und-blatt:anwesenheit';
/** Verschickte Einladungen (Freundes-Kennung → Einladung), je Pass, nur auf diesem Gerät. */
export const INVITES_KEY = 'brett-und-blatt:einladungen';

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Speicher gesperrt.
  }
};

let cachedRaw: string | null | undefined;
let cachedList: Friend[] = [];
/** Alle Einträge samt Löschvermerken. */
export function loadFriends(): Friend[] {
  const raw = read(FRIENDS_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedList = sanitizeFriends(JSON.parse(raw ?? '[]'));
    } catch {
      cachedList = [];
    }
  }
  return cachedList;
}

function saveFriends(list: Friend[], sync = true): void {
  write(FRIENDS_KEY, JSON.stringify(sanitizeFriends(list)));
  emit();
  if (sync) passSyncSoon();
}

/** Die Freunde ohne Löschvermerke, für Anzeigen. */
export const useFriends = (): Friend[] => {
  useSyncExternalStore(subscribe, () => read(FRIENDS_KEY));
  return activeFriends(loadFriends());
};

/** Anwesenheit zeigen? Standard aus (Entscheidung Cornelius, #1120). */
export const isPresenceOn = (): boolean => read(PRESENCE_KEY) === 'an';
export function setPresenceOn(on: boolean): void {
  write(PRESENCE_KEY, on ? 'an' : 'aus');
  emit();
  passSyncSoon();
  void publishNow();
}
export const usePresenceOn = (): boolean => useSyncExternalStore(subscribe, isPresenceOn);

let registered = false;
/** Block „freunde“ des Spielerpasses: die Freundesliste wandert mit dem Pass. */
export function registerFriendsPassBlock(): void {
  if (registered) return;
  registered = true;
  registerPassBlock<Friend[]>({
    name: 'freunde',
    read: () => loadFriends(),
    write: (list) => {
      saveFriends(list, false);
      void publishNow();
    },
    sanitize: sanitizeFriends,
    merge: mergeFriends,
    same: sameFriends,
  });
}

// ---------------------------------------------------------------------------
// Fächer auf dem Server

async function call(path: string, init: RequestInit): Promise<Response | null> {
  if (!GAME_SERVER) return null;
  try {
    return await fetch(`${GAME_SERVER}${path}`, { ...init, headers: { 'Content-Type': 'application/json' } });
  } catch {
    return null;
  }
}

const own = (f: Friend) => f.side;
const other = (f: Friend): 'a' | 'b' => (f.side === 'a' ? 'b' : 'a');

/** Was die eigene Seite gerade zeigt (`setOwnPresence`); nur verwendet, wenn die Anwesenheit eingeschaltet ist. */
let ownPresence: Presence = { where: 'online' };
let lastPublished = '';

/** Bildschirme melden, wo man ist (Raum, Partie); null = nur online. */
export function setOwnPresence(presence: Presence | null): void {
  const next = presence ?? { where: 'online' as const };
  if (JSON.stringify(next) === JSON.stringify(ownPresence)) return;
  ownPresence = next;
  void publishNow();
}

/** Noch gültige verschickte Einladungen. */
function sentInvites(now = Date.now()): Record<string, Invite> {
  try {
    const all = JSON.parse(read(INVITES_KEY) ?? '{}') as Record<string, Invite>;
    return Object.fromEntries(Object.entries(all).filter(([, invite]) => now - invite.at < INVITE_TTL_MS));
  } catch {
    return {};
  }
}

/** Ist dieser Freund an diesen Tisch eingeladen (und die Einladung noch gültig)? */
export const isInvited = (friendId: string, code: string): boolean => sentInvites()[friendId]?.code === code;

/** Freund an einen Tisch einladen: kommt nur in den verschlüsselten Zettel an ihn. `false`: nicht angekommen. */
export async function inviteFriend(friendId: string, code: string, game?: string): Promise<boolean> {
  const key = inviteFor(code);
  write(INVITES_KEY, JSON.stringify({ ...sentInvites(), [friendId]: { code, at: Date.now(), ...(game ? { game } : {}), ...(key ? { key } : {}) } satisfies Invite }));
  const sent = await publishNow(true);
  const friend = activeFriends(loadFriends()).find((f) => f.id === friendId);
  if (sent && friend) void ringFriend(friend);
  emit();
  return sent;
}

/** Eigenen Zettel an alle Freunde schreiben (Name und Bild immer, Anwesenheit nur, wenn eingeschaltet). */
export async function publishNow(force = false): Promise<boolean> {
  const friends = activeFriends(loadFriends());
  if (friends.length === 0 || typeof document === 'undefined') return false;
  const profile = storage.loadProfile();
  const visible = isPresenceOn() && document.visibilityState !== 'hidden';
  const note: Note = { v: 1, name: profile?.name ?? 'Gast', avatar: profile?.avatar ?? '🙂', at: Date.now(), ...(visible ? { presence: ownPresence } : {}) };
  const rank = sharesRankWithFriends() ? rankTotal(loadRankBook()) : null;
  if (rank && rank.games > 0) note.rank = rank;
  const invites = sentInvites();
  const fingerprint = JSON.stringify({ ...note, at: 0, friends: friends.map((f) => f.id), invites });
  // Ohne Anwesenheit reicht ein Zettel, solange sich nichts ändert; mit Anwesenheit hält die Minute ihn frisch.
  if (!force && !visible && fingerprint === lastPublished) return true;
  lastPublished = fingerprint;
  const sent = await Promise.all(
    friends.map(async (f) => {
      const keys = await friendKeys(f.secret);
      const invite = invites[f.id];
      const data = await sealNote(keys.key, own(f), invite ? { ...note, invite } : note);
      const response = await call(`/freunde/${keys.slots[own(f)]}`, { method: 'PUT', body: JSON.stringify({ data }) });
      return response?.ok === true;
    }),
  );
  return sent.every(Boolean);
}

/** Zettel der Freunde lesen (Kennung des Freundes → Zettel); Namen und Bilder in der Liste nachführen. */
export async function readNotes(): Promise<Map<string, Note>> {
  const friends = activeFriends(loadFriends());
  const out = new Map<string, Note>();
  if (friends.length === 0) return out;
  const keyed = await Promise.all(friends.map(async (f) => ({ f, keys: await friendKeys(f.secret) })));
  const response = await call('/freunde/lesen', { method: 'POST', body: JSON.stringify({ slots: keyed.map(({ f, keys }) => keys.slots[other(f)]) }) });
  if (!response?.ok) return out;
  const { found } = (await response.json().catch(() => ({}))) as { found?: Record<string, { data: string }> };
  let renamed = false;
  const list = loadFriends();
  for (const { f, keys } of keyed) {
    const entry = found?.[keys.slots[other(f)]];
    if (!entry) continue;
    const note = sanitizeNote(await openNote(keys.key, other(f), entry.data));
    if (!note) continue;
    out.set(f.id, note);
    if (note.name !== f.name || note.avatar !== f.avatar) {
      const i = list.findIndex((x) => x.id === f.id);
      if (i >= 0) list[i] = { ...list[i]!, name: note.name, avatar: note.avatar };
      renamed = true;
    }
  }
  // Namen ändern nicht `changed` (der Zettel ist die Quelle), damit zwei Geräte sich nicht gegenseitig überschreiben.
  if (renamed) saveFriends(list, false);
  return out;
}

/** Zettel der Freunde, alle 30 s neu gelesen, solange die Seite sichtbar ist. */
export function useFriendNotes(): { notes: Map<string, Note>; refresh: () => void } {
  const [notes, setNotes] = useState<Map<string, Note>>(new Map());
  const [tick, setTick] = useState(0);
  const friends = useFriends();
  const ids = friends.map((f) => f.id).join();
  useEffect(() => {
    let alive = true;
    const load = () => void readNotes().then((n) => alive && setNotes(n));
    load();
    const stop = pollWhileVisible(load, 45_000);
    return () => {
      alive = false;
      stop();
    };
  }, [ids, tick]);
  return { notes, refresh: () => setTick((t) => t + 1) };
}

/** Hält den eigenen Zettel frisch (einmal in der App einhängen). */
export function useFriendsPublisher(): void {
  const on = usePresenceOn();
  const friends = useFriends();
  const count = friends.length;
  // Mitteilung bei Einladungen (#2383): Abo beim Öffnen neu melden (sonst verfällt es) bzw. Abmeldung nachholen.
  useEffect(() => {
    void syncFriendPush(loadFriends());
    return onPushSubscriptionChange(() => void syncFriendPush(loadFriends()));
  }, [count]);
  useEffect(() => {
    if (count === 0) return;
    void publishNow();
    if (!on) return;
    const timer = window.setInterval(() => void publishNow(), PRESENCE_EVERY_MS);
    const visibility = () => void publishNow(true);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [on, count]);
}

// ---------------------------------------------------------------------------
// Freundescode

interface FriendPayload {
  kind: 'freund';
  v: 1;
  secret: string;
  name: string;
  avatar: string;
}

export class FriendError extends Error {}

function addFriend(secret: string, side: 'a' | 'b', name: string, avatar: string): Friend {
  const list = loadFriends();
  if (activeFriends(list).length >= FRIEND_MAX) throw new FriendError(`Mehr als ${FRIEND_MAX} Freunde gehen nicht.`);
  const now = Date.now();
  const friend: Friend = { id: newFriendId(), secret, side, name, avatar, since: now, changed: now };
  saveFriends([...list, friend]);
  void publishNow(true);
  return friend;
}

/** Freundescode zeigen: neuer Vorgang (drei Minuten gültig). */
export function startFriendCode(): Promise<PairingSession> {
  return startPairing('give', FRIEND_DEVICE);
}

/** Freundescode eingeben. */
export function enterFriendCode(code: string): Promise<PairingSession> {
  return joinPairing(code, FRIEND_DEVICE, FRIEND_DEVICE);
}

export { pollPairing as pollFriendCode, sessionCheck as friendCodeCheck };

/** Das zeigende Gerät bestätigt (gleiches Prüfbild): Geheimnis erzeugen, verschlüsselt übergeben, Freund eintragen. */
export async function confirmFriendCode(session: PairingSession): Promise<Friend> {
  const secret = newFriendSecret();
  const profile = storage.loadProfile();
  await sendPairingPayload(session, { kind: 'freund', v: 1, secret, name: profile?.name ?? 'Gast', avatar: profile?.avatar ?? '🙂' } satisfies FriendPayload);
  return addFriend(secret, 'a', 'Neuer Freund', '🙂');
}

/** Das eingebende Gerät nimmt den Umschlag an. */
export async function acceptFriendEnvelope(session: PairingSession, envelope: string): Promise<Friend> {
  const payload = (await openPairingPayload(session, envelope)) as Partial<FriendPayload> | null;
  if (!payload || payload.kind !== 'freund' || payload.v !== 1 || typeof payload.secret !== 'string') throw new FriendError('Der Freundescode passte nicht. Bitte noch einmal versuchen.');
  const friend = sanitizeFriends([{ id: 'probe12345', secret: payload.secret, side: 'b', name: payload.name, avatar: payload.avatar, since: 0, changed: 0 }])[0];
  if (!friend) throw new FriendError('Der Freundescode passte nicht.');
  if (activeFriends(loadFriends()).some((f) => f.secret === friend.secret)) throw new FriendError('Ihr seid schon befreundet.');
  return addFriend(friend.secret, 'b', friend.name, friend.avatar);
}

/** Freund entfernen: Löschvermerk (wandert mit dem Pass) und eigenes Fach leeren. `false`: Der Server hat es nicht erfahren. */
export async function removeFriend(id: string): Promise<boolean> {
  const list = loadFriends();
  const friend = list.find((f) => f.id === id);
  if (!friend) return true;
  saveFriends(list.map((f) => (f.id === id ? { ...f, deleted: true as const, changed: Date.now() } : f)));
  const keys = await friendKeys(friend.secret);
  const response = await call(`/freunde/${keys.slots[own(friend)]}`, { method: 'DELETE' });
  await forgetRing(friend);
  return !GAME_SERVER || response?.ok === true;
}

export { PairingError };
export type { PairingSession };
