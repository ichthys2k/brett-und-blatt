/**
 * Schlichte Vergleichsrechnung: jeden Takt alle Knoten der Reihe nach besuchen, bis sich nichts mehr
 * ändert. Keine Uhr, kein Wecken, eigene Ableitung der Bahnen. Sie teilt mit dem Kern nur den
 * Katalog, das Abbild und die Grenzwerte und ist absichtlich einfach statt schnell.
 */
import type { DepositRow } from '../deposits';
import { BUILDINGS, RECIPES, WARES, WORKSHOP_LOAD } from '../catalog';
import type { SiteImage } from '../image';
import {
  HILLTOP_RADIUS, HILLTOP_RISE, MAX_RISE, MAX_SHAFT_STEP, MAX_STRAND_CELLS, POND_DEPTH, POND_WATER, ROD_REACH,
} from '../types';
import type { BuildingType, Recipe, SiteSpec, TrainMessage } from '../types';

interface Belt { lanes: number[]; speed: number; items: { ware: number; since: number }[]; lastOut: number; dir: number; from: Spot | null; to: Spot | null; inPort: number; outPort: number }
interface Spot { order: number; ins: Belt[]; outs: Belt[]; house: House | null }
interface House {
  id: number; type: BuildingType; at: number; recipe: Recipe | null; filter: number;
  goods: Map<number, number>; made: Map<number, number>; left: number; turnIn: number; turnOut: number;
  total: number; time: { worked: number; starved: number; blocked: number };
  /** Kraft: was das Haus bekommt und was es braucht. `null` ohne Anschluss. */
  share: [gets: number, needs: number] | null;
  /** Halteplatz: Takt des letzten Trägergangs. */
  went: number;
  /** Gefaltetes Haus: Schritt seines Rezepts und ob es Wasserkraft braucht. */
  step: number; folded: boolean; driven: boolean; herd: number;
  /** Quelle, die nur aus Vorkommen schöpft: Nummer des Vorkommens in der Liste, -1 ohne. Sonst `null`. */
  vein: number | null;
  /** Kippe und Erdlader: Nummer ihrer Halde in der Liste, -1 ohne. */
  heap: number;
}

/** Zahl der Schritte im Rezept eines gefalteten Hauses. */
const parts = (recipe: Recipe): number => {
  let most = 1;
  for (const [, n] of recipe.outputs) if (n > most) most = n;
  while (most > 1 && most * 10 > recipe.ticks) most--;
  return most;
};
/** Anteil des laufenden Schritts an `n`: Zutaten kommen zu früh (`early`), Produkte zu spät, nie umgekehrt. */
const share = (house: House, n: number, early: boolean): number => {
  if (!house.folded) return n;
  const all = parts(house.recipe!);
  const until = (step: number): number => (step * n - ((step * n) % all)) / all + (early && (step * n) % all ? 1 : 0);
  return until(house.step + 1) - until(house.step);
};
/** So viel vom Produkt an Stelle `i` gibt der laufende Arbeitsgang: Abraum nur beim vierten. */
const gain = (house: House, i: number): number => {
  const [, n] = house.recipe!.outputs[i]!;
  if (house.recipe!.spoil && i === 1) return house.step === 3 ? n : 0;
  return share(house, n, false);
};
/** Platz für eine Zutat oder ein Produkt. */
const room = (house: House, n: number): number => (house.folded ? 2 * Math.ceil(n / parts(house.recipe!)) + 2 : 2 * n);

const drives = (house: House): boolean => ['wheel', 'shaft', 'drive', 'rod', 'channel', 'pond'].includes(house.type.kind);

const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const add = (map: Map<number, number>, key: number, n: number): void => void map.set(key, (map.get(key) ?? 0) + n);
const sum = (map: Map<number, number>): number => [...map.values()].reduce((a, b) => a + b, 0);
const pairs = (map: Map<number, number>, order: number[]): number[] => order.flatMap((w) => (map.get(w) ? [w, map.get(w)!] : []));

export class Oracle {
  tick: number;
  private readonly image: SiteImage;
  private readonly spots: Spot[] = [];
  private readonly belts: Belt[] = [];
  private readonly inner = new Map<Belt, Set<Belt>>();
  readonly outbox: TrainMessage[] = [];
  /** Kraftpunkte und Wasser je Antrieb, Graben und Weiher. */
  readonly forces = new Map<number, { points: number; flow: number }>();

  constructor(private readonly spec: SiteSpec, image: SiteImage) {
    this.image = structuredClone(image);
    this.tick = image.tick;
    this.build();
  }

  // ------------------------------------------------------------ Bahnen ableiten

