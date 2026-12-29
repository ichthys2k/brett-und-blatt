/** Prüffabriken: klein (40 Quellen und Werkstätten), groß (2.400) und wild (2.400, unregelmäßig), dazu Zufallsfabriken. */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES, WORK_SITES } from '../catalog';
import type { BuildingKey } from '../catalog';
import { costOf, restingGoods } from '../fold';
import { applyCommand } from '../commands';
import type { Command } from '../commands';
import { applyFactoryCommand, createFactory } from '../factory';
import type { Factory } from '../factory';
import { beltPath, laneOf, laneValue, neighbour } from '../grid';
import { heightOf, heightsFrom } from '../heights';
import type { Heights } from '../heights';
import { siteFromImage, siteImage } from '../image';
import { beltEdit, planBelt, plotAfter, shortestPath } from '../plan';
import { createSite, emptyGoods } from '../site';
import type { Site } from '../site';
import { isHeap, putDeposit } from '../deposits';
import type { BeltCell, Dir, SiteSpec, Tier } from '../types';

/** Zufall aus einem Startwert, nur für Tests. */
export function randomFrom(seed: number): (below: number) => number {
  let state = seed >>> 0;
  return (below) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
}

export const testSite = (width: number, height: number, more: Partial<SiteSpec> = {}): SiteSpec => ({
  id: 1, key: 'test', name: 'Test', width, height, maxMachines: 600, maxBelts: 8000, stockLimit: 200, charged: false, ...more,
});

/** Führt einen Befehl aus und bricht ab, wenn er abgelehnt wird. */
export function must(site: Site, command: Command): void {
  const result = applyCommand(site, command);
  if (!result.ok) throw new Error(`${result.reason}: ${JSON.stringify(command).slice(0, 200)}`);
}

type Point = readonly [number, number];

/** Baut mit einem Versatz auf die Fläche. */
export function builder(site: Site, ox = 0, oy = 0) {
  return {
    place(key: BuildingKey, x: number, y: number, filter?: number): void {
      must(site, { kind: 'place', type: BUILDING[key], at: (oy + y) * site.width + ox + x, ...(filter === undefined ? {} : { filter }) });
    },
    belt(points: readonly Point[], end?: Dir, tier: Tier = 1): void {
      must(site, { kind: 'belt', cells: beltPath(site.width, points.map(([x, y]) => [ox + x, oy + y] as const), end, tier) });
    },
  };
}

export const CHAIN_WIDTH = 16;
export const CHAIN_HEIGHT = 12;

/** Mutschelkette für 12 je Minute: acht Quellen und Werkstätten, ein Ziel, 105 Bahnfelder. */
export function buildChain(site: Site, ox: number, oy: number): void {
  const { place, belt } = builder(site, ox, oy);
  for (const [key, x, y] of [
    ['field', 0, 0], ['field', 0, 3], ['well', 0, 6], ['woodlot', 0, 9], ['mill', 8, 0], ['mill', 8, 3],
    ['kneading-room', 13, 3], ['oven', 13, 8], ['target', 9, 7],
  ] as const) place(key, x, y);
  for (const y of [0, 3]) belt([[2, y], [3, y], [3, y + 2], [4, y + 2], [4, y], [5, y], [5, y + 2], [6, y + 2], [6, y], [7, y]]);
  belt([[10, 0], [11, 0], [11, 2], [12, 2], [12, 0], [13, 0], [13, 2]]);
  belt([[10, 3], [11, 3], [11, 4], [12, 4]]);
  belt([[2, 6], [3, 6], [3, 8], [4, 8], [4, 6], [5, 6], [5, 8], [6, 8], [6, 6], [7, 6], [7, 8], [8, 8], [8, 6], [14, 6], [14, 5]]);
  belt([[14, 2], [14, 0], [15, 0], [15, 8]], 2);
  belt([[2, 9], [3, 9], [3, 11], [4, 11], [4, 9], [5, 9], [5, 11], [6, 11], [6, 9], [7, 9], [7, 11], [8, 11], [8, 9], [12, 9]]);
  belt([[12, 8], [11, 8]]);
}

/**
 * Gemischter Kreis: Korn und Holz auf einer Ringbahn, eine Sortierweiche nimmt das Holz heraus,
 * zwei Weichen das Korn, eine Brücke quert, zwei Lager laufen voll.
 */
