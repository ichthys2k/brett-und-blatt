/** Freunde und Anwesenheit (#1120): Liste, Zettel, Anwesenheit und Verschlüsselung. */
import { describe, expect, it } from 'vitest';
import { FRIEND_SLOT_PATTERN } from '@brett-und-blatt/online';
import { INVITE_TTL_MS, PRESENCE_FRESH_MS, inviteOf, followMode, mergeFriends, presenceOf, presenceText, sanitizeFriends, sanitizeNote, type Friend, type Note } from '../src/lib/friendsCore';
import { friendKeys, newFriendId, newFriendSecret, openNote, sealNote } from '../src/lib/friendsCrypto';

const secret = 'A'.repeat(43);
const friend = (over: Partial<Friend> = {}): Friend => ({ id: 'abcdefgh', secret, side: 'a', name: 'Lena', avatar: '🦊', since: 1, changed: 1, ...over });

describe('Freundesliste', () => {
  it('verwirft Kaputtes und säubert Namen', () => {
    const list = sanitizeFriends([friend({ name: '<b>Lena</b>' }), { id: 'x', secret }, friend({ id: 'zweiter1', secret: 'kurz' }), 7]);
    expect(list).toHaveLength(1);
    expect(list[0]!.name).toBe('bLena/b');
  });

  it('beim Abgleich gilt die jüngere Änderung, auch ein Löschvermerk', () => {
    const merged = mergeFriends([friend({ changed: 5, deleted: true })], [friend({ changed: 3 })]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.deleted).toBe(true);
    expect(mergeFriends([friend({ changed: 2, deleted: true })], [friend({ changed: 4 })])[0]!.deleted).toBeUndefined();
  });
});

describe('Zettel und Anwesenheit', () => {
  const note = (presence: Note['presence'], at = 1000): Note => ({ v: 1, name: 'Lena', avatar: '🦊', at, ...(presence ? { presence } : {}) });

  it('prüft Zettel: nur bekannte Orte, Raumcodes nur bei Räumen', () => {
    expect(sanitizeNote({ v: 2, name: 'x', at: 1 })).toBeNull();
    const ok = sanitizeNote({ v: 1, name: 'Lena', avatar: '🦊', at: 1, presence: { where: 'raum', code: '🐶🐱🦊🐻', game: 'Schach', open: true } });
    expect(ok?.presence).toEqual({ where: 'raum', code: '🐶🐱🦊🐻', game: 'Schach', open: true });
    expect(sanitizeNote({ v: 1, name: 'x', at: 1, presence: { where: 'partie', code: '🐶🐱🦊🐻' } })?.presence).toEqual({ where: 'partie' });
    expect(sanitizeNote({ v: 1, name: 'x', at: 1, presence: { where: 'irgendwo' } })?.presence).toBeUndefined();
    expect(sanitizeNote({ v: 1, name: 'x', at: 1, presence: { where: 'raum', code: 'javascript:' } })?.presence).toEqual({ where: 'raum' });
  });

  it('Anwesenheit gilt nur, solange der Zettel frisch ist', () => {
    const n = note({ where: 'partie', game: 'Schach' }, 0);
    expect(presenceOf(n, PRESENCE_FRESH_MS - 1)).not.toBeNull();
    expect(presenceOf(n, PRESENCE_FRESH_MS)).toBeNull();
    expect(presenceText(n, 10)).toBe('spielt Schach');
    expect(presenceText(n, PRESENCE_FRESH_MS + 1)).toBe('nicht sichtbar');
    expect(presenceText(note(undefined), 1000)).toBe('nicht sichtbar');
    expect(presenceText(note({ where: 'online' }), 1000)).toBe('online');
    expect(presenceText(note({ where: 'raum', game: 'Skat' }), 1000)).toBe('wartet am Tisch auf Skat');
  });

  it('nachkommen: öffentlich direkt, privat nur mit Anklopfen, ohne Raum gar nicht', () => {
    expect(followMode(note({ where: 'raum', code: '🐶🐱🦊🐻', open: true }), 1000)).toBe('direct');
    expect(followMode(note({ where: 'raum', code: '🐶🐱🦊🐻' }), 1000)).toBe('knock');
    expect(followMode(note({ where: 'taverne', code: '🐶🐱🦊🐻' }), 1000)).toBe('direct');
    expect(followMode(note({ where: 'partie', game: 'Schach' }), 1000)).toBeNull();
    expect(followMode(note({ where: 'raum', code: '🐶🐱🦊🐻', open: true }, 0), PRESENCE_FRESH_MS)).toBeNull();
  });
});

describe('Verschlüsselung der Freunde', () => {
  it('leitet je Seite ein eigenes, festes Fach ab', async () => {
    const s = newFriendSecret();
    const a = await friendKeys(s);
    const b = await friendKeys(s);
    expect(a.slots).toEqual(b.slots);
    expect(a.slots.a).not.toBe(a.slots.b);
    expect(a.slots.a).toMatch(FRIEND_SLOT_PATTERN);
    expect((await friendKeys(newFriendSecret())).slots.a).not.toBe(a.slots.a);
    expect(newFriendId()).toMatch(/^[a-z0-9]{10}$/);
  });

  it('ein Zettel öffnet sich nur mit dem richtigen Geheimnis und als die richtige Seite', async () => {
    const s = newFriendSecret();
    const { key } = await friendKeys(s);
    const sealed = await sealNote(key, 'a', { v: 1, name: 'Lena' });
    expect(sealed).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(await openNote(key, 'a', sealed)).toEqual({ v: 1, name: 'Lena' });
    expect(await openNote(key, 'b', sealed)).toBeNull();
    expect(await openNote((await friendKeys(newFriendSecret())).key, 'a', sealed)).toBeNull();
    expect(await openNote(key, 'a', 'kaputt')).toBeNull();
  });
});

describe('Einladungen an einen Tisch', () => {
  const base = { v: 1, name: 'Lena', avatar: '🦊', at: 1000 };

  it('nimmt nur Raumcode, Spiel-id und Zeit, keinen Freitext', () => {
    const ok = sanitizeNote({ ...base, invite: { code: '🐶🐱🦊🐻', game: 'skat', at: 1000, text: 'Komm!' } });
    expect(ok?.invite).toEqual({ code: '🐶🐱🦊🐻', game: 'skat', at: 1000 });
    expect(sanitizeNote({ ...base, invite: { code: '🐶🐱🦊🐻', game: 'Ruf mich an!', at: 1 } })?.invite).toEqual({ code: '🐶🐱🦊🐻', at: 1 });
    expect(sanitizeNote({ ...base, invite: { code: 'javascript:', at: 1 } })?.invite).toBeUndefined();
  });

  it('verfällt, auch bei Zeiten aus der Zukunft', () => {
    const note = sanitizeNote({ ...base, invite: { code: '🐶🐱🦊🐻', at: 10 * INVITE_TTL_MS } });
    expect(inviteOf(note, 10 * INVITE_TTL_MS + 1000)).not.toBeNull();
    expect(inviteOf(note, 11 * INVITE_TTL_MS)).toBeNull();
    expect(inviteOf(note, 0)).toBeNull();
  });
});
