import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* Klassen, die ein Kind vom Klassen-Login kennt, kommen in die Merkliste des Passes – aber nur, wenn es dort Mitglied ist. */

vi.mock('../src/lib/server', async (original) => ({ ...(await original<Record<string, unknown>>()), GAME_SERVER: 'http://test' }));

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: () => null, length: 0 }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true });
});
afterEach(() => vi.unstubAllGlobals());

const { rememberDeviceClassesOfMe, loadClasses } = await import('../src/lib/classes');

const view = (me: boolean) => ({ ok: true, json: async () => ({ view: { name: '6c', me: me ? { id: 'x' } : undefined, members: [], sections: {} } }) });
const device = (list: unknown) => store.set('brett-und-blatt:geraet-klassen', JSON.stringify(list));

describe('Merkliste aus den Klassen des Geräts', () => {
  it('merkt die Klasse, wenn dieser Pass Mitglied ist', async () => {
    device([{ code: 'AAAAAA', name: '6c', at: 1 }]);
    vi.stubGlobal('fetch', vi.fn(async () => view(true)));
    await rememberDeviceClassesOfMe();
    expect(loadClasses().map((c) => c.code)).toEqual(['AAAAAA']);
  });

  it('merkt nichts, wenn der Pass kein Mitglied ist (anderes Profil am Gerät)', async () => {
    device([{ code: 'AAAAAA', name: '6c', at: 1 }]);
    vi.stubGlobal('fetch', vi.fn(async () => view(false)));
    await rememberDeviceClassesOfMe();
    expect(loadClasses()).toEqual([]);
  });

  it('übersteht einen nicht erreichbaren Server und kaputte Geräteliste', async () => {
    device([{ code: 'AAAAAA', name: '6c', at: 1 }]);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await expect(rememberDeviceClassesOfMe()).resolves.toBeUndefined();
    expect(loadClasses()).toEqual([]);
    store.set('brett-und-blatt:geraet-klassen', '{kaputt');
    await expect(rememberDeviceClassesOfMe()).resolves.toBeUndefined();
  });

  it('fragt Schulen und schon gemerkte Klassen nicht ab', async () => {
    store.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'BBBBBB', name: 'x', at: 1 }]));
    device([{ code: 'BBBBBB', name: 'x', at: 1 }, { code: 'SSSSSS', name: 'Schule', at: 1, school: true }]);
    const fetchMock = vi.fn(async () => view(true));
    vi.stubGlobal('fetch', fetchMock);
    await rememberDeviceClassesOfMe();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
