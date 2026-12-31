import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { CELL } from '../src/spec';
import { SPIELORTE, grossesBrett, GROSSES_BRETT, KACHEL, spielorteAn } from '../src/spielorte';
import { miniaturTeile, verdeckt } from '../src/spielorte/miniatur';
import { mitSpielorten, ortAmTisch, ortAnkunft, platzVon, tischMitte } from '../src/spielorte/welt';
import { buildWelt } from '../src/welt';

describe('Spiel-Schauplätze mit Testschalter', () => {
  const welt = buildWelt();
  const mit = mitSpielorten(welt, SPIELORTE);

  it('ohne Schalter bleibt alles, wie es ist', () => {
    expect(spielorteAn('#/welt/mutschelbach?allein=1')).toEqual([]);
    expect(spielorteAn('#/welt/mutschelbach?schach=1').map((o) => o.id)).toEqual(['schach']);
    expect(spielorteAn('#/welt/mutschelbach?allein=1&spielorte=1')).toEqual(SPIELORTE);
    expect(mitSpielorten(welt, [])).toBe(welt);
    expect(mit.teile.slice(0, welt.teile.length)).toEqual(welt.teile);
    expect(mit.blocker.slice(0, welt.blocker.length)).toEqual(welt.blocker);
  });

  it('das große Schachbrett der Welt stammt aus denselben Daten', () => {
    const platz = platzVon(SPIELORTE[0]!);
    const bestand = welt.teile.filter((t) => t.from === 'oferdingen-wahrzeichen');
    expect(bestand).toHaveLength(grossesBrett().length);
    grossesBrett().forEach((t, i) => {
      expect(bestand[i]!.pos[0]).toBeCloseTo(platz.x + GROSSES_BRETT.x + t.pos[0], 2);
      expect(bestand[i]!.pos[2]).toBeCloseTo(platz.z + GROSSES_BRETT.z + t.pos[2], 2);
    });
    expect(KACHEL).toBe(CELL);
  });

  for (const ort of SPIELORTE) {
    describe(ort.name, () => {
      const platz = platzVon(ort);

      it('nur vorhandene Kenney-Modelle, innerhalb des Schauplatzes', () => {
        for (const t of ort.bauwerke().flatMap((w) => w.teile)) {
          expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
          const b = placementBox(t);
          for (const v of [b.min[0], b.max[0], b.min[2], b.max[2]]) expect(Math.abs(v), `${t.model} ${t.pos}`).toBeLessThanOrEqual(platz.halb + 0.5);
        }
      });

      it('am Tisch kommt man frei an', () => {
        const a = ortAnkunft(ort);
        expect(mit.kollision.blockedAt(a.x, a.z, 0.4, welt.relief.y(a.x, a.z))).toBe(false);
        const m = tischMitte(ort);
        const [dx, dz] = ort.ankunft;
        expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(ort.reichweite);
        expect(ortAmTisch(SPIELORTE, a.x, a.z)).toBe(ort);
        expect(ortAmTisch(SPIELORTE, m.x + 1, m.z + 1)).toBe(ort);
      });

      it('die Miniaturwelt ist ein Ausschnitt mit freier Spielfläche und freier Sicht', () => {
        const teile = miniaturTeile(welt, ort);
        expect(teile.length).toBeGreaterThan(20);
        for (const t of teile) {
          expect(Math.abs(t.pos[0]) < ort.miniatur.halb && Math.abs(t.pos[2]) < ort.miniatur.halb).toBe(false);
          expect(verdeckt(placementBox(t), ort.miniatur.halb), t.model).toBe(false);
        }
      });
    });
  }
});
