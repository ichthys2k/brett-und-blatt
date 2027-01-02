import { WASSER_Y } from '../src/geo/hoehe';
import { SCHAUPLAETZE } from '../src/schauplaetze';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { CELL } from '../src/spec';
import { linienAbstand } from '../src/linie';
import { ORTSCHAFTEN } from '../src/ortschaften';
import { SPIELORTE, grossesBrett, GROSSES_BRETT, KACHEL, spielorteAn } from '../src/spielorte';
import { miniaturTeile, verdeckt } from '../src/spielorte/miniatur';
import { DORF_ORTE } from '../src/spielorte/doerfer';
import { ALB_ORTE } from '../src/spielorte/land-alb';
import { BODENSEE_ORTE } from '../src/spielorte/land-bodensee';
import { FERN_ORTE } from '../src/spielorte/land-fern';
import { TUEBINGEN_ORTE } from '../src/spielorte/land-tuebingen';
import { mitSpielorten, ortAmTisch, ortAnkunft, platzVon, tischMitte } from '../src/spielorte/welt';
import { buildWelt } from '../src/welt';

const LAND = [...ALB_ORTE, ...TUEBINGEN_ORTE, ...BODENSEE_ORTE, ...FERN_ORTE];

describe('Spiel-Schauplätze mit Testschalter', () => {
  const welt = buildWelt();
  const mit = mitSpielorten(welt, SPIELORTE);

  it('ohne Schalter bleibt alles, wie es ist', () => {
    // `false`: die alte Stadt (`stadt=alt`), ohne die Tische der neuen.
    expect(spielorteAn('#/welt/mutschelbach?allein=1', false)).toEqual(SPIELORTE);
    expect(spielorteAn('#/welt/mutschelbach?allein=1&spielorte=0', false)).toEqual([]);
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
        // Wo ein echter Fluss dazwischenliegt, hat der Ort einen zweiten Platz am anderen Ufer.
        const gegenueber = SCHAUPLAETZE.find((p) => p.id === `${ort.platz}-gegenueber`);
        const drin = (b: ReturnType<typeof placementBox>, q: typeof platz) => [b.min[0], b.max[0]].every((v) => Math.abs(platz.x + v - q.x) <= q.halb + 0.5) && [b.min[2], b.max[2]].every((v) => Math.abs(platz.z + v - q.z) <= q.halb + 0.5);
        for (const t of ort.bauwerke().filter((w) => !w.nurMiniatur && !w.imWasser && !w.amUfer).flatMap((w) => w.teile)) {
          expect(drin(placementBox(t), platz) || (!!gegenueber && drin(placementBox(t), gegenueber)), `${t.model} ${t.pos}`).toBe(true);
        }
        for (const t of ort.bauwerke().flatMap((w) => w.teile)) {
          expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
        }
      });

      it('was im Wasser steht, steht wirklich im Gewässer', () => {
        for (const w of ort.bauwerke().filter((x) => x.imWasser)) {
          const boxen = w.teile.map((t) => placementBox(t));
          const x = platz.x + (Math.min(...boxen.map((b) => b.min[0])) + Math.max(...boxen.map((b) => b.max[0]))) / 2;
          const z = platz.z + (Math.min(...boxen.map((b) => b.min[2])) + Math.max(...boxen.map((b) => b.max[2]))) / 2;
          expect(welt.relief.y(x, z), w.name).toBeLessThan(WASSER_Y);
        }
      });

      it('der Testschalter baut nichts in Vorhandenes und nicht auf den Weg', () => {
        const ortschaftWeg = ORTSCHAFTEN.find((o) => o.id === ort.platz)?.weg;
        // Die drei ersten Orte haben eigene, von Hand gesetzte Lagen.
        if (!DORF_ORTE.includes(ort) && !LAND.includes(ort)) return;
        const alt = welt.teile.map((t) => ({ t, b: placementBox(t) })).filter(({ b }) => b.max[1] - b.min[1] > 0.25);
        for (const t of ort.bauwerke().filter((w) => !w.nurMiniatur).flatMap((w) => w.teile)) {
          if (!t.solid) continue;
          const b = placementBox({ ...t, pos: [platz.x + t.pos[0], t.pos[1], platz.z + t.pos[2]] });
          const treffer = alt.filter((a) => a.b.min[0] < b.max[0] - 0.05 && a.b.max[0] > b.min[0] + 0.05 && a.b.min[2] < b.max[2] - 0.05 && a.b.max[2] > b.min[2] + 0.05);
          expect(treffer.map((a) => a.t.model), `${t.model} ${t.pos}`).toEqual([]);
          expect(ortschaftWeg ? linienAbstand((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2, ortschaftWeg) : Infinity, `${t.model} ${t.pos} auf dem Weg`).toBeGreaterThan(1.8);
        }
      });

      it('der Tisch steht auf ebenem Boden', () => {
        // Am Hang trägt ein Podest den Tisch.
        if (ort.bauwerke().some((w) => w.oben)) return;
        const m = tischMitte(ort);
        const h = [-2, 0, 2].flatMap((dx) => [-2, 0, 2].map((dz) => welt.relief.y(m.x + dx, m.z + dz)));
        expect(Math.max(...h) - Math.min(...h)).toBeLessThan(0.4);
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
        // Ein eigenes Wahrzeichen (`werk`) ersetzt viele Einzelteile.
        expect(teile.length + 20 * teile.filter((t) => t.kit === 'werk').length).toBeGreaterThan(20);
        for (const t of teile) {
          // Eigene Wahrzeichen haben ihren Ursprung abseits vom Bauwerk: Dort zählt die Mitte der Box.
          const b = placementBox(t);
          const [x, z] = t.kit === 'werk' ? [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2] : [t.pos[0], t.pos[2]];
          expect(Math.abs(x) < ort.miniatur.halb && Math.abs(z) < ort.miniatur.halb, t.model).toBe(false);
          expect(verdeckt(placementBox(t), ort.miniatur.halb), t.model).toBe(false);
        }
      });
    });
  }
});
