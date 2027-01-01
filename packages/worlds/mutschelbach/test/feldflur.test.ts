import { describe, expect, it, vi } from 'vitest';
import { FELDFLUR, PARZELLEN, beetPlatz, FRUCHT_FARBEN, beeteAusCodes, feldCodes, feldSatz, istFeldEreignis, nachbarNah, parzellenVerteilung, feldHoehe, feldNah, freieParzellen, imFeld, schildPlatz } from '../src/feldflur';
import { LANDSTRASSE_HALB } from '../src/geografie';
import { holeSpielWelt } from '../src/welt';

// Die flache Flur vor dem alten Südtor; die neue Flur prüft `stadtNeu.test.ts`.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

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

describe('Feldflur: Felder der anderen', () => {
  const [a, b, c] = PARZELLEN;
  const frei = [a!, b!, c!];

  it('verteilt die Parzellen in der Reihenfolge der Runde, sonst ist die erste die eigene', () => {
    expect(parzellenVerteilung(frei, [], 'x').eigene).toBe(a);
    const v = parzellenVerteilung(frei, ['x', 'y'], 'y');
    expect(v.eigene).toBe(b);
    expect(v.von.get('x')).toBe(a);
  });

  it('überträgt nur Stufe und Farbe und prüft die Ereignisse', () => {
    const codes = feldCodes([{ stufe: 0 }, { stufe: 3, farbe: FRUCHT_FARBEN[3] }, { stufe: 1, farbe: FRUCHT_FARBEN[0] }]);
    expect(beeteAusCodes(codes).map((x) => x.stufe)).toEqual([0, 3, 1]);
    expect(beeteAusCodes(codes)[1]!.farbe).toBe(FRUCHT_FARBEN[3]);
    expect(istFeldEreignis({ type: 'feld', by: 'x', b: codes })).toBe(true);
    for (const b2 of [[20], [-1], [1.5], ['a'], [1, 1, 1, 1, 1]]) expect(istFeldEreignis({ type: 'feld', by: 'x', b: b2 })).toBe(false);
    expect(feldSatz(codes)).toBe('1 Beet ist reif, 1 wächst.');
    expect(feldSatz([0, 0])).toBe('Hier ist noch nichts gesät.');
  });

  it('nennt den Besitzer, wenn man am fremden Beet steht', () => {
    const n = { id: 'y', name: 'Mia', parzelle: b!, codes: [0, 0, 0, 0] };
    expect(nachbarNah([n], ...beetPlatz(b!, 2))).toBe('y');
    expect(nachbarNah([n], ...beetPlatz(a!, 2))).toBeNull();
  });
});
