import { describe, expect, it } from 'vitest';
import { roomCodeFromInput } from '../src/lib/roomCodeInput';

describe('Raumcode aus der Eingabe (#641)', () => {
  it('liest Einladungslinks und lehnt Unsinn ab', () => {
    expect(roomCodeFromInput('unsinn')).toBeNull();
    const direct = roomCodeFromInput('🦊🍎🚀🎈');
    const viaLink = roomCodeFromInput(`https://spiele.lipponer.de/#/raum/${encodeURIComponent('🦊🍎🚀🎈')}`);
    expect(viaLink).toBe(direct);
  });
});