  private build(): void {
    const { width, height } = this.spec;
    const value = new Map(this.image.belts);
    const machines = new Map(this.image.machines.map((m) => [m[0], m]));
    const houseAt = new Map<number, Spot>();
    for (const [id, type, at, recipe, filter, extra] of this.image.buildings) {
      const fold = typeof extra === 'object' ? extra : undefined;
      const [, left, turnIn, turnOut, total, worked, starved, blocked, input, output, step] = machines.get(id)!;
      const read = (list: number[]): Map<number, number> => new Map(list.flatMap((w, i) => (i % 2 ? [] : [[w, list[i + 1]!] as const])));
      const house: House = {
        id, type: BUILDINGS[type]!, at, filter,
        recipe: fold ? { id: -1, building: type, inputs: fold.inputs, outputs: fold.outputs, ticks: fold.ticks } : RECIPES[recipe] ?? null,
        step: step ?? 0, folded: Boolean(fold), driven: Boolean(fold?.driven), herd: typeof extra === 'number' ? extra : 0, goods: read(input), made: read(output),
        went: -1,
        left, turnIn, turnOut, total, time: { worked, starved, blocked }, share: null, vein: null, heap: -1,
      };
      house.vein = this.veinOf(house);
      house.heap = ['tip', 'scoop'].includes(house.type.kind) ? this.heapOf(house) : -1;
      const spot: Spot = { order: id, ins: [], outs: [], house };
      this.spots.push(spot);
      for (let y = 0; y < house.type.height; y++) for (let x = 0; x < house.type.width; x++) houseAt.set(at + y * width + x, spot);
    }
    const dirOf = (lane: number): number => (value.get(lane)! - 1) % 4;
    const speedOf = (lane: number): number => (value.get(lane)! > 4 ? 5 : 10);
    const beside = (cell: number, dir: number): number => {
      const x = (cell % width) + STEP[dir]![0];
      const y = Math.floor(cell / width) + STEP[dir]![1];
      return x < 0 || x >= width || y < 0 || y >= height ? -1 : x + y * width;
    };
    // Höhe: Ein Haus steht auf seinem höchsten Feld, eine Bahn am Boden. Was zu hoch oder zu tief liegt, ist nicht verbunden.
    const cm = this.image.heights;
    const tops = new Map<Spot, number>();
    for (const [cell, spot] of houseAt) tops.set(spot, Math.max(tops.get(spot) ?? -Infinity, cm?.[cell] ?? 0));
    const top = (cell: number): number => tops.get(houseAt.get(cell)!) ?? cm?.[cell] ?? 0;
    this.power(houseAt, tops, (cell) => value.has(cell * 2) || value.has(cell * 2 + 1), beside);
    const joins = (lane: number, cell: number): boolean => {
      if (!cm) return true;
      const step = top(Math.floor(lane / 2)) - top(cell);
      return step <= MAX_RISE && -step <= MAX_RISE;
    };
    // Auf welche Spur zeigt eine Bahn?
    const aim = (lane: number): number => {
      const dir = dirOf(lane);
      const cell = beside(Math.floor(lane / 2), dir);
      if (cell < 0 || !joins(lane, cell)) return -1;
      const [low, high] = [cell * 2, cell * 2 + 1];
      if (value.has(high) && dirOf(high) === dir) return high;
      if (!value.has(low) || (dirOf(low) + 2) % 4 === dir) return -1;
      return value.has(high) && dirOf(low) !== dir ? -1 : low;
    };
    const wanted = new Map<number, number[]>();
    for (const lane of value.keys()) {
      const target = aim(lane);
      if (target >= 0) wanted.set(target, [...(wanted.get(target) ?? []), lane]);
    }
    const previous = new Map<number, number>();
    const next = new Map<number, number>();
    const source = new Map<number, { spot: Spot; side: number }>();
    for (const lane of value.keys()) {
      const dir = dirOf(lane);
      const rank = (from: number): number => (dirOf(from) === dir ? -1 : dirOf(from));
      const best = (wanted.get(lane) ?? []).sort((a, b) => rank(a) - rank(b))[0];
      if (best === undefined) {
        for (const side of lane % 2 ? [dir] : [dir, 0, 1, 2, 3]) {
          const behind = beside(Math.floor(lane / 2), (side + 2) % 4);
          const spot = houseAt.get(behind);
          if (!spot || !joins(lane, behind) || ['target', 'tip'].includes(spot.house!.type.kind) || drives(spot.house!) || source.has(lane) || (side + 2) % 4 === dir) continue;
          source.set(lane, { spot, side });
        }
        continue;
      }
      previous.set(lane, best);
      next.set(best, lane);
    }
    const used = new Set<number>();
    const joints = new Map<number, Spot>();
    const cut = (start: number): void => {
      let belt: Belt | null = null;
      let lane: number | undefined = start;
      while (lane !== undefined && !used.has(lane)) {
        used.add(lane);
        if (!belt || belt.lanes.length === MAX_STRAND_CELLS || belt.speed !== speedOf(lane)) {
          belt = { lanes: [], speed: speedOf(lane), items: [], lastOut: -Infinity, dir: 0, from: null, to: null, inPort: 0, outPort: 0 };
          this.belts.push(belt);
        }
        belt.lanes.push(lane);
        belt.dir = dirOf(lane);
        lane = next.get(lane);
      }
    };
    const all = [...value.keys()].sort((a, b) => a - b);
    for (const lane of all) if (!previous.has(lane)) cut(lane);
    for (const lane of all) cut(lane);
    const joint = (lane: number): Spot => {
      if (!joints.has(lane)) joints.set(lane, { order: 1e12 + lane, ins: [], outs: [], house: null });
      return joints.get(lane)!;
    };
    const port = (house: House, inside: number, side: number): number => side * 8
      + (side % 2 ? (inside % width) - (house.at % width) : Math.floor(inside / width) - Math.floor(house.at / width));
    for (const belt of this.belts) {
      const first = belt.lanes[0]!;
      const last = belt.lanes[belt.lanes.length - 1]!;
      if (source.has(first)) {
        const { spot, side } = source.get(first)!;
        belt.from = spot;
        belt.outPort = port(spot.house!, beside(Math.floor(first / 2), (side + 2) % 4), side);
      } else if (previous.has(first)) belt.from = joint(first);
      const ahead = beside(Math.floor(last / 2), belt.dir);
      if (next.has(last)) belt.to = joint(next.get(last)!);
      else if (houseAt.has(ahead) && joins(last, ahead) && !drives(houseAt.get(ahead)!.house!)) {
        belt.to = houseAt.get(ahead)!;
        belt.inPort = port(belt.to.house!, ahead, (belt.dir + 2) % 4);
      }
      belt.from?.outs.push(belt);
      belt.to?.ins.push(belt);
    }
    this.spots.push(...joints.values());
    this.spots.sort((a, b) => a.order - b.order);
    const rows = new Map(this.image.strands.map((row) => [row[0], row]));
    for (const belt of this.belts) {
      const row = rows.get(belt.lanes[0]!);
      if (!row) continue;
      if (row[1]! >= 0) belt.lastOut = this.tick - row[1]!;
      for (let i = 2; i < row.length; i += 2) belt.items.push({ ware: row[i]!, since: this.tick - row[i + 1]! });
    }
    // Kreis: alle Bahnen, die sich gegenseitig über Weichen erreichen.
    const reach = new Map(this.belts.map((belt) => {
      const found = new Set<Belt>();
      const todo = [belt];
      while (todo.length) {
        const spot = todo.pop()!.to;
        if (!spot || (spot.house && !['router', 'sorter'].includes(spot.house.type.kind))) continue;
        for (const out of spot.outs) if (!found.has(out)) {
          found.add(out);
          todo.push(out);
        }
      }
      return [belt, found];
    }));
    for (const belt of this.belts) {
      this.inner.set(belt, new Set([...reach.get(belt)!].filter((other) => reach.get(other)!.has(belt))));
    }
  }