export function buildRing(site: Site, ox: number, oy: number, tier: Tier): void {
  const { place, belt } = builder(site, ox, oy);
  for (const [key, x, y] of [
    ['well', 0, 3], ['field', 6, 0], ['woodlot', 9, 0], ['field', 0, 6], ['sawmill', 13, 3], ['lathe', 13, 6],
    ['mill', 8, 10], ['mill', 5, 10], ['target', 13, 10], ['store', 2, 10], ['store', 6, 5],
    ['merger', 6, 3], ['merger', 9, 3], ['merger', 4, 6], ['splitter', 8, 8], ['splitter', 6, 8],
  ] as const) place(key, x, y);
  place('sorter', 11, 4, WARE.grain);
  belt([[7, 3], [8, 3]], 0, tier);
  belt([[10, 3], [11, 3]], 1, tier);
  belt([[11, 5], [11, 8], [9, 8]], 2, tier);
  belt([[7, 8]], 2, tier);
  belt([[5, 8], [4, 8], [4, 7]], 3, tier);
  belt([[4, 5], [4, 3], [5, 3]], 0, tier);
  belt([[6, 2]], 1);
  belt([[9, 2]], 1);
  belt([[2, 6], [3, 6]]);
  belt([[2, 4], [3, 4]]);
  must(site, { kind: 'belt', cells: [{ at: (oy + 4) * site.width + ox + 4, dir: 0, tier: 1, bridge: true }] });
  belt([[5, 4], [6, 4]], 1);
  belt([[12, 4]], 0);
  belt([[13, 5]], 1);
  belt([[14, 8], [14, 9]]);
  belt([[8, 9]], 1);
  belt([[6, 9]], 1);
  belt([[10, 10], [12, 10]]);
  belt([[4, 10]], 2);
}

function fillSite(site: Site, tiles: number, build: (x: number, y: number, i: number) => void): void {
  const perRow = Math.floor(site.width / CHAIN_WIDTH);
  for (let i = 0; i < tiles; i++) build((i % perRow) * CHAIN_WIDTH, Math.floor(i / perRow) * CHAIN_HEIGHT, i);
}

/** Waren und Rezepte vor dem Techbaum. Die Zufallsfabriken bleiben dabei, damit jeder Startwert dieselbe Fabrik baut. */
const CLASSIC_WARES = WARE['game-box'] + 1;
const CLASSIC_RECIPES = 25;

const freeSites = (): SiteSpec[] => WORK_SITES.map((spec) => ({ ...spec, charged: false }));

export function smallFactory(): Factory {
  const site = createSite(testSite(80, 12));
  fillSite(site, 5, (x, y) => buildChain(site, x, y));
  return createFactory([site]);
}

/** Vier volle Werkorte, 31.500 Bahnfelder. */
export function largeFactory(): Factory {
  return createFactory(freeSites().map((spec) => {
    const site = createSite(spec);
    fillSite(site, 75, (x, y) => buildChain(site, x, y));
    return site;
  }));
}

/** Vier volle Werkorte mit Kreisen, Weichen, gemischten Bahnen und Zügen. `edit` baut laufend um. */
export function wildFactory(seed: number): { factory: Factory; edit: () => void } {
  const random = randomFrom(seed);
  const factory = createFactory(freeSites().map((spec) => {
    const site = createSite(spec, { [WARE.board]: 300 });
    fillSite(site, 75, (x, y) => (random(3) === 0 ? buildChain(site, x, y) : buildRing(site, x, y, random(2) ? 2 : 1)));
    return site;
  }));
  for (const site of factory.sites) {
    const result = applyFactoryCommand(factory, {
      site: site.id,
      command: { kind: 'route', route: { to: (site.id % 4) + 1, ware: WARE.board, capacity: 40, travelTicks: 800 + 300 * site.id } },
    });
    if (!result.ok) throw new Error(result.reason);
  }
  const undo: { site: number; command: Command }[] = [];
  const edit = (): void => {
    const site = factory.sites[random(factory.sites.length)]!;
    const back = undo.length > 20 || (undo.length > 0 && random(3) === 0) ? undo.pop() : undefined;
    const result = applyFactoryCommand(factory, back ?? { site: site.id, command: randomCommand(site, random) });
    if (result.ok && !back) undo.push(result.undo);
  };
  return { factory, edit };
}

