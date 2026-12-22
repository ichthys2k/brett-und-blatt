import { describe, expect, it } from 'vitest';
import { mausfangStandard, vollbildMausEnabled, vollbildStandard } from '../src/input/vollbildMaus';

describe('vollbildMausEnabled', () => {
  it('ist standardmäßig an', () => expect(vollbildMausEnabled('')).toBe(true));
  it('lässt sich mit ?maus=0 abschalten', () => {
    expect(vollbildMausEnabled('?maus=0')).toBe(false);
    expect(vollbildMausEnabled('?maus=aus')).toBe(false);
  });
});

describe('Standard beim Start (Vollbild und Mausfang)', () => {
  it('sind standardmäßig an', () => {
    expect(vollbildStandard('')).toBe(true);
    expect(mausfangStandard('')).toBe(true);
  });
  it('lassen sich über die Adresse abschalten', () => {
    expect(vollbildStandard('#/welt/dorf?vollbild=0')).toBe(false);
    expect(mausfangStandard('#/welt/dorf?mausfang=0')).toBe(false);
    expect(vollbildStandard('#/welt/dorf?mausfang=0')).toBe(true);
  });
});
