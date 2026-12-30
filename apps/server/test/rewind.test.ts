import { randomClassCode } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { REWIND_MAX_AGE_MS, rewindLogTarget, rewindLook, rewindOrder, rewindPrepare, rewindTarget, rewindTime, runRewind, type Rewindable } from '../src/rewind';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const code = randomClassCode((n) => 3 % n);
const other = randomClassCode((n) => 5 % n);

describe('Zurückspulen: Prüfung', () => {
  it('erkennt Kennungen je Art', () => {
    expect(rewindTarget('klasse', code)).toBe(code);
    expect(rewindTarget('klasse', 'quatsch')).toBeNull();
    expect(rewindTarget('org', code)).toBe(code);
    for (const kind of ['sicherung', 'welt'] as const) {
      expect(rewindTarget(kind, 'a'.repeat(32))).toBe('a'.repeat(32));
      expect(rewindTarget(kind, 'a'.repeat(31))).toBeNull();
    }
    expect(rewindTarget('baustelle', 'mutschelbach')).toBe('mutschelbach');
    expect(rewindTarget('baustelle', 'andere')).toBeNull();
    expect(rewindTarget('gruppe', 'ab'.repeat(16))).toBe('ab'.repeat(16));
    expect(rewindTarget('gruppe', 'ab')).toBeNull();
    expect(rewindTarget('abbauberg', 'kalkberg')).toBe('kalkberg');
    expect(rewindTarget('abbauberg', 'achalm')).toBeNull();
    expect(rewindTarget('stadt', 'offen')).toBe('offen');
    expect(rewindTarget('stadt', code)).toBe(`klasse:${code}`);
    expect(rewindTarget('stadt', `klasse:${code}`)).toBe(`klasse:${code}`);
    expect(rewindTarget('stadt', 'andere')).toBeNull();
  });

  it('verlangt eine Zeit mit Zeitzone innerhalb der letzten 30 Tage', () => {
    expect(rewindTime('2026-12-24T10:00:00+01:00', NOW)).toBe(Date.parse('2026-12-24T09:00:00Z'));
    expect(rewindTime('2026-12-24T10:00', NOW)).toEqual({ error: 'zeit' });
    expect(rewindTime(null, NOW)).toEqual({ error: 'zeit' });
    expect(rewindTime('2026-12-26T10:00:00Z', NOW)).toEqual({ error: 'zukunft' });
    expect(rewindTime(new Date(NOW - REWIND_MAX_AGE_MS - 1000).toISOString(), NOW)).toEqual({ error: 'zu-alt' });
  });

  it('setzt nur mit bestätigter Kennung und genau einem Ziel zurück', () => {
    const zeit = '2026-12-24T10:00:00Z';
    expect(rewindOrder('klasse', code, { zeit }, NOW)).toEqual({ error: 'bestaetigt' });
    expect(rewindOrder('klasse', code, { zeit, bestaetigt: other }, NOW)).toEqual({ error: 'bestaetigt' });
    expect(rewindOrder('klasse', code, { bestaetigt: code }, NOW)).toEqual({ error: 'ziel' });
    expect(rewindOrder('klasse', code, { zeit, lesezeichen: '0000007b-0000b26e', bestaetigt: code }, NOW)).toEqual({ error: 'ziel' });
    expect(rewindOrder('klasse', code, { lesezeichen: 'x y', bestaetigt: code }, NOW)).toEqual({ error: 'lesezeichen' });
    expect(rewindOrder('klasse', code, { zeit, bestaetigt: code }, NOW)).toEqual({ at: Date.parse(zeit) });
    expect(rewindOrder('klasse', code, { lesezeichen: '0000007b-0000b26e', bestaetigt: code }, NOW)).toEqual({ bookmark: '0000007b-0000b26e' });
  });

  it('schreibt Codes und Kennungen nur gekürzt ins Protokoll', () => {
    expect(rewindLogTarget('klasse', code)).not.toContain(code);
    expect(rewindLogTarget('sicherung', 'abcdef'.padEnd(32, '0'))).toBe('ab…');
    expect(rewindLogTarget('baustelle', 'mutschelbach')).toBe('mutschelbach');
  });
});

