import { applyBackupPut, type StoredBackup } from '../../online/src/backup';
import {
  connectSync,
  createPlayerLock,
  createSync,
  currentSyncCode,
  disconnectSync,
  openPlayerLock,
  parsePlayerCode,
  PLAYER_SALT,
  PLAYER_EMOJIS,
  PLAYER_WORDS,
  playerBlock,
  sanitizePlayerPass,
  randomPlayerCode,
  revokePlayerLock,
  updatePlayerLock,
  type PlayerPass,
} from '../src/sync';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Nachgebauter Spieleserver mit den echten Regeln für Sicherungen.
const vault = new Map<string, StoredBackup>();
vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
  const id = url.split('/').pop()!;
  if (!init?.method) {
    const stored = vault.get(id);
    return stored ? new Response(JSON.stringify(stored)) : new Response('', { status: 404 });
  }
  const result = applyBackupPut(vault.get(id) ?? null, JSON.parse(init.body as string), 1);
  if (result.status === 200) vault.set(id, result.stored);
  return new Response('{}', { status: result.status });
});

const server = () => 'http://server';
const pass = (token: string, name = 'Ada'): PlayerPass => ({ token: token.repeat(32).slice(0, 32), name, avatar: '🦊', code: null });

describe('Spielercode', () => {
  beforeEach(() => {
    vault.clear();
    disconnectSync();
  });

  it('die Wortliste hat genau 256 verschiedene Wörter', () => {
    expect(PLAYER_WORDS).toHaveLength(256);
    expect(new Set(PLAYER_WORDS.map((word) => word.toLowerCase())).size).toBe(256);
  });

  it('liest Codes unabhängig von Schreibweise, Trennzeichen und als Link', () => {
    for (let i = 0; i < 50; i++) {
      const code = randomPlayerCode();
      expect(parsePlayerCode(code)).toBe(code);
      expect(parsePlayerCode(code.toLowerCase().replaceAll('-', ' '))).toBe(code);
      expect(parsePlayerCode(`https://spiele.lipponer.de/#/online?ausweis=${encodeURIComponent(code)}`)).toBe(code);
    }
    expect(parsePlayerCode('Fuchs-Birne-Mond')).toBeNull();
    expect(parsePlayerCode('Fuchs-Birne-Mond-Quatsch')).toBeNull();
  });

  it('ein neuer Spielercode besteht aus vier von 16 Emoji', () => {
    expect(new Set(PLAYER_EMOJIS).size).toBe(16);
    for (let i = 0; i < 50; i++) {
      const code = randomPlayerCode();
      expect(Array.from(code)).toHaveLength(4);
      expect(Array.from(code).every((emoji) => (PLAYER_EMOJIS as readonly string[]).includes(emoji))).toBe(true);
    }
  });

  it('liest Emoji-Codes mit Leerzeichen und als Link, lehnt falsche ab', () => {
    expect(parsePlayerCode('🦊 🍎 🚀 🐸')).toBe('🦊🍎🚀🐸');
    expect(parsePlayerCode(`https://spiele.lipponer.de/#/online?ausweis=${encodeURIComponent('🦊🍎🚀🐸')}`)).toBe('🦊🍎🚀🐸');
    expect(parsePlayerCode('🦊🍎🚀')).toBeNull();
    expect(parsePlayerCode('🦊🍎🚀🐸🎈')).toBeNull();
    expect(parsePlayerCode('🦊🍎🚀🦁')).toBeNull();
  });

  it('frühere Wortcodes bleiben gültig', () => {
    expect(parsePlayerCode('fuchs birne mond anker')).toBe('Fuchs-Birne-Mond-Anker');
  });

  it('ein zweites Gerät bekommt über den Code dieselbe Kennung', async () => {
    const code = await createPlayerLock(server, pass('a'));
    const opened = await openPlayerLock(server, code);
    expect(opened).toEqual({ ...pass('a'), code });
  });

  it('der Server sieht weder Kennung noch Namen', async () => {
    await createPlayerLock(server, pass('a', 'Geheimname'));
    const stored = [...vault.values()][0]!.data;
    expect(atob(stored)).not.toContain('Geheimname');
    expect(atob(stored)).not.toContain('a'.repeat(32));
  });

  it('ein neuer Name kommt beim nächsten Gerät an', async () => {
    const code = await createPlayerLock(server, pass('a'));
    await updatePlayerLock(server, code, pass('a', 'Grace'));
    expect((await openPlayerLock(server, code)).name).toBe('Grace');
  });

  it('ein ersetzter oder unbekannter Code öffnet nichts', async () => {
    const code = await createPlayerLock(server, pass('a'));
    await revokePlayerLock(server, code);
    await expect(openPlayerLock(server, code)).rejects.toThrow('ersetzt');
    await expect(openPlayerLock(server, 'Fuchs-Birne-Mond-Anker')).rejects.toThrow('keinen Ausweis');
  });
});

