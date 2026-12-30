/* Der gemeinsame Boden einer Stadt, ohne Fabrik. */
import { loadWorksite, plotOf, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { DIG_VERSIONS } from '../src/graben';
import { LANDSCHAFTSZIELE } from '../src/reiseziele';
import { holeSpielWelt, holeUrWelt, setzeWeltBearbeiter } from '../src/welt';
import * as boden from '../src/stadtBoden';

describe('Boden der gemeinsamen Stadt', () => {
  it('kommt unverändert wieder aus der Ablage', () => {
    const entries = saveWorksite(boden.wholeCity(boden.freshCity('stadt')));
    const read = loadWorksite(entries, DIG_VERSIONS);
    expect(read.ok && saveWorksite(boden.wholeCity(read.worksite))).toEqual(entries);
  });

  it('bleibt, wie der Server ihn kennt, auch wenn auf dem Gerät der Editor etwas gebaut hat', () => {
    const before = holeUrWelt().blocker.length;
    setzeWeltBearbeiter((welt) => ({ ...welt, blocker: [] }));
    try {
      expect(holeSpielWelt().blocker.length).toBeLessThan(before);
      expect(holeUrWelt().blocker.length).toBe(before);
    } finally {
      setzeWeltBearbeiter(null);
    }
  });

  it('nennt zu jedem Feld einen Ort in der Nähe', () => {
    const { placeName } = boden;
    expect(placeName('0,0')).toBe('Mutschelbach');
    for (const { name, plaetze } of LANDSCHAFTSZIELE) {
      const [x, z] = plaetze[0]!;
      const near = LANDSCHAFTSZIELE.filter((o) => o.plaetze.some((p) => Math.hypot(p[0] - x, p[1] - z) < 60)).map((o) => o.name);
      expect([...near, 'Mutschelbach'], name).toContain(placeName(plotOf(x * 100, z * 100)));
    }
  });
});
