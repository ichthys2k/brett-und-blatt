/**
 * Nachholen der Abwesenheit. Reine Logik ohne Uhr: Wie viel vom Rechenbudget verbraucht ist, sagt der Aufrufer.
 *
 * Zuerst zerfällt die Fabrik in Teile, die nichts miteinander zu tun haben (nur Bahnen, Bestand und Züge verbinden).
 * Jeder Teil rechnet genau, Takt für Takt wie sonst auch. Kommt er dabei in denselben Zustand zurück und haben sich nur die
 * Füllstände geändert, wiederholt sich alles; dann überspringt er ganze Umläufe. Das ist keine Schätzung: Das Ergebnis
 * gleicht der vollen Rechnung bis auf die letzte Ware. Ein Umlauf endet vor jedem Lager, das voll oder leer würde, und vor
 * jedem Vorkommen, das zur Neige geht. Lebt ein Vorkommen nur noch vom Restader, wiederholt es sich in dessen Takt.
 *
 * Reicht das Budget dafür nicht, wird geschätzt: fünf Spielminuten messen, bis zum nächsten vollen oder leeren Lager
 * springen, höchstens achtmal. Jedes Vorkommen, das unterwegs leer wird, unterbricht den Sprung zusätzlich.
 */
import { BUILDINGS, WARE, WARES } from './catalog';
import { bite, growthBetween, isHeap, settleDeposit } from './deposits';
import type { DepositRow } from './deposits';
import { advanceFactory, createFactory } from './factory';
import type { Factory } from './factory';
import { laneCell, neighbour } from './grid';
import { siteFromImage, siteImage } from './image';
import type { MachineRow, RouteRow, SiteImage } from './image';
import { durationOf } from './fold';
import { walkPower } from './power';
import { carryLimit } from './stops';
import { walkWater } from './water';
import { emptyGoods } from './site';
import type { BuildingNode, Strand } from './site';
import { TICKS_PER_MINUTE } from './types';
import type { SiteSpec, Tick, TrainMessage, WareId } from './types';

/** So oft (in Takten) wird nach einer Wiederholung gesucht. */
const STEP = 20;
/** Messstrecke der Schätzung. */
const MEASURE = 5 * TICKS_PER_MINUTE;
const MAX_JUMPS = 8;
/** So viele Umläufe der langsamsten Farm misst die Schätzung mindestens. */
const FARM_ROUNDS = 8;
/** Anteil des Budgets für die genaue Rechnung, der Rest bleibt der Schätzung. */
const EXACT_SHARE = 0.6;

export interface CatchUpOptions {
  /**
   * Verbrauchter Anteil des Budgets, ab 1 ist Schluss. Ohne Angabe wird alles genau gerechnet. `work` ist die bisherige Arbeit
   * (gerechnete Takte mal Größe des Teils): Wer sie statt einer Uhr nimmt, bekommt immer dasselbe Ergebnis.
   */
  spent?: (work: number) => number;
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
  const used = (): number => spent(parts.reduce((sum, p) => sum + p.work, 0));

