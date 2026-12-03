import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { PlayerChip, PlayerShield, frameImageOf, setFrameImageResolver } from '../src';

afterEach(() => setFrameImageResolver(null));

describe('Avatar-Rahmen (#598)', () => {
  it('ohne Bildquelle oder bei unbekannter Kennung gibt es keinen Rahmen', () => {
    expect(frameImageOf('efeu')).toBeUndefined();
    setFrameImageResolver(() => '/efeu.webp');
    expect(frameImageOf('efeu')).toBe('/efeu.webp');
    expect(frameImageOf('gold')).toBeUndefined();
    expect(frameImageOf(undefined)).toBeUndefined();
  });

  it('der Chip zeichnet den Rahmen größer als das Zeichen, das Schild im Medaillon', () => {
    setFrameImageResolver(() => '/r.webp');
    const chip = renderToStaticMarkup(<PlayerChip name="Mia" avatar="🦊" symbol="X" active={false} clock={null} frame="sterne" />);
    expect(chip).toContain('class="bub-chip-frame"');
    expect(chip).toContain('src="/r.webp"');
    expect(chip).toMatch(/width:175\.\d+%/);
    const shield = renderToStaticMarkup(<PlayerShield avatar="🦊" size={96} frame="efeu" />);
    expect(shield).toContain('class="bub-crest-frame"');
    expect(renderToStaticMarkup(<PlayerShield avatar="🦊" size={96} />)).not.toContain('bub-crest-frame');
  });

  it('ohne Rahmen bleibt der Chip unverändert', () => {
    setFrameImageResolver(() => '/r.webp');
    expect(renderToStaticMarkup(<PlayerChip name="Mia" avatar="🦊" symbol="X" active={false} clock={null} />)).not.toContain('bub-chip-frame');
  });
});