/** Bahn von einem zufälligen Gebäude zu einem anderen in seiner Nähe, soweit der Weg frei ist. */
function connect(site: Site, random: (below: number) => number): Command | null {
  const all = [...site.buildings.values()].filter((b) => b.type.kind !== 'target' && b.type.kind !== 'tip');
  const from = all[random(all.length || 1)];
  if (!from) return null;
  const { width } = site;
  const near = [...site.buildings.values()].filter((b) => b !== from
    && Math.abs((b.at % width) - (from.at % width)) + Math.abs(Math.floor(b.at / width) - Math.floor(from.at / width)) < 14);
  const to = near[random(near.length || 1)];
  if (!to) return null;
  const side = random(4) as Dir;
  let x = (from.at % width) + [from.type.width, random(from.type.width), -1, random(from.type.width)][side]!;
  let y = Math.floor(from.at / width) + [random(from.type.height), from.type.height, random(from.type.height), -1][side]!;
  const [tx, ty] = [to.at % width, Math.floor(to.at / width)];
  const cells: BeltCell[] = [];
  const free = (): boolean => x >= 0 && y >= 0 && x < width && y < site.height
    && !site.owner[y * width + x] && !site.lanes[2 * (y * width + x)] && !site.lanes[2 * (y * width + x) + 1];
  let dir = side;
  while (free()) {
    if (cells.length > 0) dir = x !== tx && (y === ty || random(2)) ? (tx > x ? 0 : 2) : ty > y ? 1 : 3;
    cells.push({ at: y * width + x, dir, tier: 1 });
    x += [1, 0, -1, 0][dir]!;
    y += [0, 1, 0, -1][dir]!;
  }
  if (cells.length === 0) return null;
  const hit = y * width + x;
  if (x < 0 || y < 0 || x >= width || y >= site.height || !site.lanes[hit * 2] || site.lanes[hit * 2 + 1]) return { kind: 'belt', cells };
  // Endet die Bahn auf einer anderen, entsteht dort wie später in der Oberfläche eine Zusammenführung.
  return {
    kind: 'edit',
    edit: {
      lanes: [...cells.map((c): [number, number] => [laneOf(c), laneValue(c.dir, c.tier)]), [hit * 2, 0]],
      addBuildings: [{ id: site.nextBuilding, type: BUILDING.merger, at: hit, recipe: -1, filter: -1 }],
    },
  };
}

/** Beliebiger, oft unsinniger Befehl. `roll` legt die Art fest: 0 verbindet zwei Gebäude, 11 setzt eines. */
export function randomCommand(site: Site, random: (below: number) => number, roll = random(20)): Command {
  const x = random(site.width);
  const y = random(site.height);
  const at = y * site.width + x;
  // Im Gelände wird auch gegraben und geebnet.
  if (site.heights && random(5) === 0) {
    const cells = [at, at + 1, at + site.width, at + site.width + 1].filter((cell) => cell < site.lanes.length);
    const cm = heightOf(site, at) + [0, 0, -20, 45, -90][random(5)]!;
    return { kind: 'edit', edit: { heights: cells.map((cell) => [cell, cm]) } };
  }
  if (roll < 6) return connect(site, random) ?? { kind: 'belt', cells: [{ at, dir: random(4) as Dir, tier: 1 }] };
  if (roll < 9) {
    const cells: BeltCell[] = [];
    const tier = (random(3) === 0 ? 2 : 1) as Tier;
    let dir = random(4) as Dir;
    let cell = at;
    for (let i = random(9) + 1; i > 0; i--) {
      if (random(4) === 0) dir = random(4) as Dir;
      cells.push({ at: cell, dir, tier });
      const nx = (cell % site.width) + [1, 0, -1, 0][dir]!;
      const ny = Math.floor(cell / site.width) + [0, 1, 0, -1][dir]!;
      if (nx < 0 || ny < 0 || nx >= site.width || ny >= site.height || site.owner[ny * site.width + nx]) break;
      cell = ny * site.width + nx;
    }
    return { kind: 'belt', cells };
  }
  if (roll < 11) return { kind: 'belt', cells: [{ at, dir: random(4) as Dir, tier: 1, bridge: true }] };
  if (roll < 16) {
    // Weichen und Quellen häufiger als der Rest, sonst bewegt sich nichts.
    const pool = [BUILDING.splitter, BUILDING.merger, BUILDING.sorter, BUILDING.field, BUILDING.woodlot, BUILDING.well, BUILDING.mill,
      BUILDING.sawmill, BUILDING['kneading-room'], BUILDING.oven, BUILDING.store, BUILDING.yard, BUILDING.target];
    const type = BUILDINGS[pool[random(pool.length)]!]!;
    const choose = type.kind !== 'machine' && type.kind !== 'router' && random(3) > 0;
    return { kind: 'place', type: type.id, at, ...(choose ? { filter: [WARE.grain, WARE.wood, WARE.water, WARE.flour][random(4)]! } : {}) };
  }
  if (roll < 19) return { kind: 'remove', cells: [at, at + 1].filter((cell) => cell < site.width * site.height) };
  const ids = [...site.buildings.keys()];
  return { kind: 'configure', id: ids[random(ids.length)] ?? 0, filter: random(3) ? random(CLASSIC_WARES) : null };
}

