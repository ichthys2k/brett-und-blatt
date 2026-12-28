/**
 * Nachholen der Abwesenheit. Reine Logik ohne Uhr: Wie viel vom Rechenbudget verbraucht ist, sagt der Aufrufer.
 *
 * Zuerst zerfällt die Fabrik in Teile, die nichts miteinander zu tun haben (nur Bahnen, Bestand und Züge verbinden).
 * Jeder Teil rechnet genau, Takt für Takt wie sonst auch. Kommt er dabei in denselben Zustand zurück und haben sich nur die
 * Füllstände geändert, wiederholt sich alles; dann überspringt er ganze Umläufe. Das ist keine Schätzung: Das Ergebnis
 * gleicht der vollen Rechnung bis auf die letzte Ware. Ein Umlauf endet vor jedem Lager, das voll oder leer würde.
 *
 * Reicht das Budget dafür nicht, wird geschätzt: fünf Spielminuten messen, bis zum nächsten vollen oder leeren Lager
 * springen, höchstens achtmal.
 */
import { BUILDINGS, WARES } from './catalog';
import { advanceFactory, createFactory } from './factory';
import type { Factory } from './factory';
import { laneCell, neighbour } from './grid';
import { siteFromImage, siteImage } from './image';
import type { MachineRow, RouteRow, SiteImage } from './image';
import { walkPower } from './power';
import { walkWater } from './water';
import { emptyGoods } from './site';
import type { BuildingNode, Strand } from './site';
import { TICKS_PER_MINUTE } from './types';
import type { SiteSpec, Tick, TrainMessage } from './types';

/** So oft (in Takten) wird nach einer Wiederholung gesucht. */
const STEP = 20;
/** Messstrecke der Schätzung. */
const MEASURE = 5 * TICKS_PER_MINUTE;
const MAX_JUMPS = 8;
/** Anteil des Budgets für die genaue Rechnung, der Rest bleibt der Schätzung. */
const EXACT_SHARE = 0.6;

export interface CatchUpOptions {
  /** Verbrauchter Anteil des Budgets, ab 1 ist Schluss. Ohne Angabe wird alles genau gerechnet. */
  spent?: () => number;
}

export interface CatchUpResult {
  /** Neue Fabrik. Die alte darf danach nicht mehr benutzt werden. */
  factory: Factory;
  /** Zahl der unabhängigen Teile und wie viele davon geschätzt sind. */
  parts: number;
  estimated: number;
}

export function catchUp(factory: Factory, ticks: Tick, { spent = () => 0 }: CatchUpOptions = {}): CatchUpResult {
  const end = Math.min(...factory.sites.map((s) => s.tick)) + ticks;
  const start = Math.max(...factory.sites.map((s) => s.tick));
  if (!(ticks > 0) || start >= end) {
    if (ticks > 0) advanceFactory(factory, end);
    return { factory, parts: 0, estimated: 0 };
  }
  // Orte dürfen etwas auseinanderliegen, die Teile beginnen gleichauf.
  advanceFactory(factory, start);
  const whole = factory.sites.map((site) => ({ spec: site.spec, image: siteImage(site) }));
  const parts = split(factory, whole);
  parts.sort((a, b) => a.weight - b.weight);

  // Kleine Teile zuerst; was sie übrig lassen, bekommen die großen.
  const share = (list: Part[], until: number, run: (part: Part, over: () => boolean) => void): void => {
    let weight = list.reduce((sum, p) => sum + p.weight, 0);
    for (const part of list) {
      const now = spent();
      const limit = now + ((until - now) * part.weight) / weight;
      run(part, () => spent() >= limit);
      weight -= part.weight;
    }
  };
  share(parts, EXACT_SHARE, (part, over) => part.run((p) => p.exact(end, over)));
  const open = parts.filter((part) => part.images[0]!.tick < end);
  share(open, 1, (part, over) => part.run((p) => p.estimate(end, over)));

  return { factory: merge(whole, parts), parts: parts.length, estimated: open.length };
}

// ---------------------------------------------------------------- Teile

interface PlacedImage {
  spec: SiteSpec;
  image: SiteImage;
}

