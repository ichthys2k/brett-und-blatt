import { describe, expect, it } from 'vitest';
import { GEBER, GEBER_NAMEN, gesteZu, maulAuf, type GeberKey } from '../src/geber';
import { buildGeberFigure } from '../src/stil/geber';

describe('Questgeber', () => {
  it('jeder Name zeigt auf eine Figur', () => {
    for (const key of Object.values(GEBER_NAMEN)) expect(GEBER[key]).toBeDefined();
  });

  it('jede Figur lässt sich bauen, stellen und sprechen', () => {
    for (const key of Object.keys(GEBER) as GeberKey[]) {
      const figur = buildGeberFigure(key);
      expect(figur.bounds.max.y, key).toBeGreaterThan(10);
      for (const geste of ['stehen', 'winken', 'zeigen', 'nachdenken', 'jubeln', 'nicken', 'schade', 'staunen']) figur.pose(geste, 300);
      figur.talk(1);
      // Die Welt blendet Umrisse über diese Namen aus; wenige Netze je Figur halten die Welt flüssig.
      let netze = 0;
      figur.root.traverse((o) => void ((o as { isMesh?: boolean }).isMesh && (netze += 1)));
      expect(netze, key).toBeLessThanOrEqual(4);
      expect(figur.root.getObjectByName('figur.rand.umriss'), key).toBeDefined();
      figur.dispose();
    }
  });

  it('wählt Gesten zum Satz', () => {
    expect(gesteZu('Hallo, schön dass du da bist!')).toBe('winken');
    expect(gesteZu('Hm, wie viel ist das wohl?')).not.toBe('stehen');
  });

  it('bewegt das Maul zwischen zu und offen', () => {
    for (let ms = 0; ms < 3000; ms += 37) {
      expect(maulAuf(ms)).toBeGreaterThanOrEqual(0);
      expect(maulAuf(ms)).toBeLessThanOrEqual(1);
    }
  });
});

describe('grobe Fassung für schwache Geräte', () => {
  const dreiecke = (grob: boolean): number => {
    const figur = buildGeberFigure('gans', 'sticker', grob);
    let summe = 0;
    figur.root.traverse((o) => {
      const netz = o as unknown as { isMesh?: boolean; name: string; geometry: { getAttribute(n: string): { count: number } } };
      if (netz.isMesh && netz.name === 'figur.haut') summe += netz.geometry.getAttribute('position').count / 3;
    });
    figur.dispose();
    return summe;
  };

  it('hat weniger als halb so viele Dreiecke', () => {
    expect(dreiecke(true)).toBeGreaterThan(0);
    expect(dreiecke(true)).toBeLessThan(dreiecke(false) / 2);
  });
});
