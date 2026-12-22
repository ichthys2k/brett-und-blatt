import { leeresBau, type WeltBau } from '@brett-und-blatt/weltbau';
import { GelaendeFeld, trage } from '@brett-und-blatt/weltbau';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ladeBau, speichereBau } from '../src/lib/weltbauStore';

const speicher = new Map<string, string>();
beforeEach(() => {
  speicher.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => speicher.get(k) ?? null,
    setItem: (k: string, v: string) => void speicher.set(k, v),
    removeItem: (k: string) => void speicher.delete(k),
  });
});

describe('Speicher des Welt-Editors', () => {
  it('behält einen Bau, der nur aus Geländeänderungen besteht', () => {
    const feld = new GelaendeFeld();
    trage(feld, () => 0, 'heben', 80, 20, { radius: 6, staerke: 1, weich: 0.5 }, null);
    const doc: WeltBau = { ...leeresBau('mutschelbach', 'mutschelbach-1'), ...ladeBau() };
    doc.gelaende = feld.zuDoc()!;
    expect(speichereBau(doc)).toBe(true);
    expect(ladeBau().gelaende).toEqual(doc.gelaende);
  });
});