function load(list: readonly PlacedImage[]): Factory {
  return createFactory(list.map(({ spec, image }) => {
    const loaded = siteFromImage(spec, image);
    if (!loaded || loaded.runLost) throw new Error('Nachholen: Zustand passt nicht zum Bau');
    return loaded.site;
  }));
}

/** Füllstand, der sich ändern darf, ohne dass sich der Ablauf ändert. */
interface Levels {
  /** Je Lager die Mengen je Ware, je Ort mit Fernverkehr oder Werkhof der Bestand. */
  now: number[][];
  low: number[][];
  high: number[][];
  /** Größter Inhalt je Lager. */
  full: number[];
}

interface Anchor {
  tick: Tick;
  pulse: number;
  state: string;
  images: SiteImage[];
  levels: Levels;
}

class Part {
  /** Nur geladen, solange dieser Teil an der Reihe ist; viele kleine Teile brauchen sonst viel Speicher. */
  private factory: Factory = createFactory([]);
  /** Stand vor oder nach dem Rechnen. */
  images: SiteImage[];
  readonly weight: number;

  constructor(readonly source: readonly PlacedImage[]) {
    this.images = source.map(({ image }) => image);
    this.weight = 1 + this.images.reduce((n, image) => n + image.buildings.length + image.strands.length, 0);
  }

  run(work: (part: Part) => void): void {
    this.factory = load(this.source.map(({ spec }, i) => ({ spec, image: this.images[i]! })));
    work(this);
    this.images = this.read();
    this.factory = createFactory([]);
  }

  private get tick(): Tick {
    return this.factory.sites[0]!.tick;
  }

  private read(): SiteImage[] {
    return this.factory.sites.map((site, i) => siteImage(site, this.source[i]!.image.belts));
  }

  /** Rechnet genau, bis `end` erreicht oder das Budget verbraucht ist. */
  exact(end: Tick, over: () => boolean): void {
    let anchor = this.anchor();
    let span = STEP;
    for (let steps = 1; this.tick < end; steps++) {
      if (steps % 16 === 0 && over()) return;
      advanceFactory(this.factory, Math.min(end, this.tick + STEP));
      this.track(anchor.levels);
      const passed = this.tick - anchor.tick;
      if (this.pulse() === anchor.pulse) {
        const images = this.read();
        if (stateOf(images) === anchor.state) {
          const rounds = this.rounds(anchor, end);
          if (rounds > 0) {
            this.jump(anchor.images, images, rounds * passed, (delta) => delta * rounds);
            anchor = this.anchor();
            span = STEP;
            continue;
          }
        }
      }
      // Der Vergleichspunkt rückt in immer größeren Abständen nach, so wird jede Länge irgendwann gefunden.
      if (passed >= span) {
        anchor = this.anchor();
        span *= 2;
      }
    }
  }

  /** Misst und springt. Kommt immer bis `end`, auch wenn das Budget mittendrin endet. */
  estimate(end: Tick, over: () => boolean): void {
    for (let i = 0; this.tick < end; i++) {
      const before = this.read();
      const from = this.tick;
      // Kommen Züge im Takt, wird über ganze Umläufe gemessen, sonst schwankt der Bestand um eine Ladung.
      const round = Math.max(0, ...this.factory.sites.flatMap((s) => [...s.routes.values()].map((r) => r.round || 2 * r.travelTicks)));
      const until = Math.min(end, from + (round > 0 ? Math.ceil(MEASURE / round) * round : MEASURE));
      while (this.tick < until && !over()) advanceFactory(this.factory, Math.min(until, this.tick + 10 * STEP));
      const measured = this.tick - from;
      const rest = end - this.tick;
      if (rest === 0) return;
      const images = this.read();
      const left = MAX_JUMPS - i;
      // Gleich lange Sprünge verteilen die Messungen: Was sich nur während einer einzigen geändert hat, zählt nicht für die ganze Zeit.
      const ticks = left <= 1 || over() ? rest : Math.min(Math.ceil(rest / left), untilBound(this.source, before, images, measured));
      this.jump(before, images, ticks, (delta) => (measured === 0 ? 0 : Math.trunc((delta * ticks) / measured)));
    }
  }

