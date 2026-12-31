import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { schachDiorama } from '@brett-und-blatt/tisch3d';
import { GROSSES_BRETT, TISCH, fernBaeume, grossesBrett, kulissenTeile, neueTeile } from '@brett-und-blatt/tisch3d/schachort';
import { describe, expect, it } from 'vitest';
import { SCHACH_TISCH, amSchachTisch, mitSchachort, schachSchalter } from '../src/schachort';
import { SCHAUPLAETZE } from '../src/schauplaetze';
import { CELL } from '../src/spec';
import { buildWelt } from '../src/welt';

const platz = SCHAUPLAETZE.find((p) => p.id === 'oferdingen')!;

describe('Schachgarten Oferdingen', () => {
  const welt = buildWelt();

  it('nur aus vorhandenen Kenney-Modellen, innerhalb des Schauplatzes', () => {
    for (const t of [...neueTeile(), ...grossesBrett(), ...fernBaeume()]) expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
    for (const t of neueTeile()) {
      expect(Math.abs(t.pos[0])).toBeLessThanOrEqual(platz.halb);
      expect(Math.abs(t.pos[2])).toBeLessThanOrEqual(platz.halb);
    }
    expect(CELL).toBe(2.4);
  });

  it('das große Brett der Welt stammt aus denselben Daten', () => {
    const bestand = welt.teile.filter((t) => t.from === 'oferdingen-wahrzeichen');
    expect(bestand).toHaveLength(grossesBrett().length);
    grossesBrett().forEach((t, i) => {
      expect(bestand[i]!.pos[0]).toBeCloseTo(platz.x + GROSSES_BRETT.x + t.pos[0], 2);
      expect(bestand[i]!.pos[2]).toBeCloseTo(platz.z + GROSSES_BRETT.z + t.pos[2], 2);
    });
  });

  it('der Schalter fügt nur hinzu', () => {
    expect(schachSchalter('#/welt/mutschelbach?allein=1&schach=1')).toBe(true);
    expect(schachSchalter('#/welt/mutschelbach?allein=1')).toBe(false);
    const mit = mitSchachort(welt);
    expect(mit.teile.slice(0, welt.teile.length)).toEqual(welt.teile);
    expect(mit.teile).toHaveLength(welt.teile.length + neueTeile().length);
    expect(mit.blocker.slice(0, welt.blocker.length)).toEqual(welt.blocker);
  });

  it('am Tisch steht man frei in Reichweite', () => {
    const mit = mitSchachort(welt);
    const [x, z] = [SCHACH_TISCH.x - 2, SCHACH_TISCH.z];
    expect(mit.kollision.blockedAt(x, z, 0.4, 0)).toBe(false);
    expect(amSchachTisch(x, z)).toBe(true);
  });

  it('beide Kulissen zeigen dieselben Teile, die Miniatur spart das Brett aus', () => {
    const doc = schachDiorama();
    const gezeigt = doc.gruppen[0]!.teile;
    expect(gezeigt.length).toBeGreaterThan(20);
    expect(gezeigt.length).toBeLessThan(kulissenTeile().length);
    // Gleiche Lage, nur auf den Tisch bezogen.
    const alle = kulissenTeile().map((t) => `${t.model}:${(t.pos[0] - TISCH.x).toFixed(2)}:${(t.pos[2] - TISCH.z).toFixed(2)}`);
    for (const t of gezeigt) expect(alle).toContain(`${t.model}:${t.pos[0].toFixed(2)}:${t.pos[2].toFixed(2)}`);
  });
});
