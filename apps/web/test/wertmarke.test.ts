import { describe, expect, it } from 'vitest';
import { addPending, redeemVoucher, sanitizePending } from '../src/lib/voucherCore';
import { parseRedeemCode } from '@brett-und-blatt/online';

const TOKEN = 'w1.2.0123456789abcdef.957e0d6bc31558cff2b2fdfda87b8614';

describe('Wertmarken im Beutel', () => {
  it('bleiben mit Stufe im Beutel und werden nicht als Backzeit eingelöst', async () => {
    const { list, entry } = addPending([], parseRedeemCode(TOKEN)!, 'a'.repeat(32), 1);
    expect(entry.tier).toBe(2);
    expect(sanitizePending(JSON.parse(JSON.stringify(list)))[0]?.tier).toBe(2);
    let asked = false;
    const outcome = await redeemVoucher(entry, {
      server: 'http://x',
      fetch: (async () => {
        asked = true;
        return new Response('{}');
      }) as typeof fetch,
      now: () => 0,
      load: () => {
        throw new Error('darf nicht gelesen werden');
      },
      update: () => {
        throw new Error('darf nicht buchen');
      },
      deviceId: 'a',
    });
    expect(outcome).toEqual({ kind: 'token', keep: true });
    expect(asked).toBe(false);
  });
});
