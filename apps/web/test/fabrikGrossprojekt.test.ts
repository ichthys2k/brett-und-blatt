/* Großprojekte (#2577, Z5): Abschnitte und Rechnungen, Stelle am Hang, Zählung, Sichern, Abbauen und dass ohne den Link nichts zu sehen ist. */
import { BUILDING, RECIPES, WARE, WARES, defaultRecipe, type WareKey } from '@brett-und-blatt/fabrik';
import { HANG, TAL, type Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { placeSection } from '@brett-und-blatt/fabrik-gelaende/projectWork';
import { PROJECTS, PROJECT_IDS, cellsAt, isClear, kindOf, liftsLines, padsAt, progressOf } from '@brett-und-blatt/fabrik-gelaende/projects';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { settlementOf } from '@brett-und-blatt/fabrik-gelaende/settlement';
import { HOUSES, Works, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { Mesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { offerAt } from '../src/console/fabrikGelaende/Found';
import { projectLine } from '../src/console/fabrikGelaende/GreatProject';
import { footprints, withVillage } from '../src/console/fabrikGelaende/footprints';
import { ProjectScene } from '../src/console/fabrikGelaende/projectScene';
import { onProject, projectAt } from '../src/console/fabrikGelaende/projectSite';
import { Runner } from '../src/console/fabrikGelaende/runner';
import { villageAt } from '../src/console/fabrikGelaende/village';
import { factorySolids } from '../src/console/fabrikGelaende/worldSolids';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const lift = kindOf('lift');
const link = (hash: string): void => void vi.stubGlobal('location', { hash });
beforeEach(() => link('#/fabrik-gelaende?grossprojekt=1'));
afterEach(() => vi.unstubAllGlobals());

const deliver = (hill: Hill, goods: Partial<Record<WareKey, number>>): void => Object.entries(goods).forEach(([key, n]) => { hill.site.delivered[WARE[key as WareKey]]! += n; });
const begin = (area = 0): { runner: Runner; hill: Hill } => {
  const runner = new Runner(exampleWorks(ground));
  expect(runner.startProject(area, 'lift')).toBe(true);
  return { runner, hill: runner.works.hills[area]! };
};
const saved = (works: Works) => {
  const stored = storeWorks(createWorksite('probe'), works, DIG_VERSIONS, 0);
  if (!stored.ok) throw new Error(stored.reason);
  return stored.worksite;
};

describe('Abschnitte', () => {
  it('verlangen nur, was sich im Gelände herstellen lässt', () => {
    const made = new Set(HOUSES.flatMap((type) => RECIPES[defaultRecipe(type)]?.outputs.map(([ware]) => ware) ?? []));
    for (const id of PROJECT_IDS) for (const s of kindOf(id).sections) for (const key of Object.keys(s.needs)) expect(made.has(WARE[key as WareKey]), key).toBe(true);
    for (const id of PROJECT_IDS) expect(PROJECTS[id].pads.every((p) => p.size % 2 === 0 && p.along % 2 === 0)).toBe(true);
  });

  it('wachsen der Reihe nach; Früheres zählt nicht, Übriges gilt für später', () => {
    const runner = new Runner(exampleWorks(ground));
    const hill = runner.works.hills[0]!;
    deliver(hill, { ashlar: 500 });
    runner.startProject(0, 'lift');
    const now = () => progressOf(hill.project!, hill.site.delivered);
    expect(now()).toMatchObject({ section: 0, done: false, parts: [0, 0, 0, 0] });
    deliver(hill, { ashlar: 40, rope: 22 });
    expect(now()).toMatchObject({ section: 0, parts: [0.5, 0, 0, 0] });
    expect(projectLine(hill)).toBe('Lastenaufzug: Fundament · braucht Schotter (noch 30)');
    deliver(hill, { gravel: 30 });
    expect(now().section).toBe(1);
    deliver(hill, { wood: 40, board: 60 });
    // Das Seil lag schon bereit; zwei bleiben für den Korb.
    expect(now()).toMatchObject({ section: 3, needs: [{ ware: WARE.board, have: 0, want: 30 }, { ware: WARE.rope, have: 2, want: 5 }] });
    deliver(hill, { board: 30, rope: 3 });
    // Der Korb wartet, bis er selbst gebaut ist.
    expect(now()).toMatchObject({ section: 3, done: false, byHand: true, parts: [1, 1, 1, 0] });
    expect(projectLine(hill)).toBe('Lastenaufzug: Korb · alles da, jetzt selbst bauen');
    expect(runner.placeProjectSection(0)).toBe(true);
    expect(runner.placeProjectSection(0)).toBe(false);
    expect(now()).toMatchObject({ section: lift.sections.length, done: true, needs: [], parts: [1, 1, 1, 1] });
    expect(projectLine(hill)).toBe('Lastenaufzug: fertig!');
  });
});

describe('Baustelle', () => {
  it('steht am Hang bergauf, neben allem Gebauten und nicht in der Siedlung', () => {
    for (const area of [0, 1]) {
      const { hill } = begin(area);
      const { kind, place } = hill.project!;
      expect(isClear(hill, kind, place!)).toBe(true);
      const pads = projectAt(hill)!.pads;
      expect(pads.at(-1)!.level - pads[0]!.level).toBeGreaterThan(100);
      const mine = new Set(cellsAt(hill, kind, place!));
      deliver(hill, { wood: 500, water: 500, board: 500, grain: 500, mutschel: 500, ashlar: 500 });
      for (const { lot } of villageAt(hill)!.houses) expect(mine.has(lot.y * hill.area.side + lot.x)).toBe(false);
    }
  });

  it('findet auch auf eigenen Plätzen eine Stelle', () => {
    const runner = new Runner(exampleWorks(ground));
    for (const tile of [{ tx: 23, tz: -4 }, { tx: 13, tz: 15 }]) {
      const offer = offerAt(runner.works, tile, false);
      if ('reason' in offer) throw new Error(offer.reason);
      expect(runner.found(offer.move)).toBe(true);
      expect(runner.startProject(runner.works.hills.length - 1, 'lift')).toBe(true);
    }
  });

  it('macht Platz, wenn jemand dort baut, und verliert nichts', () => {
    const { runner, hill } = begin(1);
    deliver(hill, { ashlar: 40, gravel: 30 });
    const before = hill.project!.place!;
    const [pad] = padsAt('lift', before);
    const cell = (pad!.y + 1) * TAL.side + pad!.x + 1;
    expect(onProject(hill, cell)).toBe(true);
    expect(runner.build(1, { art: 'haus', type: BUILDING.woodlot, feld: cell, ware: -1 })).toBe(true);
    expect(hill.project!.place).not.toEqual(before);
    expect(isClear(hill, 'lift', hill.project!.place!)).toBe(true);
    expect(progressOf(hill.project!, hill.site.delivered).section).toBe(1);
  });

  it('nimmt, was eine echte Bahn ins Ziel bringt', () => {
    const { runner, hill } = begin(1);
    deliver(hill, { ashlar: 40, gravel: 30 });
    const put = (key: 'woodlot' | 'target', x: number, y: number): number => {
      expect(runner.build(1, { art: 'haus', type: BUILDING[key], feld: y * TAL.side + x, ware: -1 })).toBe(true);
      return y * TAL.side + x;
    };
    expect(hill.connect(put('woodlot', 10, 24), put('target', 18, 24))).toBeNull();
    runner.works.run(runner.works.hills[0]!.site.tick + 20 * 60, Infinity);
    expect(progressOf(hill.project!, hill.site.delivered).needs[0]!.have).toBeGreaterThan(5);
  });

  it('holt aus dem Vorrat nur, was fehlt; bezahltes Baumaterial zählt nicht', () => {
    const { runner, hill } = begin(1);
    const store = [...hill.site.buildings.values()].find((b) => b.type.kind === 'store')!;
    store.input[WARE.ashlar] = 50;
    store.input[WARE.gravel] = 10;
    hill.site.stock[WARE.gravel] = 5;
    expect(runner.bringToProject(1)).toBe(true);
    expect(progressOf(hill.project!, hill.site.delivered).needs).toEqual([{ ware: WARE.ashlar, have: 40, want: 40 }, { ware: WARE.gravel, have: 15, want: 30 }]);
    expect([store.input[WARE.ashlar], store.input[WARE.gravel], hill.site.stock[WARE.gravel]]).toEqual([10, 0, 0]);
    expect(runner.bringToProject(1)).toBe(false);
    // Aus dem Lager bezahlt: Der Kern zählt es als geliefert, die Baustelle nicht.
    store.input[WARE.wood] = 30;
    runner.purse = { count: () => 0, take: () => 0 };
    const counted = hill.site.delivered[WARE.wood]!;
    expect(runner.build(1, { art: 'haus', type: BUILDING['stack-yard'], feld: 40 * TAL.side + 8, ware: -1 })).toBe(true);
    expect(hill.site.delivered[WARE.wood]).toBe(counted + 10);
    deliver(hill, { gravel: 15 });
    expect(progressOf(hill.project!, hill.site.delivered)).toMatchObject({ section: 1, parts: [1, 0, 0, 0] });
  });

  it('lässt sich abbauen, ohne dass sonst etwas fehlt', () => {
    const { runner, hill } = begin();
    deliver(hill, { ashlar: 60, wood: 30, water: 30 });
    const [houses, stage] = [hill.site.buildings.size, settlementOf(hill.site.delivered).stage];
    expect(runner.dropProject(0)).toBe(true);
    expect(projectAt(hill)).toBeNull();
    expect([hill.site.buildings.size, settlementOf(hill.site.delivered).stage]).toEqual([houses, stage]);
    expect(saved(runner.works).plants[0]!.saved.projekte).toBeUndefined();
    expect(runner.startProject(0, 'lift')).toBe(true);
    expect(progressOf(hill.project!, hill.site.delivered).parts).toEqual([0, 0, 0, 0]);
  });
});

describe('Nutzen', () => {
  it('nimmt neuen Linien den Anstieg ab, erst wenn er fertig ist', () => {
    const { runner, hill } = begin(1);
    const { works } = runner;
    const store = (area: number) => ({ area, id: [...works.hills[area]!.site.buildings.values()].find((b) => b.type.kind === 'store')!.id });
    const [up, down] = [store(1), store(0)];
    const before = works.travel(up, down, 'donkey')!;
    deliver(hill, { ashlar: 40, gravel: 30, wood: 40, board: 90, rope: 25 });
    expect(liftsLines(hill)).toBe(false);
    expect(placeSection(hill)).toBeNull();
    expect(liftsLines(hill)).toBe(true);
    const after = works.travel(up, down, 'donkey')!;
    expect(after.there + after.back).toBeLessThan(before.there + before.back);
    expect(after.there).toBe(after.back);
  });
});

describe('Spielstand', () => {
  it('ohne Großprojekt bleibt er Zeichen für Zeichen gleich, mit einem kommt es wieder', () => {
    const plain = JSON.stringify(saved(exampleWorks(ground)));
    expect(plain).not.toContain('projekte');
    const { runner, hill } = begin();
    deliver(hill, { ashlar: 12 });
    const worksite = saved(runner.works);
    const back = restoreWorks(worksite, ground, DIG_VERSIONS, 0);
    if (!back.ok) throw new Error(back.reason);
    expect(back.works.hills[0]!.project).toEqual(hill.project);
    expect(back.works.hills[1]!.project).toBeNull();
    expect(JSON.stringify(saved(back.works).plants)).toBe(JSON.stringify(worksite.plants));
    runner.dropProject(0);
    hill.site.delivered[WARE.ashlar]! -= 12;
    expect(JSON.stringify(saved(runner.works))).toBe(plain);
  });

  it('behält, dass noch selbst gebaut werden muss; früher begonnene Baustellen wachsen wie bisher', () => {
    const { runner, hill } = begin();
    deliver(hill, { ashlar: 40, gravel: 30, wood: 40, board: 90, rope: 25 });
    const worksite = saved(runner.works);
    const back = restoreWorks(worksite, ground, DIG_VERSIONS, 0);
    if (!back.ok) throw new Error(back.reason);
    expect(back.works.hills[0]!.project?.toBuild).toBe(true);
    worksite.plants[0]!.saved.projekte = (worksite.plants[0]!.saved.projekte as string).replace(',"toBuild":true', '');
    const old = restoreWorks(worksite, ground, DIG_VERSIONS, 0);
    if (!old.ok) throw new Error(old.reason);
    const project = old.works.hills[0]!.project!;
    expect(project.toBuild).toBeUndefined();
    expect(progressOf(project, hill.site.delivered).done).toBe(true);
  });

  it('lädt auch mit einem unlesbaren Eintrag', () => {
    const { runner } = begin();
    for (const text of ['kaputt', '[{"site":1}]', '[{"site":0,"kind":"toString","place":null,"since":[]}]']) {
      const worksite = saved(runner.works);
      worksite.plants[0]!.saved.projekte = text;
      const back = restoreWorks(worksite, ground, DIG_VERSIONS, 0);
      expect(back.ok && back.works.hills.every((h) => h.project === null)).toBe(true);
    }
  });
});

describe('Bild', () => {
  it('braucht höchstens drei Zeichenaufrufe und sieht in jedem Abschnitt anders aus', () => {
    const { runner, hill } = begin();
    const scene = new ProjectScene(false);
    const shapes = new Set<number>();
    const look = (): Mesh[] => {
      scene.set(projectAt(hill));
      scene.update(100, false);
      return scene.root.children.filter((o): o is Mesh => o instanceof Mesh && o.visible);
    };
    shapes.add(look()[0]!.geometry.getAttribute('position').count);
    for (const { needs } of lift.sections) {
      deliver(hill, needs);
      placeSection(hill);
      const meshes = look();
      shapes.add(meshes[0]!.geometry.getAttribute('position').count);
      expect(meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0)).toBeLessThan(3000);
      expect([...meshes[0]!.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    }
    expect(shapes.size).toBe(lift.sections.length + 1);
    expect(look()).toHaveLength(3);
    const [, basket] = look();
    const at = basket!.position.x;
    scene.update(200, false);
    expect(basket!.position.x).toBeGreaterThan(at);
    runner.dropProject(0);
    scene.set(projectAt(hill));
    expect(scene.root.visible).toBe(false);
    scene.dispose();
  });

  it('ist ohne den Link nirgends zu sehen und nirgends im Weg', () => {
    const { runner, hill } = begin();
    deliver(hill, { ashlar: 40, gravel: 30 });
    const { works } = runner;
    const solids = () => {
      const s = factorySolids(() => works, () => ({ x: -1e6, z: -1e6 }), 4096);
      return [0, -1].flatMap((ix) => [0, -1].flatMap((iz) => s.at(ix, iz))).filter((c) => c.id.startsWith('projekt')).length;
    };
    const boxes = () => footprints(works.hills.map(withVillage)).length;
    const seen = boxes();
    expect(solids()).toBe(3);
    link('#/fabrik-gelaende');
    expect(projectAt(hill)).toBeNull();
    expect(solids()).toBe(0);
    expect(boxes()).toBe(seen - 3);
    expect(saved(works).plants[0]!.saved.projekte).toContain('lift');
    expect(hill.site.id).toBe(HANG.spec.id);
  });
});

describe.each(['church', 'wall', 'castle', 'bridge', 'slide', 'terraces'] as const)('%s', (id) => {
  it('findet in beiden Plätzen eine Baustelle und steht nach allen Abschnitten', () => {
    for (const area of [0, 1]) {
      const runner = new Runner(exampleWorks(ground));
      expect(runner.startProject(area, id)).toBe(true);
      const hill = runner.works.hills[area]!;
      const { kind, place } = hill.project!;
      expect(isClear(hill, kind, place!)).toBe(true);
      for (const s of kindOf(id).sections) {
        deliver(hill, s.needs);
        placeSection(hill);
      }
      expect(progressOf(hill.project!, hill.site.delivered).done).toBe(true);
      expect(liftsLines(hill)).toBe(false);
      const scene = new ProjectScene(false);
      scene.set(projectAt(hill));
      scene.update(40, false);
      expect(scene.root.children.length).toBe(2);
      scene.dispose();
    }
  });
});