/** Zufälliger Hang: Ebenen, sanfte und gerade noch erlaubte Steigungen und Kanten, die keine Bahn schafft. */
export function randomHeights(seed: number, width: number, height: number): Heights {
  const random = randomFrom(seed ^ 0x5eed);
  const slope = (): number[] => {
    const list = [random(3000)];
    while (list.length < 40) list.push(list.at(-1)! + [0, 0, 0, 0, 0, 0, 8, -8, 40, -40, 100, -100, 160, -300][random(14)]!);
    return list;
  };
  const [east, south] = [slope(), slope()];
  return heightsFrom({ cm: (i, j) => east[i]! + south[j]! }, 0, 0, width, height);
}

/** Terrassen aus ebenen Stücken zu 5 × 5 Feldern: viel Platz für Räder und Gefälle zwischen den Stufen. */
export function randomTerraces(seed: number, width: number, height: number): Heights {
  const random = randomFrom(seed ^ 0x7e55);
  const steps = Array.from({ length: Math.ceil(width / 5) * Math.ceil(height / 5) }, () => 1000 + 60 * random(8));
  return Int16Array.from({ length: width * height }, (_, i) => steps[Math.floor(Math.floor(i / width) / 5) * Math.ceil(width / 5) + Math.floor((i % width) / 5)]!);
}

/** Kleine Zufallsfabrik auf 14 × 14 Feldern, mit `hilly` am Hang. Eben bleibt sie bei gleichem Startwert immer dieselbe. */
export function randomSite(seed: number, commands = 60, hilly = false): { site: Site; random: (below: number) => number } {
  const random = randomFrom(seed);
  const site = createSite(
    testSite(14, 14, { stockLimit: 20 + random(60) }), { [WARE.grain]: random(200), [WARE.wood]: random(200) }, 0,
    hilly ? randomHeights(seed, 14, 14) : null,
  );
  // Am Hang passt nicht alles, was in der Ebene geht.
  const build = (command: Command): void => (hilly ? void applyCommand(site, command) : must(site, command));
  if (random(2)) {
    // Ringbahn mit Weichen darin, sonst entstünden Kreise nur selten.
    const [x, y, right, low] = [3 + random(2), 3 + random(2), 7 + random(4), 7 + random(4)];
    const ring = beltPath(site.width, [[x, y], [right, y], [right, low], [x, low], [x, y + 1]], undefined, random(2) ? 1 : 2);
    build({ kind: 'belt', cells: ring });
    // Der Werkhof füllt ihn an einer Zusammenführung auf der linken Seite.
    const row = y + 2 + random(low - y - 2);
    build({ kind: 'remove', cells: [row * site.width + x] });
    build({ kind: 'place', type: BUILDING.merger, at: row * site.width + x });
    build({ kind: 'place', type: BUILDING.yard, at: 0, filter: random(3) ? WARE.grain : WARE.wood });
    build({ kind: 'belt', cells: beltPath(site.width, row > 3 ? [[1, 3], [1, row], [x - 1, row]] : [[1, 3], [x - 1, 3]]) });
    for (let i = random(4); i > 0; i--) {
      const { at } = ring[random(ring.length)]!;
      applyCommand(site, { kind: 'remove', cells: [at] });
      const type = [BUILDING.merger, BUILDING.splitter, BUILDING.sorter][random(3)]!;
      build({ kind: 'place', type, at, ...(type === BUILDING.sorter ? { filter: [WARE.grain, WARE.wood][random(2)]! } : {}) });
    }
  }
  // Erst Gebäude, dann Bahnen dazwischen, dann Unfug. Sonst bewegt sich kaum etwas.
  // Am Hang ist vieles zu uneben, da braucht es mehr Versuche.
  const [houses, links] = hilly ? [60, 110] : [20, 40];
  for (let i = 0; i < commands; i++) applyCommand(site, randomCommand(site, random, i < houses ? 11 : i < links ? 0 : undefined));
  return { site, random };
}

