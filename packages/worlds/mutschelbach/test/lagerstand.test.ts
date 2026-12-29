import { CELL_M, DigSite, UNITS_PER_WARE, freezeGround } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { HOME_STRATA } from '../src/abbau';
import { DEPOSITS } from '../src/grabgebiete';
import { digPlace, freshDigSite } from '../src/graben';
import { Erkundung, SICHT_FUSS } from '../src/karte/erkundet';
import { Lagerbuch, bekannteLager, lagerSatz, lagerStufe } from '../src/lagerstand';
import { VORKOMMEN } from '../src/vorkommen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const lager = (id: string) => VORKOMMEN.find((v) => v.id === id)!;
const buch = new Lagerbuch(digPlace(welt).mayChange!);
const erz = lager('erz-start');
const pit = freshDigSite(welt, 'ich').pits.find((p) => p.region.id === DEPOSITS.sites[1]!.id)!;
const spot = { i: Math.round(erz.x / CELL_M), j: Math.round(erz.z / CELL_M) };

describe('Rest der Lager', () => {
  it('unberührt ist jedes voll, und was unter Wegen liegt, zählt nicht mit', () => {
    for (const v of VORKOMMEN) {
      const stand = buch.stand(v, [pit]);
      expect(stand.uebrig, v.id).toBe(stand.voll);
      expect(lagerStufe(stand), v.id).toBe('voll');
    }
    expect(buch.stand(lager('kalk-start'), []).voll).toBeLessThan(7_000);
  });

  it('jede geholte Ware fehlt, Erde darüber nicht, und Zurückgeschüttetes zählt wieder', () => {
    const site = new DigSite(pit.region, freezeGround(pit.region, welt.relief.y), HOME_STRATA, undefined, () => true);
    const stand = () => buch.stand(erz, [{ ...pit, ...site.state() }]);
    const voll = stand().voll;
    const dig = (units: number) => site.apply({ kind: 'dig', region: pit.region.id, ...spot, units, tick: 0, seq: 1 });
    dig(40);
    expect(stand().uebrig).toBe(voll);
    const got = dig(4 * UNITS_PER_WARE);
    expect(got.map(([stoff]) => stoff)).toEqual([erz.stoff]);
    expect(stand().uebrig).toBe(voll - 4);
    site.apply({ kind: 'dump', region: pit.region.id, ...spot, material: erz.stoff, units: 2 * UNITS_PER_WARE, tick: 0, seq: 2 });
    expect(stand().uebrig).toBe(voll - 2);
  });

  it('nennt den Rest in Worten', () => {
    const satz = (uebrig: number) => lagerSatz(erz, { voll: 1_000, uebrig });
    expect([1_000, 700, 400, 100, 0].map(satz)).toEqual([
      'Bohnerz: noch voll', 'Bohnerz: noch viel da', 'Bohnerz: etwa halb leer', 'Bohnerz: fast leer', 'Bohnerz: leer, nur noch ein kleiner Rest kommt nach',
    ]);
  });
});

describe('Lager finden', () => {
  it('ein fernes Lager kennt man erst, wenn man dort war', () => {
    const karte = new Erkundung();
    const ids = () => bekannteLager(karte).map((v) => v.id);
    const fern = VORKOMMEN.filter((v) => v.stufe !== 'start');
    for (const v of fern) expect(ids(), v.id).not.toContain(v.id);
    const kupfer = lager('kupfer-gross');
    karte.aufdecken(kupfer.x + 40, kupfer.z, SICHT_FUSS);
    expect(ids()).toContain('kupfer-gross');
    expect(fern.filter((v) => ids().includes(v.id))).toHaveLength(1);
  });
});
