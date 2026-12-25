import { describe, expect, it } from 'vitest';
import { makeSessionLink, parseSessionLink, SESSION_MAX_SECONDS } from '@brett-und-blatt/online';
import { handleSession, type SessionLimiterLike } from '../src/sitzung';

// Nur ein Testschlüssel – kein echter Schlüssel gehört ins Repo.
const KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const OTHER = 'ff'.repeat(32);
const NOW = 1_800_000_000_000; // ms
const UNTIL = NOW / 1000 + 300;

function deps(key: string | undefined, blocked = 0) {
  let misses = 0;
  const limiter: SessionLimiterLike = { wait: async () => blocked, miss: async () => { misses++; } };
  return { d: { key, limiter: () => limiter, now: () => NOW }, misses: () => misses };
}
const post = (sitzung: unknown) => JSON.stringify({ sitzung });

describe('POST /sitzung', () => {
  it('nennt die Restzeit einer gültigen Sitzung', async () => {
    const { d } = deps(KEY);
    const r = await handleSession(post(await makeSessionLink(KEY, UNTIL)), d);
    expect(r).toEqual({ status: 200, reply: { ok: true, rest: 300 } });
  });

  it('rechnet mit der Uhr des Servers', async () => {
    const { d } = deps(KEY);
    expect((await handleSession(post(await makeSessionLink(KEY, UNTIL - 299)), d)).reply).toEqual({ ok: true, rest: 1 });
    expect((await handleSession(post(await makeSessionLink(KEY, UNTIL - 100)), d)).reply).toEqual({ ok: true, rest: 200 });
  });

  it('meldet eine abgelaufene Sitzung (auch nach dem Neuladen)', async () => {
    const { d, misses } = deps(KEY);
    const link = await makeSessionLink(KEY, UNTIL - 300);
    expect(await handleSession(post(link), d)).toEqual({ status: 200, reply: { ok: false, error: 'expired' } });
    expect(misses()).toBe(0);
  });

  it('weist eine falsche Unterschrift ab und zählt den Fehlversuch', async () => {
    const { d, misses } = deps(KEY);
    const r = await handleSession(post(await makeSessionLink(OTHER, UNTIL)), d);
    expect(r).toEqual({ status: 400, reply: { ok: false, error: 'invalid' } });
    expect(misses()).toBe(1);
  });

  it('weist ein verändertes Ende ab', async () => {
    const { d } = deps(KEY);
    const [, mac] = (await makeSessionLink(KEY, UNTIL)).split('.');
    expect((await handleSession(post(`${UNTIL + 600}.${mac}`), d)).reply).toEqual({ ok: false, error: 'invalid' });
  });

  it('weist ein Ende weit in der Zukunft ab, auch mit gültiger Unterschrift', async () => {
    const { d } = deps(KEY);
    const r = await handleSession(post(await makeSessionLink(KEY, NOW / 1000 + SESSION_MAX_SECONDS + 5)), d);
    expect(r.reply).toEqual({ ok: false, error: 'invalid' });
  });

  it('kennt ohne Schlüssel keinen Endpunkt', async () => {
    const { d } = deps(undefined);
    expect((await handleSession(post(await makeSessionLink(KEY, UNTIL)), d)).status).toBe(404);
  });

  it('lehnt kaputte Anfragen ab', async () => {
    const { d } = deps(KEY);
    for (const body of ['kein json', post('abc'), post(123), post(`${UNTIL}.zz`), JSON.stringify({}), 'x'.repeat(300)]) {
      expect((await handleSession(body, d)).status).toBe(400);
    }
  });

  it('bremst nach zu vielen Fehlversuchen', async () => {
    const { d } = deps(KEY, 30);
    expect(await handleSession(post(await makeSessionLink(KEY, UNTIL)), d)).toEqual({ status: 429, reply: { ok: false, error: 'rate' }, retryAfter: 30 });
  });

  it('stimmt mit dem Skript in Home Assistant überein (sitzung.py, Testwert mit Nullschlüssel)', async () => {
    // python3 -c "import sitzung; print(sitzung.make_session(bytes(32), 300, now=1800000000))" im Repo startseite, docs/brezelbach
    expect(await makeSessionLink('00'.repeat(32), 1_800_000_300)).toBe('1800000300.c2fb340514e7566028a02424f6558e21');
  });

  it('liest nur die Form', () => {
    expect(parseSessionLink(`${UNTIL}.${'a'.repeat(32)}`)).toEqual({ until: UNTIL, mac: 'a'.repeat(32) });
    expect(parseSessionLink('12.aa')).toBeNull();
    expect(parseSessionLink(null)).toBeNull();
  });
});
