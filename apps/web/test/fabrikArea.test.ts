/* „Fabrik überall“ (#2577, F1): was `areaAt` je Gegend hergibt; Hang und Talplatz bleiben, wie sie sind. */
import { BUILDING, HANG_SITE, TAL_SITE, WARE, applyCommand, createSite, defaultRecipe, putDeposit } from '@brett-und-blatt/fabrik';
import { VORKOMMEN, vorkommenRadius } from '@brett-und-blatt/world-mutschelbach/vorkommen';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREA_SIDE, areaAt, areaSiteId, type NewArea } from '@brett-und-blatt/fabrik-gelaende/area';
import { HANG, TAL } from '@brett-und-blatt/fabrik-gelaende/hill';

const tileOf = (x: number, z: number): [number, number] => [Math.floor(x / 64), Math.floor(z / 64)];

function fresh(tx: number, tz: number): NewArea {
  const area = areaAt(tx, tz);
  if (!area.buildable || area.existing !== null) throw new Error(`${tx},${tz}: ${JSON.stringify(area).slice(0, 200)}`);
  return area;
}
const wares = (area: NewArea) => area.deposits.map((d) => d.ware);

describe('Hang und Talplatz', () => {
  it.each([['hang', HANG, HANG_SITE], ['tal', TAL, TAL_SITE]] as const)('%s bleibt derselbe Platz', (existing, area, site) => {
    for (let tx = site.tx; tx < site.tx + site.tw; tx++) {
      for (let tz = site.tz; tz < site.tz + site.th; tz++) {
        const { tw, th } = area.region;
        expect(areaAt(tx, tz)).toEqual({ buildable: true, existing, region: { tx: site.tx, tz: site.tz, tw, th }, origin: area.origin, side: area.side, corner: area.corner });
      }
    }
  });
});

