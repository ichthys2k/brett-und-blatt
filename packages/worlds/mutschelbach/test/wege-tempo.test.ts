import { describe, expect, it } from 'vitest';
import { holeSpielWelt } from '../src/welt';
import { LAND_WEGE } from '../src/kranz';
import { WEG_TEMPO, aufWeg } from '../src/wege';

const { relief } = holeSpielWelt();

describe('Feste Wege', () => {
  it('Stadtpflaster, Markt und Landstraßen sind Weg', () => {
    for (const [x, z] of [[0, 40], [40, 0], [-40, 0], [0, -40], [8, 8], [0, 150], [0, -150], [150, 0]] as const) expect(aufWeg(relief, x, z), `${x} ${z}`).toBe(true);
  });

  it('Wiese neben den Straßen ist kein Weg', () => {
    for (const [x, z] of [[14, 30], [30, 14], [12, 150], [150, -12], [-30, -30]] as const) expect(aufWeg(relief, x, z), `${x} ${z}`).toBe(false);
  });

  it('die Landwege sind Weg', () => {
    const punkte = Object.values(LAND_WEGE).map((w) => w[1] ?? w[0]!);
    expect(punkte.filter(([x, z]) => aufWeg(relief, x, z)).length).toBeGreaterThan(punkte.length / 2);
  });

  it('bleibt ein maßvoller Zuschlag, den die Tempoprüfung des Servers deckt', () => {
    expect(WEG_TEMPO).toBeGreaterThan(1);
    // Renntempo 9,5 m/s in Mutschelbach, Grenze der Raumleitung 12 m/s (`worldPlausibility.ts`).
    expect(9.5 * WEG_TEMPO).toBeLessThanOrEqual(12);
  });
});
