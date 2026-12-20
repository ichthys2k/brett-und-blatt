import { createBrezelbach } from '@brett-und-blatt/brezelbach';
import { describe, expect, it } from 'vitest';
import { open, seal } from '../../../packages/ui/src/sync/crypto';
import { deriveBlockKeys } from '../../../packages/ui/src/sync/pass';
import { fromBase64, toBase64, toBase64Url, utf8Decode, utf8Encode } from '../src/bytes';
import { DEFAULT_ORIGIN, DEFAULT_SERVER, makeWidgetCode, parseWidgetCode } from '../src/code';
import { formatDe, withGermanNumbers } from '../src/locale';
import { deriveNobleKeys, fingerprint, hashRandom, nobleCrypto } from '../src/nobleCrypto';
import { passFingerprint } from '../../erweiterung/src/names';
import { applyPoll, applySync, bake, connect, display, loadStore, saveStore } from '../src/widget';

const passKey = 'Zm9vYmFyLWJyZXplbGJhY2gtd2lkZ2V0LXRlc3QtMTI';

describe('Bytes ohne TextEncoder und atob', () => {
  it('UTF-8 und Base64 wie die eingebauten Werkzeuge', () => {
    for (const text of ['', 'a', 'Mutschel', 'Äpfel & Öfen ß', '✴🐻 Emoji', 'x'.repeat(1000)]) {
      expect(Array.from(utf8Encode(text))).toEqual(Array.from(new TextEncoder().encode(text)));
      expect(utf8Decode(new TextEncoder().encode(text))).toBe(text);
      const bytes = new TextEncoder().encode(text);
      const b64 = toBase64(bytes);
      expect(b64).toBe(btoa(String.fromCharCode(...bytes.slice(0, 2000))));
      expect(Array.from(fromBase64(b64))).toEqual(Array.from(bytes));
      expect(Array.from(fromBase64(toBase64Url(bytes)))).toEqual(Array.from(bytes));
    }
    expect(() => fromBase64('ab!c')).toThrow();
  });
});

describe('Verschlüsselung mit noble', () => {
  it('rechnet dieselben Schlüssel wie die Web-App und öffnet ihre Blöcke – und umgekehrt', async () => {
    const web = await deriveBlockKeys(passKey, 'brezelbach');
    const noble = deriveNobleKeys(passKey);
    expect(noble.id).toBe(web.id);
    const crypto = nobleCrypto(hashRandom('test'));
    const value = { v: 1, brezelbach: { text: 'Äpfel ✴', n: [1, 2, 3] } };
    expect(await crypto.open(noble, await seal(web, value))).toEqual(value);
    expect(await open(web, await crypto.seal(noble, value))).toEqual(value);
  });

  it('lehnt fremde Schlüssel und kaputte Blöcke ab', async () => {
    const crypto = nobleCrypto(hashRandom('x'));
    const sealed = await crypto.seal(deriveNobleKeys(passKey), { a: 1 });
    await expect(crypto.open(deriveNobleKeys('A'.repeat(43)), sealed)).rejects.toThrow();
    await expect(crypto.open(deriveNobleKeys(passKey), 'AAAA')).rejects.toThrow();
  });

  it('der IV wiederholt sich nicht', () => {
    const random = hashRandom('seed');
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) seen.add(toBase64(random(12)));
    expect(seen.size).toBe(2000);
  });

  it('Fingerabdruck wie in der Erweiterung', async () => {
    expect(fingerprint(passKey)).toBe(await passFingerprint(passKey));
  });
});

describe('Verbindungscode', () => {
  it('trägt Pass, Server, Schalter und Lieblingsspiele', () => {
    const plain = makeWidgetCode({ passKey, server: DEFAULT_SERVER, origin: DEFAULT_ORIGIN, allowed: true, favorites: [] });
    expect(parseWidgetCode(plain)).toEqual({ passKey, server: DEFAULT_SERVER, origin: DEFAULT_ORIGIN, allowed: true, favorites: [] });
    const dev = makeWidgetCode({ passKey, server: 'http://127.0.0.1:8787', origin: 'http://localhost:5173', allowed: false, favorites: ['skat', 'uno'] });
    // Kopiert mit Zeilenumbruch: egal.
    expect(parseWidgetCode(`${dev.slice(0, 20)}\n ${dev.slice(20)}`)).toEqual({ passKey, server: 'http://127.0.0.1:8787', origin: 'http://localhost:5173', allowed: false, favorites: ['skat', 'uno'] });
  });

  it('lehnt Unpassendes ab', () => {
    expect(parseWidgetCode('')).toBeNull();
    expect(parseWidgetCode(passKey)).toBeNull();
    expect(parseWidgetCode('bub1.kaputt!')).toBeNull();
    expect(parseWidgetCode(`bub1.${toBase64Url(utf8Encode(JSON.stringify({ k: 'zu-kurz' })))}`)).toBeNull();
    const evil = parseWidgetCode(`bub1.${toBase64Url(utf8Encode(JSON.stringify({ k: passKey, s: 'javascript:alert(1)', f: ['ok', '<b>'] })))}`);
    expect(evil?.server).toBe(DEFAULT_SERVER);
    expect(evil?.favorites).toEqual(['ok']);
  });
});

