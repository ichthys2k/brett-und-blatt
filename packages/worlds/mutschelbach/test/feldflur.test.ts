import { describe, expect, it } from 'vitest';
import { FELDFLUR, PARZELLEN, beetPlatz, feldHoehe, feldNah, freieParzellen, imFeld, schildPlatz } from '../src/feldflur';
import { LANDSTRASSE_HALB } from '../src/geografie';
import { holeSpielWelt } from '../src/welt';

describe('Feldflur', () => {
  it('hat 64 Parzellen vor dem Südtor, die die Straße frei lassen und sich nicht überlappen', () => {
    expect(PARZELLEN).toHaveLength(64);
    for (const p of PARZELLEN) {
      expect(Math.abs(p.x) - FELDFLUR.breite / 2).toBeGreaterThan(LANDSTRASSE_HALB);
      expect(imFeld(p.x, p.z)).toBe(true);
    }
    expect(new Set(PARZELLEN.map((p) => `${p.x}/${p.z}`)).size).toBe(64);
  });

  it('liegt in der erzeugten Welt auf freiem, flachem Boden', () => {
    const welt = holeSpielWelt();
    expect(freieParzellen(welt)).toHaveLength(64);
    for (const p of PARZELLEN) expect(Math.abs(feldHoehe(welt, p.x, p.z))).toBeLessThan(1.2);
  });

  it('erkennt Beet und Schild in Reichweite', () => {
    const p = PARZELLEN[0]!;
    for (let i = 0; i < 4; i += 1) expect(feldNah(p, 4, ...beetPlatz(p, i))).toEqual({ art: 'beet', index: i });
    expect(feldNah(p, 4, ...schildPlatz(p))).toEqual({ art: 'schild' });
    expect(feldNah(p, 4, p.x + 30, p.z)).toBeNull();
    // Wer mitten durch den Gang läuft, erreicht trotzdem ein Beet.
    expect(feldNah(p, 4, p.x, beetPlatz(p, 0)[1])?.art).toBe('beet');
  });
});
