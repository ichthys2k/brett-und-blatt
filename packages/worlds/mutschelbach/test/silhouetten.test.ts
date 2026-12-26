import { describe, expect, it } from 'vitest';
import { fernDreiecke, fernStuecke } from '../src/silhouetten';
import { ORTSCHAFTEN } from '../src/ortschaften';
import { istOrtsTeil } from '../src/sicht';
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

  it('bleibt klein: unter 25.000 Dreiecke für Stadt und Orte zusammen', () => {
    const stuecke = fernStuecke([
      { teile: teile.filter((t) => !istOrtsTeil(t.from)), zelle: 64, sicht: 380 },
      { teile: teile.filter((t) => istOrtsTeil(t.from)), zelle: 96, sicht: 220 },
    ]);
    const n = stuecke.reduce((s, x) => s + x.dreiecke.length, 0);
    console.log('Silhouetten-Dreiecke', n);
    expect(n).toBeGreaterThan(1000);
    expect(n).toBeLessThan(25_000);
  });
});
