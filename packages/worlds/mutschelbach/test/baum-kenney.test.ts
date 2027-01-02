// Comic-Bäume an den Stellen der Kenney-Bäume: Zuordnung, Einpassung und Budgets.
import { hasKenneyModel, kenneyModelBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { dreiecke, sparForm, wandTanne, type Art } from '../src/baum/form';
import { baumArt, baumTeil, laubFarbe } from '../src/baum/kenney';
import { waldDach, type Krone } from '../src/trauf';

const teil = (kit: string, model: string, mehr: Partial<KenneyPlacement> = {}): KenneyPlacement => ({ kit, model, pos: [12, 0, -7], rotY: 90, scale: 4, ...mehr });

describe('Kenney-Bäume als Comic-Bäume', () => {
  it('ordnet jeder Art ihre Form zu und lässt Palmen, Bambus und Stümpfe', () => {
    const erwartet: [string, string, Art | null][] = [
      ['nature-kit', 'tree_default', 'buche'],
      ['nature-kit', 'tree_default_dark', 'buche'],
      ['nature-kit', 'tree_tall', 'buche'],
      ['nature-kit', 'tree_fat', 'buche'],
      ['nature-kit', 'tree_oak', 'buche'],
      ['nature-kit', 'tree_detailed', 'buche'],
      ['nature-kit', 'tree_plateau', 'schirm'],
      ['nature-kit', 'tree_pineTallA', 'fichte'],
      ['nature-kit', 'tree_pineRoundA', 'fichte'],
      ['nature-kit', 'tree_pineSmallA', 'fichte'],
      ['fantasy-town-kit', 'tree', 'buche'],
      ['fantasy-town-kit', 'tree-high', 'buche'],
      ['fantasy-town-kit', 'tree-high-round', 'buche'],
      ['fantasy-town-kit', 'tree-crooked', null],
      ['platformer-kit', 'tree-pine-snow', null],
      ['nature-kit', 'tree_palm', null],
      ['nature-kit', 'tree_palmDetailedTall', null],
      ['nature-kit', 'crops_bambooStageB', null],
      ['nature-kit', 'stump_old', null],
    ];
    for (const [kit, model, art] of erwartet) expect(baumArt({ kit, model }), model).toBe(art);
  });

  it('steht am alten Fuß und ist etwa so hoch wie das Modell', () => {
    for (const [kit, model] of [['nature-kit', 'tree_tall'], ['nature-kit', 'tree_fat'], ['nature-kit', 'tree_pineRoundA'], ['nature-kit', 'tree_plateau'], ['fantasy-town-kit', 'tree-high-round']] as const) {
      const p = teil(kit, model);
      expect(hasKenneyModel(p)).toBe(true);
      const { positions } = baumTeil(p, baumArt(p)!, 200);
      const y = positions.filter((_, i) => i % 3 === 1);
      const hoch = kenneyModelBox(p).max[1];
      expect(Math.min(...y), model).toBeLessThanOrEqual(0.01);
      expect(Math.max(...y), model).toBeGreaterThan(hoch * 0.8);
      expect(Math.max(...y), model).toBeLessThan(hoch * 1.2);
    }
  });

  it('bleibt in jedem Budget eines Modells darunter, auf schwachen Geräten wird nichts teurer', () => {
    for (const art of ['buche', 'fichte', 'schirm'] as const) {
      for (const hoechstens of [50, 54, 72, 78, 114, 126, 168, 204, 402]) {
        const g = sparForm(art, hoechstens);
        expect(dreiecke(g), `${art} ${hoechstens}`).toBeLessThanOrEqual(hoechstens);
        expect([...g.getAttribute('position').array].every(Number.isFinite)).toBe(true);
      }
    }
    // Wie der alte Kegel der Tannenwand.
    expect(dreiecke(wandTanne(1, 6))).toBe(6);
  });

  it('färbt jeden Baum aus seiner Stelle, eine eigene Farbe geht vor', () => {
    const a = teil('nature-kit', 'tree_default');
    expect(laubFarbe(a, 'buche').getHex()).toBe(laubFarbe(a, 'buche').getHex());
    const rot = laubFarbe(teil('nature-kit', 'tree_default', { farbe: [200, 40, 40] }), 'buche');
    expect(rot.r).toBeGreaterThan(rot.g * 3);
  });

  it('lässt das Walddach weich, ohne auf schwachen Geräten Dreiecke zuzulegen', () => {
    const kronen: Krone[] = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) * 7, z: Math.floor(i / 20) * 7, r: 4, farbe: 0.5, nadel: false }));
    const zahl = (d: ReturnType<typeof waldDach>) => d.reduce((n, f) => n + f.indices.length / 3, 0);
    const alt = waldDach(kronen, () => 0);
    const spar = waldDach(kronen, () => 0, true);
    const fein = waldDach(kronen, () => 0, true, 2);
    expect(zahl(spar)).toBe(zahl(alt));
    expect(zahl(fein)).toBe(zahl(alt) * 4);
    // Jede Krone liegt unter mindestens einem Punkt: Gefälltes lässt das Dach einsinken.
    expect(new Set(fein.flatMap((f) => f.unter.flat())).size).toBe(kronen.length);
  });
});
