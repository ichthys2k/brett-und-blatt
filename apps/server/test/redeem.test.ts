import { describe, expect, it } from 'vitest';
import { decideRedeem, makeRedeemCode, type RedeemEntry } from '@brett-und-blatt/online';
import { handleRedeem, type RedeemDeps } from '../src/redeem';

// Nur ein Testschlüssel – kein echter Schlüssel gehört ins Repo.
const TEST_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';

/** Nachgebildetes Durable Object und Bremse. */
function fakeDeps(key: string | null = TEST_KEY) {
  const store = new Map<string, RedeemEntry>();
  let misses = 0;
  let blocked = 0;
  const deps: RedeemDeps = {
    key: key ?? undefined,
    ledger: () => ({
      async redeem(id, hashedClaim) {
        const outcome = decideRedeem(store.get(id), hashedClaim);
        if (outcome === 'ok') store.set(id, { at: 1, claim: hashedClaim });
        return outcome;
      },
    }),
    limiter: () => ({
      wait: async () => blocked,
      miss: async () => {
        misses++;
      },
    }),
  };
  return { deps, store, misses: () => misses, block: (s: number) => (blocked = s) };
}

const body = (code: string, claim = 'a'.repeat(32)) => JSON.stringify({ code, claim });

describe('POST /einloesen', () => {
  it('ohne Schlüssel gibt es den Endpunkt nicht', async () => {
    const { deps } = fakeDeps(null);
    expect(await handleRedeem(body('x'), deps)).toMatchObject({ status: 404, reply: { ok: false, error: 'aus' } });
  });

  it('löst einen echten Code genau einmal ein; dieselbe Quittung bekommt die Zusage erneut', async () => {
    const { deps, store } = fakeDeps();
    const code = await makeRedeemCode(TEST_KEY, 20, '0123456789abcdef');
    expect(await handleRedeem(body(code), deps)).toEqual({ status: 200, reply: { ok: true, minutes: 20, id: '0123456789abcdef' } });
    expect(store.size).toBe(1);
    expect(await handleRedeem(body(code), deps)).toEqual({ status: 200, reply: { ok: true, minutes: 20, id: '0123456789abcdef', again: true } });
    expect(await handleRedeem(body(code, 'b'.repeat(32)), deps)).toMatchObject({ status: 409, reply: { ok: false, error: 'used' } });
  });

  it('lehnt gefälschte Codes ab und zählt den Fehlversuch', async () => {
    const { deps, store, misses } = fakeDeps();
    const code = await makeRedeemCode(TEST_KEY, 20, '0123456789abcdef');
    const forged = code.replace('b1.20.', 'b1.60.');
    expect(await handleRedeem(body(forged), deps)).toMatchObject({ status: 400, reply: { error: 'invalid' } });
    expect(await handleRedeem(body('kein code'), deps)).toMatchObject({ status: 400, reply: { error: 'invalid' } });
    const otherKey = await makeRedeemCode('ff'.repeat(32), 20, '0123456789abcdef');
    expect(await handleRedeem(body(otherKey), deps)).toMatchObject({ status: 400, reply: { error: 'invalid' } });
    expect(misses()).toBe(3);
    expect(store.size).toBe(0);
  });

  it('prüft den Körper und bremst nach vielen Fehlversuchen', async () => {
    const { deps, block } = fakeDeps();
    expect((await handleRedeem('kein json', deps)).status).toBe(400);
    expect((await handleRedeem(JSON.stringify({ code: 'x' }), deps)).reply).toMatchObject({ error: 'body' });
    expect((await handleRedeem(JSON.stringify({ code: 'x', claim: 'kurz' }), deps)).reply).toMatchObject({ error: 'body' });
    expect((await handleRedeem('x'.repeat(500), deps)).reply).toMatchObject({ error: 'body' });
    block(30);
    const code = await makeRedeemCode(TEST_KEY, 20, '0123456789abcdef');
    expect(await handleRedeem(body(code), deps)).toMatchObject({ status: 429, retryAfter: 30, reply: { error: 'rate' } });
  });
});