  // ------------------------------------------------------------ Wiederholung

  private anchor(): Anchor {
    const images = this.read();
    const now = this.levels();
    return {
      tick: this.tick, pulse: this.pulse(), state: stateOf(images), images,
      levels: { now, low: now.map((l) => [...l]), high: now.map((l) => [...l]), full: now.map(sum) },
    };
  }

  private *stores(): Generator<BuildingNode> {
    for (const site of this.factory.sites) for (const b of site.buildings.values()) if (b.type.kind === 'store') yield b;
  }

  private levels(): number[][] {
    return [...[...this.stores()].map((b) => [...b.input]), ...this.factory.sites.map((s) => [...s.stock])];
  }

  private track({ low, high, full }: Levels): void {
    let i = 0;
    const note = (list: number[]): void => {
      const [min, max] = [low[i]!, high[i]!];
      let content = 0;
      for (let w = 0; w < list.length; w++) {
        const n = list[w]!;
        content += n;
        if (n < min[w]!) min[w] = n;
        if (n > max[w]!) max[w] = n;
      }
      if (content > full[i]!) full[i] = content;
      i++;
    };
    for (const b of this.stores()) note(b.input);
    for (const site of this.factory.sites) note(site.stock);
  }

  /** Schneller Vorvergleich: ungleich heißt sicher verschieden. */
  private pulse(): number {
    let h = 0;
    const mix = (n: number): void => void (h = Math.imul(h ^ n, 0x01000193) ^ (h >>> 15));
    for (const site of this.factory.sites) {
      for (const b of site.buildings.values()) {
        mix(b.busyUntil < 0 ? -1 : b.busyUntil - site.tick);
        mix(b.turnIn * 64 + b.turnOut);
        if (b.fold) mix(b.step);
        if (b.type.kind !== 'machine') continue;
        for (const n of b.input) mix(n);
        for (const n of b.output) mix(n);
      }
      for (const s of site.strands.values()) mix(s.count);
    }
    return h;
  }

  /** So viele ganze Umläufe laufen noch gleich ab, bevor ein Füllstand den Ablauf ändert. */
  private rounds(anchor: Anchor, end: Tick): number {
    const { now: before, low, high, full } = anchor.levels;
    const now = this.levels();
    let rounds = Math.floor((end - this.tick) / (this.tick - anchor.tick));
    /** Der Bereich `[lo, hi]` darf beim Verschieben um `delta` je Umlauf nie über die Grenze zwischen `at - 1` und `at`. */
    const keep = (lo: number, hi: number, delta: number, at: number): void => {
      if (delta === 0) return;
      if (lo < at && hi >= at) rounds = 0;
      else if (delta > 0 && hi < at) rounds = Math.min(rounds, Math.floor((at - 1 - hi) / delta));
      else if (delta < 0 && lo >= at) rounds = Math.min(rounds, Math.floor((lo - at) / -delta));
    };
    let i = 0;
    for (const b of this.stores()) {
      // Zwischen zwei Proben schwankt der Inhalt höchstens um das, was die Bahnen tragen.
      const [more, less] = [flow(b.ins), flow(b.outs)];
      keep(0, full[i]! + more, sum(now[i]!) - sum(before[i]!), b.type.capacity!);
      for (const [w, n] of now[i]!.entries()) keep(low[i]![w]! - less, high[i]![w]! + more, n - before[i]![w]!, 1);
      i++;
    }
    for (const site of this.factory.sites) {
      const [ins, outs] = [flow(site.yards.flatMap((y) => y.ins)), flow(site.yards.flatMap((y) => y.outs))];
      for (const [w, n] of now[i]!.entries()) {
        const delta = n - before[i]![w]!;
        if (delta === 0) continue;
        const loads = this.factory.sites.flatMap((s) => [...s.routes.values()].filter((r) => r.ware === w).map((r) => r.capacity));
        const [lo, hi] = [low[i]![w]! - outs - sum(loads), high[i]![w]! + ins + sum(loads)];
        for (const at of [1, site.spec.stockLimit, ...loads]) keep(lo, hi, delta, at);
      }
      i++;
    }
    return rounds;
  }