/** Zählt je Ware alles, was gerade in der Fabrik ist, samt Zügen und verbautem Material. */
export function countGoods(factory: Factory): number[] {
  const goods = emptyGoods();
  for (const site of factory.sites) {
    site.stock.forEach((n, ware) => (goods[ware]! += n));
    for (const s of site.strands.values()) for (let j = 0; j < s.count; j++) goods[s.ware[(s.head + j) % s.lanes.length]!]!++;
    for (const b of site.buildings.values()) {
      if (b.type.kind === 'store') b.input.forEach((n, ware) => (goods[ware]! += n));
      b.recipe?.inputs.forEach(([ware], i) => (goods[ware]! += b.input[i]!));
      b.recipe?.outputs.forEach(([ware], i) => (goods[ware]! += b.output[i]!));
      if (site.spec.charged) for (const [ware, n] of costOf(b.type, b.fold)) goods[ware]! += n;
      if (b.fold) for (const [ware, n] of restingGoods(b.fold)) goods[ware]! += n;
    }
    for (const train of [...site.waiting, ...site.inbox]) goods[train.ware]! += train.load;
    // Eine Halde ist ein Lager.
    for (const d of site.deposits.values()) if (isHeap(d.ware, d.grow, d.rest)) goods[d.ware]! += d.amount;
  }
  return goods;
}

/** Was laut Buchführung da sein müsste, ohne den Anfangsbestand. */
export function bookedGoods(factory: Factory): number[] {
  const goods = emptyGoods();
  for (const site of factory.sites) {
    goods.forEach((_, w) => (goods[w]! += site.produced[w]! - site.consumed[w]! - site.delivered[w]!));
  }
  return goods;
}

/**
 * Zufällige Kette zum Falten: ein bis vier Stufen Werkstätten mit Weichen, Lagern und Wasserrädern, Ziel rechts. Die Zutaten
 * kommen links aus Werkhöfen, mit `scarce` aus je einer Quelle und damit oft zu knapp.
 */
