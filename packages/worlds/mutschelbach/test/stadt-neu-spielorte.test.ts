import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Kollision } from '../src/kollision';
import { SCHAUPLAETZE, schauplaetze } from '../src/schauplaetze';
import { SPAWN } from '../src/spec';
import { spielorteAn, STADT_ORTE } from '../src/spielorte';
import { miniaturTeile, miniaturWelt, verdeckt } from '../src/spielorte/miniatur';
import { mitSpielorten, ortAmTisch, ortAnkunft, platzVon, tischMitte } from '../src/spielorte/welt';
import { gesperrt, PLAETZE, type Rechteck } from '../src/stadtNeu/frei';
import { inMauer, NEUE_TORE, viertelName } from '../src/stadtNeu/plan';
import { STADT_PLAETZE } from '../src/stadtNeu/spielPlaetze';
import { freizuhalten, mitNeuerStadt } from '../src/stadtNeu/viertel';
import { holeSpielWelt } from '../src/welt';

const SPIELE = ['mutscheltag', 'grosser-preis', 'einer-gegen-alle', 'bible-quiz', 'majority', 'word-salad', 'scrabble', 'number-wall', 'factor-grid', 'team-relay', 'schafkopf', 'binokel', 'table-match', 'tic-tac-toe', 'mole-tunnels'];
const ohne = mitNeuerStadt(holeSpielWelt(), true);
const welt = mitNeuerStadt(mitSpielorten(holeSpielWelt(), STADT_ORTE), true);
const trifft = (a: Rechteck, b: Rechteck, p = 0) => a.x0 - p < b.x1 && a.x1 + p > b.x0 && a.z0 - p < b.z1 && a.z1 + p > b.z0;
const feld = (p: { x: number; z: number; halb: number }): Rechteck => ({ x0: p.x - p.halb, z0: p.z - p.halb, x1: p.x + p.halb, z1: p.z + p.halb });

/** Flutet das Raster vom Start aus; zurück kommen die erreichten Punkte und die größte abgeschnittene Fläche. */
function laufen(kollision: Kollision) {
  const R = 0.3;
  const [X0, Z0, NX, NZ] = [-135, -130, Math.round(320 / R), Math.round(260 / R)];
  const da = new Uint8Array((NX + 1) * (NZ + 1));
  const frei = (i: number, k: number) => !kollision.blockedAt(X0 + i * R, Z0 + k * R, 0.4, welt.relief.y(X0 + i * R, Z0 + k * R) + 0.5);
  const flut = (i: number, k: number, marke: number): number => {
    let n = 0;
    const offen: [number, number][] = [[i, k]];
    da[k * (NX + 1) + i] = marke;
    while (offen.length) {
      const [a, b] = offen.pop()!;
      n += 1;
      for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]] as const) {
        if (c < 0 || d < 0 || c > NX || d > NZ || da[d * (NX + 1) + c] || !frei(c, d)) continue;
        da[d * (NX + 1) + c] = marke;
        offen.push([c, d]);
      }
    }
    return n * R * R;
  };
  flut(Math.round((SPAWN[0] - X0) / R), Math.round((SPAWN[1] - Z0) / R), 1);
  let tasche = 0;
  for (let k = 0; k <= NZ; k += 1) for (let i = 0; i <= NX; i += 1) if (!da[k * (NX + 1) + i] && inMauer(X0 + i * R, Z0 + k * R) && frei(i, k)) tasche = Math.max(tasche, flut(i, k, 2));
  return { da: (x: number, z: number) => da[Math.round((z - Z0) / R) * (NX + 1) + Math.round((x - X0) / R)] === 1, tasche };
}

