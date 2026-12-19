import { BLOCK_GLUEHPILZ, BLOCK_LEUCHTSTEIN, VOXEL_MIN_LIGHT, getVoxelBlockDef } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { lightEnabled, minLightOf } from '../src/licht';
import { ITEM_BLOCK, craft, createKreislaufState, dropsOf, isMineable } from '../src/kreislauf';

describe('Licht im Klötzchenland (#1842)', () => {
  it('ist standardmäßig an und geht mit ?licht=0 oder gespeichert 0 aus', () => {
    expect(lightEnabled({ search: '', hash: '' })).toBe(true);
    expect(lightEnabled({ search: '?licht=1', hash: '' })).toBe(true);
    expect(lightEnabled({ search: '', hash: '#/welt/kloetzchenland?licht=an' })).toBe(true);
    expect(lightEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(lightEnabled({ search: '?licht=0', hash: '' }, '1')).toBe(false);
  });

  it('„Nacht heller“ hebt die Untergrenze an, ohne sie gilt 0,22', () => {
    expect(minLightOf(false)).toBe(VOXEL_MIN_LIGHT);
    expect(minLightOf(true)).toBeGreaterThan(VOXEL_MIN_LIGHT);
  });

  it('Leuchtstein aus Erz und Glas, Glühpilz aus Sprungpilz und Erz; beide setzbar und abbaubar', () => {
    const s0 = { ...createKreislaufState(), beutel: { erz: 2, glas: 1, pilz: 1 } };
    const s1 = craft(s0, 'leuchtstein')!;
    expect(s1.beutel).toMatchObject({ erz: 1, glas: 0, leuchtstein: 2 });
    const s2 = craft(s1, 'gluehpilz')!;
    expect(s2.beutel).toMatchObject({ erz: 0, pilz: 0, gluehpilz: 2 });
    for (const [item, block] of [['leuchtstein', BLOCK_LEUCHTSTEIN], ['gluehpilz', BLOCK_GLUEHPILZ]] as const) {
      expect(ITEM_BLOCK[item]).toBe(block);
      expect(isMineable(block)).toBe(true);
      expect(dropsOf(block, [0, 0, 0])).toEqual([{ item, count: 1 }]);
      expect(getVoxelBlockDef(block).emits).toBeGreaterThan(0);
    }
  });
});