export function randomChain(seed: number, scarce = false): { site: Site; from: number; to: number } | null {
  const random = randomFrom(seed);
  const width = 64;
  const site = createSite(testSite(width, 48, { stockLimit: 1e9 }), Object.fromEntries(WARES.map((w) => [w.id, 1e8])));
  const at = (x: number, y: number): number => y * width + x;
  /** Felder der zuletzt gebauten Bahn. */
  let laid: number[] = [];
  const link = (from: number, to: number): boolean => {
    const path = shortestPath(site, from, to);
    const plan = path && planBelt(site, {
      allowed: () => true,
      build: (parts) => {
        const after = plotAfter(site, beltEdit(site, parts));
        return typeof after === 'string' ? null : after;
      },
    }, path);
    if (!plan?.belt || plan.reason) return false;
    laid = plan.belt.cells.filter((c) => !c.bridge).map((c) => c.at);
    // Ein Teil der Ketten hat schnelle Bahnen.
    return applyCommand(site, { kind: 'edit', edit: beltEdit(site, plan.belt, random(4) ? 1 : 2) }).ok;
  };
  /** Manchmal liegt ein Lager auf dem Weg. */
  const through = (from: number, to: number, store: number): boolean => {
    if (random(5) > 0 || !applyCommand(site, { kind: 'place', type: BUILDING.store, at: store }).ok) return link(from, to);
    return link(from, store) && link(store, to);
  };
  const workshops = RECIPES.filter((r) => r.inputs.length > 0 && r.id < CLASSIC_RECIPES);
  const rows = [0, 0, 0, 0];
  /** Felder der Werkstätten, die `recipe` ausführen; weiter links steht, was sie versorgt. */
  const wants: { ware: number; to: number }[] = [];
  let ok = true;
  const build = (recipe: (typeof RECIPES)[number], depth: number, count: number): number[] => {
    const cells = Array.from({ length: count }, () => at(50 - depth * 9 + random(2), 2 + 6 * rows[depth]!++ + random(3)));
    for (const cell of cells) ok &&= applyCommand(site, { kind: 'place', type: recipe.building, at: cell }).ok;
    for (const [ware] of recipe.inputs) {
      const maker = depth < 3 && random(4) > 0 ? workshops.find((r) => r.outputs.some(([w]) => w === ware)) : undefined;
      if (!maker) wants.push(...cells.map((to) => ({ ware, to })));
      else build(maker, depth + 1, 1 + random(2)).forEach((from, i, all) => {
        for (let k = i; k < Math.max(cells.length, i + 1); k += all.length) ok &&= through(from, cells[k % cells.length]!, at(47 - depth * 9, 4 + random(36)));
      });
    }
    return cells;
  };
  const last = build(workshops[random(workshops.length)]!, 0, 1 + random(2));
  const target = at(60, 10);
  ok &&= applyCommand(site, { kind: 'place', type: BUILDING.target, at: target }).ok;
  for (const cell of last) ok &&= link(cell, target);
  const wares = [...new Set(wants.map((w) => w.ware))];
  if (!ok || wares.length > 4) return null;
  const belts = new Map<number, number[]>();
  wares.forEach((ware, i) => {
    const source = scarce ? RECIPES.find((r) => r.inputs.length === 0 && r.outputs[0]![0] === ware) : undefined;
    must(site, source ? { kind: 'place', type: source.building, at: at(2, 2 + 9 * i) } : { kind: 'place', type: BUILDING.yard, at: at(1, 2 + 9 * i), filter: ware });
  });
  for (const { ware, to } of wants) {
    // Die zweite Werkstatt hängt an einer eigenen Bahn oder mit einer Weiche an der ersten.
    const before = belts.get(ware)?.filter((cell) => cell % width > 8);
    ok &&= link(before?.length && random(2) ? before[random(before.length)]! : at(3, 3 + 9 * wares.indexOf(ware)), to);
    belts.set(ware, [...(belts.get(ware) ?? []), ...laid]);
  }
  for (const b of [...site.buildings.values()]) {
    if (b.type.kind !== 'machine' || !b.recipe!.inputs.length || random(4) > 0) continue;
    applyCommand(site, { kind: 'place', type: BUILDING['water-wheel'], at: b.at + (random(2) ? 2 : -2) * width });
  }
  return ok ? { site, from: at(6, 0), to: at(57, 47) } : null;
}

/**
 * Setzt in eine Fabrik einen Bach und danach wahllos Gräben, Weiher, Antriebe, Wellen und Gestänge. Gräben laufen meist vom Bach
 * aus bergab, Räder stehen meist am Wasser und Wellen meist an einem Antrieb, sonst käme selten Kraft an.
 */
