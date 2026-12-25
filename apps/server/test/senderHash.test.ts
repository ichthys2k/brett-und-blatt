import { describe, expect, it } from 'vitest';
import { senderHash, senderSecret } from '../src/senderHash';

const now = Date.UTC(2026, 11, 25, 12);

describe('Hash eines Absenders', () => {
  it('ist mit gleichem Geheimnis stabil und hängt an Geheimnis, Zweck, Absender und Tag', async () => {
    const base = await senderHash('geheim', 'AB12', '203.0.113.7', now, 12);
    expect(base).toMatch(/^[0-9a-f]{24}$/);
    expect(await senderHash('geheim', 'AB12', '203.0.113.7', now + 1000, 12)).toBe(base);
    expect(await senderHash('anders', 'AB12', '203.0.113.7', now, 12)).not.toBe(base);
    expect(await senderHash('geheim', 'CD34', '203.0.113.7', now, 12)).not.toBe(base);
    expect(await senderHash('geheim', 'AB12', '203.0.113.8', now, 12)).not.toBe(base);
    expect(await senderHash('geheim', 'AB12', '203.0.113.7', now + 86_400_000, 12)).not.toBe(base);
  });

  it('ohne Secret gilt je Instanz derselbe Zufallswert', () => {
    expect(senderSecret('x')).toBe('x');
    const random = senderSecret(undefined);
    expect(random).toMatch(/^[0-9a-f]{64}$/);
    expect(senderSecret('')).toBe(random);
  });
});