  // ------------------------------------------------------------ Vorkommen

  /** Erstes Vorkommen der Ware mit einem Feld, das vom Haus höchstens einen geraden Schritt entfernt ist. */
  private veinOf({ recipe, at, type }: House): number | null {
    if (!recipe || recipe.inputs.length > 0 || !this.spec.mined?.includes(recipe.outputs[0]![0])) return null;
    const { width } = this.spec;
    const away = (n: number, from: number, size: number): number => Math.max(from - n, 0, n - (from + size - 1));
    return (this.image.deposits ?? []).findIndex(([, ware, , , , , cells]) => ware === recipe.outputs[0]![0] && cells.some((cell) =>
      away(cell % width, at % width, type.width) + away(Math.floor(cell / width), Math.floor(at / width), type.height) <= 1));
  }

  /** Erste Halde (Erde ohne Nachwachsen und Restader) mit einem Feld im Haus oder an einer seiner Kanten. */
  private heapOf({ at, type }: House): number {
    const { width } = this.spec;
    const x0 = at % width;
    const y0 = Math.floor(at / width);
    const next = (cell: number): boolean => {
      const x = (cell % width) - x0;
      const y = Math.floor(cell / width) - y0;
      const inX = x >= 0 && x < type.width;
      const inY = y >= 0 && y < type.height;
      return (inX && y >= -1 && y <= type.height) || (inY && x >= -1 && x <= type.width);
    };
    return (this.image.deposits ?? []).findIndex(([, ware, , , grow, , cells, rest]) =>
      WARES[ware]!.key === 'soil' && grow === 0 && !rest && cells.some(next));
  }

  // ------------------------------------------------------------ Wasser und Kraft