describe('Ausweis in der Sicherung', () => {
  beforeEach(() => {
    vault.clear();
    disconnectSync();
  });

  it('ein Gerät mit Sicherungscode übernimmt Kennung und Spielercode, behält aber seinen Namen', async () => {
    let first: PlayerPass = { ...pass('a'), code: 'Fuchs-Birne-Mond-Anker' };
    const firstBlock = playerBlock(PLAYER_SALT, server, { read: () => first, write: (next) => (first = next) });
    expect(await createSync(firstBlock)).toBe(true);
    const code = currentSyncCode()!;
    disconnectSync();

    let second = pass('b', 'Tablet');
    const secondBlock = playerBlock(PLAYER_SALT, server, { read: () => second, write: (next) => (second = next) });
    expect(await connectSync(secondBlock, code)).toBe(true);
    expect(second.token).toBe(first.token);
    expect(second.code).toBe('Fuchs-Birne-Mond-Anker');
    expect(second.name).toBe('Tablet');
  });
});

describe('Turnierliste im Ausweis', () => {
  const token = 'a'.repeat(32);

  it('prüft fremde Listen und lässt eine leere weg', () => {
    expect(sanitizePlayerPass({ token, tournaments: [{ code: 'ABCD2345', name: 'Cup' }, { code: 'falsch', name: 'X' }, 7] })?.tournaments).toEqual([{ code: 'ABCD2345', name: 'Cup' }]);
    expect(sanitizePlayerPass({ token, tournaments: 'kaputt' })).not.toHaveProperty('tournaments');
  });

  it('behält bei zu vielen gemerkten Turnieren die jüngsten', () => {
    const list = (prefix: string, at: number) => Array.from({ length: 15 }, (_, n) => ({ code: `${prefix}${String.fromCharCode(65 + n)}22`, name: prefix, at: at + n }));
    const local: PlayerPass = { token, name: 'A', avatar: '🦊', code: null, tournaments: list('AAAAA', 0) };
    const block = playerBlock('salz', () => null, { read: () => local, write: () => {} });
    const merged = block.merge({ ...local, tournaments: list('BBBBB', 1000) }, local);
    expect(merged.tournaments).toHaveLength(20);
    expect(merged.tournaments?.filter((t) => t.name === 'BBBBB')).toHaveLength(15);
  });

  it('vereinigt die Listen zweier Geräte', () => {
    const local: PlayerPass = { token, name: 'A', avatar: '🦊', code: null, tournaments: [{ code: 'AAAA2222', name: 'Eins' }] };
    const block = playerBlock('salz', () => null, { read: () => local, write: () => {} });
    const merged = block.merge({ ...local, tournaments: [{ code: 'BBBB3333', name: 'Zwei' }] }, local);
    expect(merged.tournaments?.map((t) => t.code)).toEqual(['AAAA2222', 'BBBB3333']);
    expect(block.same(local, merged)).toBe(false);
    expect(block.same(merged, { ...merged, tournaments: [...merged.tournaments!].reverse() })).toBe(true);
  });

  const NOW = Date.now();

  it('Löschvermerke: ein entferntes Turnier kommt beim Abgleich nicht zurück, ein neu gemerktes schon', () => {
    const local: PlayerPass = { token, name: 'A', avatar: '🦊', code: null, tournaments: [], removed: [{ code: 'BBBB3333', at: NOW + 2000 }] };
    const block = playerBlock('salz', () => null, { read: () => local, write: () => {} });
    const remote: PlayerPass = { ...local, removed: undefined, tournaments: [{ code: 'BBBB3333', name: 'Zwei', at: NOW + 1000 }, { code: 'CCCC4444', name: 'Drei', at: NOW + 1500 }] };
    const merged = block.merge(remote, local);
    expect(merged.tournaments?.map((t) => t.code)).toEqual(['CCCC4444']);
    expect(merged.removed).toEqual([{ code: 'BBBB3333', at: NOW + 2000 }]);
    // Später wieder gemerkt (jünger als der Vermerk): bleibt.
    const again = block.merge({ ...remote, tournaments: [{ code: 'BBBB3333', name: 'Zwei', at: NOW + 3000 }] }, local);
    expect(again.tournaments?.map((t) => t.code)).toEqual(['BBBB3333']);
    expect(block.same(local, merged)).toBe(false);
  });

  it('prüft fremde Löschvermerke', () => {
    expect(sanitizePlayerPass({ token, removed: [{ code: 'ABCD2345', at: 5 }, { code: 'x', at: 5 }, { code: 'ABCD2345' }] })?.removed).toEqual([{ code: 'ABCD2345', at: 5 }]);
  });
});

describe('Name auf mehreren Geräten', () => {
  const block = () => playerBlock('salz', () => null, { read: () => null as never, write: () => undefined });
  const pass = (name: string, namedAt?: number) => ({ token: 't'.repeat(32), name, avatar: '🦊', code: null, ...(namedAt ? { namedAt } : {}) });

  it('die jüngste Umbenennung gilt, egal welches Gerät abgleicht', () => {
    expect(block().merge(pass('Neu', 200), pass('Alt'))).toMatchObject({ name: 'Neu', namedAt: 200 });
    expect(block().merge(pass('Alt', 100), pass('Neu', 200))).toMatchObject({ name: 'Neu', namedAt: 200 });
    expect(block().same(pass('Neu', 200), pass('Neu'))).toBe(false);
  });

  it('ohne Zeitpunkt bleibt wie bisher der eigene Name', () => {
    expect(block().merge(pass('Server'), pass('Hier'))).toMatchObject({ name: 'Hier' });
    expect(block().merge(pass('Server'), pass(''))).toMatchObject({ name: 'Server' });
  });
});
