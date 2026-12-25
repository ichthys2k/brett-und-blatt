import { describe, expect, it } from 'vitest';
import { worldEventAllowed } from '../src/room';

const wire = (p: unknown) => JSON.stringify({ k: 'e', p });

describe('Feldflur-Ereignis im Raum', () => {
  it('lässt nur kleine Zahlen vom richtigen Absender durch', () => {
    const ok = (p: unknown) => worldEventAllowed(wire(p), 'm1', null, true, false);
    expect(ok({ type: 'feld', by: 'm1', b: [0, 7, 19, 3] })).toBe(true);
    expect(ok({ type: 'feld', by: 'm2', b: [0] })).toBe(false);
    expect(ok({ type: 'feld', by: 'm1', b: ['hallo'] })).toBe(false);
    expect(ok({ type: 'feld', by: 'm1', b: [20] })).toBe(false);
    expect(ok({ type: 'feld', by: 'm1', b: [0], txt: 'x' })).toBe(false);
  });
});