  private power(houseAt: Map<number, Spot>, tops: Map<Spot, number>, hasBelt: (cell: number) => boolean, beside: (cell: number, dir: number) => number): void {
    const { width, streams = [], windy } = this.spec;
    const ground = (cell: number): number => this.image.heights?.[cell] ?? 0;
    const cellsOf = (spot: Spot): number[] => [...houseAt].filter(([, other]) => other === spot).map(([cell]) => cell);
    /** Nachbarn eines Felds: das Feld daneben oder das hinter einer einzelnen Bahn. */
    const around = (cell: number): { to: number; hump: number }[] => [0, 1, 2, 3].flatMap((dir) => {
      const near = beside(cell, dir);
      if (near < 0) return [];
      if (houseAt.has(near) || !hasBelt(near)) return [{ to: near, hump: -Infinity }];
      const far = beside(near, dir);
      return far < 0 ? [] : [{ to: far, hump: ground(near) }];
    });

    // Wasser: Jedes Feld kennt sein Gewässer. Gräben gleicher Höhe tauschen so lange das kleinste Feld aus, bis alle gleich heißen.
    const drops = (spot: Spot | undefined): boolean => spot?.house!.type.drive?.source === 'fall';
    const holds = (spot: Spot | undefined): boolean => spot !== undefined && ['channel', 'pond'].includes(spot.house!.type.kind);
    const name = new Map<number, string>();
    streams.forEach(({ cells }, i) => cells.forEach((cell) => name.set(cell, `bach ${i}`)));
    const pad = (cell: number): string => String(cell).padStart(6, '0');
    for (const [cell, spot] of houseAt) if (drops(spot) || holds(spot)) name.set(cell, pad(spot.house!.at));
    for (let changed = true; changed; ) {
      changed = false;
      for (const [cell, spot] of houseAt) {
        if (!holds(spot)) continue;
        const same = [...cellsOf(spot), ...around(cell).filter(({ to, hump }) => holds(houseAt.get(to)) && tops.get(houseAt.get(to)!) === tops.get(spot) && hump <= tops.get(spot)!).map(({ to }) => to)];
        const least = same.map((c) => name.get(c)!).sort()[0]!;
        for (const c of same) if (name.get(c) !== least) {
          name.set(c, least);
          changed = true;
        }
      }
    }
    const isStream = (water: string): boolean => water.startsWith('bach');
    const surface = (cell: number): number => (houseAt.has(cell) ? tops.get(houseAt.get(cell)!)! : ground(cell));
    /** Abflüsse je Gewässer: Name und Höhe, von der das Wasser kommt. */
    const drains = new Map<string, Map<string, number>>();
    for (const [cell, water] of name) {
      const list = drains.get(water) ?? new Map<string, number>();
      drains.set(water, list);
      const [here, wheel] = [surface(cell), drops(houseAt.get(cell))];
      for (const { to, hump } of around(cell)) {
        const other = name.get(to);
        if (other === undefined || other === water || isStream(other) || hump > here) continue;
        const [there, lands] = [surface(to), drops(houseAt.get(to))];
        const level = (wheel || isStream(water)) && !lands;
        if (wheel && lands) continue;
        if (there < here || (there === here && level)) list.set(other, Math.max(here, list.get(other) ?? -Infinity));
      }
    }
    const known = new Map<string, number>();
    /** Wasser in einem Gewässer: rückwärts zusammengesucht, was von oben hineinläuft. */
    const amount = (water: string): number => {
      if (isStream(water)) return streams[Number(water.slice(5))]!.flow;
      if (known.has(water)) return known.get(water)!;
      let n = [...drains.keys()].reduce((sum, from) => sum + part(from, water), 0);
      if (n > 0) for (const { house } of this.spots) {
        if (house!.type.kind !== 'pond' || name.get(house!.at) !== water) continue;
        const spot = houseAt.get(house!.at)!;
        const dug = cellsOf(spot).every((cell) => [0, 1, 2, 3].every((dir) => {
          const near = beside(cell, dir);
          return near >= 0 && (name.has(near) || ground(near) >= tops.get(spot)! + POND_DEPTH);
        }));
        if (dug) n += POND_WATER;
      }
      known.set(water, n);
      return n;
    };
    const part = (from: string, to: string): number => {
      const list = [...drains.get(from)!.keys()].sort();
      const place = list.indexOf(to);
      if (place < 0) return 0;
      const all = amount(from);
      return (all - (all % list.length)) / list.length + (place < all % list.length ? 1 : 0);
    };

    /** Meistes Wasser neben einem unterschlächtigen Rad. */
    const washing = (spot: Spot): number => Math.max(0, ...cellsOf(spot).flatMap(around)
      .filter(({ to }) => name.has(to) && !drops(houseAt.get(to)) && Math.abs(ground(to) - tops.get(spot)!) <= MAX_RISE).map(({ to }) => amount(name.get(to)!)));

    // Antriebe
    const gives = new Map<Spot, number>();
    for (const spot of this.spots) {
      const { type, at } = spot.house!;
      const { drive } = type;
      if (type.kind === 'wheel') gives.set(spot, Infinity);
      if (!drive) continue;
      let n = drive.points;
      if (drive.source === 'wind') {
        const ring = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [(at % width) + dx * HILLTOP_RADIUS, Math.floor(at / width) + dy * HILLTOP_RADIUS] as const))
          .filter(([x, y]) => x >= 0 && y >= 0 && x < width && y < this.spec.height && y * width + x !== at);
        if (!windy && (ring.length < 3 || ring.some(([x, y]) => tops.get(spot)! - ground(y * width + x) < HILLTOP_RISE))) n = 0;
      } else if (drive.source === 'stream') {
        n = Math.floor((n * Math.min(drive.water, washing(spot))) / drive.water);
      } else if (drive.source === 'fall') {
        const own = name.get(at)!;
        const work = [...drains].reduce((sum, [from, list]) => sum + (list.has(own) ? part(from, own) * Math.min(drive.fall, list.get(own)! - tops.get(spot)!) : 0), 0);
        n = Math.min(n, Math.floor(work / 100));
      }
      if (n > 0) gives.set(spot, n);
      const flow = drive.source === 'fall' ? amount(name.get(at)!)
        : drive.source === 'stream' ? washing(spot) : 0;
      this.forces.set(spot.house!.id, { points: n, flow });
    }
    for (const spot of this.spots) if (holds(spot)) this.forces.set(spot.house!.id, { points: 0, flow: amount(name.get(spot.house!.at)!) });

    // Netze: von jedem Antrieb aus weiterreichen, bis sich nichts mehr ändert, dann überlappende Netze verschmelzen.
    const passes = (spot: Spot): boolean => ['wheel', 'shaft', 'drive', 'rod'].includes(spot.house!.type.kind);
    const reach = (from: Spot): Spot[] => {
      const list = cellsOf(from).flatMap(around).flatMap(({ to }) => houseAt.get(to) ?? []).filter((to) => to !== from && Math.abs(tops.get(to)! - tops.get(from)!) <= MAX_SHAFT_STEP);
      if (from.house!.type.kind === 'rod') for (let dir = 0; dir < 4; dir++) {
        for (let cell = beside(from.house!.at, dir), i = 1; cell >= 0 && i <= ROD_REACH; cell = beside(cell, dir), i++) {
          const to = houseAt.get(cell);
          if (to?.house!.type.kind !== 'rod') continue;
          list.push(to);
          break;
        }
      }
      return list;
    };
    let nets = [...gives.keys()].map((spot) => {
      const net = new Set([spot]);
      for (const from of net) if (passes(from)) for (const to of reach(from)) if (passes(to) || to.house!.type.load || to.house!.recipe?.inputs.length) net.add(to);
      return net;
    });
    for (let i = 0; i < nets.length; i++) {
      for (let k = i + 1; k < nets.length; k++) {
        if (![...nets[k]!].some((spot) => nets[i]!.has(spot))) continue;
        for (const spot of nets[k]!) nets[i]!.add(spot);
        nets = nets.filter((_, j) => j !== k);
        k = i;
      }
    }
    const folds = new Map(this.image.buildings.map((row) => [row[0], typeof row[5] === 'object' ? row[5] : undefined]));
    const need = (spot: Spot): number => {
      const { id, folded, driven, type } = spot.house!;
      if (passes(spot)) return 0;
      if (!folded) return type.load ?? WORKSHOP_LOAD;
      return driven ? folds.get(id)!.buildings.reduce((n, b) => n + (BUILDINGS[b.type]!.kind === 'machine' ? BUILDINGS[b.type]!.load ?? WORKSHOP_LOAD : 0), 0) : 0;
    };
    for (const net of nets) {
      let [supply, demand] = [0, 0];
      for (const spot of net) {
        supply += gives.get(spot) ?? 0;
        demand += need(spot);
      }
      for (const spot of net) if (!passes(spot)) spot.house!.share = [Math.min(supply, demand), demand];
    }
  }

  /** Dauer mit dem Anteil `[bekommt, braucht]` der Kraft: ohne Kraft `slow`, mit voller Kraft die Hälfte. */
  private static duration(house: House, slow: number): number {
    if (!house.share) return slow;
    const [gets, needs] = house.share;
    if (gets === needs) return slow / 2;
    const over = house.type.heavy ? 2 * gets : needs + gets;
    let ticks = 0;
    while (ticks * over < slow * needs) ticks++;
    return ticks;
  }

  // ------------------------------------------------------------ Rechnen

  /** Wie `takeFromStore` im Kern. */
  takeFromStore(id: number, ware: number, n: number): number {
    const house = this.spots.find((s) => s.house?.id === id)?.house;
    const taken = Math.min(n, house?.goods.get(ware) ?? 0);
    if (house && taken > 0) {
      add(house.goods, ware, -taken);
      this.image.delivered[ware]! += taken;
    }
    return taken;
  }

  /** Wie `putInStore` im Kern. */
  putInStore(id: number, ware: number, n: number): number {
    const house = this.spots.find((s) => s.house?.id === id)?.house;
    if (house?.type.kind !== 'store' || (house.filter >= 0 && ware !== house.filter)) return 0;
    const given = Math.max(0, Math.min(n, house.type.capacity! - [...house.goods.values()].reduce((sum, have) => sum + have, 0)));
    if (given > 0) add(house.goods, ware, given);
    return given;
  }

  /** Wie `takeOutStore` im Kern. */
  takeOutStore(id: number, ware: number, n: number): number {
    const house = this.spots.find((s) => s.house?.id === id)?.house;
    const taken = Math.min(n, house?.goods.get(ware) ?? 0);
    if (house && taken > 0) add(house.goods, ware, -taken);
    return taken;
  }

  /** Wie `takeFromMachine` im Kern. */
  takeFromMachine(id: number, n: number): { ware: number; n: number } | null {
    const house = this.spots.find((s) => s.house?.id === id)?.house;
    if (house?.type.kind !== 'machine') return null;
    const ware = house.recipe!.outputs.find(([w]) => (house.made.get(w) ?? 0) > 0)?.[0];
    if (ware === undefined) return null;
    const taken = Math.min(n, house.made.get(ware)!);
    if (taken <= 0) return null;
    add(house.made, ware, -taken);
    return { ware, n: taken };
  }

  /** Wie `giveToMachine` im Kern. */
  giveToMachine(id: number, ware: number, n: number): number {
    const house = this.spots.find((s) => s.house?.id === id)?.house;
    if (house?.type.kind !== 'machine') return 0;
    const need = house.recipe!.inputs.find(([w]) => w === ware)?.[1];
    if (need === undefined) return 0;
    const given = Math.max(0, Math.min(n, room(house, need) - (house.goods.get(ware) ?? 0)));
    if (given > 0) add(house.goods, ware, given);
    return given;
  }

  /** Rechnet genau einen Takt. */
  step(): void {
    for (const { house } of this.spots) if (house?.recipe) house.time[this.status(house)]++;
    this.tick++;
    if (this.image.deposits) this.image.deposits = this.image.deposits.map((row) => {
      const [, , n, limit, grow, , , rest] = row;
      const grows = grow > 0 && this.tick % grow === 0 && n < limit;
      const trickles = rest !== undefined && this.tick % rest === 0 && n === 0 && limit > 0;
      const next: DepositRow = [...row];
      next[2] = grows || trickles ? n + 1 : n;
      return next;
    });
    for (const { house } of this.spots) {
      if (!house || house.left < 0 || --house.left > 0) continue;
      house.left = -1;
      for (const [i, [ware]] of house.recipe!.outputs.entries()) {
        const n = gain(house, i);
        add(house.made, ware, n);
        house.total += n;
        this.image.produced[ware]! += n;
      }
      if (house.folded && ++house.step === parts(house.recipe!)) house.step = 0;
      if (house.recipe!.spoil) house.step = house.step === 3 ? 0 : house.step + 1;
    }
    for (let changed = true; changed; ) {
      changed = false;
      for (const spot of this.spots) while (this.act(spot)) changed = true;
      while (this.traffic()) changed = true;
    }
  }

  private status(house: House): 'worked' | 'starved' | 'blocked' {
    if (house.left >= 0) return 'worked';
    if (house.recipe!.herd && house.herd === 0) return 'starved';
    if (house.vein !== null) return Oracle.space(house) ? 'starved' : 'blocked';
    return house.recipe!.inputs.every(([ware, n]) => (house.goods.get(ware) ?? 0) >= share(house, n, true)) ? 'blocked' : 'starved';
  }

  private static space(house: House): boolean {
    return house.recipe!.outputs.every(([w, n], i) => (house.made.get(w) ?? 0) + gain(house, i) <= room(house, n));
  }

  /** Hat das Haus alles, um anzufangen? */
  private supplied(house: House): boolean {
    if (house.vein === null) return this.status(house) === 'blocked';
    const vein = this.image.deposits?.[house.vein];
    return vein !== undefined && vein[2] >= house.recipe!.outputs[0]![1];
  }

  private front(belt: Belt): number {
    const item = belt.items[0];
    return item && this.tick - item.since >= belt.lanes.length * belt.speed && this.tick - belt.lastOut >= belt.speed ? item.ware : -1;
  }

  private open(belt: Belt): boolean {
    const last = belt.items[belt.items.length - 1];
    return belt.items.length < belt.lanes.length && (!last || this.tick - last.since >= belt.speed);
  }

  private pull(belt: Belt): number {
    belt.lastOut = this.tick;
    return belt.items.shift()!.ware;
  }

  /** Beginnt bei der Anschlussstelle `turn` und geht von dort im Kreis. */
  private static turned(belts: Belt[], port: 'inPort' | 'outPort', turn: number): Belt[] {
    const sorted = [...belts].sort((a, b) => a[port] - b[port]);
    return [...sorted.filter((b) => b[port] >= turn), ...sorted.filter((b) => b[port] < turn)];
  }

  private act(spot: Spot): boolean {
    const { house } = spot;
    const kind = house?.type.kind;
    const ins = Oracle.turned(spot.ins, 'inPort', house?.turnIn ?? 0);
    if (!house || kind === 'router' || kind === 'sorter') return this.pass(spot, ins);
    let moved = false;
    for (const belt of ins) {
      const ware = this.front(belt);
      if (ware < 0 || !this.accepts(house, ware)) continue;
      this.pull(belt);
      house.turnIn = belt.inPort + 1;
      moved = true;
      if (kind === 'yard') this.image.stock[ware]!++;
      else if (kind === 'tip') {
        const row: DepositRow = [...this.image.deposits![house.heap]!];
        row[2]++;
        this.image.deposits![house.heap] = row;
        house.total++;
      } else if (kind === 'target') {
        house.total++;
        this.image.delivered[ware]!++;
      } else add(house.goods, ware, 1);
    }
    const { recipe } = house;
    // Eine Farm ohne Tiere oder Felder gilt nie als versorgt (`status`), fängt also nichts an.
    if (recipe && house.left < 0 && (house.share || !house.type.heavy) && this.supplied(house) && Oracle.space(house)) {
      if (house.vein !== null) {
        const vein: DepositRow = [...this.image.deposits![house.vein]!];
        const n = recipe.outputs[0]![1];
        vein[2] -= n;
        vein[5] += n;
        this.image.deposits![house.vein] = vein;
      }
      for (const [ware, whole] of recipe.inputs) {
        const n = share(house, whole, true);
        add(house.goods, ware, -n);
        this.image.consumed[ware]! += n;
      }
      house.left = Oracle.duration(house, recipe.ticks);
      if (recipe.herd) {
        // Bewusst gezählt statt geteilt: die kleinste Zahl von Takten, in der alle zusammen ein Stück schaffen.
        let ticks = 0;
        while (ticks * house.herd < recipe.ticks) ticks++;
        house.left = ticks;
      }
      if (house.folded) {
        const time = share(house, recipe.ticks, false);
        house.left = house.driven ? Oracle.duration(house, 2 * time) : time;
      }
      moved = true;
    }
    for (const belt of Oracle.turned(spot.outs, 'outPort', house.turnOut)) {
      if (!this.open(belt)) continue;
      const ware = this.offer(house);
      if (ware < 0) break;
      if (kind === 'yard') this.image.stock[ware]!--;
      else if (kind === 'scoop') {
        const row: DepositRow = [...this.image.deposits![house.heap]!];
        row[2]--;
        this.image.deposits![house.heap] = row;
        house.total++;
      }
      else add(kind === 'store' ? house.goods : house.made, ware, -1);
      belt.items.push({ ware, since: this.tick });
      house.turnOut = belt.outPort + 1;
      moved = true;
    }
    return moved;
  }

  /** Trägergang: eine Ware, wenn der Takt durch die Pause teilbar ist. */
  private carry(stop: House): boolean {
    if (this.tick % stop.type.period! !== 0 || stop.went === this.tick) return false;
    const { width } = this.spec;
    const apart = (a: House, b: House): boolean => {
      const free = (p: number, n: number, q: number, m: number): number => (p + n <= q ? q - p - n : q + m <= p ? p - q - m : 0);
      return free(a.at % width, a.type.width, b.at % width, b.type.width) > stop.type.reach!
        || free(Math.floor(a.at / width), a.type.height, Math.floor(b.at / width), b.type.height) > stop.type.reach!;
    };
    const near = this.spots.flatMap((s) => (s.house?.type.kind === 'machine' && !apart(stop, s.house) ? [s.house] : [])).sort((a, b) => a.id - b.id);
    const order = [...near.filter((h) => h.id > stop.step), ...near.filter((h) => h.id <= stop.step)];
    const limit = stop.filter >= 0 ? stop.type.capacity! : Math.floor(stop.type.capacity! / 2);
    const move = (from: Map<number, number>, to: Map<number, number>, ware: number, house: House): boolean => {
      add(from, ware, -1);
      add(to, ware, 1);
      stop.went = this.tick;
      stop.step = house.id;
      return true;
    };
    for (const house of order) {
      const input = house.recipe!.inputs.find(([w, n]) => (stop.goods.get(w) ?? 0) > 0 && (house.goods.get(w) ?? 0) < room(house, n));
      if (input) return move(stop.goods, house.goods, input[0], house);
      if (sum(stop.goods) >= stop.type.capacity!) continue;
      const output = house.recipe!.outputs.find(([w]) => (house.made.get(w) ?? 0) > 0 && (stop.filter < 0 || stop.filter === w) && (stop.goods.get(w) ?? 0) < limit);
      if (output) return move(house.made, stop.goods, output[0], house);
    }
    return false;
  }

  private accepts(house: House, ware: number): boolean {
    switch (house.type.kind) {
      case 'machine': {
        const need = house.recipe!.inputs.find(([w]) => w === ware)?.[1];
        return need !== undefined && (house.goods.get(ware) ?? 0) < room(house, need);
      }
      case 'store': return sum(house.goods) < house.type.capacity! && (house.filter < 0 || house.filter === ware);
      case 'yard': return this.image.stock[ware]! < this.spec.stockLimit;
      case 'tip': {
        const heap = this.image.deposits?.[house.heap];
        return WARES[ware]!.key === 'soil' && heap !== undefined && heap[2] < heap[3];
      }
      case 'scoop': return false;
      default: return house.filter < 0 || house.filter === ware;
    }
  }

  private offer(house: House): number {
    if (house.type.kind === 'yard') return house.filter >= 0 && this.image.stock[house.filter]! > 0 ? house.filter : -1;
    if (house.type.kind === 'scoop') return (this.image.deposits?.[house.heap]?.[2] ?? 0) > 0 ? WARES.find((w) => w.key === 'soil')!.id : -1;
    const goods = house.type.kind === 'store' ? house.goods : house.made;
    if (house.folded) return house.recipe!.outputs.find(([w]) => (goods.get(w) ?? 0) > 0)?.[0] ?? -1;
    return WARES.find((w) => (goods.get(w.id) ?? 0) > 0)?.id ?? -1;
  }

  private pass(spot: Spot, ins: Belt[]): boolean {
    const { house } = spot;
    const outs = Oracle.turned(spot.outs, 'outPort', house?.turnOut ?? 0);
    for (const from of ins) {
      const ware = this.front(from);
      if (ware < 0) continue;
      const to = outs.find((belt) => {
        if (!this.open(belt)) return false;
        if (house?.type.kind === 'sorter' && house.filter >= 0) {
          const straight = Math.floor(belt.outPort / 8) === from.dir;
          if (straight !== (ware === house.filter)) return false;
        }
        const ring = this.inner.get(belt)!;
        if (ring.size === 0 || ring.has(from)) return true;
        return [...ring].reduce((free, b) => free + b.lanes.length - b.items.length, 0) >= 2;
      });
      if (!to) continue;
      this.pull(from);
      to.items.push({ ware, since: this.tick });
      if (house) {
        house.turnIn = from.inPort + 1;
        house.turnOut = to.outPort + 1;
      }
      return true;
    }
    return false;
  }

  private house(id: number): House | undefined {
    return this.spots.find((s) => s.house?.id === id)?.house ?? undefined;
  }

  private traffic(): boolean {
    const { image, spec, tick } = this;
    let moved = false;
    for (const train of image.inbox.filter((m) => m.arrive === tick)) {
      image.inbox = image.inbox.filter((m) => m !== train);
      if (train.kind === 'cargo') image.waiting.push(train);
      else {
        const route = image.routes.find((r) => r[0] === train.route)!;
        route[6]++;
        if (route[5] && route[6] === (route[9]?.[0] || 1)) image.routes = image.routes.filter((r) => r !== route);
      }
      moved = true;
    }
    for (const train of [...image.waiting]) {
      const house = train.stop === undefined ? undefined : this.house(train.stop);
      const store = house?.type.kind === 'store' ? house : undefined;
      const free = (): boolean => (store
        ? (store.filter < 0 || store.filter === train.ware) && sum(store.goods) < store.type.capacity!
        : image.stock[train.ware]! < spec.stockLimit);
      while (train.load > 0 && free()) {
        train.load--;
        if (store) add(store.goods, train.ware, 1);
        else image.stock[train.ware]!++;
        moved = true;
      }
      if (train.load > 0) continue;
      image.waiting = image.waiting.filter((m) => m !== train);
      this.outbox.push({ ...train, kind: 'return', to: train.owner, depart: tick, arrive: tick + (train.back ?? train.arrive - train.depart) });
    }
    for (const route of image.routes) {
      const [id, to, ware, capacity, travel, closed, docked, lastDepart, , line] = route;
      const [vehicles, back, partial, from, stop] = line ?? [0, 0, 0, 0, 0, 0];
      if (closed || docked < 1) continue;
      if (vehicles > 1 && lastDepart && tick - lastDepart < Math.floor((travel + (back || travel)) / vehicles)) continue;
      const house = from ? this.house(from) : undefined;
      if (from && house?.type.kind !== 'store') continue;
      const have = house ? (house.goods.get(ware) ?? 0) : image.stock[ware]!;
      if (have < (partial ? 1 : capacity)) continue;
      const load = Math.min(have, capacity);
      if (house) add(house.goods, ware, -load);
      else image.stock[ware]! -= load;
      route[6]--;
      if (lastDepart && vehicles <= 1) route[8] = tick - lastDepart;
      route[7] = tick;
      this.outbox.push({
        kind: 'cargo', owner: spec.id, route: id, to, ware, load, depart: tick, arrive: tick + travel,
        ...(back ? { back } : {}), ...(stop ? { stop } : {}),
      });
      moved = true;
    }
    for (const { house } of this.spots) if (house?.type.reach !== undefined && this.carry(house)) moved = true;
    return moved;
  }

  receive(message: TrainMessage): void {
    this.image.inbox.push(message);
    const rank = (m: TrainMessage): number[] => [m.arrive, m.kind === 'cargo' ? 0 : 1, m.owner, m.route, m.depart];
    this.image.inbox.sort((a, b) => rank(a).map((n, i) => n - rank(b)[i]!).find((d) => d !== 0) ?? 0);
  }

  /** Zustand in derselben Form wie `siteImage`. */
  read(): SiteImage {
    const houses = this.spots.flatMap((s) => s.house ?? []);
    const everything = WARES.map((w) => w.id);
    return {
      ...this.image, tick: this.tick,
      strands: this.belts.map((b) => {
        const rested = this.tick - b.lastOut;
        return [b.lanes[0]!, rested >= b.speed ? -1 : rested,
          ...b.items.flatMap((i) => [i.ware, Math.min(this.tick - i.since, b.lanes.length * b.speed)])];
      }).filter((row) => row.length > 2 || row[1]! >= 0).sort((a, b) => a[0]! - b[0]!),
      machines: houses.map((h) => [
        h.id, h.left, h.turnIn, h.turnOut, h.total, h.time.worked, h.time.starved, h.time.blocked,
        pairs(h.goods, h.recipe?.inputs.map(([w]) => w) ?? everything), pairs(h.made, h.recipe?.outputs.map(([w]) => w) ?? []),
        ...(h.folded || h.type.reach !== undefined || h.recipe?.spoil ? [h.step] : []),
      ] as SiteImage['machines'][number]),
    };
  }
}