  // Kleine Teile zuerst; was sie übrig lassen, bekommen die großen.
  const share = (list: Part[], until: number, run: (part: Part, over: () => boolean) => void): void => {
    let weight = list.reduce((sum, p) => sum + p.weight, 0);
    for (const part of list) {
      const now = used();
      const limit = now + ((until - now) * part.weight) / weight;
      run(part, () => used() >= limit);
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
  /** Gerechnete Takte mal Größe. */
  work = 0;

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

  private advance(to: Tick): void {
    this.work += (to - this.tick) * this.weight;
    advanceFactory(this.factory, to);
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
      this.advance(Math.min(end, this.tick + STEP));
      this.track(anchor.levels);
      const passed = this.tick - anchor.tick;
      if (this.pulse() === anchor.pulse && this.depositRounds(anchor) > 0) {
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
      const round = Math.max(0, ...this.factory.sites.flatMap((s) => [...s.routes.values()].map((r) => r.round || r.travelTicks + (r.backTicks ?? r.travelTicks))));
      // Linien liefern in groben Ladungen, da braucht es eine längere Messung.
      // Farmen mit wenigen Tieren brauchen für ein Stück viele Minuten: Ihre Messung wird nie abgebrochen, auch ohne Budget.
      const farm = Math.max(0, ...this.factory.sites.flatMap((s) => [...s.buildings.values()].map((b) => (b.recipe?.herd && b.herd ? durationOf(b) : 0))));
      const measure = Math.max(hasLines(before) ? 4 * MEASURE : MEASURE, FARM_ROUNDS * farm);
      const until = Math.min(end, from + (round > 0 ? Math.ceil(measure / round) * round : measure));
      while (this.tick < until && (farm > 0 || !over())) this.advance(Math.min(until, this.tick + 10 * STEP));
      const measured = this.tick - from;
      const rest = end - this.tick;
      if (rest === 0) return;
      const images = this.read();
      const left = MAX_JUMPS - i;
      // Gleich lange Sprünge verteilen die Messungen: Was sich nur während einer einzigen geändert hat, zählt nicht für die ganze Zeit.
      let ticks = left <= 1 || over() ? rest : Math.min(Math.ceil(rest / left), untilBound(this.source, before, images, measured));
      const dry = over() ? Infinity : untilDry(before, images, measured);
      if (dry < ticks) {
        // Danach ändert sich das Tempo, also neu messen. Der Halt zählt nicht als Sprung; jede Runde misst weiter, also endet es.
        ticks = dry;
        i--;
      }
      if (ticks > 0) this.jump(before, images, ticks, (delta) => (measured === 0 ? 0 : Math.trunc((delta * ticks) / measured)));
    }
  }

  // ------------------------------------------------------------ Wiederholung

  private anchor(): Anchor {
    const images = this.read();
    const now = this.levels();
    for (const site of this.factory.sites) for (const d of site.deposits.values()) {
      settleDeposit(site, d);
      d.low = d.high = d.amount;
    }
    return {
      tick: this.tick, pulse: this.pulse(), state: stateOf(images), images,
      levels: { now, low: now.map((l) => [...l]), high: now.map((l) => [...l]), full: now.map(sum) },
    };
  }

  /** Lager in derselben Reihenfolge wie beim Messen: je Ort nach Gebäude. */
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
        if (b.fold || b.recipe?.spoil) mix(b.step);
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
    let rounds = Math.min(this.depositRounds(anchor), Math.floor((end - this.tick) / (this.tick - anchor.tick)));
    /** Der Bereich `[lo, hi]` darf beim Verschieben um `delta` je Umlauf nie über die Grenze zwischen `at - 1` und `at`. */
    const keep = (lo: number, hi: number, delta: number, at: number): void => {
      if (delta === 0) return;
      if (lo < at && hi >= at) rounds = 0;
      else if (delta > 0 && hi < at) rounds = Math.min(rounds, Math.floor((at - 1 - hi) / delta));
      else if (delta < 0 && lo >= at) rounds = Math.min(rounds, Math.floor((lo - at) / -delta));
    };
    let i = 0;
    const lines = this.factory.sites.flatMap((site) => [...site.routes.values()].map((route) => ({ site, route })));
    for (const site of this.factory.sites) for (const b of site.buildings.values()) {
      if (b.type.kind !== 'store') continue;
      const out = lines.filter((l) => l.site === site && l.route.from === b.id).map((l) => l.route);
      const into = lines.filter((l) => l.route.to === site.id && l.route.stop === b.id).map((l) => l.route);
      // Zwischen zwei Proben schwankt der Inhalt höchstens um das, was Bahnen, Träger und je eine Fahrt jeder Linie bewegen.
      const carried = b.type.period ? Math.ceil(STEP / b.type.period) : 0;
      const [more, less] = [flow(b.ins) + carried + sum(into.map((r) => r.capacity)), flow(b.outs) + carried + sum(out.map((r) => r.capacity))];
      keep(0, full[i]! + more, sum(now[i]!) - sum(before[i]!), b.type.capacity!);
      for (const [w, n] of now[i]!.entries()) {
        const delta = n - before[i]![w]!;
        const [lo, hi] = [low[i]![w]! - less, high[i]![w]! + more];
        keep(lo, hi, delta, 1);
        if (b.type.reach !== undefined) keep(lo, hi, delta, carryLimit(b));
        for (const route of out) {
          if (route.ware !== w) continue;
          // „Was da ist“ lädt unter einer vollen Ladung jedes Mal etwas anderes, sobald sich der Stand ändert.
          if (route.partial && delta !== 0 && lo < route.capacity) rounds = 0;
          keep(lo, hi, delta, route.capacity);
        }
      }
      i++;
    }
    for (const site of this.factory.sites) {
      const [ins, outs] = [flow(site.yards.flatMap((y) => y.ins)), flow(site.yards.flatMap((y) => y.outs))];
      for (const [w, n] of now[i]!.entries()) {
        const delta = n - before[i]![w]!;
        if (delta === 0) continue;
        const loads = lines.filter((l) => l.route.ware === w).map((l) => l.route.capacity);
        const [lo, hi] = [low[i]![w]! - outs - sum(loads), high[i]![w]! + ins + sum(loads)];
        for (const at of [1, site.spec.stockLimit, ...loads]) keep(lo, hi, delta, at);
        if (lines.some((l) => l.site === site && l.route.from === undefined && l.route.ware === w && l.route.partial && lo < l.route.capacity)) rounds = 0;
      }
      i++;
    }
    return rounds;
  }

  /**
   * So viele Umläufe lang bekommt jede Quelle aus ihrem Vorkommen dasselbe wie im letzten. Entweder ist auch das Vorkommen wieder,
   * wie es war (dann für immer), oder es reicht für alle und ist nicht voll: Dann sinkt oder steigt es nur gleichmäßig weiter.
   */
  private depositRounds(anchor: Anchor): number {
    let rounds = Infinity;
    const passed = this.tick - anchor.tick;
    this.factory.sites.forEach((site, i) => {
      if (site.deposits.size === 0) return;
      const need = new Map<object, number>();
      const scooped = new Set<object>();
      for (const b of site.buildings.values()) if (b.mines && b.deposit) need.set(b.deposit, Math.max(need.get(b.deposit) ?? 0, bite(b)));
      for (const b of site.buildings.values()) if (b.type.kind === 'scoop' && b.deposit) scooped.add(b.deposit);
      for (const [id, , amount, limit, grow, mined] of anchor.images[i]!.deposits!) {
        const d = site.deposits.get(id)!;
        settleDeposit(site, d);
        const taken = d.mined - mined;
        // War er leer, kam der Restader dran: Dann zählt sein Takt wie beim Nachwachsen, und nur eine genaue Wiederholung.
        const dry = d.rest > 0 && d.low === 0;
        const beat = dry ? d.rest : grow;
        if (d.amount === amount && (!beat || passed % beat === 0)) continue;
        // Eine Halde füllt oder leert sich Umlauf für Umlauf gleich, solange dabei nie eine Kippe vor der vollen oder ein
        // Erdlader vor der leeren stand: Beides ändert den Ablauf.
        if (isHeap(d.ware, d.grow, d.rest)) {
          const way = d.amount > amount ? d.limit - d.high : d.low;
          rounds = d.high >= d.limit || (scooped.has(d) && d.low === 0) ? 0 : Math.min(rounds, Math.floor(way / Math.abs(d.amount - amount)));
          continue;
        }
        const spare = d.low - (need.get(d) ?? 0);
        if (dry || spare < 0) rounds = 0;
        else if (taken === 0) continue;
        else if (!grow) rounds = Math.min(rounds, Math.floor(spare / taken));
        else {
          // In `k` Umläufen wächst `k * passed / grow` nach, auf eine Ware genau.
          const loss = taken * grow - passed;
          const room = loss > 0 ? spare - 1 : limit - d.high - 1;
          if (spare < 1 || d.high >= limit) rounds = 0;
          else if (loss !== 0) rounds = Math.min(rounds, Math.floor((room * grow) / Math.abs(loss)));
        }
      }
    });
    return Math.max(0, rounds);
  }

  // ------------------------------------------------------------ Sprung

  /**
   * Stellt den Teil um `ticks` weiter. Auf den Bahnen und in den Werkstätten bleibt alles, wie es ist. `scale` macht aus einer
   * Änderung während der Messung die Änderung während des Sprungs.
   */
  private jump(before: readonly SiteImage[], images: SiteImage[], ticks: Tick, scale: (delta: number) => number): void {
    const jumped = images.map((image, i) => shifted(this.source[i]!.spec, before[i]!, image, ticks, scale));
    settle(images, jumped, new Set(this.source.flatMap(({ spec }) => spec.mined ?? [])), hasLines(images));
    this.factory = load(jumped.map(({ image }, i) => ({ spec: this.source[i]!.spec, image })));
  }
}

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
/** Gibt es Linien mit eigenen Angaben oder Halteplätze? Ohne sie bleibt die Schätzung, wie sie vor den Linien war. */
const hasLines = (images: readonly SiteImage[]): boolean =>
  images.some((image) => image.routes.some((r) => r.length > 9) || image.buildings.some((b) => BUILDINGS[b[1]]!.reach !== undefined));
/** So weit füllt der Träger eines unsortierten Halteplatzes eine Ware, sonst gilt nur die Lagergröße. */
const wareLimit = (image: SiteImage, i: number): number => {
  const [, type, , , filter] = image.buildings[i]!;
  const { reach, capacity } = BUILDINGS[type]!;
  return reach !== undefined && filter < 0 ? capacity! >> 1 : capacity!;
};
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
    // Bei mehreren Fahrzeugen zählt auch, wie lange die letzte Abfahrt her ist.
    image.routes.map(([id, , , , travel, closed, docked, lastDepart, , line]) => {
      if (!line || line[0] < 2) return [id, closed, docked];
      const gap = Math.floor((travel + (line[1] || travel)) / line[0]);
      return [id, closed, docked, lastDepart ? Math.min(gap, image.tick - lastDepart) : gap];
    }),
    image.waiting.map((m) => [m.owner, m.route, m.load, m.arrive - m.depart, m.back ?? 0, m.stop ?? 0, m.ware]),
    image.inbox.map((m) => [m.kind, m.owner, m.route, m.load, m.arrive - m.depart, m.arrive - image.tick, m.back ?? 0, m.stop ?? 0, m.ware]),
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
      // Was eine Linie bringt, darf über die Grenze des Trägers hinaus.
      const delivered = now.routes.length > 0 || now.waiting.length > 0 || now.inbox.length > 0;
      const limit = delivered ? capacityOf(now, i) : wareLimit(now, i);
      is.forEach((n, w) => {
        const more = Math.min(room, Math.max(0, limit - next[w]!), Math.max(0, scale(n - was[w]!)));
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
  const dug = emptyGoods();
  const deposits = now.deposits?.map((row, i): DepositRow => {
    const [id, ware, amount, limit, grow, mined, cells, rest] = row;
    const [, , was, , , minedBefore] = before.deposits![i]!;
    if (isHeap(ware, grow, rest)) {
      const next = Math.max(0, Math.min(limit, amount + scale(amount - was)));
      gained[ware]! += next - amount;
      const heap: DepositRow = [...row];
      heap[2] = next;
      return heap;
    }
    // Leer bis auf den Restader: Bis zum Ende des Sprungs kommt nur, was er hergibt, und nie mehr als ein Stück bleibt liegen.
    const dry = rest !== undefined && amount <= 1;
    const beat = dry ? rest : grow;
    const there = amount + growthBetween(beat, now.tick, now.tick + ticks);
    const taken = Math.max(0, Math.min(there, scale(mined - minedBefore)));
    dug[ware]! += taken;
    // Wiederholt sich auch das Vorkommen, steht es nach jedem Umlauf gleich, selbst wenn es zwischendurch voll war.
    const same = amount === was && (!beat || (now.tick - before.tick) % beat === 0);
    const next: DepositRow = [...row];
    next[2] = same ? amount : Math.min(dry ? Math.min(limit, 1) : limit, there - taken);
    next[5] = mined + taken;
    return next;
  });
  const each = (key: 'delivered' | 'consumed' | 'produced'): number[] => now[key].map((n, w) => grow(n, before[key][w]!));
  const move = (m: TrainMessage): TrainMessage => ({ ...m, depart: m.depart + ticks, arrive: m.arrive + ticks });
  const image: SiteImage = {
    ...now, tick: now.tick + ticks, machines, stock, delivered: each('delivered'), consumed: each('consumed'),
    // Aus Vorkommen kommt genau so viel, wie dort fehlt.
    produced: each('produced').map((n, w) => (spec.mined?.includes(w) ? now.produced[w]! + dug[w]! : n)),
    ...(deposits ? { deposits } : {}),
    // Ein Zug, der in der Messung nicht abfuhr, tat es auch im Sprung nicht.
    routes: now.routes.map((r): RouteRow => {
      const old = before.routes.find((o) => o[0] === r[0]);
      const row = [...r] as RouteRow;
      if (old && old[7] !== r[7]) row[7] = r[7] + ticks;
      return row;
    }),
    // Ein Wagen, der die ganze Messung lang auf Platz gewartet hat, wartet weiter seit damals.
    waiting: now.waiting.map((m, i) => {
      const o = before.waiting[i];
      return o && o.owner === m.owner && o.route === m.route && o.depart === m.depart ? m : move(m);
    }),
    inbox: now.inbox.map(move),
  };
  return { image, gained };
}

/**
 * Hält die Buchführung nach einer Schätzung glatt: Was in Lagern dazukam, muss hergestellt und weder verbraucht noch geliefert
 * sein. Passt es nicht, war zu viel gerechnet, wo ein Lager schon voll oder leer war. Nach einer Wiederholung stimmt es immer.
 * Bei Waren aus Vorkommen (`mined`) wird dafür nichts dazuerfunden, sondern der Zuwachs der Lager gekürzt; was zu viel abgebaut
 * wurde, kommt ins Vorkommen zurück.
 */
function settle(before: readonly SiteImage[], jumped: readonly { image: SiteImage; gained: number[] }[], mined: ReadonlySet<WareId>, lines: boolean): void {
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
    // Mit Linien ist der gemessene Abfluss grob: Dann wird nichts dazuerfunden, sondern der Zuwachs der Lager gekürzt.
    // Bei Erde zählt die Halde als Lager, auch ihr Zuwachs wird gekürzt statt etwas dazuerfunden.
    if ((lines || w === WARE.soil) && !mined.has(w)) jumped.forEach(({ image }, i) => (missing = missing > 0 ? shed(before[i]!, image, w, missing) : missing));
    if (mined.has(w)) jumped.forEach(({ image }, i) => (missing = missing > 0 ? shed(before[i]!, image, w, missing) : -giveBack(before[i]!, image, w, -missing)));
    // Was ein Erdlader im Sprung zu viel aufgeladen hätte, bleibt auf der Halde.
    if (w === WARE.soil) jumped.forEach(({ image }, i) => (missing = -leaveOnHeap(before[i]!, image, -missing)));
    lower('produced', -1);
    if (missing > 0) jumped[0]!.image.produced[w]! += missing;
    if (missing < 0) jumped[0]!.image.consumed[w]! -= missing;
  }
}

/** Nimmt bis zu `most` Waren aus dem Zuwachs von Bestand und Lagern zurück und gibt, was noch fehlt. */
function shed(before: SiteImage, image: SiteImage, ware: WareId, most: number): number {
  const less = (n: number, old: number): number => Math.max(0, Math.min(most, n - old));
  const fromStock = less(image.stock[ware]!, before.stock[ware]!);
  image.stock[ware]! -= fromStock;
  most -= fromStock;
  image.machines = image.machines.map((row, i) => {
    if (most <= 0 || !isStore(image, i)) return row;
    const goods = amountsOf(row[8]);
    const n = less(goods[ware]!, amountsOf(before.machines[i]![8])[ware]!);
    if (n === 0) return row;
    goods[ware]! -= n;
    most -= n;
    const next = [...row] as MachineRow;
    next[8] = goods.flatMap((count, w) => (count > 0 ? [w, count] : []));
    return next;
  });
  if (ware !== WARE.soil) return most;
  image.deposits = image.deposits?.map((row, i): DepositRow => {
    const n = isHeap(row[1], row[4], row[7]) ? Math.max(0, Math.min(most, row[2] - before.deposits![i]![2])) : 0;
    if (n === 0) return row;
    most -= n;
    const next: DepositRow = [...row];
    next[2] = row[2] - n;
    return next;
  });
  return most;
}

/** Gibt Halden bis zu `most` Erde zurück, die im Sprung von ihnen verschwunden ist, und gibt, was noch zu viel ist. */
function leaveOnHeap(before: SiteImage, image: SiteImage, most: number): number {
  if (most <= 0) return most;
  image.deposits = image.deposits?.map((row, i): DepositRow => {
    const n = isHeap(row[1], row[4], row[7]) ? Math.max(0, Math.min(most, before.deposits![i]![2] - row[2])) : 0;
    if (n === 0) return row;
    most -= n;
    const next: DepositRow = [...row];
    next[2] = row[2] + n;
    return next;
  });
  return most;
}

/** Legt bis zu `most` im Sprung abgebaute Waren zurück ins Vorkommen und gibt, was noch zu viel ist. */
function giveBack(before: SiteImage, image: SiteImage, ware: WareId, most: number): number {
  image.deposits = image.deposits?.map((row, i): DepositRow => {
    const [, kind, amount, limit, , mined] = row;
    const n = kind === ware ? Math.min(most, mined - before.deposits![i]![5]) : 0;
    if (n <= 0) return row;
    most -= n;
    image.produced[ware]! -= n;
    const next: DepositRow = [...row];
    next[2] = Math.min(limit, amount + n);
    next[5] = mined - n;
    return next;
  });
  return most;
}

/** Takte, die das knappste Vorkommen bei gleichem Tempo noch reicht. Wo etwas nachwächst oder geschüttet wird, zählt ein Schwanken um eine Ware nicht. */
function untilDry(before: readonly SiteImage[], now: readonly SiteImage[], measured: Tick): Tick {
  let first = Infinity;
  now.forEach((image, s) => image.deposits?.forEach(([, ware, amount, , grow, , , rest], i) => {
    const loss = before[s]!.deposits![i]![2] - amount;
    // Was nur noch vom Restader lebt, ändert sein Tempo nicht mehr.
    if (rest !== undefined && amount <= 1) return;
    if (loss > (grow || isHeap(ware, grow, rest) ? 1 : 0)) first = Math.min(first, Math.floor((amount * measured) / loss));
  }));
  return first;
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
      if (BUILDINGS[image.buildings[i]![1]]!.reach !== undefined) is.forEach((n, w) => reach(wareLimit(image, i) - n, n - was[w]!));
      // Eine Linie, die aus diesem Lager lädt, fährt ab, sobald die Ladung reicht.
      for (const [, , ware, capacity, , closed, , , , line] of image.routes) {
        if (!closed && line?.[3] === row[0]) reach(capacity - is[ware]!, is[ware]! - was[ware]!);
      }
    });
    image.deposits?.forEach(([, ware, amount, limit, grow, , , rest], i) => {
      if (isHeap(ware, grow, rest)) reach(limit - amount, amount - old.deposits![i]![2]);
    });
    image.stock.forEach((n, w) => {
      reach(source[s]!.spec.stockLimit - n, n - old.stock[w]!);
      reach(n, old.stock[w]! - n);
    });
    for (const [, , ware, capacity, , closed, docked, , , line] of image.routes) {
      if (!closed && docked > 0 && !line?.[3]) reach(capacity - image.stock[ware]!, image.stock[ware]! - old.stock[ware]!);
    }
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
    // Quellen am selben Vorkommen nehmen einander etwas weg.
    for (const b of site.buildings.values()) join(b, b.deposit);
    walkPower(site, bind);
    walkWater(site, bind);
    // Der Bestand verbindet die Werkhöfe, Züge verbinden die Orte.
    for (const yard of site.yards) join(yard, site);
    const siteById = (id: number) => factory.sites.find((s) => s.id === id);
    for (const route of site.routes.values()) {
      join(site, siteById(route.to) ?? null);
      // Halteplätze gehören zum selben Teil wie die Züge.
      if (route.from !== undefined) join(site, site.buildings.get(route.from) ?? null);
      const target = siteById(route.to);
      if (target && route.stop !== undefined) join(target, target.buildings.get(route.stop) ?? null);
    }
    for (const m of [...site.waiting, ...site.inbox]) {
      join(site, siteById(m.owner) ?? null);
      if (m.stop !== undefined && m.kind === 'cargo') join(site, site.buildings.get(m.stop) ?? null);
    }
    for (const b of site.buildings.values()) if (b.type.reach !== undefined) for (const machine of b.near) join(b, machine);
  }
  const busy = new Set<object>(factory.sites.map(root));
  // Ein Ort mit Linie an einem Halteplatz rechnet immer, auch ohne eine einzige Werkstatt.
  for (const site of factory.sites) for (const route of site.routes.values()) {
    if (route.from !== undefined || route.stop !== undefined) busy.add(root(site));
  }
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
        own = { ...image, stock: zero, delivered: zero, produced: zero, consumed: zero, belts: [], buildings: [], strands: [], machines: [], routes: [], waiting: [], inbox: [], ...(image.deposits ? { deposits: [] } : {}) };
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
    for (const row of image.deposits ?? []) at(partOf(site.deposits.get(row[0]))).deposits!.push(row);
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
        ...(image.deposits ? { deposits: mine.flatMap((m) => m.deposits ?? []).sort((a, b) => a[0] - b[0]) } : {}),
        routes: mine.flatMap((m) => m.routes), waiting: mine.flatMap((m) => m.waiting), inbox: mine.flatMap((m) => m.inbox),
      },
    };
  }));
}