  // ------------------------------------------------------------ Sprung

  /**
   * Stellt den Teil um `ticks` weiter. Auf den Bahnen und in den Werkstätten bleibt alles, wie es ist. `scale` macht aus einer
   * Änderung während der Messung die Änderung während des Sprungs.
   */
  private jump(before: readonly SiteImage[], images: SiteImage[], ticks: Tick, scale: (delta: number) => number): void {
    const jumped = images.map((image, i) => shifted(this.source[i]!.spec, before[i]!, image, ticks, scale));
    settle(images, jumped);
    this.factory = load(jumped.map(({ image }, i) => ({ spec: this.source[i]!.spec, image })));
  }
}

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
/** Höchstens so viele Waren tragen diese Bahnen zwischen zwei Proben. */
const flow = (strands: readonly Strand[]): number => strands.reduce((n, s) => n + STEP / s.ticksPerCell, 0);
/** Gebäude und Laufzustände stehen im Abbild in derselben Reihenfolge. */
const isStore = (image: SiteImage, i: number): boolean => BUILDINGS[image.buildings[i]![1]]!.kind === 'store';
const capacityOf = (image: SiteImage, i: number): number => BUILDINGS[image.buildings[i]![1]]!.capacity!;

/** Alles, wovon der weitere Ablauf abhängt, ohne Füllstände und Zähler. Zeiten relativ. */
function stateOf(images: readonly SiteImage[]): string {
  return JSON.stringify(images.map((image) => [
    image.strands,
    image.machines.map(([id, remaining, turnIn, turnOut, , , , , input, output, step], i) => [id, remaining, turnIn, turnOut, isStore(image, i) ? 0 : input, output, step ?? 0]),
    image.routes.map(([id, , , , , closed, docked]) => [id, closed, docked]),
    image.waiting.map((m) => [m.owner, m.route, m.load, m.arrive - m.depart]),
    image.inbox.map((m) => [m.kind, m.owner, m.route, m.load, m.arrive - m.depart, m.arrive - image.tick]),
  ]));
}

const amountsOf = (list: readonly number[]): number[] => {
  const goods = emptyGoods();
  for (let i = 0; i < list.length; i += 2) goods[list[i]!] = list[i + 1]!;
  return goods;
};

/** Bild eines Orts nach einem Sprung und was dabei in Lager und Bestand dazukam. */
function shifted(spec: SiteSpec, before: SiteImage, now: SiteImage, ticks: Tick, scale: (delta: number) => number): { image: SiteImage; gained: number[] } {
  const grow = (n: number, old: number): number => n + Math.max(0, scale(n - old));
  const gained = emptyGoods();
  const machines = now.machines.map((row, i): MachineRow => {
    const old = before.machines[i]!;
    const [id, remaining, turnIn, turnOut, total, worked, starved, blocked, input, output, step] = row;
    let filled = input;
    if (isStore(now, i)) {
      const [was, is] = [amountsOf(old[8]), amountsOf(input)];
      // Erst was abfließt, dann füllt der Rest den freien Platz.
      const next = is.map((n, w) => Math.max(0, n + Math.min(0, scale(n - was[w]!))));
      let room = capacityOf(now, i) - sum(next);
      is.forEach((n, w) => {
        const more = Math.min(room, Math.max(0, scale(n - was[w]!)));
        next[w]! += more;
        room -= more;
        gained[w]! += next[w]! - n;
      });
      filled = next.flatMap((n, w) => (n > 0 ? [w, n] : []));
    }
    return [id, remaining, turnIn, turnOut, grow(total, old[4]), grow(worked, old[5]), grow(starved, old[6]), grow(blocked, old[7]), filled, output, ...(step === undefined ? [] : [step])] as MachineRow;
  });
  const stock = now.stock.map((n, w) => {
    const next = Math.max(Math.min(0, n), Math.min(Math.max(n, spec.stockLimit), n + scale(n - before.stock[w]!)));
    gained[w]! += next - n;
    return next;
  });
  const each = (key: 'delivered' | 'consumed' | 'produced'): number[] => now[key].map((n, w) => grow(n, before[key][w]!));
  const move = (m: TrainMessage): TrainMessage => ({ ...m, depart: m.depart + ticks, arrive: m.arrive + ticks });
  const image: SiteImage = {
    ...now, tick: now.tick + ticks, machines, stock, delivered: each('delivered'), consumed: each('consumed'), produced: each('produced'),
    // Ein Zug, der in der Messung nicht abfuhr, tat es auch im Sprung nicht.
    routes: now.routes.map((r): RouteRow => {
      const [id, to, ware, capacity, travelTicks, closed, docked, lastDepart, round] = r;
      const old = before.routes.find((o) => o[0] === id);
      return [id, to, ware, capacity, travelTicks, closed, docked, old && old[7] !== lastDepart ? lastDepart + ticks : lastDepart, round];
    }),
    waiting: now.waiting.map(move), inbox: now.inbox.map(move),
  };
  return { image, gained };
}

