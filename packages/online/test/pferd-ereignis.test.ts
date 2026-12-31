import { describe, expect, it } from 'vitest';
import { worldEventAllowed } from '../src/room';

const wire = (p: unknown) => JSON.stringify({ k: 'e', p });

describe('Pferde-Ereignis im Raum', () => {
  it('lässt nur zwei kleine Nummern vom richtigen Absender durch', () => {
    const ok = (p: unknown) => worldEventAllowed(wire(p), 'm1', null, true, false);
    expect(ok({ type: 'pferd', by: 'm1', f: 2, s: 3 })).toBe(true);
    expect(ok({ type: 'pferd', by: 'm2', f: 0, s: 0 })).toBe(false);
    expect(ok({ type: 'pferd', by: 'm1', f: 'x', s: 0 })).toBe(false);
    expect(ok({ type: 'pferd', by: 'm1', f: 0, s: 99 })).toBe(false);
    expect(ok({ type: 'pferd', by: 'm1', f: 0, s: 0, txt: 'x' })).toBe(false);
  });
});
