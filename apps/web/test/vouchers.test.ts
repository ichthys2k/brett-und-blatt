import { describe, expect, it } from 'vitest';
import { applyReward, createBrezelbach, dayKey, rewardRoomSeconds, secondsOn, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { makeRedeemCode, parseRedeemCode } from '@brett-und-blatt/online';
import { addPending, askServer, newClaim, redeemVoucher, removePending, sanitizePending, type PendingVoucher, type VoucherDeps } from '../src/lib/voucherCore';
import { parseRoute, paths } from '../src/lib/router';
import { outcomeMessage } from '../src/console/brezelbach/ConsoleRedeem';

// Nur ein Testschlüssel – kein echter Schlüssel gehört ins Repo.
const TEST_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const NOON = new Date(2026, 11, 13, 12, 0, 0).getTime();
const CLAIM = 'c'.repeat(32);

async function pendingFor(minutes: number, id = '0123456789abcdef'): Promise<PendingVoucher> {
  const code = parseRedeemCode(await makeRedeemCode(TEST_KEY, minutes, id))!;
  return addPending([], code, CLAIM, NOON).entry;
}

/** Nachgebildeter Server und Dorfstand. */
function fakeDeps(reply: (body: { code: string; claim: string }) => { status: number; json: unknown } | 'offline', state: BrezelbachState = createBrezelbach()) {
  let current = state;
  let calls = 0;
  const deps: VoucherDeps = {
    server: 'https://server.invalid',
    fetch: (async (_url: string, init: RequestInit) => {
      calls++;
      const answer = reply(JSON.parse(String(init.body)) as { code: string; claim: string });
      if (answer === 'offline') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(answer.json), { status: answer.status });
    }) as typeof fetch,
    now: () => NOON,
    load: () => current,
    update: (change) => {
      current = change(current);
    },
    deviceId: 'gerät',
  };
  return { deps, state: () => current, calls: () => calls };
}

describe('Gutscheine: Route', () => {
  it('liest #/einloesen/<Code> und baut die Adresse', async () => {
    const code = await makeRedeemCode(TEST_KEY, 30, '0123456789abcdef');
    expect(parseRoute(paths.redeem(code))).toEqual({ name: 'redeem', code });
    expect(parseRoute('#/einloesen')).toEqual({ name: 'redeem' });
  });
});

describe('Gutscheine: Liste der aufgehobenen', () => {
  it('nimmt jeden Gutschein einmal auf und räumt Kaputtes weg', async () => {
    const entry = await pendingFor(30);
    const again = addPending([entry], parseRedeemCode(entry.code)!, 'd'.repeat(32), NOON + 1);
    expect(again.list).toHaveLength(1);
    expect(again.entry.claim).toBe(CLAIM);
    expect(sanitizePending([entry, entry, { code: 'kaputt', claim: CLAIM }, null, 'x'])).toEqual([entry]);
    expect(sanitizePending('kein Array')).toEqual([]);
    expect(removePending([entry], entry.id)).toEqual([]);
    expect(newClaim()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('Gutscheine: Einlösen', () => {
  it('bucht nach der Zusage des Servers genau die Minuten', async () => {
    const entry = await pendingFor(30);
    const fake = fakeDeps((body) => ({ status: 200, json: { ok: true, minutes: 30, id: parseRedeemCode(body.code)!.id } }));
    const outcome = await redeemVoucher(entry, fake.deps);
    expect(outcome).toMatchObject({ kind: 'booked', keep: false, reward: { seconds: 1800 } });
    expect(secondsOn(fake.state(), dayKey(NOON))).toBe(1800);
    // Ein zweiter Versuch fragt den Server gar nicht mehr.
    expect(await redeemVoucher(entry, fake.deps)).toMatchObject({ kind: 'duplicate', keep: false });
    expect(fake.calls()).toBe(1);
  });

  it('bucht nie ohne Zusage: schon eingelöst, gefälscht, ohne Netz, abgeschaltet', async () => {
    const entry = await pendingFor(30);
    for (const [reply, kind, keep] of [
      [() => ({ status: 409, json: { ok: false, error: 'used' } }), 'used', false],
      [() => ({ status: 400, json: { ok: false, error: 'invalid' } }), 'invalid', false],
      [() => 'offline' as const, 'offline', true],
      [() => ({ status: 404, json: { ok: false, error: 'aus' } }), 'off', true],
      [() => ({ status: 429, json: { ok: false, error: 'rate' } }), 'rate', true],
      [() => ({ status: 500, json: 'kaputt' }), 'offline', true],
      // Antwort passt nicht zum Gutschein (andere Minuten): nicht buchen.
      [() => ({ status: 200, json: { ok: true, minutes: 60, id: entry.id } }), 'offline', true],
    ] as const) {
      const fake = fakeDeps(reply);
      expect(await redeemVoucher(entry, fake.deps), kind).toMatchObject({ kind, keep });
      expect(secondsOn(fake.state(), dayKey(NOON))).toBe(0);
    }
  });

  it('wartet bei vollen Öfen, ohne den Gutschein beim Server zu verbrauchen', async () => {
    let state = createBrezelbach();
    for (let i = 0; rewardRoomSeconds(state, NOON) >= 1800; i++) {
      state = applyReward(state, 'a', { sessionId: `p${i}`, gameId: `spiel${i}`, outcome: 'win', durationMs: 20 * 60_000, opponent: 'hard' }, NOON).state;
    }
    const fake = fakeDeps(() => ({ status: 200, json: { ok: true, minutes: 30, id: '0123456789abcdef' } }), state);
    expect(await redeemVoucher(await pendingFor(30), fake.deps)).toMatchObject({ kind: 'full', keep: true });
    expect(fake.calls()).toBe(0);
  });

  it('ohne Server-Adresse gilt das wie offline', async () => {
    expect(await askServer(null, await pendingFor(10), fetch)).toEqual({ kind: 'offline' });
  });

  it('hat für jedes Ergebnis eine kindgerechte Meldung', () => {
    for (const kind of ['full', 'offline', 'off', 'rate', 'guest', 'class'] as const) expect(outcomeMessage({ kind, keep: true }).text.length).toBeGreaterThan(10);
    for (const kind of ['used', 'invalid', 'duplicate'] as const) expect(outcomeMessage({ kind, keep: false }).title.length).toBeGreaterThan(3);
  });
});
