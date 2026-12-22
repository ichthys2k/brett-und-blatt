import { describe, expect, it } from 'vitest';

import { istOeffentlicherRaum, NAMEN_REICHWEITE, NAMEN_REICHWEITE_OEFFENTLICH, namenAuswahl, namenLage, setNamenLage, NAMEN_LAGE_STANDARD } from '../src/sozial/namen';

const at = (id: string, x: number) => ({ id, pos: [x, 0, 0] });

describe('Namensschilder', () => {
  it('zeigt öffentlich nur ganz in der Nähe, privat weiter', () => {
    const alle = [at('nah', 3), at('mittel', 12), at('fern', NAMEN_REICHWEITE + 1)];
    expect(namenAuswahl([0, 0, 0], alle, NAMEN_REICHWEITE_OEFFENTLICH)).toEqual(['nah']);
    expect(namenAuswahl([0, 0, 0], alle, NAMEN_REICHWEITE)).toEqual(['nah', 'mittel']);
  });

  it('gilt ohne Raumangabe als öffentlich', () => {
    expect(istOeffentlicherRaum(null)).toBe(true);
    expect(istOeffentlicherRaum({ lobby: { isPublic: true } })).toBe(true);
    expect(istOeffentlicherRaum({ lobby: { isPublic: false }, dorf: true })).toBe(true);
    expect(istOeffentlicherRaum({ lobby: { isPublic: false }, tavern: true })).toBe(true);
    expect(istOeffentlicherRaum({ lobby: { isPublic: false } })).toBe(false);
  });

  it('merkt sich die gemeldete Raumlage', () => {
    expect(namenLage().oeffentlich).toBe(true);
    setNamenLage({ oeffentlich: false, party: new Set(['Fuchs']), versteckt: new Set() });
    expect(namenLage().party.has('Fuchs')).toBe(true);
    setNamenLage(NAMEN_LAGE_STANDARD);
  });
});
