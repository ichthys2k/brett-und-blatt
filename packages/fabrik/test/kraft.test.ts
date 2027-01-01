import { describe, expect, it } from 'vitest';
import {
  BUILDING, BUILDINGS, HILLTOP_RISE, MAX_SHAFT_STEP, POND_WATER, ROD_REACH, TICKS_PER_MINUTE, WARE, advanceFactory, advanceSite, applyCommand,
  catchUp, createFactory, createSite, factoryFingerprint, loadFactory, planFold, saveFactory, siteFingerprint, siteImage, unfoldEdit,
} from '../src';
import type { BuildingKey, BuildingType, Edit, Factory, Site, SiteSpec } from '../src';
import { durationOf, loadOf } from '../src/fold';
import { Oracle, builder, must, randomChain, randomFrom, randomHeights, randomSite, randomTerraces, testSite, withWater } from '../src/testing';
import { compareWithOracle } from './helfer';

const at = (site: Site, x: number, y: number) => site.buildings.get(site.owner[y * site.width + x]!)!;

/** Fläche mit Bach in Spalte 0; `cm` ist die Höhe je Feld. */
function land(width: number, height: number, cm: (x: number, y: number) => number, more: Partial<SiteSpec> = {}, flow = 8): Site {
  const heights = Int16Array.from({ length: width * height }, (_, i) => cm(i % width, Math.floor(i / width)));
  const streams = [{ cells: Array.from({ length: height }, (_, y) => y * width), flow }];
  return createSite(testSite(width, height, { streams, ...more }), { [WARE.grain]: 100 }, 0, heights);
}
const ditch = (site: Site, x0: number, x1: number, y: number): void => {
  for (let x = x0; x <= x1; x++) builder(site).place('channel', x, y);
};

/** Kraft und Wasser im Kern gegen die Vergleichsrechnung, dazu der Anteil jedes Netzes. */
function sameForces(site: Site): string | null {
  const oracle = new Oracle(site.spec, siteImage(site));
  for (const [id, want] of oracle.forces) {
    const b = site.buildings.get(id)!;
    if (b.points !== want.points || b.flow !== want.flow) return `${b.type.key} ${id}: ${b.points}/${b.flow} statt ${want.points}/${want.flow}`;
  }
  return null;
}
/** Ändert Gebäudearten für die Dauer eines Tests: Der Katalog hat noch keine großen Geräte. */
function withTypes(changes: Partial<Record<BuildingKey, Partial<BuildingType>>>, run: () => void): void {
  const old = Object.keys(changes).map((key) => [BUILDINGS[BUILDING[key as BuildingKey]]!, { load: undefined, heavy: undefined }] as const);
  for (const [key, change] of Object.entries(changes)) Object.assign(BUILDINGS[BUILDING[key as BuildingKey]]!, change);
  try {
    run();
  } finally {
    for (const [type, before] of old) Object.assign(type, before);
  }
}
const HUNGRY = {
  mill: { load: 5 }, 'kneading-room': { load: 7 }, sawmill: { load: 3, heavy: true }, loom: { load: 5 }, pottery: { load: 9 },
  'spinning-room': { load: 5 }, oven: { load: 6 }, lathe: { load: 5 }, joinery: { load: 7 }, 'sewing-room': { load: 5 }, kiln: { load: 5 },
} as const;
const reload = (factory: Factory): Factory => {
  const r = loadFactory(factory.sites.map((s) => s.spec), JSON.parse(JSON.stringify(saveFactory(factory))) as Record<string, string>);
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.factory;
};

