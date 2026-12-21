import { describe, expect, it } from 'vitest';
import { SYMBOL_NAMES, symbolIcon, symbolSvg } from '../src/light';

describe('Symbolsatz Befehle', () => {
  it('hat Symbole ohne Schrift und mit gültigem Rahmen', () => {
    expect(SYMBOL_NAMES.length).toBeGreaterThanOrEqual(25);
    for (const n of SYMBOL_NAMES) {
      const s = symbolSvg(n);
      expect(s).toContain('viewBox="0 0 24 24"');
      expect(s).not.toContain('<text');
      expect(s.match(/<svg/g)).toHaveLength(1);
    }
  });
  it('liefert Bildsymbole und meldet Unbekanntes', () => {
    const i = symbolIcon('haus');
    expect(i.kind === 'image' && i.src.startsWith('data:image/svg+xml')).toBe(true);
    expect(() => symbolIcon('nichts')).toThrow();
  });
});
