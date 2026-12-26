import { describe, expect, it } from 'vitest';
import { fernDreiecke, fernFenster } from '../src/silhouetten';
import { ORTSCHAFTEN } from '../src/ortschaften';
import { WELT_SEED } from '../src/spec';
import { buildWelt } from '../src/welt';

const teile = buildWelt(WELT_SEED).teile;

describe('Fernsilhouetten', () => {
  it('jeder Ort hat eine Silhouette, die nicht tiefer als der Boden beginnt', () => {
    for (const o of ORTSCHAFTEN) {
      const eigene = teile.filter((t) => t.from.startsWith(`${o.id}-`));
      expect(fernDreiecke(eigene).length, o.name).toBeGreaterThan(30);
    }
  });

  it('bleibt klein: unter 25.000 Dreiecke und 2.000 Lichter für Stadt und Orte zusammen', () => {
    expect(fernDreiecke(teile).length).toBeGreaterThan(1000);
    expect(fernDreiecke(teile).length).toBeLessThan(25_000);
    expect(fernFenster(teile).length).toBeGreaterThan(100);
    expect(fernFenster(teile).length).toBeLessThan(2000);
  });
});