describe('Ein neuer Platz', () => {
  it('liegt mitten in seiner Kachel, auch in der Stadt', () => {
    const area = fresh(0, 0);
    expect(area).toMatchObject({ region: { tx: 0, tz: 0, tw: 1, th: 1 }, origin: { i: 2, j: 2 }, corner: { x: 4, z: 4 }, side: AREA_SIDE, keepGround: false, deposits: [], water: [] });
    expect(area.spec).toMatchObject({ id: areaSiteId(0, 0), width: AREA_SIDE, height: AREA_SIDE, streams: [] });
    expect(area.spec.mined).toContain(WARE.limestone);
    expect(area.spec.gesperrt).toEqual([BUILDING['hill-pasture']]);
    expect(areaAt(0, 0)).toEqual(area);
  });

  it('hat eine eigene Werkort-Kennung je Kachel', () => {
    expect(new Set([areaSiteId(0, 0), areaSiteId(1, 0), areaSiteId(0, 1), areaSiteId(-48, -48), areaSiteId(48, 55)]).size).toBe(5);
    expect(areaSiteId(-48, -48)).toBeGreaterThan(HANG_SITE.id + TAL_SITE.id);
  });

  it('gibt die Lager des Plans her', () => {
    const kalk = fresh(...tileOf(218, -44));
    expect(wares(kalk)).toEqual([WARE.limestone]);
    expect(kalk.deposits[0]).toMatchObject({ id: 1, grow: 0 });
    expect(kalk.deposits[0]!.rest).toBeGreaterThan(0);
    expect(wares(fresh(...tileOf(132, -168)))).toEqual([WARE.clay]);
    expect(wares(fresh(...tileOf(-56, 226)))).toEqual([WARE['river-sand']]);
    expect(wares(fresh(...tileOf(-350, 44)))).toEqual([WARE['oil-shale']]);
    expect(wares(fresh(...tileOf(-824, 322)))).toContain(WARE['copper-ore']);
  });

  it.each(['kalk-start', 'kupfer-west'])('verteilt %s ohne Verlust auf seine Kacheln', (id) => {
    const lens = VORKOMMEN.find((v) => v.id === id)!;
    const r = vorkommenRadius(lens) * 1.2;
    const [x0, z0] = tileOf(lens.x - r, lens.z - r);
    const [x1, z1] = tileOf(lens.x + r, lens.z + r);
    const ware = fresh(...tileOf(lens.x, lens.z)).deposits[0]!.ware;
    let sum = 0;
    for (let tx = x0; tx <= x1; tx++) for (let tz = z0; tz <= z1; tz++) sum += fresh(tx, tz).deposits.find((d) => d.ware === ware)?.amount ?? 0;
    // Der Rand der Linse ist verrauscht und dünne Stellen zählen nicht.
    expect(sum / lens.menge).toBeGreaterThan(0.75);
    expect(sum / lens.menge).toBeLessThan(1.25);
  });

  it('hat in der Wüste Quarzsand und in der Hochalb Erz ohne Ende', () => {
    for (const [tile, ware] of [[tileOf(1500, -200), 'quartz-sand'], [[-15, 30] as [number, number], 'bog-iron']] as const) {
      const area = fresh(...tile);
      expect(area.unlimited).toEqual([WARE[ware]]);
      expect(area.spec.mined).not.toContain(WARE[ware]);
      expect(wares(area)).not.toContain(WARE[ware]);
    }
    expect(fresh(0, 0).spec.mined).toContain(WARE['quartz-sand']);
  });

  it('lässt auf der Alb den Kalk brechen und den Wind wehen', () => {
    const area = fresh(13, 15);
    expect(area.spec.windy).toBe(true);
    expect(wares(area)).toContain(WARE.limestone);
    expect(area.spec.gesperrt).toEqual([]);
  });

  it('ändert den Boden an den gemeinsamen Bergen nicht', () => {
    expect(fresh(15, -15).keepGround).toBe(true);
    // Auch nicht, wo jemand auf seinem eigenen Gebiet von Hand gräbt.
    expect(fresh(...tileOf(218, -44)).keepGround).toBe(true);
    expect(fresh(...tileOf(870, 20)).keepGround).toBe(false);
  });

  it('sperrt Wasser als Bach und lässt den Rest bebauen', () => {
    const area = fresh(42, 30);
    expect(area.water.length).toBeGreaterThan(0);
    expect(area.water.length).toBeLessThan(AREA_SIDE ** 2);
    expect(area.spec.streams).toEqual([{ cells: area.water, flow: 16 }]);
    const site = createSite(area.spec);
    expect(site.blocked[area.water[0]!]).toBe(1);
    for (const d of area.deposits) for (const cell of d.cells) expect(area.water).not.toContain(cell);
  });

  it('füllt den Stausee als Wasser', () => {
    expect(fresh(...tileOf(870, 20)).water.length).toBeGreaterThan(1000);
  });

  it('taugt dem Kern: Ein Steinbruch findet sein Vorkommen', () => {
    const area = fresh(...tileOf(218, -44));
    const site = createSite(area.spec);
    for (const d of area.deposits) expect(putDeposit(site, d)).toBe(true);
    const at = area.deposits[0]!.cells[0]!;
    expect(applyCommand(site, { kind: 'edit', edit: { addBuildings: [{ id: site.nextBuilding, type: BUILDING.quarry, at, recipe: defaultRecipe(BUILDING.quarry), filter: -1 }] } })).toMatchObject({ ok: true });
    expect([...site.buildings.values()][0]!.deposit?.ware).toBe(WARE.limestone);
  });

  it('geht nicht außerhalb der Welt, ganz im Wasser oder zwischen den Kacheln', () => {
    expect(areaAt(45, 54)).toEqual({ buildable: false, reason: 'Hier endet die Welt.' });
    expect(areaAt(1000, 0)).toEqual({ buildable: false, reason: 'Hier endet die Welt.' });
    expect(areaAt(6, 51)).toMatchObject({ buildable: false, reason: expect.stringContaining('Wasser') });
    expect(areaAt(0.5, 0)).toMatchObject({ buildable: false });
  });

  it('kommt ohne React und ohne die aufgebaute Welt aus', () => {
    const source = readFileSync(new URL('../../../packages/fabrik-gelaende/src/area.ts', import.meta.url), 'utf8');
    const from = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(from.sort()).toEqual(['@brett-und-blatt/fabrik', '@brett-und-blatt/gelaende', '@brett-und-blatt/world-mutschelbach/abbauberge', '@brett-und-blatt/world-mutschelbach/geo', '@brett-und-blatt/world-mutschelbach/vorkommen']);
  });
});
