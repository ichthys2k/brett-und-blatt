/*
 * Freunde in der VR-App (#1120, #1123): mit gekoppeltem Pass liest die VR-App die verschlüsselten Zettel der Freunde
 * (wer ist wo) und schreibt – nur wenn die Anwesenheit im Pass eingeschaltet ist – ihren eigenen (Taverne bzw. Raum).
 * Gleiche Fächer und Verschlüsselung wie die Web-App (`@brett-und-blatt/online/friends-*`).
 */
import type { RoomMessage } from '@brett-und-blatt/online';
import { PRESENCE_EVERY_MS, sanitizeNote, type Friend, type Note, type Presence } from '@brett-und-blatt/online/friends-core';
import { friendKeys, openNote, sealNote } from '@brett-und-blatt/online/friends-crypto';
import { useEffect, useState } from 'react';
import type { VrPass } from './vr-pass';

const other = (f: Friend): 'a' | 'b' => (f.side === 'a' ? 'b' : 'a');

/** Wo ich in der VR-App bin, als Anwesenheit für Freunde. */
export function vrPresence(room: RoomMessage | null, gameName: string | null): Presence {
  if (!room) return { where: 'online' };
  if (room.tavern) return { where: 'taverne', code: room.code };
  return { where: 'raum', code: room.code, ...(gameName ? { game: gameName } : {}), ...(room.lobby.isPublic ? { open: true } : {}), ...(room.phase !== 'lobby' ? { running: true } : {}) };
}

export async function readVrNotes(server: string, friends: Friend[]): Promise<Map<string, Note>> {
  const out = new Map<string, Note>();
  if (friends.length === 0) return out;
  const keyed = await Promise.all(friends.map(async (f) => ({ f, keys: await friendKeys(f.secret) })));
  const response = await fetch(`${server}/freunde/lesen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slots: keyed.map(({ f, keys }) => keys.slots[other(f)]) }) }).catch(() => null);
  if (!response?.ok) return out;
  const { found } = (await response.json().catch(() => ({}))) as { found?: Record<string, { data: string }> };
  for (const { f, keys } of keyed) {
    const entry = found?.[keys.slots[other(f)]];
    const note = entry ? sanitizeNote(await openNote(keys.key, other(f), entry.data)) : null;
    if (note) out.set(f.id, note);
  }
  return out;
}

export async function publishVrNote(server: string, pass: VrPass, presence: Presence): Promise<void> {
  const note: Note = { v: 1, name: pass.name, avatar: pass.avatar, at: Date.now(), ...(pass.presence ? { presence } : {}) };
  await Promise.all(
    pass.friends.map(async (f) => {
      const keys = await friendKeys(f.secret);
      await fetch(`${server}/freunde/${keys.slots[f.side]}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: await sealNote(keys.key, f.side, note) }) }).catch(() => null);
    }),
  );
}

/** Zettel der Freunde (alle 30 s) und – mit eingeschalteter Anwesenheit – den eigenen jede Minute. */
export function useVrFriends(server: string, pass: VrPass | null, presence: Presence): Map<string, Note> {
  const [notes, setNotes] = useState<Map<string, Note>>(new Map());
  const friendsKey = pass?.friends.map((f) => f.id).join() ?? '';
  useEffect(() => {
    if (!pass || pass.friends.length === 0) return setNotes(new Map());
    let alive = true;
    const load = () => void readVrNotes(server, pass.friends).then((n) => alive && setNotes(n));
    load();
    const id = window.setInterval(load, 30_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server, friendsKey]);
  const presenceKey = JSON.stringify(presence);
  useEffect(() => {
    if (!pass || pass.friends.length === 0 || !pass.presence) return;
    const publish = () => void publishVrNote(server, pass, presence);
    publish();
    const id = window.setInterval(publish, PRESENCE_EVERY_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server, friendsKey, pass?.presence, presenceKey]);
  return notes;
}