describe('Stadt neu: Spieltische in den Vierteln', () => {
  it('erscheinen in der neuen Stadt ohne Schalter, in der alten nicht', () => {
    expect(spielorteAn('#/welt/mutschelbach?allein=1&spielorte=0')).toEqual(STADT_ORTE);
    expect(spielorteAn('#/welt/mutschelbach?allein=1&stadt=alt&spielorte=0', false)).toEqual([]);
    expect(SCHAUPLAETZE).toEqual(schauplaetze(true));
    expect(SCHAUPLAETZE.some((p) => p.id.startsWith('stadt-'))).toBe(true);
    expect(schauplaetze(false).some((p) => p.id.startsWith('stadt-'))).toBe(false);
  });

  it('15 Spiele, jedes auf einem Platz, und die Liste der neuen Stadt bleibt vollständig', () => {
    expect(STADT_ORTE.flatMap((o) => o.spiele.map((g) => g.id)).sort()).toEqual([...SPIELE].sort());
    const angeboten = readdirSync(new URL('../../../games', import.meta.url)).filter((id) => !['record-year', 'tinker-workshop'].includes(id));
    expect(schauplaetze(true).flatMap((p) => p.spiele).sort()).toEqual(angeboten.sort());
    for (const o of STADT_ORTE) for (const g of o.spiele) expect(Boolean(g.params.schauplatz), g.id).toBe(existsSync(new URL(`../../../games/${g.id}/src/tisch.ts`, import.meta.url)));
  });

  it('nicht auf dem Markt, in den Häusern, auf Wegen, an Toren oder freizuhaltenden Flächen; mit Abstand', () => {
    const maass = (t: (typeof ohne.teile)[number]) => {
      const { min, max } = placementBox(t);
      return { x0: min[0], z0: min[2], x1: max[0], z1: max[2], hoch: t.model.startsWith('road') ? 1 : max[1] - min[1] };
    };
    // Die Plätze selbst hält `freizuhalten` auch frei; sie zählen hier nicht.
    const belegt = [...gesperrt(ohne.teile, ohne.blocker, ohne.zeilenHaeuser!, ohne.wegweiser ?? [], maass), ...freizuhalten(ohne.teile, ohne.blocker).filter((f) => !f.name.startsWith('schauplatz-stadt-')), ...PLAETZE];
    for (const [i, p] of STADT_PLAETZE.entries()) {
      expect(viertelName(p.x, p.z), p.id).not.toBe('Markt');
      expect(belegt.filter((r) => trifft(feld(p), r, 0.5)), p.id).toEqual([]);
      for (const q of STADT_PLAETZE.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z), `${p.id}/${q.id}`).toBeGreaterThan(12);
      for (let dx = -p.halb; dx <= p.halb; dx += 1) for (let dz = -p.halb; dz <= p.halb; dz += 1) expect(inMauer(p.x + dx, p.z + dz) && ohne.relief.y(p.x + dx, p.z + dz) < 0.05, `${p.id} eben`).toBe(true);
    }
    expect(NEUE_TORE.length).toBeGreaterThan(0);
  });

  it('jeder Tisch ist vom Start aus zu Fuß erreichbar, ohne abgeschnittene Flächen', () => {
    const { da, tasche } = laufen(welt.kollision);
    for (const o of STADT_ORTE) {
      const a = ortAnkunft(o);
      expect(da(a.x, a.z), o.id).toBe(true);
      expect(ortAmTisch(STADT_ORTE, a.x, a.z), o.id).toBe(o);
    }
    expect(tasche).toBeLessThan(3);
  });

  it('nur vorhandene Modelle innerhalb des Platzes; Miniaturwelt mit freier Mitte und Sicht', () => {
    for (const o of STADT_ORTE) {
      const halb = platzVon(o).halb;
      for (const t of o.bauwerke().flatMap((w) => w.teile)) {
        expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
        const b = placementBox(t);
        for (const v of [b.min[0], b.max[0], b.min[2], b.max[2]]) expect(Math.abs(v), `${o.id} ${t.model}`).toBeLessThanOrEqual(halb + 0.5);
      }
      expect(tischMitte(o)).toEqual({ x: platzVon(o).x, z: platzVon(o).z });
      const teile = miniaturTeile(miniaturWelt(o), o);
      expect(teile.length, o.id).toBeGreaterThan(10);
      for (const t of teile) expect(verdeckt(placementBox(t), o.miniatur.halb), t.model).toBe(false);
    }
  });
});
