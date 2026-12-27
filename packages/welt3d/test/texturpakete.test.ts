import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TEXTURPAKETE, parseTexturPaket } from '../src/voxel/pakete';

/** Breite und Höhe aus dem WebP-Kopf (verlustbehaftet, verlustfrei oder erweitert). */
function webpSize(path: string): [number, number] {
  const b = readFileSync(path);
  const form = b.toString('ascii', 12, 16);
  if (form === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (form === 'VP8L') return [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >>> 14) & 0x3fff) + 1];
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('Texturpakete der Klötzchen-Welt', () => {
  const files = Object.values(TEXTURPAKETE).map((url) => (url.startsWith('file:') ? fileURLToPath(url) : url));

  it('haben dasselbe Raster wie der Atlas und bleiben klein', () => {
    const [atlas, ...packs] = files as [string, ...string[]];
    for (const pack of packs) {
      expect(webpSize(pack)).toEqual(webpSize(atlas));
      expect(statSync(pack).size).toBeLessThanOrEqual(150 * 1024);
    }
  });

  it('nimmt nur bekannte Kennungen an', () => {
    expect(parseTexturPaket('sticker')).toBe('sticker');
    expect(parseTexturPaket('toString')).toBeNull();
    expect(parseTexturPaket(null)).toBeNull();
  });
});
