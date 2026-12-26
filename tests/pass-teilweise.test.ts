import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * #730: Wer einen Spielercode ohne PIN übernimmt, bekommt Name und Bild, aber nicht den Passschlüssel. Das Gerät
 * merkt sich das (Hinweis in der Oberfläche), wirft den Schlüssel des bisherigen Passes weg und erzeugt keinen eigenen,
 * bis der echte über Rettungscode, PIN oder Konto kommt.
 */

const store = new Map<string, unknown>();
let lockResult: { token: string; name: string; avatar: string; code: string; passKey?: string } = { token: 't-a', name: 'Mia', avatar: '🦊', code: '🦊🐻🐸🐙' };
const lockWrites: unknown[] = [];

vi.mock('../apps/web/src/lib/storage', () => ({
  storage: {
    saveProfile: (p: unknown) => store.set('profil', p),
    loadProfile: () => store.get('profil') ?? null,
    deviceToken: () => (store.get('geraet') as string) ?? 'eigen',
    setDeviceToken: (t: string) => store.set('geraet', t),
    loadPlayerCode: () => (store.get('code') as string) ?? null,
    savePlayerCode: (c: string | null) => store.set('code', c),
    loadTournaments: () => [],
    loadRemovedTournaments: () => [],
    saveRemovedTournaments: () => undefined,
    forgetTournament: () => undefined,
    rememberTournament: () => undefined,
    loadPassKey: () => (store.get('schluessel') as string) ?? null,
    savePassKey: (k: string | null) => (k ? store.set('schluessel', k) : store.delete('schluessel')),
    loadPassPartial: () => store.get('teilweise') === true,
    savePassPartial: (v: boolean) => (v ? store.set('teilweise', true) : store.delete('teilweise')),
    loadLockSecrets: () => null,
    loadAccountOffer: () => store.get('angebot') ?? null,
    saveAccountOffer: (v: unknown) => store.set('angebot', v),
    loadCrestText: () => null,
  },
}));
vi.mock('../apps/web/src/lib/online', () => ({ GAME_SERVER: 'http://test' }));
vi.mock('../apps/web/src/lib/passes', () => ({ passBook: { touch: () => undefined, activeId: () => null }, PassStorageError: class extends Error {} }));
vi.mock('../apps/web/src/lib/classes', () => ({ updateClassesAfterProfileChange: () => undefined, syncClassesOnStart: () => Promise.resolve() }));
vi.mock('../packages/ui/src/sync/index', () => ({
  SyncDeletedError: class extends Error {},
  hasPassLock: () => Promise.resolve(false),
  openPlayerLock: () => Promise.resolve(lockResult),
  parsePlayerCode: (text: string) => (text.startsWith('🦊') ? text : null),
  connectSync: () => Promise.resolve(false),
  updatePlayerLock: (_s: unknown, _c: unknown, pass: unknown) => {
    lockWrites.push(pass);
    return Promise.resolve();
  },
  savePassLock: () => Promise.resolve(),
  parsePassKey: (k: unknown) => (typeof k === 'string' ? k : null),
  randomPassKey: () => 'neu',
  currentSyncCode: () => null,
  syncNow: () => Promise.resolve(true),
  syncPassBlocks: () => Promise.resolve({ synced: [], failed: {}, tooLarge: [], aborted: false }),
  playerBlock: () => ({}),
  mergeRemoved: () => [],
  survivesRemoval: () => true,
  PLAYER_SALT: 'x',
  SyncError: class extends Error {},
}));

describe('Spielercode ohne PIN (#730)', () => {
  beforeEach(() => {
    store.clear();
    lockWrites.length = 0;
    lockResult = { token: 't-a', name: 'Mia', avatar: '🦊', code: '🦊🐻🐸🐙' };
  });

  it('übernimmt Name und Bild, merkt „teilweise“ und wirft den Schlüssel des bisherigen Passes weg', async () => {
    store.set('schluessel', 'alter-schluessel-von-b');
    const { adoptCode, isPartialPass } = await import('../apps/web/src/lib/playerPass');
    expect(await adoptCode('🦊🐻🐸🐙')).toBe(true);
    expect(isPartialPass()).toBe(true);
    expect(store.get('schluessel')).toBeUndefined();
    expect(store.get('profil')).toEqual({ name: 'Mia', avatar: '🦊' });
    expect(store.get('geraet')).toBe('t-a');
    // Ohne den ganzen Pass gibt es noch kein Angebot zum Verknüpfen (#731).
    expect(store.get('angebot')).toBeUndefined();
  });

  it('ein Spielercode, dessen Schloss den Passschlüssel mitbringt, bietet das Verknüpfen an (#731)', async () => {
    lockResult = { ...lockResult, passKey: 'schluessel' };
    const { adoptCode, isPartialPass } = await import('../apps/web/src/lib/playerPass');
    await adoptCode('🦊🐻🐸🐙');
    expect(isPartialPass()).toBe(false);
    expect(store.get('angebot')).toEqual({ state: 'offen' });
  });

  it('erzeugt im Zustand „teilweise“ keinen eigenen Passschlüssel', async () => {
    const { adoptCode, passSyncSoon } = await import('../apps/web/src/lib/playerPass');
    vi.useFakeTimers();
    try {
      vi.stubGlobal('window', {});
      await adoptCode('🦊🐻🐸🐙');
      passSyncSoon(0);
      await vi.runAllTimersAsync();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
    expect(store.get('schluessel')).toBeUndefined();
    expect(lockWrites).toEqual([]);
  });

  it('ein Ausweis mit Passschlüssel (Rettungscode, PIN, Konto) hebt „teilweise“ auf', async () => {
    const { adoptAccountPass, adoptCode, isPartialPass } = await import('../apps/web/src/lib/playerPass');
    await adoptCode('🦊🐻🐸🐙');
    expect(isPartialPass()).toBe(true);
    adoptAccountPass({ token: 't-a', name: 'Mia', avatar: '🦊', code: '🦊🐻🐸🐙', passKey: 'echter-schluessel' });
    expect(isPartialPass()).toBe(false);
    expect(store.get('schluessel')).toBe('echter-schluessel');
  });
});
