import { describe, expect, it } from 'vitest';
import { click, createBrezelbach, villageCard, villageScore } from '../src';

describe('Dorf für die Klassenkarte (#858)', () => {
  it('enthält nur Stufe, Bewohner und Stempel', () => {
    expect(villageCard(createBrezelbach())).toEqual({ rank: 0, residents: 0, stamps: 0 });
    const s = click(createBrezelbach(), 'a');
    const card = villageCard(s);
    expect(Object.keys(card).sort()).toEqual(['rank', 'residents', 'stamps']);
    expect(card.residents).toBeGreaterThanOrEqual(1);
    expect(card.stamps).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(card)).not.toMatch(/earned|device|a"/);
  });

  it('ordnet Dörfer nach Stufe, dann Stempel und Bewohnern', () => {
    expect(villageScore({ rank: 1, residents: 0, stamps: 0 })).toBeGreaterThan(villageScore({ rank: 0, residents: 11, stamps: 15 }));
    expect(villageScore({ rank: 0, residents: 3, stamps: 4 })).toBeGreaterThan(villageScore({ rank: 0, residents: 1, stamps: 2 }));
  });
});
