import { describe, expect, it } from 'vitest';
import { tafelLayout } from '@brett-und-blatt/hud/light';
import { leereKarte } from '../src/golf/runde';
import { KRAFT_MAX, tempo } from '../src/golf/schlag';
import { STAND_ABSTAND, ansetzRichtung, drehRichtung, golfAnzeige, golfKartenTafel, kraftAusSchwung, neuerSchwung, schlaegerKopf, schwungSchritt, standPlatz } from '../src/golf/vr';

const BALL: [number, number, number] = [0, 0.1, 0];
/** Richtung Norden (−z). */
const ZIEL = [0, -1] as const;

/** Führt den Schlägerkopf mit `v` m/s von `von` nach `bis` (z), Bild für Bild mit 72 Hz. */
function fuehre(s: ReturnType<typeof neuerSchwung>, von: number, bis: number, v: number, t0 = 0, x = 0) {
  const bilder = Math.max(1, Math.round((Math.abs(bis - von) / v) * 72));
  const treffer = [];
  for (let i = 0; i <= bilder; i += 1) {
    const r = schwungSchritt(s, t0 + i / 72, [x, BALL[1], von + ((bis - von) * i) / bilder], BALL, ZIEL);
    if (r) treffer.push(r);
  }
  return treffer;
}

describe('Minigolf in der Brille: Schwung', () => {
  it('ein Schwung durch den Ball schlägt einmal, in Schwungrichtung', () => {
    const t = fuehre(neuerSchwung(), 0.5, -0.5, 1.5);
    expect(t).toHaveLength(1);
    expect(t[0]!.dx).toBeCloseTo(0);
    expect(t[0]!.dz).toBeCloseTo(-1);
    expect(t[0]!.kraft).toBe(kraftAusSchwung(1.5));
  });

  it('schneller heißt kräftiger, in den Grenzen der Kraft', () => {
    const kraefte = [0.4, 0.8, 1.5, 3, 5].map(kraftAusSchwung);
    expect([...kraefte].sort((a, b) => a - b)).toEqual(kraefte);
    expect(new Set(kraefte).size).toBe(kraefte.length);
    expect(kraftAusSchwung(0)).toBe(1);
    expect(kraftAusSchwung(20)).toBe(KRAFT_MAX);
    // Der Ball wird etwas schneller als der Schläger.
    expect(tempo(kraftAusSchwung(2))).toBeCloseTo(3.2, 1);
  });

  it('auch ein sehr schneller Schlag rutscht nicht durch den Ball', () => {
    const s = neuerSchwung();
    schwungSchritt(s, 0, [0, 0.1, 0.4], BALL, ZIEL);
    schwungSchritt(s, 0.05, [0, 0.1, 0.35], BALL, ZIEL);
    expect(schwungSchritt(s, 0.1, [0, 0.1, -0.3], BALL, ZIEL)).not.toBeNull();
  });

  it('sanftes Ansetzen, Ausholen und Vorbeischwingen schlagen nicht', () => {
    expect(fuehre(neuerSchwung(), 0.5, 0, 0.2)).toEqual([]);
    expect(fuehre(neuerSchwung(), -0.5, 0.5, 1.5)).toEqual([]);
    expect(fuehre(neuerSchwung(), 0.5, -0.5, 1.5, 0, 0.3)).toEqual([]);
  });

  it('beginnt der Kopf schon am Ball, zählt erst der nächste Schwung', () => {
    const s = neuerSchwung();
    expect(fuehre(s, 0.05, -0.5, 1.5)).toEqual([]);
    expect(fuehre(s, -0.5, -0.4, 0.3, 1)).toEqual([]);
  });

  it('ein Sprung der Ortung ist kein Schlag', () => {
    const s = neuerSchwung();
    schwungSchritt(s, 0, [0, 0.1, 2], BALL, ZIEL);
    expect(schwungSchritt(s, 0.02, [0, 0.1, -0.05], BALL, ZIEL)).toBeNull();
    expect(schwungSchritt(s, 1.5, [0, 0.1, -0.5], BALL, ZIEL)).toBeNull();
  });
});

describe('Minigolf in der Brille: Schläger, Stand und Richtung', () => {
  it('der Schlägerkopf liegt auf Höhe des Balls, unter der Hand', () => {
    expect(schlaegerKopf([1, 1.1, 2], [0, -1, 0], 0.1)).toEqual([1, 0.1, 2]);
    expect(schlaegerKopf([0, 1.1, 0], [0, 0, -1], 0.1)![2]).toBeCloseTo(-0.5);
    expect(schlaegerKopf([0, 0.2, 0], [0, -1, 0], 0.1)).toBeNull();
  });

  it('man steht neben dem Ball, das Ziel liegt je nach Hand links oder rechts', () => {
    const rechts = standPlatz(BALL, ZIEL, 'right');
    expect(rechts.blick[0]).toBeCloseTo(1);
    expect(rechts.x).toBeCloseTo(-STAND_ABSTAND);
    expect(standPlatz(BALL, ZIEL, 'left').x).toBeCloseTo(STAND_ABSTAND);
  });

  it('der Stick dreht die Linie, das Ansetzen zeigt durch den Ball', () => {
    expect(drehRichtung(ZIEL, 0.5)[0]).toBeGreaterThan(0);
    expect(ansetzRichtung([0, 0.1, 0.3], BALL, ZIEL)).toEqual([0, -1]);
    expect(ansetzRichtung([0, 0.1, -0.3], BALL, ZIEL)).toBeNull();
    expect(ansetzRichtung([0, 0.1, 2], BALL, ZIEL)).toBeNull();
  });
});

describe('Minigolf in der Brille: Anzeigen', () => {
  it('nennt Bahn, Par, Schläge und Kraft', () => {
    const a = golfAnzeige({ karte: leereKarte(), bahn: 1, schlaege: 1, ball: [0, 0, 0] }, { phase: 'rollt', kraft: 40 });
    expect(a.title).toMatch(/^Bahn 1: /);
    expect(a.note).toContain('1 Schlag');
    expect(a.note).toContain('Kraft 40');
  });

  it('die Ergebniskarte passt auf eine Tafel und hat ihre Knöpfe', () => {
    const karte = leereKarte().map(() => 3);
    const tafel = golfKartenTafel(
      Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `Kind ${i}`, karte, ich: i === 0 })),
      27,
    );
    const lage = tafelLayout(tafel);
    expect(lage.cells.filter((c) => c.id !== '').map((c) => c.id)).toEqual(['golf:zu', 'golf:neu']);
    expect(lage.height).toBeLessThan(1);
  });
});
