import { CELL_M, TILE_CELLS, toCm, type HeightField, type Strata } from '@brett-und-blatt/gelaende';
import { DigWork, type WorkPlace } from '@brett-und-blatt/graben';
import { createWorksite, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { Hill, TAL, TAL_REGION } from '../src/hill';
import { restoreWorks, storeWorks } from '../src/save';
import { Works } from '../src/works';

const strata: Strata = { version: 1, bands: () => [{ material: 1, bottom: -5000 }] };
const base: HeightField = { cm: () => toCm(20), surface: () => null, revision: () => 0 };
const place: WorkPlace = { base, strata, land: { world: { ground: 1, strata: 1 } } };
/** Westlicher Rand des Platzes und eine Zeile mitten darin. */
const WEST = TAL_REGION.tx * TILE_CELLS;
const ROW = TAL_REGION.tz * TILE_CELLS + 16;

/** Ein Damm vom freien Land auf den Platz, drei Punkte breit, oben 1 m über dem Boden, mit Böschung. */
function damm() {
  const targets = [];
  for (let j = ROW - 2; j <= ROW + 2; j++) for (let i = WEST - 6; i <= WEST + 6; i++) {
    const up = Math.max(0, Math.min(100, 100 - (Math.abs(j - ROW) - 1) * 50, (i - (WEST - 6)) * 50, (WEST + 6 - i) * 50));
    targets.push({ i, j, cm: toCm(20) + up });
  }
  return targets;
}

/** Eine Grube weiter westlich liefert die Erde. */
const pit = () => {
  const targets = [];
  for (let j = ROW - 6; j <= ROW + 6; j++) for (let i = WEST - 24; i <= WEST - 12; i++) {
    const edge = Math.min(i - (WEST - 24), WEST - 12 - i, j - (ROW - 6), ROW + 6 - j);
    targets.push({ i, j, cm: toCm(20) - Math.min(100, edge * 50) });
  }
  return targets;
};

describe('Geländeaufträge über die Naht zum Fabrikplatz (G7)', () => {
  const setup = () => {
    const hill = new Hill({ base, strata }, TAL);
    const work = new DigWork(createWorksite('probe'), place);
    work.grounds = [hill.orderGround!];
    return { hill, work };
  };
  const run = (work: DigWork) => {
    for (let n = 0; n < 4000 && work.workOrder(); n++) work.step(0.05, { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } });
  };

  it('führt den Damm ohne Stufe vom freien Land auf den Platz und gibt die Höhen an die Fabrik weiter', () => {
    const { hill, work } = setup();
    expect(work.giveOrder(pit())).not.toBeNull();
    expect(work.giveOrder(damm())).not.toBeNull();
    const version = hill.groundVersion;
    run(work);
    // Die Krone liegt auf beiden Seiten der Naht auf gleicher Höhe.
    for (let i = WEST - 3; i <= WEST + 3; i++) expect(Math.abs(work.cm(i, ROW) - (toCm(20) + 100)), `Punkt ${i - WEST}`).toBeLessThanOrEqual(10);
    expect(hill.groundVersion).toBeGreaterThan(version);
    const a = WEST + 3 - hill.area.origin.i;
    expect(hill.site.heights![(ROW - hill.area.origin.j) * CELL_M * hill.area.side + a * CELL_M]).toBe(work.cm(WEST + 3, ROW));
  });

  it('übersteht Sichern und Laden der Fabrik', () => {
    const ground = { base, strata };
    const works = new Works(new Hill(ground), ground);
    const hill = works.hills[1]!;
    const work = new DigWork(createWorksite('probe'), place);
    work.grounds = [hill.orderGround!];
    work.giveOrder(pit());
    work.giveOrder(damm());
    run(work);
    const stored = storeWorks(createWorksite('probe'), works, { ground: 1, strata: 1 }, 0);
    if (!stored.ok) throw new Error(stored.reason);
    const back = restoreWorks(stored.worksite, ground, { ground: 1, strata: 1 });
    if (!back.ok) throw new Error(back.reason);
    const again = back.works.hills[1]!;
    for (let i = WEST; i <= WEST + 6; i++) expect(again.orderGround!.site.cm(i, ROW)).toBe(hill.orderGround!.site.cm(i, ROW));
    expect(again.site.heights).toEqual(hill.site.heights);
  });

  it('bleibt lesbar, wenn ein Nachbar der Naht wegfällt: Graben neu begonnen, Bauplatz entfernt oder noch nicht gesichert', () => {
    const ground = { base, strata };
    const world = { ground: 1, strata: 1 };
    const works = new Works(new Hill(ground), ground);
    const work = new DigWork(createWorksite('probe'), place);
    work.grounds = works.hills.map((hill) => hill.orderGround!);
    work.giveOrder(pit());
    work.giveOrder(damm());
    run(work);
    const dug = work.snapshot();
    const alone = loadWorksite(saveWorksite(dug), world);
    if (!alone.ok) throw new Error(alone.reason);
    expect(saveWorksite(alone.worksite)).toEqual(saveWorksite(dug));
    const stored = storeWorks(createWorksite('probe'), works, world, 0);
    if (!stored.ok) throw new Error(stored.reason);
    const factory = loadWorksite(saveWorksite(stored.worksite), world);
    if (!factory.ok) throw new Error(factory.reason);
    expect(restoreWorks(factory.worksite, ground, world).ok).toBe(true);
  });

  it('lässt ohne Nachbargebiet keinen Auftrag auf den Platz', () => {
    const work = new DigWork(createWorksite('probe'), { ...place, land: { ...place.land!, closed: (tx, tz) => tx >= TAL_REGION.tx && tx < TAL_REGION.tx + 1 && tz === TAL_REGION.tz } });
    expect(work.giveOrder(damm())).toBeNull();
  });
});
