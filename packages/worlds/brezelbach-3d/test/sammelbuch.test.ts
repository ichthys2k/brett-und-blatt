import { collectionTotals } from '@brett-und-blatt/hud/light';
import { ITEM_ICONS } from '@brett-und-blatt/ui/farbig';
import { describe, expect, it } from 'vitest';
import { BREZEL3D_CATALOG } from '../src/catalog';
import { BAUWERK_ICONS, brezelSammelbuch } from '../src/sammelbuch';

describe('Sammelbuch Mutschelland 3D', () => {
  it('zeigt jedes Bauwerk des Katalogs genau einmal, nach Art geordnet', () => {
    const book = brezelSammelbuch({ steht: new Set(), gemerkt: new Set() });
    const ids = book.sections.flatMap((s) => s.entries.map((e) => e.id));
    expect(ids.sort()).toEqual(BREZEL3D_CATALOG.map((s) => s.id).sort());
    expect(book.sections.map((s) => s.id)).toEqual(['haus', 'markt', 'natur', 'deko', 'weg']);
    expect(collectionTotals(book)).toEqual({ found: 0, total: BREZEL3D_CATALOG.length });
  });

  it('gebaut ist, was steht oder sich das Gerät gemerkt hat', () => {
    const book = brezelSammelbuch({ steht: new Set(['brunnen']), gemerkt: new Set(['haus-giebel']) });
    const found = book.sections.flatMap((s) => s.entries).filter((e) => e.found).map((e) => e.id);
    expect(found.sort()).toEqual(['brunnen', 'haus-giebel']);
  });

  it('Mini-Icons gibt es im Symbolsatz', () => {
    for (const name of Object.values(BAUWERK_ICONS)) expect(Object.keys(ITEM_ICONS)).toContain(name);
  });
});
