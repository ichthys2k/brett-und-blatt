import { describe, expect, it } from 'vitest';
import { parsePassTab } from '../src/console/passTabs';

describe('Unterreiter des Passes (#644)', () => {
  it('liest den Reiter aus der Adresse', () => {
    for (const old of ['stamps', 'stempel', 'trophies', 'pokale', 'album', 'stickers']) expect(parsePassTab(old)).toBe('stickers');
    expect(parsePassTab(undefined)).toBe('overview');
    expect(parsePassTab('unsinn')).toBe('overview');
  });
});