/**
 * Hält die Buchführung nach einer Schätzung glatt: Was in Lagern dazukam, muss hergestellt und weder verbraucht noch geliefert
 * sein. Passt es nicht, war zu viel gerechnet, wo ein Lager schon voll oder leer war. Nach einer Wiederholung stimmt es immer.
 */
function settle(before: readonly SiteImage[], jumped: readonly { image: SiteImage; gained: number[] }[]): void {
  for (let w = 0; w < WARES.length; w++) {
    let missing = 0;
    jumped.forEach(({ image, gained }, i) => {
      const old = before[i]!;
      missing += gained[w]! - (image.produced[w]! - old.produced[w]!) + (image.consumed[w]! - old.consumed[w]!) + (image.delivered[w]! - old.delivered[w]!);
    });
    const lower = (key: 'delivered' | 'consumed' | 'produced', sign: number): void => {
      jumped.forEach(({ image }, i) => {
        const less = Math.min(Math.max(0, missing * sign), image[key][w]! - before[i]![key][w]!);
        image[key][w]! -= less;
        missing -= less * sign;
      });
    };
    lower('delivered', 1);
    lower('consumed', 1);
    lower('produced', -1);
    if (missing > 0) jumped[0]!.image.produced[w]! += missing;
    if (missing < 0) jumped[0]!.image.consumed[w]! -= missing;
  }
}

/** Takte, bis bei gleichem Tempo das nächste Lager voll oder leer ist, mindestens noch einmal die Messstrecke. */
function untilBound(source: readonly PlacedImage[], before: readonly SiteImage[], now: readonly SiteImage[], measured: Tick): Tick {
  let first = Infinity;
  const reach = (way: number, delta: number): void => {
    if (way > 0 && delta > 0) first = Math.min(first, Math.ceil((way * measured) / delta));
  };
  now.forEach((image, s) => {
    const old = before[s]!;
    image.machines.forEach((row, i) => {
      if (!isStore(image, i)) return;
      const [was, is] = [amountsOf(old.machines[i]![8]), amountsOf(row[8])];
      reach(capacityOf(image, i) - sum(is), sum(is) - sum(was));
      is.forEach((n, w) => reach(n, was[w]! - n));
    });
    image.stock.forEach((n, w) => {
      reach(source[s]!.spec.stockLimit - n, n - old.stock[w]!);
      reach(n, old.stock[w]! - n);
    });
    for (const [, , ware, capacity, , , docked] of image.routes) if (docked) reach(capacity - image.stock[ware]!, image.stock[ware]! - old.stock[ware]!);
  });
  return Math.max(first, measured);
}

// ---------------------------------------------------------------- Zerlegen und Zusammensetzen

