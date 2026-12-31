/* Gebäudeinfos der Fabrik im Gelände: Sätze, Raten je Minute, Kraft und Verweise auf andere Häuser. */
import { BUILDING, RECIPES, WARE } from '@brett-und-blatt/fabrik';
import { priceOf } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { describe, expect, it } from 'vitest';
import { HOUSE_GROUPS } from '../src/console/fabrikGelaende/BuildBar';
import { TOOL_HELP, infoFor } from '../src/console/fabrikGelaende/buildingInfo';

const keys = HOUSE_GROUPS.flatMap((g) => g.houses);

describe('Gebäudeinfos', () => {
  it('haben für jedes Haus der Bauleiste einen kurzen Satz', () => {
    for (const key of keys) {
      const { sentence } = infoFor(BUILDING[key]);
      expect(sentence, key).not.toBe('');
      expect(sentence.length, key).toBeLessThanOrEqual(90);
    }
  });

  it('haben für jedes Werkzeug einen kurzen Satz', () => {
    expect(Object.keys(TOOL_HELP)).toHaveLength(12);
    for (const [tool, sentence] of Object.entries(TOOL_HELP)) expect(sentence.length, tool).toBeLessThanOrEqual(90);
  });

  it('rechnen die Mühle: 30 Korn werden zu 15 Mehl je Minute', () => {
    const mill = infoFor(BUILDING.mill);
    expect(mill.inputs).toEqual([{ ware: WARE.grain, perMinute: 30 }]);
    expect(mill.outputs).toEqual([{ ware: WARE.flour, perMinute: 15 }]);
    expect(mill.power).toEqual({ use: 2, give: 0 });
    expect(mill.size).toEqual({ width: 2, height: 2 });
    expect(mill.cost).toEqual(priceOf(BUILDING.mill));
    expect(mill.madeBy).toContain(BUILDING.field);
    expect(mill.usedBy).toContain(BUILDING['kneading-room']);
  });

  it('rechnen den Steinbruch ohne und mit Abraum', () => {
    const quarry = infoFor(BUILDING.quarry);
    expect(quarry.inputs).toEqual([]);
    expect(quarry.outputs).toEqual([{ ware: WARE.limestone, perMinute: 30 }]);
    expect(quarry.power.use).toBe(0);
    const spoil = RECIPES.find((r) => r.building === BUILDING.quarry && r.spoil)!;
    expect(infoFor(BUILDING.quarry, spoil.id).outputs).toEqual([{ ware: WARE.limestone, perMinute: 30 }, { ware: WARE.soil, perMinute: 7.5 }]);
  });

  it('rechnen Höfe je Tier bzw. je Feld', () => {
    const sheep = infoFor(BUILDING['sheep-pen']);
    expect(sheep.outputs).toEqual([{ ware: WARE.wool, perMinute: 1 }]);
    expect(sheep.per).toBe('Tier');
    expect(sheep.power.use).toBe(0);
    expect(infoFor(BUILDING['farm-field']).per).toBe('Feld');
  });

  it('nennen beim Wasserrad die Kraft, die es gibt', () => {
    expect(infoFor(BUILDING['undershot-wheel']).power).toEqual({ use: 0, give: 8 });
  });

  it('verweisen nur auf Häuser der Bauleiste', () => {
    const listed = new Set(keys.map((key) => BUILDING[key]));
    for (const type of listed) for (const other of [...infoFor(type).usedBy, ...infoFor(type).madeBy]) expect(listed.has(other)).toBe(true);
  });
});
