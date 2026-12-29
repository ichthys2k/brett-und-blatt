import { CELL_M, DigSite, UNITS_PER_WARE, freezeGround, inRegion, regionIndex } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { HOME_STRATA } from '../src/abbau';
import { DEPOSITS } from '../src/grabgebiete';
import { digPlace, freshDigSite } from '../src/graben';
import { kartenInhalt } from '../src/karte/ansicht';
import { Erkundung, SICHT_FUSS } from '../src/karte/erkundet';
import { Lagerbuch, bekannteLager, lagerEintraege, lagerSatz, lagerStufe, lagerStufen, lagerUnter } from '../src/lagerstand';
import { VORKOMMEN, lagerPunkte } from '../src/vorkommen';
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
    expect(buch.stand(lager('kalk-start'), []).voll).toBeLessThan(lager('kalk-start').menge * 0.9);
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
    const satz = (uebrig: number) => lagerSatz(erz, lagerStufe({ voll: 1_000, uebrig }));
    expect([1_000, 700, 400, 100, 0].map(satz)).toEqual([
      'Bohnerz: noch voll', 'Bohnerz: noch viel da', 'Bohnerz: etwa halb leer', 'Bohnerz: fast leer', 'Bohnerz: leer',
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

  it('nur gegrabene Lager werden nachgerechnet, ein halb leeres steht so auf der Karte', () => {
    expect(lagerStufen(buch, [pit]).size).toBe(0);
    const columns = [...lagerPunkte(erz)].filter((_, n) => n % 2 === 0).flatMap(({ i, j }) => {
      if (!inRegion(pit.region, i, j)) return [];
      const index = regionIndex(pit.region, i, j);
      return [[index, { firm: pit.ground.cm[index]! - 400, loose: [] }] as const];
    });
    const stufen = lagerStufen(buch, [{ ...pit, columns }]);
    expect([...stufen]).toEqual([['erz-start', 'halb']]);
    const erkundet = new Erkundung();
    const ids = () => kartenInhalt([], { lager: lagerEintraege(stufen), erkundet }).map((e) => e.id);
    expect(ids()).not.toContain('lager-erz-start');
    erkundet.aufdecken(erz.x, erz.z, SICHT_FUSS);
    expect(ids()).toContain('lager-erz-start');
    expect(lagerEintraege(stufen).find((e) => e.id === 'lager-erz-start')).toMatchObject({ name: 'Bohnerz', zusatz: 'etwa halb leer' });
  });

  it('weiß, auf welchem Lager man steht', () => {
    expect(lagerUnter(erz.x, erz.z)).toBe(erz);
    expect(lagerUnter(0, 0)).toBeNull();
  });
});
