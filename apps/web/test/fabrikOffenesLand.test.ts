/* Offenes Land (#2577, Gelände G2): Wo gegraben wird, entsteht kein neuer Bauplatz. */
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { TILE_CELLS, landId, type Region } from '@brett-und-blatt/gelaende';
import { createWorksite, openPit } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { openFactory, putFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { restoreWorks } from '@brett-und-blatt/fabrik-gelaende/save';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);

describe('Bauplätze neben offenem Land', () => {
  it('legt keinen an, wo offenes Land angrenzt', () => {
    const opened = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, 1_700_000_000_000, 'empty');
    if (!opened.ok) throw new Error(opened.reason);
    const region: Region = { id: landId(20, 20), layer: 'group', owner: 'gruppe', tx: 20, tz: 20, tw: 1, th: 1 };
    const flat = { width: TILE_CELLS, height: TILE_CELLS, cm: new Int16Array(TILE_CELLS * TILE_CELLS) };
    const stored = putFactory(createWorksite('gruppe'), opened.factory, DIG_VERSIONS);
    if (!stored.ok) throw new Error(stored.reason);
    const { worksite } = stored;
    const read = restoreWorks({ ...worksite, pits: [...worksite.pits, openPit(region, flat, DIG_VERSIONS)] }, ground, DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    expect(read.works.foreseeFound(21, 21)).toContain('gegraben');
    expect(read.works.foreseeFound(22, 20)).toBeNull();
    expect(opened.factory.works.foreseeFound(21, 21)).toBeNull();
  });
});
