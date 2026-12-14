import { DEFAULT_FIGURE, FIGURE_BONES, FIGURE_PART_SLOTS, FIGURE_PETS, figureFromSeed, withFigureValue } from '@brett-und-blatt/engine';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlayerFigure, clipKeyframes, figureSvg } from '../src';

describe('Spielfigur zeichnen (#1579)', () => {
  it('jedes Gelenk ist eine eigene Gruppe mit Drehpunkt, für Kind und Tier', () => {
    const svg = figureSvg(DEFAULT_FIGURE);
    for (const bone of FIGURE_BONES) {
      if (bone !== 'tail') expect(svg).toContain(`data-who="person" data-bone="${bone}"`);
      expect(svg).toContain(`data-who="pet" data-bone="${bone}"`);
    }
    expect(svg).toMatch(/transform-origin:139px 146px/);
  });

  it('jede Form zeichnet etwas Eigenes und nichts Undefiniertes', () => {
    for (const slot of FIGURE_PART_SLOTS) {
      const seen = new Set<string>();
      for (const form of slot.forms) {
        const svg = figureSvg(withFigureValue(DEFAULT_FIGURE, slot.key, form, 1));
        expect(svg).not.toMatch(/undefined|NaN/);
        seen.add(svg);
      }
      // Jede Form sieht anders aus (bei den Hosen ist ein Kleid nötig, damit alles gleich wäre).
      expect(seen.size, slot.key).toBe(slot.forms.length);
    }
    for (const kind of FIGURE_PETS) expect(figureSvg(withFigureValue(DEFAULT_FIGURE, 'tier', kind, null))).not.toMatch(/undefined|NaN/);
    expect(figureSvg(withFigureValue(DEFAULT_FIGURE, 'tier', 'keins', null))).not.toContain('data-who="pet"');
  });

  it('Kind oder Tier allein', () => {
    const spec = figureFromSeed('Mia');
    expect(figureSvg(spec, { pet: false })).not.toContain('data-who="pet"');
    expect(figureSvg(spec, { person: false })).not.toContain('data-who="person"');
  });

  it('Schlüsselbilder für Web Animations', () => {
    expect(clipKeyframes([{ at: 0 }, { at: 1, rot: -150, y: -4 }])).toEqual([
      { offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
      { offset: 1, transform: 'translate(0px, -4px) rotate(-150deg) scale(1, 1)' },
    ]);
  });

  it('die Komponente rendert ein beschriftetes Bild', () => {
    const html = renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} view="person" label="Figur von Mia" size={120} />);
    expect(html).toContain('aria-label="Figur von Mia"');
    expect(html).toContain('viewBox="0 -24 200 290"');
  });
});
