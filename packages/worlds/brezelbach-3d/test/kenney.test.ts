import { hasKenneyModel, kenneyKey, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BREZEL3D_CATALOG, ISLAND_HALF_SPAN, STARTER_VILLAGE_ITEMS, TILE_SIZE, effectiveFootprint, gridToWorldCenter, type PlacedBuilding } from '../src/index';
import { KENNEY_SWITCH_KEY, STRAND_Y, hasKenneyMotiv, kenneyBrezelbachEnabled, kenneyForItem, kenneyForVillage, kenneyGelaende, motivTeile } from '../src/kenney';
import { GELAENDE, MOTIVE } from '../src/kenney-motive';
import { buildIslandTerrainBoxes } from '../src/village';

/*
 * Brezelbach 3D in Kenney-Optik (K5 #1851): nur Optik. Geprüft wird die Tabelle der Motive (alle Arten des Katalogs
 * haben eines, alle Modelle stehen im Manifest), Lage und Höhe der Platzierungen im Raster, Drehung und der Schalter.
 */

const item = (typeId: string, gx: number, gz: number, rot: 0 | 1 | 2 | 3 = 0): PlacedBuilding => ({ id: `t-${typeId}-${gx}-${gz}-${rot}`, typeId, gx, gz, rot });

describe('Kenney-Optik von Mutschelland 3D (K5 #1851)', () => {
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

  it('schaltet mit ?kenneymutschelbach=1 an, Standard aus (original)', () => {
    expect(KENNEY_SWITCH_KEY).toBe('brett-und-blatt:kenneybrezelbach');
    expect(kenneyBrezelbachEnabled({ search: '', hash: '' })).toBe(false);
    expect(kenneyBrezelbachEnabled({ search: '?kenneybrezelbach=1', hash: '' })).toBe(true);
    expect(kenneyBrezelbachEnabled({ search: '', hash: '#/3d?kenneybrezelbach=1' })).toBe(true);
    expect(kenneyBrezelbachEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(kenneyBrezelbachEnabled({ search: '?kenneybrezelbach=0', hash: '' }, '1')).toBe(false);
    expect(kenneyBrezelbachEnabled({ search: '?kenneydorf=1', hash: '' })).toBe(false);
  });

  it('legt ein Gelände aus Modellen des Manifests über die Insel, ohne die Höhe zu ändern', () => {
    const teile = kenneyGelaende();
    expect(teile.length).toBeGreaterThan(20);
    expect(teile.length).toBeLessThan(400);
    for (const p of teile) expect(hasKenneyModel(p), kenneyKey(p)).toBe(true);
    for (const m of [GELAENDE.boden, GELAENDE.stegBrett, GELAENDE.stegPfahl, GELAENDE.stegSchild, ...GELAENDE.randBaeume, ...GELAENDE.randKraut, ...GELAENDE.strand]) {
      expect(hasKenneyModel({ kit: m.kit, model: m.model }), m.model).toBe(true);
    }
    // Wiese genau auf der Platte (Oberkante y = 0, wie die Kollision `b3d-island-floor`).
    const wiese = teile.find((p) => p.model === GELAENDE.boden.model)!;
    expect(wiese.pos).toEqual([0, 0, 0]);
    // Alles bleibt in der Nähe der Insel; nichts steht im Erlebnisstreifen im Süden oder höher als nötig.
    for (const p of teile) {
      const b = placementBox(p);
      expect(Math.abs(b.min[0]) <= 25 && Math.abs(b.max[0]) <= 25, kenneyKey(p)).toBe(true);
      expect(Math.abs(b.min[2]) <= 25 && Math.abs(b.max[2]) <= 25, kenneyKey(p)).toBe(true);
      expect(b.max[1], kenneyKey(p)).toBeLessThanOrEqual(5.5);
      if (p.model === 'tree' || p.model === 'tree-pine' || p.model === 'tree-large') expect(p.pos[2] < 15.8 || Math.abs(p.pos[0]) >= 14, kenneyKey(p)).toBe(true);
      if (GELAENDE.strand.some((m) => m.model === p.model)) expect(p.pos[1]).toBe(STRAND_Y);
    }
    // Gleiche Insel für alle: reine Rechnung ohne Zufall.
    expect(kenneyGelaende()).toEqual(teile);
  });

  it('lässt im Kenney-Gelände die Voxel-Platte als Erdkörper und Sockel stehen (Höhe unverändert)', () => {
    const alt = buildIslandTerrainBoxes(false);
    const neu = buildIslandTerrainBoxes(true);
    const erde = neu.find((b) => b.size[0] === 34)!;
    // Erdkörper endet knapp unter der Wiese (y = 0), die Voxel-Platte früher genau bei 0.
    expect(erde.at[1] + erde.size[1] / 2).toBeGreaterThan(-0.05);
    expect(Math.max(...alt.map((b) => b.at[1] + b.size[1] / 2))).toBeGreaterThanOrEqual(0);
    expect(neu.length).toBeLessThan(alt.length);
    for (const b of neu) expect(b.at[1] + b.size[1] / 2).toBeLessThanOrEqual(0);
  });

  it('gibt dem Pflasterweg ein Pflastermuster und den Häusern First und Schornstein', () => {
    const pflaster = motivTeile('weg-pflaster')!;
    expect(pflaster.length).toBeGreaterThanOrEqual(2);
    expect(pflaster.some((p) => p.model === 'road')).toBe(false);
    for (const id of ['haus-giebel', 'haus-laden', 'haus-taverne', 'haus-fachwerk']) {
      const models = motivTeile(id)!.map((p) => p.model);
      expect(models, id).toContain('roof-high-gable-top');
      expect(models, id).toContain('chimney');
    }
  });
});