/** Nachgebautes Objekt mit Verlauf: Lesezeichen sind Nummern der Schreibvorgänge, wirksam wird das Vormerken erst beim Neustart. */
function fakeObject() {
  const history: string[] = ['leer', 'gut', 'kaputt'];
  let value = 'kaputt';
  let pending: string | null = null;
  const calls: string[] = [];
  const storage = {
    getCurrentBookmark: async () => String(history.length - 1),
    getBookmarkForTime: async (at: number | Date) => String(Number(at)),
    onNextSessionRestoreBookmark: async (bookmark: string) => {
      pending = bookmark;
      return String(history.length - 1);
    },
  };
  const object: Rewindable = {
    rewindLook: (at) => rewindLook(storage, at),
    rewindPrepare: (point) => rewindPrepare(storage, point),
    rewindRestart: async () => {
      calls.push('neustart');
      if (pending !== null) history.push((value = history[Number(pending)]!));
      pending = null;
      throw new Error('Objekt neu gestartet');
    },
    rewindSettle: async () => {
      calls.push('frist');
      return value !== 'leer';
    },
  };
  return { object, calls, value: () => value };
}

describe('Zurückspulen: Ablauf', () => {
  it('Ansehen ändert nichts', async () => {
    const o = fakeObject();
    expect(await runRewind(() => o.object, { look: 1 })).toEqual({ status: 200, body: { zeit: new Date(1).toISOString(), lesezeichen: '1', jetzt: '2' } });
    expect(o.calls).toEqual([]);
  });

  it('setzt zurück, startet neu, stellt die Frist und kommt mit dem Lesezeichen davor wieder vor', async () => {
    const o = fakeObject();
    const done = await runRewind(() => o.object, { reset: { at: 1 } });
    expect(done).toEqual({ status: 200, body: { ok: true, lesezeichen: '1', lesezeichenDavor: '2', vorhanden: true } });
    expect(o.value()).toBe('gut');
    expect(o.calls).toEqual(['neustart', 'frist']);
    await runRewind(() => o.object, { reset: { bookmark: String(done.body.lesezeichenDavor) } });
    expect(o.value()).toBe('kaputt');
  });

  it('meldet, wenn es zu dem Zeitpunkt noch nichts gab', async () => {
    const o = fakeObject();
    expect((await runRewind(() => o.object, { reset: { at: 0 } })).body.vorhanden).toBe(false);
  });

  it('nennt den Rückweg auch, wenn das Objekt nach dem Neustart nicht antwortet', async () => {
    const o = fakeObject();
    o.object.rewindSettle = () => Promise.reject(new Error('weg'));
    expect((await runRewind(() => o.object, { reset: { at: 1 } })).body).toMatchObject({ ok: true, lesezeichenDavor: '2', vorhanden: null });
  });

  it('ohne Verlauf (lokaler Server) kommt eine klare Meldung und kein Neustart', async () => {
    const o = fakeObject();
    const missing = () => Promise.reject(new Error('not implemented'));
    const none = { getCurrentBookmark: missing, getBookmarkForTime: missing, onNextSessionRestoreBookmark: missing };
    o.object.rewindLook = (at) => rewindLook(none, at);
    o.object.rewindPrepare = (point) => rewindPrepare(none, point);
    for (const request of [{ look: 1 }, { reset: { at: 1 } }]) {
      const result = await runRewind(() => o.object, request);
      expect(result.status).toBe(501);
      expect(result.body).toMatchObject({ error: 'verlauf', hinweis: expect.stringContaining('nichts geändert') });
    }
    expect(o.calls).toEqual([]);
  });
});
