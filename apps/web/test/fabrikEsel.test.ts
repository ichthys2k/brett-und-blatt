import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { carriersOf } from '../src/console/fabrikGelaende/carriers';
import { CarrierScene } from '../src/console/fabrikGelaende/carrierScene';
import { Hill, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { Works, type Draft, type StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';

const ground: Ground = digPlace(holeSpielWelt());

function build(works: Works, area: number, key: keyof typeof BUILDING, x: number, y: number): StoreRef {
  const side = works.hills[area]!.area.side;
  expect(works.build(area, { art: 'haus', type: BUILDING[key], feld: y * side + x, ware: -1 })).toBeNull();
  return { area, id: works.hills[area]!.site.owner[y * side + x]! };
}

/** Steinbruch mit Stapelplatz oben, leerer Stapelplatz unten, der Stein ist schon da. */
function filled(): { works: Works; draft: Draft } {
  const works = new Works(new Hill(ground), ground);
  build(works, 0, 'quarry', 46, 40);
  const from = build(works, 0, 'stack-yard', 46, 44);
  const to = build(works, 1, 'stack-yard', 22, 14);
  works.skip(20 * 600);
  return { works, draft: { from, to, ware: WARE.limestone, vehicle: 'donkey', count: 2, partial: false } };
}

const now = (works: Works): number => works.hills[0]!.site.tick;
const distance = (works: Works, ref: StoreRef, p: { x: number; z: number }): number => {
  const c = works.centre(ref);
  return Math.hypot(p.x - c.x, p.z - c.z);
};

describe('Esel auf den Linien', () => {
  it('ohne Linie geht niemand', () => {
    expect(carriersOf(filled().works, 100)).toEqual([]);
  });

  it('geht beladen hin, leer zurück und wartet am Start', () => {
    const { works, draft } = filled();
    expect(works.saveLine(draft)).toBeNull();
    // Vor der ersten Rechnung warten beide leer am Start.
    let all = carriersOf(works, now(works));
    expect(all).toHaveLength(2);
    expect(all.every((c) => !c.walking && c.ware < 0 && distance(works, draft.from, c) < 6)).toBe(true);

    works.skip(1);
    const route = works.lines()[0]!.route;
    const start = now(works);
    const loaded = () => carriersOf(works, now(works)).find((c) => c.walking)!;
    const first = loaded();
    expect(first).toMatchObject({ vehicle: 'donkey', ware: WARE.limestone, walking: true });
    const goal = distance(works, draft.to, first);
    // Zwischen zwei Takten geht es weiter.
    expect(distance(works, draft.to, carriersOf(works, start + 0.5).find((c) => c.walking)!)).toBeLessThan(goal);
    works.skip(route.travelTicks / 2);
    expect(distance(works, draft.to, loaded())).toBeLessThan(goal);

    // Nach der Ankunft des ersten: leer auf dem Rückweg.
    works.skip(route.travelTicks / 2 + 20);
    all = carriersOf(works, now(works));
    expect(all).toHaveLength(2);
    expect(all.some((c) => c.walking && c.ware < 0)).toBe(true);
  });

  it('zeigt auf zwei Geräten zum selben Takt dasselbe', () => {
    const run = () => {
      const { works, draft } = filled();
      works.saveLine(draft);
      works.skip(1234);
      return carriersOf(works, now(works) + 0.25);
    };
    expect(run()).toEqual(run());
  });

  it('wartet beladen am Ziel, wenn dort kein Platz ist', () => {
    const { works, draft } = filled();
    works.saveLine(draft);
    works.sort(draft.to, WARE.gravel);
    works.skip(20 * 900);
    const all = carriersOf(works, now(works));
    expect(all).toHaveLength(2);
    expect(all.every((c) => !c.walking && c.ware === WARE.limestone && distance(works, draft.to, c) < 6)).toBe(true);
  });

  it('lässt nach dem Entfernen nur noch zu Ende gehen, was unterwegs ist', () => {
    const { works, draft } = filled();
    works.saveLine(draft);
    works.skip(1);
    const line = works.lines()[0]!;
    works.removeLine(line);
    expect(carriersOf(works, now(works))).toHaveLength(1);
    works.skip(20 * 600);
    expect(carriersOf(works, now(works))).toEqual([]);
  });

  it('zeichnet alle mit fünf Aufrufen und hält die Obergrenze ein', () => {
    const { works, draft } = filled();
    works.saveLine({ ...draft, count: 6 });
    works.skip(1);
    const scene = new CarrierScene(works, 4);
    scene.update(now(works), false);
    // Ein Netz je Fahrzeugart samt Floß, dazu Beine und Lasten; leere sind unsichtbar und kosten keinen Aufruf.
    expect(scene.root.children).toHaveLength(9);
    expect(scene.root.children.filter((c) => c.visible).length).toBeLessThanOrEqual(5);
    const [, donkeys] = scene.root.children as unknown as { count: number }[];
    expect(donkeys!.count).toBe(4);
    scene.dispose();
  });
});

describe('Arbeiter ohne Anlieferung', () => {
  it('werden gezeichnet, auch ohne Fuhrwerk', () => {
    const { works } = filled();
    const heim = { i: 0, j: 0 };
    works.erdarbeit = { arbeiter: [{ id: 1, stufe: 1, heim, ort: heim, fuhre: { auftrag: 0, phase: 'arbeiten', von: heim, zu: { i: 8, j: 0 }, menge: 0, ab: 0, an: 100 } }], draussen: () => true, traegt: () => null } as unknown as Works['erdarbeit'];
    expect(carriersOf(works, 50)).toMatchObject([{ vehicle: 'porter', walking: true }]);
  });
});
