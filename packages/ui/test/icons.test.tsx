import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EMOJI_PATTERN, ICONS, TEXT_SYMBOLS, Icon, RichText, hasSprite, iconForGlyph, iconPlainText, splitEmoji } from '../src/icons';
// @ts-expect-error Skript ohne Typen
import { EMOJI_PATTERN as SCRIPT_PATTERN } from '../../../scripts/emoji-zaehlen.mjs';

describe('Symbole', () => {
  it('jedes Symbol im Katalog hat einen Sprite-Eintrag und einen Namen', () => {
    for (const [name, entry] of Object.entries(ICONS)) {
      expect(hasSprite(name), name).toBe(true);
      expect(entry.label.length, name).toBeGreaterThan(0);
    }
  });

  it('jedes Emoji gehört zu höchstens einem Symbol', () => {
    const seen = new Map<string, string>();
    for (const [name, entry] of Object.entries(ICONS)) {
      for (const glyph of entry.glyphs) {
        const key = glyph.replace(/\uFE0F/g, '');
        expect(seen.get(key), `${glyph} doppelt`).toBeUndefined();
        seen.set(key, name);
      }
    }
  });

  it('übersetzt Emoji mit und ohne Variantenwähler', () => {
    expect(iconForGlyph('🛡️')).toBe('schild');
    expect(iconForGlyph('🛡')).toBe('schild');
    expect(iconForGlyph('⌛')).toBe('sanduhr');
    expect(iconForGlyph('🦊')).toBeUndefined();
  });

  it('zerlegt Text und nennt Symbole für Vorlesegeräte', () => {
    expect(splitEmoji('60 🏆 gebacken')).toHaveLength(3);
    expect(iconPlainText('60 🏆 gebacken')).toBe('60 Pokal gebacken');
    expect(iconPlainText('Hallo 🦊')).toBe('Hallo');
  });

  it('zeichnet in currentColor, nie als Systememoji', () => {
    const html = renderToStaticMarkup(<Icon name="pokal" label="Pokal" />);
    expect(html).toContain('currentColor');
    expect(html).toContain('role="img"');
    const deko = renderToStaticMarkup(<Icon name="pokal" />);
    expect(deko).toContain('aria-hidden="true"');
    const rich = renderToStaticMarkup(<RichText text="🏆 und 🦊" />);
    expect(rich).not.toMatch(EMOJI_PATTERN);
    expect(rich).toContain('bub-icon-missing');
  });

  it('das Zählskript erkennt dasselbe wie das Muster', () => {
    const probe = '🏆 ⭐ ✅ ⚠️ 🦊 👨‍👩‍👧‍👦 ❤️ ☀️ ✓ → ▶ ♟ 🛡️ ➕';
    expect([...probe.matchAll(SCRIPT_PATTERN)].map((m) => m[0])).toEqual([...probe.matchAll(EMOJI_PATTERN)].map((m) => m[0]));
  });

  it('Textsymbole bleiben Text', () => {
    expect(splitEmoji('✓ fertig ★')).toEqual([{ text: '✓ fertig ★' }]);
    expect(TEXT_SYMBOLS.has('✓')).toBe(true);
  });
});
