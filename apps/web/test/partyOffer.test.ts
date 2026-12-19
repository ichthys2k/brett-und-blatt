import { describe, expect, it } from 'vitest';
import { PARTY_OFFER_MS, partyOffer } from '../src/lib/partyOffer';

describe('Angebot „Zusammenbleiben?“', () => {
  it('gilt zehn Minuten und lässt sich ablehnen', () => {
    partyOffer.set('🐶🐱🦊🐻', 1000);
    expect(partyOffer.current(1000 + PARTY_OFFER_MS - 1)).toBe('🐶🐱🦊🐻');
    expect(partyOffer.current(1000 + PARTY_OFFER_MS)).toBeNull();
    partyOffer.set('🐶🐱🦊🐻');
    partyOffer.clear();
    expect(partyOffer.current()).toBeNull();
  });
});
