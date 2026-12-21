// @vitest-environment node
/** Palette und Details der Werkstatt (Strategie-UI S5): Filter, Markup, Namen als aria-label, keine Emoji. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Inspector } from '../src/Inspector';
import { Palette, paletteFilter, type PaletteEntry } from '../src/Palette';

const g = (name: string) => ({ kind: 'glyph' as const, name });
const entries: PaletteEntry[] = [
  { id: 'baum', label: 'Baum', icon: g('a'), category: 'natur' },
  { id: 'stein', label: 'Stein', icon: g('b'), category: 'natur' },
  { id: 'haus', label: 'Haus', icon: g('c'), category: 'bauten', cost: '3 Holz' },
];

describe('Palette', () => {
  it('filtert nach Kategorie, die Suche geht über alle', () => {
    expect(paletteFilter(entries, 'natur', '').map((e) => e.id)).toEqual(['baum', 'stein']);
    expect(paletteFilter(entries, 'natur', 'HAU').map((e) => e.id)).toEqual(['haus']);
    expect(paletteFilter(entries, 'natur', 'xyz')).toEqual([]);
  });
  it('zeichnet Kacheln als Symbolknöpfe mit Name und Kosten im aria-label', () => {
    const html = renderToStaticMarkup(createElement(Palette, { entries, categories: [{ id: 'natur', label: 'Natur', icon: g('t') }, { id: 'bauten', label: 'Bauten', icon: g('h') }], selected: 'stein', onSelect: () => undefined }));
    expect(html).toContain('aria-label="Baum"');
    expect(html).not.toContain('aria-label="Haus. Kosten 3 Holz"'); // andere Kategorie
    expect(html).toContain('aria-pressed="true"');
    expect(/\p{Extended_Pictographic}/u.test(html)).toBe(false);
  });
});

describe('Inspector', () => {
  it('nennt Feld und Wert für Vorleser und bietet − und + nur bei step', () => {
    const html = renderToStaticMarkup(createElement(Inspector, { title: 'Haus', icon: g('h'), fields: [{ id: 'rot', label: 'Drehung', icon: g('r'), value: '90°' }, { id: 'size', label: 'Größe', icon: g('s'), value: '1,0', step: true }], onChange: () => undefined, actions: [{ id: 'del', label: 'Entfernen', icon: g('x') }] }));
    expect(html).toContain('Drehung: 90°');
    expect(html).toContain('Größe kleiner');
    expect(html).not.toContain('Drehung kleiner');
    expect(html).toContain('aria-label="Entfernen"');
  });
});
