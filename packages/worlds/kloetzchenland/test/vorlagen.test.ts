import { VORLAGE_MAX_BLOECKE, VOXEL_BLOCK_DEFS, BLOCK_TABLE, drehe, vorlageInWelt } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { VORLAGEN, VORLAGEN_KATEGORIEN, vorlageById } from '../src/vorlagen';

describe('Bauvorlagen (#1640)', () => {
  it('sind zwischen 100 und 200 und haben eindeutige Kennungen und Namen', () => {
    expect(VORLAGEN.length).toBeGreaterThanOrEqual(100);
    expect(VORLAGEN.length).toBeLessThanOrEqual(200);
    expect(new Set(VORLAGEN.map((v) => v.id)).size).toBe(VORLAGEN.length);
    expect(new Set(VORLAGEN.map((v) => v.name)).size).toBe(VORLAGEN.length);
    expect(VORLAGEN_KATEGORIEN.length).toBeGreaterThanOrEqual(5);
  });

  it('bestehen aus gültigen, nicht leeren und nicht zu großen Blocklisten', () => {
    for (const v of VORLAGEN) {
      expect(v.bloecke.length, v.id).toBeGreaterThan(2);
      expect(v.bloecke.length, v.id).toBeLessThanOrEqual(VORLAGE_MAX_BLOECKE);
      expect(Math.max(...v.groesse), v.id).toBeLessThanOrEqual(24);
      for (const [x, y, z, b] of v.bloecke) {
        expect(x >= 0 && y >= 0 && z >= 0 && x < v.groesse[0] && y < v.groesse[1] && z < v.groesse[2], `${v.id} ${x},${y},${z}`).toBe(true);
        expect(VOXEL_BLOCK_DEFS[b], `${v.id} Block ${b}`).toBeDefined();
        expect(b, v.id).not.toBe(BLOCK_TABLE);
      }
    }
  });

  it('lassen sich viermal drehen und kommen wieder an', () => {
    const v = vorlageById('fachwerk-mittel')!;
    const key = (l: readonly (readonly number[])[]) => l.map((b) => b.join(',')).sort().join('|');
    const viermal = drehe({ ...v, ...drehe(v, 1) }, 3);
    expect(key(viermal.bloecke)).toBe(key(v.bloecke));
    expect(drehe(v, 1).groesse).toEqual([v.groesse[2], v.groesse[1], v.groesse[0]]);
  });

  it('stehen mit der Mitte auf dem gewählten Feld und mit dem Boden auf der Höhe', () => {
    const v = vorlageById('eiche-klein')!;
    const welt = vorlageInWelt(v, 0, 20, 10, 30);
    expect(Math.min(...welt.map((b) => b.y))).toBe(10);
    expect(Math.min(...welt.map((b) => b.x))).toBe(20 - (v.groesse[0] >> 1));
  });
});
