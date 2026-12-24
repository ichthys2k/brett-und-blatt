/** Mitteilung bei Freundes-Einladungen (#2383): ohne Schalter geht nichts an den Server. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_FEATURES, NO_FEATURES } from '@brett-und-blatt/online';
import { setFeaturesForTest } from '../src/lib/features';
import type { Friend } from '../src/lib/friendsCore';
import { friendKeys } from '../src/lib/friendsCrypto';
import { FRIEND_PUSH_KEY, enableFriendPush, ringFriend, syncFriendPush } from '../src/lib/friendsPush';

const friend: Friend = { id: 'abcdefgh', secret: 'A'.repeat(43), side: 'a', name: 'Lena', avatar: '🦊', since: 1, changed: 1 };
const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));

beforeEach(() => {
  const data = new Map<string, string>();
  const localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('Schalter freunde-mitteilung', () => {
  it('aus: nicht einschaltbar, nichts wird gemeldet oder geklingelt', async () => {
    setFeaturesForTest(NO_FEATURES);
    expect(await enableFriendPush([friend])).toEqual({ ok: false, reason: 'unavailable' });
    window.localStorage.setItem(FRIEND_PUSH_KEY, 'an');
    await syncFriendPush([friend]);
    await ringFriend(friend);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('an: geklingelt wird unter der Kennung des Freundes, ohne Inhalt', async () => {
    setFeaturesForTest(ALL_FEATURES);
    await ringFriend(friend);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url.endsWith(`/freunde/klingel/${(await friendKeys(friend.secret)).rings.b}`)).toBe(true);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeUndefined();
  });

  it('Testliste: nur mit gelisteter Klasse, und nur ihr Code geht mit', async () => {
    window.localStorage.setItem('brett-und-blatt:klassen', JSON.stringify([{ code: '🦊🍀', name: 'Test', role: 'leader' }, { code: '🐢🌙', name: 'Andere', role: 'leader' }]));
    // Die allgemeine Liste (z. B. für blatt-abgabe) schaltet die Mitteilung nicht ein.
    setFeaturesForTest(NO_FEATURES, new Set(['🦊🍀', '🐢🌙']));
    await ringFriend(friend);
    expect(fetchMock).not.toHaveBeenCalled();
    setFeaturesForTest(NO_FEATURES, new Set(['freunde-mitteilung|🦊🍀']));
    await ringFriend(friend);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ codes: ['🦊🍀'] });
  });
});
