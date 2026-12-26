import { tafelLayout, tafelTargets, smallestTarget } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { ISLAND_GRID_SIZE, TILE_SIZE, worldToGridCell } from '../src/catalog';
import { BREZEL3D_CARD } from '../src/hud';
import { baukastenTafel, cellFromRay } from '../src/vrBauen';

describe('Bauen in VR', () => {
  it('findet das Feld unter der Hand wie die Klickfläche', () => {
    expect(cellFromRay([0, 10, 0], [0.3, -1, 0.5])).toEqual(worldToGridCell(3, 5));
  });

  it('trifft nichts nach oben und neben der Insel', () => {
    expect(cellFromRay([0, 2, 0], [0, 0.2, -1])).toBeNull();
    expect(cellFromRay([0, 2, 0], [1, 0, 0])).toBeNull();
    expect(cellFromRay([(ISLAND_GRID_SIZE * TILE_SIZE) / 2 + 1, 2, 0], [0, -1, 0])).toBeNull();
  });

  it('bietet jede Seite der Befehlskarte mit großen Zielen an', () => {
    for (const page of BREZEL3D_CARD.pages) {
      const model = baukastenTafel({ title: BREZEL3D_CARD.label, note: 'Bauen: Giebelhaus', pages: BREZEL3D_CARD.pages, page: page.id, commands: page.commands.map((action) => ({ action, label: action, pressed: false })) });
      const layout = tafelLayout(model);
      const ids = tafelTargets(layout).map((c) => c.id);
      for (const action of page.commands) expect(ids).toContain(`befehl:${action}`);
      expect(ids).toContain('close');
      expect(smallestTarget(layout)).toBeGreaterThanOrEqual(0.06);
      expect(layout.height).toBeLessThan(0.9);
    }
  });
});
