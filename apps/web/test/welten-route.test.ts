import { describe, expect, it } from 'vitest';
import { FEATURES, featuresFromEnv } from '@brett-und-blatt/online';
import { FILTER_TABS, parseFilter } from '../src/lib/gameCatalog';
import { parseRoute, paths } from '../src/lib/router';
import { filterWorlds, publishedWorlds, worldInfoById, worldInfos } from '../src/lib/worlds';

describe('Welten-Routing & Lazy-Katalog (#1618, #1621)', () => {
  it('parst #/welt/<worldId>, #/welt/<worldId>/<code>?fallback=1 und #/bibliothek?rubrik=worlds sauber', () => {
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
    expect(parseRoute('#/bibliothek?rubrik=worlds')).toEqual({
      name: 'library',
      filter: 'worlds',
    });
    expect(paths.world('gipfelhuepfer')).toBe('#/welt/gipfelhuepfer');
    // Stadt allein (D2 #2161): ohne öffentliche Instanz; mit Raumcode bleibt es ein privater Raum.
    expect(paths.worldAlone('mutschelbach')).toBe('#/welt/mutschelbach?allein=1');
    expect(parseRoute('#/welt/mutschelbach?allein=1')).toEqual({ name: 'world', worldId: 'mutschelbach', allein: true });
    expect(parseRoute('#/welt/mutschelbach/ABCD')).toEqual({ name: 'world', worldId: 'mutschelbach', code: 'ABCD' });
    // Spielart im Link; die frühere Schneeballwiese führt in die Arena des Schneegestöbers.
    const arena = { name: 'world', worldId: 'schneegestoeber', mode: 'arena' };
    expect(parseRoute(paths.snowArena)).toEqual(arena);
    expect(parseRoute('#/schneeball')).toEqual(arena);
    expect(parseRoute(paths.worldRoom('schneegestoeber', 'WXYZ', { mode: 'arena', fallback: true }))).toEqual({ ...arena, code: 'WXYZ', fallback: true });
    expect(paths.worldRoom('gipfelhuepfer', 'WXYZ', { fallback: true })).toBe('#/welt/gipfelhuepfer/WXYZ?fallback=1');
  });

  it('listet die Pilotspiele und Sammelfieber als freigegebene Welten (draft: false) im Katalog', () => {
    const gipfel = worldInfoById('gipfelhuepfer');
    expect(gipfel).toBeDefined();
    expect(gipfel!.name).toBe('Gipfelhüpfer');
    expect(gipfel!.draft).toBe(false);
    expect(gipfel!.cameras).toEqual(['side25d', 'third', 'vrDiorama']);

    const brezel = worldInfoById('brezelbach-3d');
    expect(brezel).toBeDefined();
    expect(brezel!.name).toBe('Mutschelland 3D');
    expect(brezel!.draft).toBe(false);
    expect(brezel!.cameras).toEqual(['topdown', 'third', 'vrDiorama']);
    expect(parseRoute('#/welt/brezelbach-3d')).toEqual({ name: 'world', worldId: 'brezelbach-3d' });

    const kloetzchen = worldInfoById('kloetzchenland');
    expect(kloetzchen).toBeDefined();
    expect(kloetzchen!.name).toBe('Klötzchenland');
    expect(kloetzchen!.draft).toBe(false);
    expect(kloetzchen!.cameras).toEqual(['first', 'third', 'vrDiorama']);
    expect(kloetzchen!.vrCamera).toBe('vrDiorama');
    expect(parseRoute('#/welt/kloetzchenland')).toEqual({ name: 'world', worldId: 'kloetzchenland' });

    expect(worldInfos.length).toBeGreaterThanOrEqual(3);
    expect(publishedWorlds.map((w) => w.id).sort()).toEqual(['brezelbach-3d', 'dorf', 'farbenland', 'gipfelhuepfer', 'kloetzchenland', 'mutschelbach', 'sammelfieber', 'schneeball-arena', 'schneegestoeber']);
  });

  it('bietet die Rubrik Welten & Abenteuer, Suche/Spielerzahl-Filter und den Schul-Schalter welten-speichern', () => {
    expect(FILTER_TABS.some((t) => t.id === 'worlds' && t.label === 'Welten & Abenteuer')).toBe(true);
    expect(parseFilter('worlds')).toBe('worlds');
    expect(parseFilter('welten')).toBe('worlds');
    expect(filterWorlds(publishedWorlds, 4, 'voxel').map((w) => w.id)).toEqual(['kloetzchenland']);
    expect(filterWorlds(publishedWorlds, 100, '')).toEqual([]);
    expect('welten-speichern' in FEATURES).toBe(true);
    expect(featuresFromEnv('').has('welten-speichern')).toBe(false);
    expect(featuresFromEnv('welten-speichern').has('welten-speichern')).toBe(true);
  });
});

describe('Öffentliches Dorf (D1, #1837)', () => {
  it('parst #/dorf und kennt den Pfad', async () => {
    const { parseRoute, paths } = await import('../src/lib/router');
    expect(parseRoute('#/dorf')).toEqual({ name: 'dorf' });
    expect(paths.dorf).toBe('#/dorf');
    expect(parseRoute('#/welt/dorf/ABCD')).toMatchObject({ name: 'world', worldId: 'dorf' });
  });
});