describe('Wasser', () => {
  it('fließt aus dem Bach in Gräben, auf gleicher Höhe und bergab, nie bergauf', () => {
    const site = land(10, 3, (x) => (x < 3 ? 500 : x < 6 ? 480 : 481));
    ditch(site, 1, 8, 1);
    expect([1, 2, 3, 5, 6, 8].map((x) => at(site, x, 1).flow)).toEqual([8, 8, 8, 8, 0, 0]);
    // Liegt schon der erste Graben höher als der Bach, bleibt er trocken.
    const high = land(6, 3, (x) => (x === 0 ? 499 : 500));
    ditch(high, 1, 4, 1);
    expect(at(high, 1, 1).flow).toBe(0);
  });

  it('teilt sich an Abzweigungen in ganzen Zahlen und geht nicht verloren', () => {
    const site = land(8, 7, (x, y) => 500 - 10 * x - 10 * Math.abs(y - 3), {}, 7);
    ditch(site, 1, 2, 3);
    for (const [x, y] of [[3, 3], [2, 2], [2, 4]] as const) builder(site).place('channel', x, y);
    const parts = [[2, 2], [3, 3], [2, 4]].map(([x, y]) => at(site, x!, y!).flow);
    expect(parts).toEqual([3, 2, 2]);
    expect(at(site, 2, 3).flow).toBe(7);
  });

  it('läuft über ein Bahnfeld hinweg, aber nicht über eine höher liegende Bahn', () => {
    for (const [cm, flow] of [[500, 8], [470, 8], [501, 0]] as const) {
      const site = land(7, 3, (x) => (x === 3 ? cm : 500));
      builder(site).belt([[3, 0], [3, 2]]);
      ditch(site, 1, 2, 1);
      ditch(site, 4, 5, 1);
      expect(at(site, 5, 1).flow).toBe(flow);
    }
    const dry = land(7, 3, () => 500);
    ditch(dry, 1, 2, 1);
    ditch(dry, 4, 5, 1);
    expect(at(dry, 5, 1).flow).toBe(0);
  });

  it('treibt ein oberschlächtiges Rad nach Menge und Gefälle und fließt unten weiter', () => {
    const wheel = (fall: number, flow = 8) => {
      const site = land(9, 4, (x) => (x < 3 ? 2000 : 2000 - fall), {}, flow);
      ditch(site, 1, 2, 1);
      builder(site).place('overshot-wheel', 3, 1);
      ditch(site, 5, 7, 1);
      return [at(site, 3, 1).points, at(site, 7, 1).flow];
    };
    expect(wheel(0)).toEqual([0, 0]);
    expect(wheel(100)).toEqual([8, 8]);
    expect(wheel(250)).toEqual([20, 8]);
    expect(wheel(300)).toEqual([24, 8]);
    // Mehr als vier Meter und mehr als 24 Punkte nutzt ein Rad nicht.
    expect(wheel(1000)).toEqual([24, 8]);
    expect(wheel(400, 3)).toEqual([12, 3]);
    expect(wheel(1000, 3)).toEqual([12, 3]);
  });

  it('holt aus einem Bach nie mehr heraus, als sein Gefälle hergibt', () => {
    let work = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const site = withWater(createSite(testSite(30, 30), {}, 0, (seed % 2 ? randomTerraces : randomHeights)(seed, 30, 30)), seed, 150);
      const heights = [...site.heights!];
      const wheels = [...site.buildings.values()].filter((b) => b.type.key === 'overshot-wheel');
      const ponds = [...site.buildings.values()].filter((b) => b.type.kind === 'pond').length;
      const sum = wheels.reduce((n, b) => n + b.points, 0);
      const drop = (Math.max(...heights) - Math.min(...heights)) / 100;
      expect(sum).toBeLessThanOrEqual((site.spec.streams![0]!.flow + ponds * POND_WATER) * drop);
      work += sum;
    }
    expect(work).toBeGreaterThan(100);
  });

  it('treibt ein unterschlächtiges Rad an Bach und Graben, ohne verbraucht zu werden', () => {
    const site = land(12, 6, (x) => (x < 9 ? 500 : 560), {}, 3);
    const { place } = builder(site);
    ditch(site, 1, 8, 2);
    place('undershot-wheel', 1, 0);
    place('undershot-wheel', 4, 3);
    // Nur 3 von 4 Wasser: 6 von 8 Punkten.
    expect([at(site, 1, 0).points, at(site, 4, 3).points, at(site, 8, 2).flow]).toEqual([6, 6, 3]);
    place('undershot-wheel', 9, 2);
    expect(at(site, 9, 2).points).toBe(0);
  });

  it('bekommt aus einem gespeisten Weiher mehr, wenn er in einer Mulde liegt', () => {
    const pond = (rim: number, fed = true) => {
      const site = land(12, 8, (x, y) => (x === 0 ? 500 : x >= 2 && x < 6 && y >= 2 && y < 6 ? 400 : x >= 6 && y === 3 ? 400 : 400 + rim));
      const { place } = builder(site);
      place('mill-pond', 2, 2);
      if (fed) place('channel', 1, 3);
      ditch(site, 6, 9, 3);
      return at(site, 9, 3).flow;
    };
    expect(pond(100)).toBe(8 + POND_WATER);
    expect(pond(99)).toBe(8);
    expect(pond(100, false)).toBe(0);
  });
});