export function withWater(site: Site, seed: number, parts = 90): Site {
  const random = randomFrom(seed ^ 0xbac4);
  const { width, height } = site;
  const free = (cell: number): boolean => cell >= 0 && !site.owner[cell] && !site.lanes[cell * 2] && !site.lanes[cell * 2 + 1];
  const row = random(height);
  const cells = Array.from({ length: width }, (_, x) => row * width + x).filter(free);
  const spec: SiteSpec = { ...site.spec, streams: [{ cells, flow: 1 + random(14) }], ...(random(4) === 0 ? { windy: true } : {}) };
  const loaded = siteFromImage(spec, siteImage(site));
  if (!loaded || loaded.runLost) throw new Error('Bach passt nicht');
  const wet = loaded.site;
  const put = (key: BuildingKey, at: number): boolean => at >= 0 && applyCommand(wet, { kind: 'place', type: BUILDING[key], at }).ok;
  const ditches = [...cells];
  const drives: number[] = [];
  const shops = [...wet.buildings.values()].filter((b) => b.recipe?.inputs.length).map((b) => b.at);
  const pick = (list: number[]): number => list[random(list.length)] ?? random(width * height);
  /** Wo ein Gebäude dieser Größe an das Feld grenzt. */
  const by = (cell: number, size: number): number => {
    const [dx, dy] = [[1, 0], [0, 1], [-size, 0], [0, -size]][random(4)]!;
    const [x, y] = [(cell % width) + dx!, Math.floor(cell / width) + dy!];
    return x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x;
  };
  for (let i = 0; i < parts; i++) {
    const roll = random(10);
    if (roll < 4) {
      let cell = by(pick(ditches), 1);
      for (let n = 1 + random(8); n > 0 && put('channel', cell); n--) {
        ditches.push(cell);
        cell = pick([0, 1, 2, 3].map((dir) => neighbour(cell, dir, width, height)).filter((next) => next >= 0 && heightOf(wet, next) <= heightOf(wet, cell)));
      }
    } else if (roll < 7) {
      const key = (['undershot-wheel', 'overshot-wheel', 'overshot-wheel', 'treadwheel', 'horse-gin', 'windmill', 'mill-pond', 'water-wheel'] as const)[random(8)]!;
      if (key === 'water-wheel' && random(4) > 0) continue;
      // Das meiste passt auf Anhieb nicht: zu uneben, schon bebaut oder kein Gefälle.
      for (let tries = 30; tries > 0; tries--) {
        const size = BUILDINGS[BUILDING[key]]!.width;
        const beside = pick(shops.length > 0 && random(3) === 0 ? shops : ditches);
        const at = by(beside, size);
        if (key === 'overshot-wheel' && tries > 5 && (at < 0 || heightOf(wet, at) >= heightOf(wet, beside))) continue;
        if (!put(key, at)) continue;
        if (key === 'overshot-wheel' || key === 'mill-pond') ditches.push(at, at + 1, at + width);
        if (key !== 'mill-pond') drives.push(at);
        break;
      }
    } else {
      const at = by(pick(drives), random(2) ? 1 : 2);
      if (put(random(3) ? 'shaft' : 'flatrod', at)) drives.push(at);
    }
  }
  return wet;
}

/** Setzt Vorkommen unter und neben die Quellen, viele davon klein. Ein Teil der Waren bleibt unbegrenzt. */
export function withDeposits(site: Site, seed: number): Site {
  const random = randomFrom(seed ^ 0xade5);
  const trickle = randomFrom(seed ^ 0x7e57);
  const mined = [WARE.grain, WARE.wood, WARE.water].filter(() => random(5) > 0);
  const loaded = siteFromImage({ ...site.spec, mined }, siteImage(site));
  if (!loaded || loaded.runLost) throw new Error('Vorkommen passen nicht');
  const { site: rich } = loaded;
  const sources = [...rich.buildings.values()].filter((b) => b.mines);
  let id = 1 + random(3);
  for (const b of sources) {
    if (random(8) === 0) continue;
    const [x, y] = [(b.at % site.width) + random(5) - 2, Math.floor(b.at / site.width) + random(5) - 2];
    const cells: number[] = [];
    for (let dy = 0; dy <= random(4); dy++) for (let dx = 0; dx < 3; dx++) {
      if (x + dx >= 0 && y + dy >= 0 && x + dx < site.width && y + dy < site.height) cells.push((y + dy) * site.width + x + dx);
    }
    const limit = 1 + random([4, 60, 900, 20_000][random(4)]!);
    const grow = random(2) ? 20 * (1 + random([4, 12, 90][random(3)]!)) : 0;
    // Aus eigenem Zufall, damit Lage und Mengen bleiben, wie sie ohne Restader waren.
    const rest = !grow && trickle(2) ? 20 * (1 + trickle([4, 60, 120][trickle(3)]!)) : 0;
    putDeposit(rich, { id, ware: random(9) ? b.recipe!.outputs[0]![0] : WARE.clay, cells, amount: random(3) ? limit : random(limit + 1), limit, grow, rest });
    id += 1 + random(3);
  }
  return rich;
}