/** Teilt die Fabrik in Teile, zwischen denen keine Ware wechseln kann. */
function split(factory: Factory, whole: readonly PlacedImage[]): Part[] {
  const parent = new Map<object, object>();
  const root = (x: object): object => {
    let r = x;
    for (let p = parent.get(r); p && p !== r; p = parent.get(r)) r = p;
    parent.set(x, r);
    return r;
  };
  const join = (a: object | null, b: object | null): void => {
    if (a && b) parent.set(root(a), root(b));
  };
  /** Alles ohne Werkstatt, Werkhof und Weiche kommt in einen Topf: Da bewegt sich bald nichts mehr. */
  const rest = {};
  for (const site of factory.sites) {
    for (const s of site.strands.values()) {
      join(s, s.from);
      join(s, s.to);
      if (s.to) continue;
      // Eine Brücke kann hier das Abbiegen verhindern. Fehlte sie im Teil, wären die Bahnen verbunden.
      const cell = neighbour(laneCell(s.lanes[s.lanes.length - 1]!), s.endDir, site.width, site.height);
      if (cell >= 0) join(s, site.laneStrand[cell * 2 + 1]!);
    }
    // Wasserkraft wirkt über Bahnen hinweg: Fehlte ein Stück davon im Teil, liefe dort etwas langsamer.
    // Ebenso teilen sich alle Gräben und Räder an einem Bach sein Wasser.
    const bind = (from: BuildingNode, to: BuildingNode, over: number): void => {
      join(from, to);
      if (over >= 0) for (const lane of [over * 2, over * 2 + 1]) join(from, site.laneStrand[lane] ?? null);
    };
    walkPower(site, bind);
    walkWater(site, bind);
    // Der Bestand verbindet die Werkhöfe, Züge verbinden die Orte.
    for (const yard of site.yards) join(yard, site);
    for (const route of site.routes.values()) join(site, factory.sites.find((s) => s.id === route.to) ?? null);
    for (const m of [...site.waiting, ...site.inbox]) join(site, factory.sites.find((s) => s.id === m.owner) ?? null);
  }
  const busy = new Set<object>(factory.sites.map(root));
  for (const site of factory.sites) for (const b of site.buildings.values()) if (b.type.kind !== 'store' && b.type.kind !== 'target') busy.add(root(b));
  const partOf = (x: object | null | undefined): object => (x && busy.has(root(x)) ? root(x) : rest);

  const parts = new Map<object, PlacedImage[]>();
  factory.sites.forEach((site, i) => {
    const { spec, image } = whole[i]!;
    const mine = new Map<object, SiteImage>();
    const at = (part: object): SiteImage => {
      let own = mine.get(part);
      if (!own) {
        const zero = emptyGoods();
        own = { ...image, stock: zero, delivered: zero, produced: zero, consumed: zero, belts: [], buildings: [], strands: [], machines: [], routes: [], waiting: [], inbox: [] };
        mine.set(part, own);
      }
      return own;
    };
    const { stock, routes, waiting, inbox } = image;
    Object.assign(at(root(site)), { stock, routes, waiting, inbox });
    for (const row of image.belts) at(partOf(site.laneStrand[row[0]])).belts.push(row);
    for (const row of image.strands) at(partOf(site.strands.get(row[0]!))).strands.push(row);
    image.buildings.forEach((row, n) => {
      const own = at(partOf(site.buildings.get(row[0])));
      own.buildings.push(row);
      own.machines.push(image.machines[n]!);
    });
    for (const [part, own] of mine) parts.set(part, [...(parts.get(part) ?? []), { spec, image: own }]);
  });
  return [...parts.values()].map((list) => new Part(list));
}

function merge(whole: readonly PlacedImage[], parts: readonly Part[]): Factory {
  return load(whole.map(({ spec, image }) => {
    const mine = parts.flatMap((part) => part.images.filter((_, i) => part.source[i]!.spec === spec));
    const total = (key: 'delivered' | 'produced' | 'consumed'): number[] => image[key].map((n, w) => n + sum(mine.map((m) => m[key][w]!)));
    return {
      spec,
      image: {
        ...image, tick: mine[0]!.tick, delivered: total('delivered'), produced: total('produced'), consumed: total('consumed'),
        stock: image.stock.map((_, w) => sum(mine.map((m) => m.stock[w]!))),
        strands: mine.flatMap((m) => m.strands).sort((a, b) => a[0]! - b[0]!),
        machines: mine.flatMap((m) => m.machines).sort((a, b) => a[0] - b[0]),
        routes: mine.flatMap((m) => m.routes), waiting: mine.flatMap((m) => m.waiting), inbox: mine.flatMap((m) => m.inbox),
      },
    };
  }));
}
