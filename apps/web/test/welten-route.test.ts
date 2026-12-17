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

  it('listet gipfelhuepfer und brezelbach-3d als draft-Welten im Metadaten-Katalog ohne 3D-Abhängigkeit', () => {
    const gipfel = worldInfoById('gipfelhuepfer');
    expect(gipfel).toBeDefined();
    expect(gipfel!.name).toBe('Gipfelhüpfer');
    expect(gipfel!.draft).toBe(true);
    expect(gipfel!.cameras).toEqual(['side25d', 'third', 'vrDiorama']);

    const brezel = worldInfoById('brezelbach-3d');
    expect(brezel).toBeDefined();
    expect(brezel!.name).toBe('Brezelbach 3D');
    expect(brezel!.draft).toBe(true);
    expect(brezel!.cameras).toEqual(['topdown', 'third', 'vrDiorama']);
    expect(parseRoute('#/welt/brezelbach-3d')).toEqual({ name: 'world', worldId: 'brezelbach-3d' });

    const kloetzchen = worldInfoById('kloetzchenland');
    expect(kloetzchen).toBeDefined();
    expect(kloetzchen!.name).toBe('Klötzchenland');
    expect(kloetzchen!.draft).toBe(true);
    expect(kloetzchen!.cameras).toEqual(['first', 'third', 'vrDiorama']);
    expect(kloetzchen!.vrCamera).toBe('vrDiorama');
    expect(parseRoute('#/welt/kloetzchenland')).toEqual({ name: 'world', worldId: 'kloetzchenland' });

    expect(worldInfos.some((w) => w.id === 'gipfelhuepfer')).toBe(true);
    expect(worldInfos.some((w) => w.id === 'brezelbach-3d')).toBe(true);
    expect(worldInfos.some((w) => w.id === 'kloetzchenland')).toBe(true);
  });
});