describe('Kraft', () => {
  /** Drei Mühlen nebeneinander, ein Antrieb links. */
  const mills = (drive: BuildingKey, count = 3, more: Partial<SiteSpec> = {}): Site => {
    const site = createSite(testSite(20, 8, more));
    const { place } = builder(site);
    place(drive, 0, 0);
    const { width } = BUILDINGS[BUILDING[drive]]!;
    for (let x = width; x < 20; x++) place('shaft', x, 0);
    for (let i = 0; i < count; i++) place('mill', 6 + 3 * i, 1);
    return site;
  };

  it('zählt Punkte je Netz und macht bei zu wenig alle gleich langsam', () => {
    const times = (drive: BuildingKey, count: number) => {
      const site = mills(drive, count);
      return Array.from({ length: count }, (_, i) => durationOf(at(site, 6 + 3 * i, 1)));
    };
    // Eine Mühle braucht 80 Takte ohne und 40 mit voller Kraft.
    expect(times('treadwheel', 1)).toEqual([40]);
    expect(times('treadwheel', 2)).toEqual([54, 54]);
    expect(times('treadwheel', 3)).toEqual([60, 60, 60]);
    expect(times('horse-gin', 2)).toEqual([40, 40]);
    expect(times('windmill', 3)).toEqual([80, 80, 80]);
    // Das Wasserrad der Stufen ohne Gelände zählt nicht.
    expect(times('water-wheel', 4)).toEqual([40, 40, 40, 40]);
    const { net } = at(mills('horse-gin', 3), 6, 1);
    expect(net).toEqual({ supply: 4, demand: 6, free: false });
    expect(at(mills('windmill', 1, { windy: true }), 6, 1).net).toMatchObject({ supply: 8, demand: 2 });
  });

  it('legt zwei Netze an einer gemeinsamen Werkstatt zusammen', () => {
    const site = createSite(testSite(12, 4));
    const { place } = builder(site);
    place('treadwheel', 0, 0);
    place('mill', 2, 0);
    place('mill', 0, 2);
    place('treadwheel', 6, 0);
    expect(at(site, 2, 0).net).toMatchObject({ supply: 2, demand: 4 });
    place('mill', 8, 0);
    for (const x of [4, 5]) place('shaft', x, 0);
    expect(at(site, 2, 0).net).toEqual({ supply: 4, demand: 6, free: false });
    expect(at(site, 8, 0).net).toBe(at(site, 0, 2).net);
    // Zwei Netze, die sich nur die Mühle in der Mitte teilen.
    must(site, { kind: 'remove', cells: [4, 5] });
    place('mill', 4, 0);
    expect(at(site, 4, 0).net).toEqual({ supply: 2, demand: 4, free: false });
  });

  it('geht nicht über Geländestufen, das Gestänge schon', () => {
    const line = (step: number, middle: BuildingKey) => {
      const heights = Int16Array.from({ length: 48 }, (_, i) => (i % 12 < 5 ? 100 : 100 + step));
      const site = createSite(testSite(12, 4), {}, 0, heights);
      const { place } = builder(site);
      place('treadwheel', 0, 0);
      for (const x of [2, 3]) place('shaft', x, 0);
      place(middle, 4, 0);
      place(middle, 5, 0);
      place('mill', 6, 0);
      return at(site, 6, 0).powered;
    };
    expect(line(MAX_SHAFT_STEP, 'shaft')).toBe(true);
    for (const step of [MAX_SHAFT_STEP + 1, -MAX_SHAFT_STEP - 1, 3000]) {
      expect(line(step, 'shaft')).toBe(false);
      expect(line(step, 'flatrod')).toBe(true);
    }
  });

  it('reicht mit dem Gestänge acht Felder weit, auch über Gebäude hinweg', () => {
    const rods = (gap: number) => {
      const site = createSite(testSite(24, 4));
      const { place } = builder(site);
      place('treadwheel', 0, 0);
      place('flatrod', 2, 0);
      place('field', 4, 0);
      place('flatrod', 2 + gap, 0);
      place('mill', 3 + gap, 0);
      return at(site, 3 + gap, 0).powered;
    };
    expect(rods(ROD_REACH)).toBe(true);
    expect(rods(ROD_REACH + 1)).toBe(false);
  });

  it('gibt es vom Wind nur auf der Alb und auf Kuppen, und Aufschütten nimmt ihn weg', () => {
    const hill = (rise: number) => {
      const heights = Int16Array.from({ length: 900 }, (_, i) => (Math.hypot((i % 30) - 15, Math.floor(i / 30) - 15) < 5 ? 1000 + rise : 1000));
      const site = createSite(testSite(30, 30), {}, 0, heights);
      builder(site).place('windmill', 14, 14);
      return site;
    };
    expect(at(hill(HILLTOP_RISE - 1), 14, 14).points).toBe(0);
    const site = hill(HILLTOP_RISE);
    expect(at(site, 14, 14).points).toBe(8);
    const raised = applyCommand(site, { kind: 'edit', edit: { heights: [[2 * 30 + 2, 1001]] } });
    expect(at(site, 14, 14).points).toBe(0);
    if (!raised.ok) throw new Error(raised.reason);
    must(site, { kind: 'edit', edit: raised.undo });
    expect(at(site, 14, 14).points).toBe(8);
  });

  it('lässt große Geräte ohne Kraft stehen und danach von selbst weiterarbeiten', () => {
    withTypes({ sawmill: { load: 8, heavy: true } }, () => {
      const site = createSite(testSite(20, 8));
      const { place, belt } = builder(site);
      place('woodlot', 0, 4);
      place('sawmill', 6, 4);
      place('target', 12, 4);
      belt([[2, 4], [5, 4]]);
      belt([[8, 4], [11, 4]]);
      advanceSite(site, 5 * TICKS_PER_MINUTE);
      expect(site.produced[WARE.board]).toBe(0);
      expect(compareWithOracle(createFactory([site]), 400, 20)).toBeNull();
      place('treadwheel', 6, 2);
      // 2 von 8 Punkten: viermal so lange wie mit voller Kraft.
      expect(durationOf(at(site, 6, 4))).toBe(160);
      const start = createFactory([site]);
      expect(factoryFingerprint(reload(start))).toBe(factoryFingerprint(start));
      expect(compareWithOracle(start, 2000, 20)).toBeNull();
      expect(site.produced[WARE.board]).toBeGreaterThan(10);
      expect(factoryFingerprint(reload(start))).toBe(factoryFingerprint(start));
    });
  });

  it('braucht ein gefaltetes Haus so viel Kraft wie seine Werkstätten und wird bei wenig genauso langsamer', () => {
    let found = 0;
    for (let seed = 1; found < 25; seed++) {
      const chain = randomChain(seed);
      if (!chain) continue;
      const { site, from, to } = chain;
      const plan = planFold(site, from, to);
      if (typeof plan === 'string' || !plan.fold.driven) continue;
      found++;
      const wheels = [...site.buildings.values()].filter((b) => b.type.kind === 'wheel');
      // Statt der alten Räder Treträder: die Kraft wird knapp.
      const edit: Edit = {
        removeBuildings: wheels.map((b) => b.id),
        addBuildings: wheels.map((b, i) => ({ id: site.nextBuilding + i, type: BUILDING.treadwheel, at: b.at, recipe: -1, filter: -1 })),
      };
      must(site, { kind: 'edit', edit });
      const scarce = planFold(site, from, to);
      if (typeof scarce === 'string') throw new Error(scarce);
      // Das Rezept misst volle Kraft und hängt nicht davon ab, wie knapp sie gerade ist.
      expect([scarce.fold.inputs, scarce.fold.outputs, scarce.fold.ticks], `Startwert ${seed}`).toEqual([plan.fold.inputs, plan.fold.outputs, plan.fold.ticks]);
      must(site, { kind: 'edit', edit: scarce.edit });
      const folded = [...site.buildings.values()].find((b) => b.fold)!;
      expect(loadOf(folded)).toBe(2 * scarce.area.workshops);
      expect(compareWithOracle(createFactory([site]), 600, 20), `Startwert ${seed}`).toBeNull();
      must(site, { kind: 'edit', edit: unfoldEdit(site, folded.id)! });
    }
  });
});

