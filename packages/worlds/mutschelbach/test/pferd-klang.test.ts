import { describe, expect, it } from 'vitest';
import catalog from '../../../ui/src/audio/catalog.json';
import { PFERD_KLAENGE, hufBoden, hufLaut } from '../src/pferd/klang';

describe('Klänge zum Reitpferd', () => {
  it('stehen alle im Katalog', () => {
    for (const name of PFERD_KLAENGE) expect(catalog, name).toHaveProperty([name]);
  });

  it('wählt den Hufschlag nach dem Boden', () => {
    const [x, z] = [730, 700]; // Gestüt Marbach, fern von Brücken
    expect(hufBoden(x, z, 'wiese', -5, false)).toBe('weich');
    expect(hufBoden(x, z, 'sand', -5, false)).toBe('weich');
    expect(hufBoden(x, z, 'weg', -5, false)).toBe('hart');
    expect(hufBoden(x, z, 'fels', -5, false)).toBe('hart');
    expect(hufBoden(x, z, 'wiese', -5, true)).toBe('hart');
    expect(hufBoden(x, z, 'wiese', 0.4, false)).toBe('wasser');
  });

  it('klingt schneller kräftiger und fern leiser', () => {
    expect(hufLaut(16)).toBeGreaterThan(hufLaut(3));
    expect(hufLaut(16)).toBeLessThanOrEqual(1);
    expect(hufLaut(3, 20)).toBeLessThan(hufLaut(3));
    expect(hufLaut(3, 60)).toBe(0);
  });
});
