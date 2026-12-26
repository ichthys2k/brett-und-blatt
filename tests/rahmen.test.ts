import { KNOWN_FRAMES, frameField } from '../packages/online/src';
import { describe, expect, it } from 'vitest';

// Rahmen zeigt die Oberfläche nicht mehr; ältere Clients dürfen sie weiter senden.
describe('Avatar-Rahmen im Protokoll (#598)', () => {
  it('der Server nimmt nur bekannte Kennungen an', () => {
    for (const id of KNOWN_FRAMES) expect(frameField(id)).toEqual({ frame: id });
    expect(frameField('gold')).toEqual({});
    expect(frameField(3)).toEqual({});
  });
});
