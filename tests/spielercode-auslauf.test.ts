import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * #737 (Mocks wie in pass-teilweise.test.ts). Ursprünglich #730: Wer einen Spielercode ohne PIN übernimmt, bekommt Name und Bild, aber nicht den Passschlüssel. Das Gerät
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
vi.mock('../apps/web/src/lib/classes', () => ({ updateClassesAfterProfileChange: () => undefined }));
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

describe('Spielercode läuft aus (#737)', () => {
  beforeEach(() => {
    store.clear();
    lockResult = { token: 't-a', name: 'Mia', avatar: '🦊', code: '🦊🐻🐸🐙', passKey: 'schluessel' };
  });

  it('vor dem Stichtag öffnet der Spielercode noch, danach nicht mehr', async () => {
    const { PLAYER_CODE_SUNSET, playerCodeAccepted } = await import('../apps/web/src/lib/playerCodeSunset');
    const { adoptCode } = await import('../apps/web/src/lib/playerPass');
    expect(playerCodeAccepted(PLAYER_CODE_SUNSET - 1)).toBe(true);
    expect(playerCodeAccepted(PLAYER_CODE_SUNSET)).toBe(false);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(PLAYER_CODE_SUNSET - 60_000);
      expect(await adoptCode('🦊🐻🐸🐙')).toBe(true);
      store.clear();
      vi.setSystemTime(PLAYER_CODE_SUNSET + 60_000);
      await expect(adoptCode('🦊🐻🐸🐙')).rejects.toThrow(/gelten seit dem 23.2.2027 nicht mehr/);
      expect(store.get('profil')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
