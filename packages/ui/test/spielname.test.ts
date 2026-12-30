import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkPlayLogin, deriveBlockKeys, importRawKeys, LOGIN_PICTURES, normalizePlayName, open, playKeyring, PLAY_BLOCK_NAMES, randomPassKey, randomPictures, sanitizeKeyring, seal, suggestPlayName } from '../src/sync';
import { ALL_PASS_BLOCK_NAMES } from '../src/sync/pass';

describe('Spielname', () => {
  it('vergleicht Namen ohne Groß- und Kleinschreibung und Leerzeichen', () => {
    expect(normalizePlayName('Mia 27')).toBe('mia27');
    expect(normalizePlayName('Mia#27')).toBe('mia27');
    expect(normalizePlayName('mi')).toBeNull();
    expect(normalizePlayName('Mia!')).toBeNull();
  });

  it('schlägt den Namen mit # und zwei Ziffern vor', () => {
    expect(suggestPlayName('Mia', 0)).toBe('Mia#10');
    expect(suggestPlayName('Ben 600907 🦊', 0.999)).toBe('Ben#99');
    expect(suggestPlayName('', 0.5)).toBe('');
  });

  it('hat 36 verschiedene Bilder und zieht vier davon', () => {
    expect(new Set(LOGIN_PICTURES).size).toBe(36);
    const picked = Array.from(randomPictures());
    expect(picked).toHaveLength(4);
    for (const p of picked) expect(LOGIN_PICTURES).toContain(p);
  });
});

describe('Schlüssel nur zum Spielen', () => {
  it('öffnen dieselben Blöcke wie der Passschlüssel', async () => {
    const passKey = randomPassKey();
    const ring = await playKeyring(passKey);
    const full = await deriveBlockKeys(passKey, 'pokale');
    const part = await importRawKeys(ring.pokale!);
    expect(part.id).toBe(full.id);
    expect(await open(part, await seal(full, { n: 1 }))).toEqual({ n: 1 });
    expect(ring['lernen-teil-0']).toBeDefined();
    expect(sanitizeKeyring(ring)).toEqual(ring);
  });

  it('enthalten nichts von der Leitung und keine KI-Schlüssel', async () => {
    const ring = await playKeyring(randomPassKey());
    for (const name of ['klassen', 'klassenschluessel', 'ki', 'paketarchive', 'paketteilen', 'arbeitsblaetter', 'stunden']) {
      expect(ALL_PASS_BLOCK_NAMES).toContain(name);
      expect(PLAY_BLOCK_NAMES).not.toContain(name);
      expect(ring[name]).toBeUndefined();
    }
    expect(sanitizeKeyring({ klassen: { id: '0'.repeat(32), raw: `${'A'.repeat(43)}=` } })).toBeNull();
  });
});

describe('Gilt die Anmeldung noch?', () => {
  afterEach(() => vi.unstubAllGlobals());
  const login = { playName: 'mia27', secrets: { auth: 'a', wrap: 'b' }, gen: 'eins' };
  const answer = (status: number, body: unknown) => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));
    return checkPlayLogin(() => 'https://server.test', login);
  };

  it('sagt „revoked“ nur bei einer klaren Antwort', async () => {
    expect(await answer(200, { exists: true, gen: 'eins' })).toBe('valid');
    expect(await answer(200, { exists: true, gen: 'zwei' })).toBe('revoked');
    expect(await answer(200, { exists: false })).toBe('revoked');
    expect(await answer(200, { exists: true })).toBe('unknown');
    expect(await answer(200, {})).toBe('unknown');
    expect(await answer(429, {})).toBe('unknown');
    expect(await answer(500, {})).toBe('unknown');
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('offline')));
    expect(await checkPlayLogin(() => 'https://server.test', login)).toBe('unknown');
  });
});
