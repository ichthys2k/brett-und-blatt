import { hasKenneyModel, kenneyKey, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BREZEL3D_CATALOG, ISLAND_HALF_SPAN, STARTER_VILLAGE_ITEMS, TILE_SIZE, effectiveFootprint, gridToWorldCenter, type PlacedBuilding } from '../src/index';
import { KENNEY_SWITCH_KEY, hasKenneyMotiv, kenneyBrezelbachEnabled, kenneyForItem, kenneyForVillage, motivTeile } from '../src/kenney';
import { MOTIVE } from '../src/kenney-motive';

/*
 * Brezelbach 3D in Kenney-Optik (K5 #1851): nur Optik. Geprüft wird die Tabelle der Motive (alle Arten des Katalogs
 * haben eines, alle Modelle stehen im Manifest), Lage und Höhe der Platzierungen im Raster, Drehung und der Schalter.
 */

const item = (typeId: string, gx: number, gz: number, rot: 0 | 1 | 2 | 3 = 0): PlacedBuilding => ({ id: `t-${typeId}-${gx}-${gz}-${rot}`, typeId, gx, gz, rot });

describe('Kenney-Optik von Brezelbach 3D (K5 #1851)', () => {
  it('ordnet jeder Katalogart ein Motiv zu und kennt keine fremden Arten', () => {
    for (const spec of BREZEL3D_CATALOG) expect(hasKenneyMotiv(spec.id), spec.id).toBe(true);
    const ids = new Set(BREZEL3D_CATALOG.map((s) => s.id));
    for (const key of Object.keys(MOTIVE)) expect(ids.has(key), key).toBe(true);
    expect(hasKenneyMotiv('constructor')).toBe(false);
    expect(kenneyForItem(item('gibt-es-nicht', 4, 4))).toEqual([]);
  });

  it('nutzt nur Modelle aus dem Manifest', () => {
    for (const spec of BREZEL3D_CATALOG) {
      for (const p of motivTeile(spec.id)!) expect(hasKenneyModel(p), `${spec.id} ${kenneyKey(p)}`).toBe(true);
    }
  });

  it('hält jedes Teil im Grundriss der Art (mit etwas Spiel), auf dem Boden und nicht höher als nötig', () => {
    for (const spec of BREZEL3D_CATALOG) {
      for (const rot of [0, 1, 2, 3] as const) {
        const it0 = item(spec.id, 6, 5, rot);
        const [cx, cz] = gridToWorldCenter(it0.gx, it0.gz, spec, rot);
        const [w, d] = effectiveFootprint(spec, rot);
        const slack = 0.9;
        for (const p of kenneyForItem(it0)) {
          const b = placementBox(p);
          const where = `${spec.id} rot ${rot} ${kenneyKey(p)}`;
          expect(b.min[0] >= cx - (w * TILE_SIZE) / 2 - slack && b.max[0] <= cx + (w * TILE_SIZE) / 2 + slack, where).toBe(true);
          expect(b.min[2] >= cz - (d * TILE_SIZE) / 2 - slack && b.max[2] <= cz + (d * TILE_SIZE) / 2 + slack, where).toBe(true);
          expect(b.min[1], where).toBeGreaterThanOrEqual(-0.01);
          expect(b.max[1], where).toBeLessThanOrEqual(spec.heightMeters + 1.6);
          expect(Math.abs(b.min[0]) <= ISLAND_HALF_SPAN + 1 && Math.abs(b.max[2]) <= ISLAND_HALF_SPAN + 1, where).toBe(true);
        }
      }
    }
  });

  it('dreht Häuser mit der Drehung des Bauwerks (Tür bleibt vorn)', () => {
    const spec = BREZEL3D_CATALOG.find((s) => s.id === 'haus-giebel')!;
    const door = (rot: 0 | 1 | 2 | 3) => {
      const it0 = item('haus-giebel', 6, 6, rot);
      const [cx, cz] = gridToWorldCenter(it0.gx, it0.gz, spec, rot);
      const p = kenneyForItem(it0).find((q) => q.model === 'wall-doorway-round')!;
      return [Math.round((p.pos[0] - cx) * 100) / 100, Math.round((p.pos[2] - cz) * 100) / 100, p.rotY];
    };
    expect(door(0)).toEqual([0, 0.5, 270]);
    expect(door(1)).toEqual([0.5, 0, 0]);
    expect(door(2)).toEqual([0, -0.5, 90]);
    expect(door(3)).toEqual([-0.5, 0, 180]);
  });

  it('stellt das Startdorf ohne Ausfälle dar', () => {
    const items = STARTER_VILLAGE_ITEMS.map((s, i) => ({ id: `s${i}`, typeId: s.typeId, gx: s.gx, gz: s.gz, rot: s.rot ?? 0 }) as PlacedBuilding);
    const all = kenneyForVillage(items);
    expect(all.length).toBeGreaterThanOrEqual(items.length);
    expect(all.length).toBeLessThan(400);
  });

  it('schaltet mit ?kenneybrezelbach=0 ab, Standard an', () => {
    expect(KENNEY_SWITCH_KEY).toBe('brett-und-blatt:kenneybrezelbach');
    expect(kenneyBrezelbachEnabled({ search: '', hash: '' })).toBe(true);
    expect(kenneyBrezelbachEnabled({ search: '?kenneybrezelbach=0', hash: '' })).toBe(false);
    expect(kenneyBrezelbachEnabled({ search: '', hash: '#/3d?kenneybrezelbach=0' })).toBe(false);
    expect(kenneyBrezelbachEnabled({ search: '', hash: '' }, '0')).toBe(false);
    expect(kenneyBrezelbachEnabled({ search: '?kenneybrezelbach=1', hash: '' }, '0')).toBe(true);
    expect(kenneyBrezelbachEnabled({ search: '?kenneydorf=0', hash: '' })).toBe(true);
  });
});
