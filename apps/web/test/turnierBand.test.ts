import { describe, expect, it } from 'vitest';
import { aktiveTurniere } from '../src/console/stadt/TurnierBand';

describe('Turnier-Band der Stadt', () => {
  it('nimmt laufende und offene Turniere, höchstens zwei', () => {
    const liste = aktiveTurniere([
      { code: 'AAAA1111', name: 'A', phase: 'running' },
      { code: 'BBBB2222', name: 'B', phase: 'finished' },
      { code: 'CCCC3333', name: 'C', archived: true },
      { code: 'DDDD4444', name: 'D', phase: 'signup' },
      { code: 'EEEE5555', name: 'E' },
    ]);
    expect(liste.map((k) => k.code)).toEqual(['AAAA1111', 'DDDD4444']);
  });
});
