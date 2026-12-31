/* Wachsende Siedlung (#2577, D6): Stufen aus den Liefersummen, Stellen der Häuser, und dass sie dem Bauen immer weicht. */
import { BUILDING, WARE, WARES, defaultRecipe, RECIPES, type WareKey } from '@brett-und-blatt/fabrik';
import { TAL, type Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { HOUSE_KINDS, LOT, STAGES, settlementOf, type HouseKind } from '@brett-und-blatt/fabrik-gelaende/settlement';
import { storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { HOUSES, Works, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { DIG_VERSIONS, digPlace, holeSpielWelt, ohneHaeuser } from '@brett-und-blatt/world-mutschelbach';
import { clear } from '../src/console/fabrikGelaende/cleared';
import { InstancedMesh, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { offerAt } from '../src/console/fabrikGelaende/Found';
import { footprints, withVillage } from '../src/console/fabrikGelaende/footprints';
import { settlementLine } from '../src/console/fabrikGelaende/Settlement';
import { onVillage, villageAt, villagesKey } from '../src/console/fabrikGelaende/village';
import { VillageScene } from '../src/console/fabrikGelaende/villageScene';
import { factorySolids } from '../src/console/fabrikGelaende/worldSolids';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const goods = (list: Partial<Record<WareKey, number>>): number[] => WARES.map(({ key }) => list[key] ?? 0);
/** Alles, was bis zu dieser Stufe nötig ist. */
const upTo = (stage: number): number[] => WARES.map(({ key }) => Math.max(0, ...STAGES.slice(0, stage + 1).map((s) => s.needs[key] ?? 0)));
const deliver = (hill: Hill, delivered: readonly number[]): void => delivered.forEach((n, ware) => (hill.site.delivered[ware] = n));

describe('Stufen der Siedlung', () => {
  it('erreicht jede Stufe genau mit ihren Waren', () => {
    STAGES.forEach((s, i) => {
      const now = settlementOf(upTo(i));
      expect(now.stage).toBe(i);
      // Was schon für die nächste Stufe zählt, kann dabei sein, darum mindestens.
      expect(now.houses.length).toBeGreaterThanOrEqual(s.houses.hut + s.houses.craft + s.houses.town);
    });
    expect(settlementOf(goods({ wood: 20, water: 20 })).houses).toEqual(['hut', 'hut', 'hut']);
    expect(settlementOf(upTo(STAGES.length - 1))).toMatchObject({ needs: [], progress: 1 });
  });

  it('fehlt eine Ware, bleibt sie stehen und nennt genau diese', () => {
    const now = settlementOf(goods({ wood: 500, water: 5 }));
    expect(now.stage).toBe(0);
    expect(now.needs).toEqual([{ ware: WARE.wood, have: 20, want: 20 }, { ware: WARE.water, have: 5, want: 20 }]);
    // Das erste Haus steht schon vor der ersten Stufe.
    expect(now.houses.length).toBe(1);
  });

  it('wächst mit jeder Ware nur: nie weniger Häuser, nie schlechtere, nie weniger Leute', () => {
    const rank = (kind: HouseKind): number => HOUSE_KINDS.indexOf(kind);
    const delivered = goods({});
    let before = settlementOf(delivered);
    const wares = [...new Set(STAGES.flatMap((s) => Object.keys(s.needs)))].map((key) => WARE[key as WareKey]);
    for (let n = 0; n < 260; n++) for (const ware of wares) {
      delivered[ware]!++;
      const now = settlementOf(delivered);
      expect(now.stage).toBeGreaterThanOrEqual(before.stage);
      expect(now.people).toBeGreaterThanOrEqual(before.people);
      expect(before.houses.every((kind, i) => rank(now.houses[i]!) <= rank(kind))).toBe(true);
      before = now;
    }
    expect(before.stage).toBe(STAGES.length - 1);
  });

  it('verlangt nur, was sich im Gelände herstellen lässt', () => {
    const made = new Set(HOUSES.flatMap((type) => RECIPES[defaultRecipe(type)]?.outputs.map(([ware]) => ware) ?? []));
    for (const s of STAGES) for (const key of Object.keys(s.needs)) expect(made.has(WARE[key as WareKey]), key).toBe(true);
  });
});

describe('Häuser im Gelände', () => {
  const all = upTo(STAGES.length - 1);
  const free = (hill: Hill): void => {
    const view = villageAt(hill)!;
    const { site, area: { side } } = hill;
    const seen = new Set<number>();
    for (const lot of [view.square!, ...view.houses.map((h) => h.lot)]) for (let y = lot.y; y < lot.y + LOT; y++) for (let x = lot.x; x < lot.x + LOT; x++) {
      const cell = y * side + x;
      expect(x >= 0 && y >= 0 && x < side && y < side && !seen.has(cell)).toBe(true);
      seen.add(cell);
      expect([site.owner[cell], site.lanes[cell * 2], site.lanes[cell * 2 + 1], hill.heapAt(cell), hill.water.includes(cell)]).toEqual([0, 0, 0, null, false]);
    }
  };

  it('gibt es erst mit einem Ziel; alle haben am Hang und im Tal Platz', () => {
    const works = exampleWorks(ground);
    const [hang, tal] = [works.hills[0]!, works.hills[1]!];
    expect(villageAt(tal)).toBeNull();
    expect(settlementLine(tal)).toBeNull();
    expect(settlementLine(hang)).toBe('Siedlung: Siedlungsplatz · braucht Holz (noch 20), Wasser (noch 20)');
    for (const hill of [hang, tal]) {
      deliver(hill, all);
      expect(villageAt(hill)!.houses).toHaveLength(24);
      free(hill);
    }
  });

  it('weichen jedem Haus, jeder Bahn und jeder Halde; „Zurück“ holt sie wieder her', () => {
    const works = exampleWorks(ground);
    const tal = works.hills[1]!;
    deliver(tal, all);
    const before = villageAt(tal)!.houses.map((h) => h.lot);
    const { x, y } = before[0]!;
    const cell = (y + 1) * TAL.side + x + 1;
    expect(onVillage(tal, cell)).toBe(true);
    expect(works.build(1, { art: 'haus', type: BUILDING.sawmill, feld: cell, ware: -1 })).toBeNull();
    expect(villageAt(tal)!.houses).toHaveLength(24);
    expect(onVillage(tal, cell)).toBe(false);
    free(tal);
    const other = villageAt(tal)!.square!;
    expect(tal.markHeap((other.y + 2) * TAL.side + other.x + 2, 4)).toBeNull();
    free(tal);
    const works2 = exampleWorks(ground);
    deliver(works2.hills[1]!, all);
    works2.build(1, { art: 'haus', type: BUILDING.sawmill, feld: cell, ware: -1 });
    expect(works2.undo()).toBeNull();
    expect(villageAt(works2.hills[1]!)!.houses.map(({ lot }) => [lot.x, lot.y])).toEqual(before.map((lot) => [lot.x, lot.y]));
  });

  it('stehen auf eigenen Plätzen weder im Wasser noch in Stadthäusern', () => {
    const works = new Works(exampleWorks(ground).hills[0]!, ground);
    // Wüste, Alb und mitten in der Stadt.
    for (const tile of [{ tx: 23, tz: -4 }, { tx: 13, tz: 15 }, { tx: 0, tz: 0 }]) {
      const offer = offerAt(works, tile, false);
      if ('reason' in offer) throw new Error(offer.reason);
      expect(works.found(offer.move, '')).toBe(null);
      const hill = works.hills.at(-1)!;
      deliver(hill, all);
      const view = villageAt(hill)!;
      if (!view.square) continue;
      free(hill);
      // Die Wohnhäuser unter dem Platz sind weg; alles andere bleibt im Weg.
      const stadt = ohneHaeuser(welt, [clear(hill.area)]);
      for (const { lot } of view.houses) expect(stadt.kollision.blocked(hill.area.corner.x + lot.x + LOT / 2, hill.area.corner.z + lot.y + LOT / 2, LOT / 2)).toBe(false);
    }
    expect(villageAt(works.hills[2]!)!.houses).toHaveLength(24);
    expect(villageAt(works.hills[3]!)!.houses).toHaveLength(24);
  });

  it('versorgt eine echte Bahn vom Holzplatz ins Ziel', () => {
    const works = exampleWorks(ground);
    const tal = works.hills[1]!;
    const put = (key: 'woodlot' | 'target', x: number, y: number): number => {
      expect(works.build(1, { art: 'haus', type: BUILDING[key], feld: y * TAL.side + x, ware: -1 })).toBeNull();
      return y * TAL.side + x;
    };
    expect(tal.connect(put('woodlot', 10, 24), put('target', 18, 24))).toBeNull();
    expect(settlementLine(tal)).toContain('Holz (noch 20)');
    works.run(works.hills[0]!.site.tick + 20 * 120, Infinity);
    expect(settlementOf(tal.site.delivered).needs[0]).toEqual({ ware: WARE.wood, have: 20, want: 20 });
    expect(villageAt(tal)!.houses).toHaveLength(1);
  });

  it('ändern am Spielstand nichts', () => {
    const works = exampleWorks(ground);
    const site = { id: 'solo', pits: [], plants: [] } as never;
    const text = (): string => JSON.stringify(storeWorks(site, works, DIG_VERSIONS, 0));
    const before = text();
    for (const hill of works.hills) villageAt(hill);
    villagesKey(works);
    expect(text()).toBe(before);
  });
});

describe('Siedlung in der Welt', () => {
  it('ist fest, meldet ihre Flächen und braucht höchstens vier Zeichenaufrufe', () => {
    const works = exampleWorks(ground);
    const tal = works.hills[1]!;
    const solids = factorySolids(() => works, () => ({ x: -1e6, z: -1e6 }), 4096);
    const count = () => [0, -1].flatMap((ix) => [0, -1].flatMap((iz) => solids.at(ix, iz))).filter((c) => c.id.startsWith('siedlung')).length;
    expect(count()).toBe(0);
    const boxes = footprints(works.hills.map(withVillage)).length;
    deliver(tal, upTo(4));
    const { length } = villageAt(tal)!.houses;
    expect(length).toBeGreaterThanOrEqual(18);
    expect(count()).toBe(length);
    expect(footprints(works.hills.map(withVillage))).toHaveLength(boxes + length + 1);

    const scene = new VillageScene(true);
    scene.set(villageAt(tal), 0);
    const meshes = scene.root.children.filter((o): o is Mesh => o instanceof Mesh && o.visible);
    expect(meshes).toHaveLength(4);
    const triangles = meshes.reduce((n, m) => n + (m.geometry.getAttribute('position').count / 3) * (m instanceof InstancedMesh ? m.count : 1), 0);
    expect(triangles).toBeLessThan(3000);
    scene.dispose();
  });
});
