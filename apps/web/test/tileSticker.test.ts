import { readdirSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { navStickerUrl, tileStickerUrl } from '../src/lib/tileSticker';

const games = readdirSync('packages/games').filter((id) => existsSync(`packages/games/${id}/src/meta.ts`));

describe('Aufkleber der Kacheln', () => {
  it('jedes Spiel hat einen', () => {
    expect(games.filter((id) => !tileStickerUrl(id))).toEqual([]);
  });
  it('Reiter haben ihre Zeichen', () => {
    for (const tab of ['start', 'play', 'learn', 'together', 'me']) expect(navStickerUrl(tab)).toMatch(/^data:image\/svg\+xml,/);
  });
});
