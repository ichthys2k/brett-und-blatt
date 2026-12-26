import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { PlayerChip, PlayerPortrait, clockTone, setAvatarImageResolver } from '../src';
import { portraitBadgePadding } from '../src/PlayerPortrait';

afterEach(() => setAvatarImageResolver(null));

describe('PlayerPortrait', () => {
  it('löst das Bild auf, ein eigenes Bild geht vor, Bot ohne Bild zeigt 🤖', () => {
    setAvatarImageResolver((a) => (a === '🦊' ? '/fuchs.svg' : undefined));
    const html = renderToStaticMarkup(<PlayerPortrait avatar="🦊" size={72} symbol={<b>X</b>} />);
    expect(html).toContain('/fuchs.svg');
    expect(html).toContain('<b>X</b>');
    expect(renderToStaticMarkup(<PlayerPortrait avatar="🦊" picture="/ich.svg" size={72} />)).toContain('/ich.svg');
    expect(renderToStaticMarkup(<PlayerPortrait avatar="bot:x" size={72} />)).toContain('🤖');
  });
  it('das Abzeichen lässt dem Platzzeichen Platz (#605)', () => {
    for (const size of [24, 40, 56, 72, 96, 144]) {
      const badge = Math.max(18, Math.round(size * 0.3));
      expect(badge - 4 - 2 * portraitBadgePadding(badge), `Größe ${size}`).toBeGreaterThanOrEqual(10);
    }
  });
  it('mit Uhr: Zeitbalken', () => {
    const clock = { kind: 'perMove', running: true, usingBank: false, leftMs: 1, bankLeftMs: null, expired: false, fraction: 0.3 } as const;
    const html = renderToStaticMarkup(<PlayerPortrait avatar="🦊" size={72} clock={clock} />);
    expect(html).toContain('bub-portrait-bar');
    expect(html).toContain('data-tone="warning"');
    expect(renderToStaticMarkup(<PlayerPortrait avatar="🦊" size={72} />)).not.toContain('bub-portrait-bar');
  });
});

describe('clockTone', () => {
  it('Töne', () => {
    expect(clockTone(null)).toBe('idle');
    const base = { kind: 'perMove', running: true, usingBank: false, leftMs: 1, bankLeftMs: null, expired: false } as const;
    expect(clockTone({ ...base, fraction: 0.9 })).toBe('ok');
    expect(clockTone({ ...base, fraction: 0.3 })).toBe('warning');
    expect(clockTone({ ...base, fraction: 0.1 })).toBe('danger');
  });
});

describe('PlayerChip size="card"', () => {
  const props = { name: 'Mia', symbol: '●', avatar: '🦊', active: true, clock: null } as const;
  it('zeigt das runde Bild statt Ring und Avatar im Namen', () => {
    const html = renderToStaticMarkup(<PlayerChip {...props} size="card" />);
    expect(html).toContain('data-size="card"');
    expect(html).toContain('bub-portrait');
    expect(html).not.toContain('bub-ring');
    expect(html).toContain('Bild von Mia');
  });
  it('kompakt bleibt kompakt', () => {
    const html = renderToStaticMarkup(<PlayerChip {...props} />);
    expect(html).toContain('bub-ring');
    expect(html).not.toContain('bub-portrait');
    expect(html).not.toContain('data-size');
  });
});
