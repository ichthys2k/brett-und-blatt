// @vitest-environment node
/** Ortsanzeige (Vorhaben #1964, G2 #1967): Tageszeit, Vorleser-Text, Lage unter dem Menüknopf und das gezeichnete Markup. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WorldChip } from '../src/WorldChip';
import { DEFAULT_LAYOUTS, daypartOfPhase, placeWidgets, worldChipSpeech } from '../src/light';

const EMOJI = /\p{Extended_Pictographic}/u;

describe('Ortsanzeige: Regeln', () => {
  it('teilt den Tag in vier Zeiten (gleiche Grenzen wie die Tageszeit-Uhr)', () => {
    expect([0, 0.1, 0.19, 0.21, 0.34, 0.36, 0.5, 0.64, 0.66, 0.79, 0.81, 0.99, 1.1, -0.1].map(daypartOfPhase)).toEqual([
      'night', 'night', 'night', 'morning', 'morning', 'day', 'day', 'day', 'evening', 'evening', 'night', 'night', 'night', 'night',
    ]);
  });

  it('spricht Ort, Tageszeit, Wetter und Hinweis', () => {
    expect(worldChipSpeech({ place: 'Brunnen', daypart: { id: 'day', label: 'Tag' }, weather: { id: 'rain', label: 'Regen' }, note: 'Dorf 1 · 12/32' })).toBe('Ort: Brunnen. Tag, Regen. Dorf 1 · 12/32');
    expect(worldChipSpeech({ place: 'Brunnen' })).toBe('Ort: Brunnen');
  });
});

describe('Ortsanzeige: Lage', () => {
  for (const form of ['desktop', 'tv', 'phone-portrait', 'phone-landscape'] as const) {
    it(`${form}: unter dem Menüknopf, links ausgerichtet, ohne Überlappung`, () => {
      const size = form === 'phone-portrait' ? [390, 844] : form === 'phone-landscape' ? [844, 390] : form === 'tv' ? [1920, 1080] : [1280, 800];
      const result = placeWidgets(DEFAULT_LAYOUTS[form]!, size[0]!, size[1]!, {}, 1, { widgets: ['menuButton', 'world', 'people'] });
      expect(result.missing).toEqual([]);
      const menu = result.rects.find((r) => r.widget === 'menuButton')!;
      const world = result.rects.find((r) => r.widget === 'world')!;
      expect(world.y).toBeGreaterThanOrEqual(menu.y + menu.height);
      expect(world.x).toBeLessThan(size[0]! / 4);
    });
  }
});

describe('Ortsanzeige: Markup', () => {
  const html = renderToStaticMarkup(createElement(WorldChip, { place: 'Rathaus', daypart: { id: 'evening', label: 'Abend' }, weather: { id: 'snow', label: 'Schnee' }, note: 'Dorf 1 · 3/32', onHome: () => undefined }));

  it('zeigt Ort, Wort und Symbol je Tageszeit und Wetter und den Knopf „Zurück an meinen Platz“', () => {
    expect(html).toContain('Rathaus');
    expect(html).toContain('Abend · Schnee · Dorf 1 · 3/32');
    expect(html).toContain('data-daypart="evening"');
    expect(html).toContain('data-weather="snow"');
    expect(html).toContain('aria-label="Zurück an meinen Platz"');
    expect(html).toContain('aria-label="Ort: Rathaus. Abend, Schnee. Dorf 1 · 3/32"');
  });

  it('kommt ohne Emoji aus und lässt den Knopf ohne Rückruf weg', () => {
    expect(EMOJI.test(html)).toBe(false);
    expect(renderToStaticMarkup(createElement(WorldChip, { place: 'Brunnen' }))).not.toContain('data-hud-world-home');
  });
});
