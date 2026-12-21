// @vitest-environment node
/** Fußleiste (Strategie-UI S1 #2127): gezeichnetes Markup, Beschriftung nach Position, keine Emoji, Sperrgrund im Vorleser-Text. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CommandDeck } from '../src/CommandDeck';
import type { DeckSpec } from '../src/light';

const glyph = (name: string) => ({ kind: 'glyph' as const, name });
const spec: DeckSpec = {
  modes: [
    {
      id: 'befehlen',
      label: 'Befehlen',
      icon: glyph('arrow-right'),
      grid: [
        { id: 'gehen', label: 'Gehen', icon: glyph('arrow-right'), hint: 'Dann Ziel anklicken' },
        null,
        null,
        { id: 'bauen', label: 'Bauen', icon: glyph('wrench'), disabled: true, reason: 'Es fehlen 2 Holz' },
      ],
    },
    { id: 'werkstatt', label: 'Werkstatt', icon: glyph('wrench'), grid: [] },
  ],
};

describe('CommandDeck', () => {
  const html = renderToStaticMarkup(createElement(CommandDeck, { spec, mode: 'befehlen', onCommand: () => undefined, map: 'KARTE', selection: 'AUSWAHL' }));
  it('legt Karte, Auswahl und Raster in einen Rahmen', () => {
    expect(html).toContain('data-hud-deck="befehlen"');
    expect(html.indexOf('KARTE')).toBeLessThan(html.indexOf('AUSWAHL'));
    expect(html.indexOf('AUSWAHL')).toBeLessThan(html.indexOf('data-hud-grid'));
  });
  it('beschriftet nach Position (QWERTZ) und trägt den Sperrgrund im aria-label', () => {
    expect(html).toContain('>Q<');
    expect(html).toContain('>A<'); // Platz 4 liegt in der zweiten Reihe links
    expect(html).toContain('Bauen. Es fehlen 2 Holz');
  });
  it('zeigt Modus-Knöpfe nur bei mehreren Modi und ohne Emoji', () => {
    expect(html).toContain('data-hud-mode="werkstatt"');
    expect(/\p{Extended_Pictographic}/u.test(html)).toBe(false);
  });
});