describe('Zahlen auf Deutsch', () => {
  it('formatiert wie toLocaleString de-DE', () => {
    for (const [n, o] of [[12345.5, { maximumFractionDigits: 1 }], [0.4, { maximumFractionDigits: 1 }], [2.352, { maximumFractionDigits: 3, minimumFractionDigits: 0 }], [7, { maximumFractionDigits: 0 }], [1234567.891, { maximumFractionDigits: 2 }]] as const) {
      expect(formatDe(n, o)).toBe(n.toLocaleString('de-DE', o));
    }
  });

  it('stellt Number.prototype.toLocaleString wieder her', () => {
    const before = Number.prototype.toLocaleString;
    withGermanNumbers(() => 1);
    expect(Number.prototype.toLocaleString).toBe(before);
  });
});

describe('Stand des Widgets', () => {
  const link = parseWidgetCode(makeWidgetCode({ passKey, server: DEFAULT_SERVER, origin: DEFAULT_ORIGIN, allowed: true, favorites: [] }))!;

  it('legt eine Gerätekennung an und speichert verlustfrei', () => {
    const store = loadStore(null, 'seed');
    expect(store.deviceId).toMatch(/^k[0-9a-f]{16}$/);
    const baked = bake(connect(store, link), link, 1000);
    const back = loadStore(saveStore(baked), 'anderer');
    expect(back.deviceId).toBe(store.deviceId);
    expect(back.pending).toBe(1);
    expect(back.pass).toBe(fingerprint(passKey));
    expect(loadStore('kein json', 's').deviceId).toMatch(/^k/);
  });

  it('backt nur verbunden und erlaubt', () => {
    const store = loadStore(null, 's');
    expect(bake(store, null, 1).pending).toBe(0);
    const blocked = { ...link, allowed: false };
    expect(bake(connect(store, blocked), blocked, 1).pending).toBe(0);
    expect(display(store, null, 1).short).toBe('?');
    expect(display(connect(store, blocked), blocked, 1).short).toBe('–');
    let s = connect(store, link);
    for (let i = 0; i < 1500; i++) s = bake(s, link, 1000);
    expect(display(s, link, 1000)).toMatchObject({ mode: 'ready', short: '1,5k', stock: '1.500' });
  });

  it('ein anderer Pass beginnt mit leerem Dorf, Klicks während des Abgleichs bleiben', () => {
    let s = bake(connect(loadStore(null, 's'), link), link, 1);
    const other = { ...link, passKey: 'B'.repeat(43) };
    expect(connect(s, other).pending).toBe(0);
    const result = { village: s.village, rev: 3, pending: 1, pass: s.pass };
    s = bake(s, link, 2);
    const after = applySync(s, result, 5);
    expect(after).toMatchObject({ rev: 3, pending: 1, lastSync: 5, error: null });
    expect(applySync(connect(s, other), result, 5).rev).toBe(0);
  });

  it('meldet neue Runden erst ab der zweiten Abfrage, mit Adresse', () => {
    const room = { code: '🐻🦊🌈🚀', gameId: 'skat', gameName: 'Skat', gameEmoji: '🃏', totalSeats: 3, filledSeats: 1 };
    let s = connect(loadStore(null, 's'), link);
    const first = applyPoll(s, link, { rooms: [], board: 0 }, 0, true);
    expect(first.notices).toEqual([]);
    s = first.store;
    const second = applyPoll(s, link, { rooms: [room], board: 0 }, 1, true);
    expect(second.notices).toHaveLength(1);
    expect(second.notices[0]!.url).toBe(`${DEFAULT_ORIGIN}/#/raum/${encodeURIComponent(room.code)}`);
    expect(second.store.news).toBe(1);
    expect(applyPoll(s, link, { rooms: [room], board: 0 }, 1, false).notices).toEqual([]);
    expect(display(second.store, link, 1).rooms[0]!.label).toContain('Skat');
  });

  it('leeres Dorf zeigt null Mutscheln', () => {
    expect(display({ ...loadStore(null, 's'), village: createBrezelbach() }, link, 1).stock).toBe('0');
  });
});
