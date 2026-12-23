import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kulisseFuer, setzeKulisse } from '../src/lib/kulisseWahl';

const speicher = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => speicher.get(k) ?? null, setItem: (k: string, v: string) => void speicher.set(k, v) });

describe('Kulissenwahl je Spiel', () => {
  beforeEach(() => speicher.clear());

  it('merkt sich jedes Spiel einzeln', () => {
    setzeKulisse('checkers', 'oase');
    expect(kulisseFuer('checkers')).toBe('oase');
    expect(kulisseFuer('chess')).toBeNull();
  });

  it('behält die frühere Wahl für alle als Ausgangswert, je Spiel abwählbar', () => {
    speicher.set('brett-und-blatt:kulisse-wahl', 'winterwald');
    expect(kulisseFuer('checkers')).toBe('winterwald');
    setzeKulisse('checkers', null);
    expect(kulisseFuer('checkers')).toBeNull();
    expect(kulisseFuer('chess')).toBe('winterwald');
  });
});
