import { describe, expect, it } from 'vitest';

import { ITEM_TYPES } from '../src/items';
import { STICKER_IDS, stickerLayers, stickerUrl } from '../src/sticker';
import { STICKER_DEPTH, STICKER_SLICES, sliceGeometry, stickerCell } from '../src/ui/Funde';

describe('Schneegestöber: Aufkleber der Funde', () => {
  it('hat für jeden Gegenstand und die Mütze ein eigenes Bild', () => {
    for (const id of [...ITEM_TYPES, 'cap' as const]) {
      expect(stickerCell(id)).toBeGreaterThanOrEqual(0);
      expect(stickerLayers(id).length).toBeGreaterThan(2);
      expect(stickerUrl(id)).toMatch(/^data:image\/svg\+xml,/);
    }
    expect(new Set(STICKER_IDS.map(stickerUrl)).size).toBe(STICKER_IDS.length);
  });

  it('ist ein dicker Stapel mit Bild vorn und hinten', () => {
    const g = sliceGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z - g.boundingBox!.min.z).toBeCloseTo(STICKER_DEPTH);
    const face = Array.from(g.getAttribute('face').array).filter((_, i) => i % 4 === 0);
    expect(face).toEqual([1, ...Array(STICKER_SLICES - 2).fill(0), 1]);
    g.dispose();
  });
});
