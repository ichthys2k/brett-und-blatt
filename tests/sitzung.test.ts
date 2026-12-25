import { describe, expect, it } from 'vitest';
import { askSession, formatRest, sessionParam } from '../apps/web/src/lib/sitzung';

const antwort = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('Spielzeit-Sitzung (Web)', () => {
  it('liest den Parameter nur, wenn er da ist', () => {
    expect(sessionParam('')).toBeNull();
    expect(sessionParam('?x=1')).toBeNull();
    expect(sessionParam('?x=1&sitzung=123.abc')).toBe('123.abc');
    expect(sessionParam('?sitzung=')).toBe('');
  });

  it('deutet die Antworten des Servers', async () => {
    expect(await askSession('https://s.test/', '1.a', antwort({ ok: true, rest: 120 }))).toEqual({ kind: 'ok', rest: 120 });
    expect(await askSession('https://s.test', '1.a', antwort({ ok: false, error: 'expired' }))).toEqual({ kind: 'expired' });
    expect(await askSession('https://s.test', '1.a', antwort({ ok: false, error: 'invalid' }, 400))).toEqual({ kind: 'invalid' });
    expect(await askSession('https://s.test', '1.a', antwort({ ok: false, error: 'body' }, 400))).toEqual({ kind: 'invalid' });
  });

  it('bleibt gesperrt, wenn nichts Brauchbares kommt', async () => {
    expect(await askSession(null, '1.a', antwort({ ok: true, rest: 5 }))).toEqual({ kind: 'offline' });
    expect(await askSession('https://s.test', '1.a', (async () => { throw new Error('weg'); }) as unknown as typeof fetch)).toEqual({ kind: 'offline' });
    expect(await askSession('https://s.test', '1.a', antwort({ ok: false, error: 'rate' }, 429))).toEqual({ kind: 'offline' });
    expect(await askSession('https://s.test', '1.a', antwort({ ok: true, rest: 0 }))).toEqual({ kind: 'offline' });
    expect(await askSession('https://s.test', '1.a', (async () => new Response('kein json')) as unknown as typeof fetch)).toEqual({ kind: 'offline' });
  });

  it('formatiert die Restzeit', () => {
    expect(formatRest(192)).toBe('3:12');
    expect(formatRest(4.2)).toBe('0:05');
    expect(formatRest(-3)).toBe('0:00');
  });
});
