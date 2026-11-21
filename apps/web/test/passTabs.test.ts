import { describe, expect, it } from 'vitest';
import { parsePassTab } from '../src/console/passTabs';

describe('Unterreiter des Passes (#644)', () => {
  it('liest den Reiter aus der Adresse', () => {
    expect(parsePassTab('stamps')).toBe('stamps');
    expect(parsePassTab(undefined)).toBe('overview');
    expect(parsePassTab('unsinn')).toBe('overview');
  });
});
