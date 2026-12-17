import { describe, expect, it } from 'vitest';
import { vollbildMausEnabled } from '../src/ui/vollbildMaus';

describe('vollbildMausEnabled', () => {
  it('ist standardmäßig an', () => expect(vollbildMausEnabled('')).toBe(true));
  it('lässt sich mit ?maus=0 abschalten', () => {
    expect(vollbildMausEnabled('?maus=0')).toBe(false);
    expect(vollbildMausEnabled('?maus=aus')).toBe(false);
  });
});
