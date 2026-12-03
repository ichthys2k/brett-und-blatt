import { describe, expect, it } from 'vitest';
import { generateLeadKeys, openProgress, sealProgress, PASSES_INFO, MAX_PASS_LEADS } from '../src/lib/classCrypto';
import { passEnvelopeRecipients } from '@brett-und-blatt/online';

describe('Klassenausweise teilen (#743): Verschlüsselung', () => {
  it('nur die Empfänger öffnen den Block; ein Lernstand-Schlüssel und Fremde nicht', async () => {
    const [a, b, outsider] = await Promise.all([generateLeadKeys(), generateLeadKeys(), generateLeadKeys()]);
    const payload = { v: 1, passes: [{ classCode: 'x', name: 'Kind', syncCode: 'geheim' }] };
    const blob = await sealProgress(payload, [{ id: 'aaaaaaaa', key: a.pub }, { id: 'bbbbbbbb', key: b.pub }], { info: PASSES_INFO, max: MAX_PASS_LEADS });
    expect(passEnvelopeRecipients(blob)).toEqual(['aaaaaaaa', 'bbbbbbbb']);
    expect(blob).not.toContain('geheim');
    expect(await openProgress(blob, 'aaaaaaaa', a.priv, PASSES_INFO)).toEqual(payload);
    expect(await openProgress(blob, 'bbbbbbbb', b.priv, PASSES_INFO)).toEqual(payload);
    // falscher Schlüssel, nicht eingepackte Kennung, falscher Verwendungszweck
    expect(await openProgress(blob, 'aaaaaaaa', outsider.priv, PASSES_INFO)).toBeNull();
    expect(await openProgress(blob, 'cccccccc', outsider.priv, PASSES_INFO)).toBeNull();
    expect(await openProgress(blob, 'aaaaaaaa', a.priv)).toBeNull();
  });

  it('nach dem Entfernen wird neu eingepackt: die Entfernte kann den neuen Block nicht öffnen', async () => {
    const [a, b] = await Promise.all([generateLeadKeys(), generateLeadKeys()]);
    const blob = await sealProgress({ v: 1, passes: [] }, [{ id: 'aaaaaaaa', key: a.pub }], { info: PASSES_INFO, max: MAX_PASS_LEADS });
    expect(await openProgress(blob, 'bbbbbbbb', b.priv, PASSES_INFO)).toBeNull();
    expect(await openProgress(blob, 'aaaaaaaa', b.priv, PASSES_INFO)).toBeNull();
  });
});
