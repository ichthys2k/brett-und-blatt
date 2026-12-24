import { describe, expect, it } from 'vitest';
import { SPRITE } from '../packages/ui/src/icons/sprite';
import { STICKER_SPRITE } from '../packages/ui/src/icons/stickerSprite';
import { stickerBody } from '../packages/ui/src/icons/stickerLook';

describe('Sticker-Symbole', () => {
  it('jedes Strich-Symbol hat eine Sticker-Fassung (sonst scripts/icons/sticker-symbole.mjs laufen lassen)', () => {
    expect(Object.keys(STICKER_SPRITE).sort()).toEqual(Object.keys(SPRITE).sort());
  });

  it('zeichnet Stanzrand und Form', () => {
    for (const name of Object.keys(SPRITE)) {
      const body = stickerBody(name)!;
      expect(body, name).toContain('#fff');
      expect(body.match(/<(path|circle|rect|line|polyline|polygon|ellipse)/), name).not.toBeNull();
    }
  });
});
