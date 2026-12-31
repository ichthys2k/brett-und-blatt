/* Zielen aus der Figurensicht (#2577): Haus vor Boden, neben den Plätzen, zu weit, Himmel. */
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING, levelOf } from '@brett-und-blatt/fabrik';
import { HANG, TAL } from '@brett-und-blatt/fabrik-gelaende/hill';
import { exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { heightAt } from '@brett-und-blatt/gelaende';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { aimAt } from '../src/console/fabrikGelaende/figurZiel';

const welt = holeSpielWelt();
const fresh = () => exampleWorks(digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt));
const DOWN = new Vector3(0, -1, 0);
const above = (x: number, z: number) => new Vector3(x, 200, z);

describe('aimAt', () => {
  const works = fresh();

  it('nennt Platz, Feld und Stelle am Boden', () => {
    const [x, z] = [TAL.corner.x + 3.25, TAL.corner.z + 4.75];
    const aim = aimAt(works, above(x, z), DOWN, { x, z }, 30);
    expect(aim).toMatchObject({ area: 1, cell: 4 * TAL.side + 3 });
    expect(aim).toHaveProperty('x', expect.closeTo(3.25));
    expect(aim).toHaveProperty('y', expect.closeTo(4.75));
  });

  it('nimmt das Haus vor dem Boden dahinter', () => {
    const made = fresh();
    const hill = made.hills[1]!;
    const { side, corner } = hill.area;
    const type = BUILDING.stonemason;
    /** Von schräg oben über das Feld hinweg auf den Boden 3 m dahinter. */
    const look = (cell: number) => {
      const [cx, cz] = [corner.x + (cell % side) + 1, corner.z + Math.floor(cell / side) + 1];
      const origin = new Vector3(cx - 6, heightAt(made.field, cx, cz) + 4, cz);
      const dir = new Vector3(cx + 3, heightAt(made.field, cx + 3, cz), cz).sub(origin).normalize();
      return { origin, dir, feet: { x: cx - 6, z: cz } };
    };
    const found = [...Array(side ** 2).keys()].flatMap((cell) => {
      if (cell % side < 8 || cell % side > side - 8) return [];
      const { origin, dir, feet } = look(cell);
      const before = aimAt(made, origin, dir, feet, 30);
      if (!before || !('cell' in before) || made.build(1, { art: 'haus', type, feld: cell, ware: -1 }) !== null) return [];
      return [{ cell, before }];
    })[0];
    expect(found).toBeDefined();
    const { cell, before } = found!;
    const house = [...hill.site.buildings.values()].find((b) => b.at === cell)!;
    const { origin, dir, feet } = look(cell);
    const aim = aimAt(made, origin, dir, feet, 30);
    expect(aim).toMatchObject({ area: 1 });
    if (!aim || !('cell' in aim)) return;
    expect(before.x).toBeGreaterThan((cell % side) + house.type.width);
    expect((aim.cell % side) - (cell % side)).toBeGreaterThanOrEqual(0);
    expect((aim.cell % side) - (cell % side)).toBeLessThan(house.type.width);
    expect(Math.floor(aim.cell / side) - Math.floor(cell / side)).toBeGreaterThanOrEqual(0);
    expect(Math.floor(aim.cell / side) - Math.floor(cell / side)).toBeLessThan(house.type.height);
  });

  it('trifft von oben das Dach', () => {
    const hill = works.hills[1]!;
    const house = [...hill.site.buildings.values()].find((b) => b.type.id === BUILDING.stonemason)!;
    const { side, corner } = hill.area;
    const [x, z] = [corner.x + (house.at % side) + 0.5, corner.z + Math.floor(house.at / side) + 0.5];
    const floor = levelOf(hill.site, house.at, house.type) / 100;
    // Schräg auf das Dach: Am Boden käme der Strahl ein Feld weiter an.
    const roof = new Vector3(x, floor + 1.5, z);
    const origin = roof.clone().add(new Vector3(-3, 3, 0));
    const aim = aimAt(works, origin, roof.clone().sub(origin).normalize(), { x, z }, 30);
    expect(aim).toMatchObject({ area: 1, cell: house.at });
  });

  it('meldet Ziele neben allen Plätzen in Metern der Welt', () => {
    const [x, z] = [HANG.corner.x - 20, HANG.corner.z - 20];
    const aim = aimAt(works, above(x, z), DOWN, { x, z }, 30);
    expect(aim).toEqual({ outside: { x: expect.closeTo(x), z: expect.closeTo(z) } });
  });

  it('misst die Reichweite waagrecht ab den Füßen', () => {
    const [x, z] = [TAL.corner.x + 3.5, TAL.corner.z + 3.5];
    expect(aimAt(works, above(x, z), DOWN, { x: x + 29, z }, 30)).toHaveProperty('cell');
    expect(aimAt(works, above(x, z), DOWN, { x: x + 31, z }, 30)).toEqual({ far: true });
  });

  it('gibt beim Blick in den Himmel nichts', () => {
    const [x, z] = [TAL.corner.x + 3.5, TAL.corner.z + 3.5];
    expect(aimAt(works, above(x, z), new Vector3(0, 1, 0), { x, z }, 30)).toBeNull();
  });
});
