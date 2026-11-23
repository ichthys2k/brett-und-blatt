import { describe, expect, it } from 'vitest';
import { deviceName, generatePairingKeys, openEnvelope, pairingCheck, pairingKey, sealEnvelope } from '../apps/web/src/lib/pairingCrypto';

describe('Verschlüsselung beim Übertragen von Pässen (#732)', () => {
  it('beide Seiten leiten denselben Schlüssel und dasselbe Prüfbild ab', async () => {
    const creator = await generatePairingKeys();
    const joiner = await generatePairingKeys();
    expect(creator.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);
    const a = await pairingKey(creator, joiner.publicKey, 'ABCDEF', creator.publicKey, joiner.publicKey);
    const b = await pairingKey(joiner, creator.publicKey, 'ABCDEF', creator.publicKey, joiner.publicKey);
    const envelope = await sealEnvelope(b, { v: 1, passes: [{ name: 'Mia' }] });
    expect(envelope).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(await openEnvelope(a, envelope)).toEqual({ v: 1, passes: [{ name: 'Mia' }] });
    const check = await pairingCheck('ABCDEF', creator.publicKey, joiner.publicKey);
    expect(check).toHaveLength(3);
    expect(await pairingCheck('ABCDEF', creator.publicKey, joiner.publicKey)).toEqual(check);
  });

  it('ein Dritter mit eigenem Schlüssel kann den Umschlag nicht öffnen, und sein Prüfbild weicht meist ab', async () => {
    const creator = await generatePairingKeys();
    const joiner = await generatePairingKeys();
    const stranger = await generatePairingKeys();
    const real = await pairingKey(joiner, creator.publicKey, 'ABCDEF', creator.publicKey, joiner.publicKey);
    const fake = await pairingKey(stranger, creator.publicKey, 'ABCDEF', creator.publicKey, stranger.publicKey);
    const envelope = await sealEnvelope(real, { geheim: true });
    expect(await openEnvelope(fake, envelope)).toBeNull();
    expect(await openEnvelope(real, 'kaputt')).toBeNull();
    // Ein anderer Kurzcode ergibt einen anderen Schlüssel.
    const otherCode = await pairingKey(creator, joiner.publicKey, 'ABCDEG', creator.publicKey, joiner.publicKey);
    expect(await openEnvelope(otherCode, envelope)).toBeNull();
  });

  it('nennt Geräte kurz', () => {
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0')).toBe('Edge · Windows');
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iPhone');
    expect(deviceName('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36')).toBe('Chrome · Android-Handy');
  });
});