describe('Wasser und Kraft: Kern gegen Vergleichsrechnung', () => {
  it('stimmen auf 300 großen Zufallshängen überein und hängen nicht von der Baureihenfolge ab', () => {
    const seen = { undershot: 0, overshot: 0, wind: 0, pond: 0, rods: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      const site = withWater(createSite(testSite(30, 30), {}, 0, (seed % 2 ? randomTerraces : randomHeights)(seed, 30, 30)), seed, 160);
      expect(sameForces(site), `Startwert ${seed}`).toBeNull();
      const all = [...site.buildings.values()];
      for (const b of all) {
        if (b.points > 0 && b.type.key === 'undershot-wheel') seen.undershot++;
        if (b.points > 0 && b.type.key === 'overshot-wheel') seen.overshot++;
        if (b.points > 0 && b.type.key === 'windmill') seen.wind++;
        if (b.flow > 0 && b.type.kind === 'pond') seen.pond++;
        if (b.type.kind === 'rod') seen.rods++;
      }
      // Dasselbe in umgekehrter Reihenfolge und mit anderen Nummern gebaut.
      const twin = createSite(site.spec, {}, 0, site.heights);
      all.reverse().forEach((b) => must(twin, { kind: 'place', type: b.type.id, at: b.at }));
      const forces = (s: Site) => [...s.buildings.values()].map((b) => [b.at, b.points, b.flow]).sort((a, b) => a[0]! - b[0]!);
      expect(forces(twin), `Startwert ${seed}`).toEqual(forces(site));
    }
    console.log(`Kraft auf großen Hängen: ${JSON.stringify(seen)}`);
    expect(Math.min(seen.undershot, seen.overshot, seen.wind)).toBeGreaterThan(50);
    expect(seen.pond).toBeGreaterThan(10);
  });

  it('rechnen in Zufallsfabriken am Hang und in der Ebene Takt für Takt gleich', () => withTypes(HUNGRY, () => {
    let [visits, full, scarce] = [0, 0, 0];
    for (let seed = 1; seed <= 400; seed++) {
      const site = withWater(randomSite(seed, seed % 2 ? 125 : 45, seed % 2 === 1).site, seed);
      expect(sameForces(site), `Startwert ${seed}`).toBeNull();
      for (const b of site.buildings.values()) if (b.net) (b.net.free || b.net.supply >= b.net.demand) ? full++ : scarce++;
      expect(compareWithOracle(createFactory([site]), 1200, 25), `Startwert ${seed}`).toBeNull();
      visits += site.visits;
    }
    console.log(`Kraft in Zufallsfabriken: ${full} Werkstätten mit voller, ${scarce} mit knapper Kraft, ${visits} Besuche`);
    expect(full).toBeGreaterThan(60);
    expect(scarce).toBeGreaterThan(30);
  }));

  it('rechnen in laufenden Ketten mit knapper Kraft gleich, holen sie genau nach und überstehen das Speichern', () => withTypes(HUNGRY, () => {
    let [tested, scarce] = [0, 0];
    for (let seed = 1; tested < 60; seed++) {
      const chain = randomChain(seed);
      if (!chain) continue;
      tested++;
      const { site } = chain;
      const random = randomFrom(seed);
      const shops = [...site.buildings.values()].filter((b) => b.recipe?.inputs.length);
      for (const b of shops) for (const cell of [b.at - 2 * site.width, b.at + 2 * site.width, b.at - 2, b.at + 2]) {
        applyCommand(site, { kind: 'place', type: [BUILDING.treadwheel, BUILDING['horse-gin'], BUILDING.shaft, BUILDING.flatrod][random(4)]!, at: cell });
      }
      scarce += shops.filter((b) => b.net && !b.net.free && b.net.supply < b.net.demand).length;
      advanceSite(site, 500);
      const factory = createFactory([site]);
      const [exact, away] = [reload(factory), reload(factory)];
      expect(compareWithOracle(factory, 1500, 25), `Startwert ${seed}`).toBeNull();
      const ticks = 20_000 + random(5000);
      advanceFactory(exact, 500 + ticks);
      const r = catchUp(away, ticks);
      expect(r.estimated).toBe(0);
      expect(factoryFingerprint(r.factory), `Startwert ${seed}`).toBe(factoryFingerprint(exact));
    }
    console.log(`Ketten mit knapper Kraft: ${scarce} Werkstätten`);
    expect(scarce).toBeGreaterThan(30);
  }));

  it('bleiben beim Nachholen gleich, auch wenn die Fabrik in Teile zerfällt', () => withTypes(HUNGRY, () => {
    let parts = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const site = withWater(randomSite(seed, 100, seed % 2 === 1).site, seed);
      const start = createFactory([site]);
      const exact = reload(start);
      const ticks = 1 + randomFrom(seed)(30_000);
      const r = catchUp(start, ticks);
      parts += r.parts;
      advanceFactory(exact, site.tick + ticks);
      expect(factoryFingerprint(r.factory), `Startwert ${seed}`).toBe(factoryFingerprint(exact));
    }
    expect(parts).toBeGreaterThan(300);
  }));

  it('bleiben beim Nachholen zusammen, wenn sich zwei getrennte Ketten nur das Wasser teilen', () => withTypes({ mill: { load: 12 } }, () => {
    // Zwei Räder an einem Graben, der sich teilt, und eines mit eigenem Einlass am selben Bach. Eine Rinne führt über eine Bahn.
    const site = land(26, 24, (x) => (x < 5 ? 500 : 300), {}, 12);
    const { place, belt } = builder(site);
    ditch(site, 1, 4, 5);
    for (let y = 6; y <= 12; y++) if (y !== 9) place('channel', 4, y);
    belt([[3, 9], [4, 9]], 0);
    ditch(site, 1, 4, 20);
    for (const y of [4, 12, 20]) {
      place('overshot-wheel', 5, y);
      place('mill', 7, y);
      place('field', 10, y + 2);
      place('target', 13, y);
      belt([[10, y + 1], [9, y + 1]], 2);
      belt([[9, y], [12, y]]);
    }
    expect([4, 12, 20].map((y) => at(site, 5, y).points)).toEqual([6, 6, 12]);
    expect(sameForces(site)).toBeNull();
    const start = createFactory([site]);
    const exact = reload(start);
    const r = catchUp(start, 72_000);
    advanceFactory(exact, 72_000);
    expect(site.produced[WARE.flour]! + exact.sites[0]!.produced[WARE.flour]!).toBeGreaterThan(100);
    expect(factoryFingerprint(r.factory)).toBe(factoryFingerprint(exact));
  }));

  it('kommen nach Abreißen und Zurücknehmen genau wieder', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const site = withWater(randomSite(seed, 100, true).site, seed);
      const random = randomFrom(seed);
      const read = () => JSON.stringify([...site.buildings.values()].map((b) => [b.id, b.points, b.flow, b.net]).sort((a, b) => Number(a[0]) - Number(b[0])));
      const before = read();
      const all = [...site.buildings.values()];
      const gone = applyCommand(site, { kind: 'remove', cells: [all[random(all.length)]!.at, all[random(all.length)]!.at] });
      if (!gone.ok) throw new Error(gone.reason);
      expect(sameForces(site), `Startwert ${seed}`).toBeNull();
      must(site, { kind: 'edit', edit: gone.undo });
      expect(read(), `Startwert ${seed}`).toBe(before);
      expect(siteFingerprint(reload(createFactory([site])).sites[0]!)).toBe(siteFingerprint(site));
    }
  });
});

it('kennzeichnet alles, was nur im Gelände angeboten wird', () => {
  const terrain = BUILDINGS.filter((b) => b.terrain && b.kind !== 'machine').map((b) => b.key);
  expect(terrain).toEqual(['treadwheel', 'horse-gin', 'undershot-wheel', 'overshot-wheel', 'windmill', 'flatrod', 'channel', 'mill-pond', 'stack-yard', 'warehouse', 'landing', 'tip', 'earth-loader', 'griffin-roost', 'fence', 'field-plot', 'handover-out', 'handover-in']);
});
