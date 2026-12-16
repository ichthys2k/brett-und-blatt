import { describe, expect, it } from 'vitest';
import { parseRoute, paths } from '../src/lib/router';
import { worldInfoById, worldInfos } from '../src/lib/worlds';

describe('Welten-Routing & Lazy-Katalog (#1618)', () => {
  it('parst #/welt/<worldId> und #/welt/<worldId>/<code>?fallback=1 sauber', () => {
    expect(parseRoute('#/welt/gipfelhuepfer')).toEqual({
      name: 'world',
      worldId: 'gipfelhuepfer',
    });
    expect(parseRoute('#/welt/gipfelhuepfer/ABCD?fallback=1')).toEqual({
      name: 'world',
      worldId: 'gipfelhuepfer',
      code: 'ABCD',
      fallback: true,
    });
    expect(paths.world('gipfelhuepfer')).toBe('#/welt/gipfelhuepfer');
    expect(paths.worldRoom('gipfelhuepfer', 'WXYZ', { fallback: true })).toBe('#/welt/gipfelhuepfer/WXYZ?fallback=1');
  });

  it('listet gipfelhuepfer als draft-Welt im Metadaten-Katalog ohne 3D-Abhängigkeit', () => {
    const info = worldInfoById('gipfelhuepfer');
    expect(info).toBeDefined();
    expect(info!.name).toBe('Gipfelhüpfer');
    expect(info!.draft).toBe(true);
    expect(info!.cameras).toEqual(['side25d', 'third', 'vrDiorama']);
    expect(worldInfos.some((w) => w.id === 'gipfelhuepfer')).toBe(true);
  });
});
