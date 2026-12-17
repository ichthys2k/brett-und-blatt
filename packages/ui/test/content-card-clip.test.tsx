import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContentCard } from '../src';

const clips = [{ src: '/a.webm', type: 'video/webm' }];

describe('ContentCard mit bewegter Schleife', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('zeigt die Schleife über dem Bild, wenn Bewegung erlaubt ist', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('navigator', {});
    const html = renderToStaticMarkup(<ContentCard content="🐶" image="/a.webp" clips={clips} />);
    expect(html).toContain('bub-ccard-img');
    expect(html).toContain('bub-ccard-clip');
  });

  it('bleibt bei „Bewegung reduzieren“ beim Standbild', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    vi.stubGlobal('navigator', {});
    const html = renderToStaticMarkup(<ContentCard content="🐶" image="/a.webp" clips={clips} />);
    expect(html).toContain('bub-ccard-img');
    expect(html).not.toContain('bub-ccard-clip');
  });

  it('bleibt ohne Schleife und bei verdeckter Karte beim Standbild', () => {
    expect(renderToStaticMarkup(<ContentCard content="🐶" image="/a.webp" />)).not.toContain('bub-ccard-clip');
    expect(renderToStaticMarkup(<ContentCard content={null} clips={clips} />)).not.toContain('bub-ccard-clip');
  });
});
