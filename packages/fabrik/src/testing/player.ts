/**
 * Testspieler für den Techbaum: spielt Kapitel 1 bis 8 nacheinander, mit einem Lager, und baut nur, was er bezahlen kann.
 *
 * Echt im Kern: Jedes Gebäude steht auf einem Ort, jede Ware entsteht und vergeht durch die Rechenregeln (Rezeptzeit, Puffer).
 * Nur gerechnet: Statt auf Bahnen trägt der Spieler alle vier Sekunden alles zwischen Lager und Gebäuden (`takeFromMachine`,
 * `giveToMachine`), ohne Weg und ohne Bandgrenze. Großwerk, Baukosten, Handel, Brücke, Werkzeug und Handabbau bucht er selbst,
 * der Kern kennt sie noch nicht. Kraft, Wasser, Vorkommen, Platz und Laufwege kommen nicht vor.
 *
 * Er spielt ohne Zögern, aber nicht klug: Er baut je Kapitel so viele Gebäude, wie die Lieferraten des Großwerks verlangen, in
 * fester Reihenfolge, und füllt Puffer, so weit das Lager reicht.
 */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES } from '../catalog';
import type { BuildingKey, WareKey } from '../catalog';
import { applyCommand } from '../commands';
import { createSite } from '../site';
import type { BuildingNode, Site } from '../site';
import { advanceSite, giveToMachine, takeFromMachine } from '../step';
import {
  BUILDING_CHAPTER, CHAPTERS, CROSSINGS, HAND_WARES, SOURCES, TERRAIN_COSTS, TOOLS, TRADE, WARE_CHAPTER, inTree,
} from '../techbaum';
import type { Chapter, Goods, ToolKey } from '../techbaum';
import { TICKS_PER_MINUTE, TICKS_PER_SECOND } from '../types';
import type { Recipe } from '../types';
import { testSite } from './factories';

/** So oft trägt der Spieler. Zwei Ladungen der schnellsten Quelle passen so lange in ihren Puffer. */
const STEP = 4 * TICKS_PER_SECOND;
/** So viel hält der Spieler von allem vor, was noch weiterverarbeitet oder verbaut wird; so viel fasst auch ein Lagergebäude. */
const BUFFER = 100;
/** Ohne Fortschritt so lange: Der Spieler hängt fest. */
const STUCK = 20 * 60 * TICKS_PER_MINUTE;
const SIDE = 128;
const PITCH = 3;

export interface PlayerOptions {
  /** So lange ist der Spieler mit einem Bau beschäftigt (Haus setzen und anschließen), angenommen. */
  buildSeconds?: number;
  /** Bis einschließlich hierher spielen. */
  lastChapter?: number;
  /** Was im Boden liegt. Es begrenzt nichts, der Spieler meldet nur, wann es aufgebraucht wäre. */
  reserves?: Goods;
}

export interface ChapterReport {
  chapter: number;
  name: string;
  /** Gemessene Spielzeit und das Ziel aus dem Techbaum, in Stunden. */
  hours: number;
  target: number;
  /** So lange sollte das Liefern laut Modell dauern (Anteil der Kapitelzeit). */
  delivery: number;
  /** Davon die Zeit, bis alle geplanten Gebäude standen. */
  buildHours: number;
  /** Gebäude am Ende des Kapitels und davon neu. */
  machines: number;
  built: number;
  /** Stück, die von Hand abgebaut wurden. */
  byHand: Goods;
  /** Rohstoffe, die seit Spielbeginn geholt wurden, ohne Fernwaren. */
  taken: Goods;
  /** Fernwaren, die in diesem Kapitel ins Lager kamen. */
  far: Goods;
  /** Höchststand je Ware im Lager. */
  peaks: Goods;
  /** Minuten, in denen die Ware im laufenden Abschnitt des Großwerks noch fehlte. */
  waitedFor: Goods;
  /** Minuten, in denen mindestens ein Gebäude auf diese Zutat wartete, weil das Lager leer war. */
  short: Goods;
  /** Minuten, in denen der nächste Bau auf diese Ware wartete. */
  blockedBuild: Goods;
}

export interface PlayerResult {
  chapters: ChapterReport[];
  /** Je Ware: was je hergestellt und was je verbraucht wurde. */
  made: Goods;
  used: Goods;
  /** Je Vorrat aus `reserves`: Kapitel und Spielstunde, in der er aufgebraucht wäre. Fehlt, was reicht. */
  ranOut: Partial<Record<WareKey, { chapter: number; hours: number }>>;
  /** Verstöße gegen die Zusicherungen, leer heißt bestanden. */
  faults: string[];
}

const keyOf = (ware: number): WareKey => WARES[ware]!.key as WareKey;
const buildingKey = (recipe: Recipe): BuildingKey => BUILDINGS[recipe.building]!.key as BuildingKey;
const entries = (goods: Goods): [WareKey, number][] => Object.entries(goods) as [WareKey, number][];
const add = (goods: Goods, ware: WareKey, n: number): void => void (goods[ware] = (goods[ware] ?? 0) + n);

/** Preis im Gelände. */
export function priceOf(building: BuildingKey): Goods {
  const type = BUILDINGS[BUILDING[building]]!;
  return TERRAIN_COSTS[building] ?? Object.fromEntries(type.cost.map(([ware, n]) => [keyOf(ware), n]));
}

/** Das Rezept des Techbaums je Ware. */
export const TREE: ReadonlyMap<WareKey, Recipe> = new Map(
  RECIPES.filter((r) => inTree(buildingKey(r), r)).map((r) => [keyOf(r.outputs[0]![0]), r]),
);

/** Wird weiterverarbeitet, verbaut oder an den Handel bezahlt. */
const PROCESSED: ReadonlySet<WareKey> = new Set([
  ...[...TREE.values()].flatMap((r) => r.inputs.map(([ware]) => keyOf(ware))),
  ...BUILDINGS.flatMap((b) => Object.keys(priceOf(b.key as BuildingKey)) as WareKey[]),
  ...Object.values(TRADE.payment).flatMap((goods) => Object.keys(goods) as WareKey[]),
]);
const isFar = (ware: WareKey): boolean => SOURCES[ware]?.farLand ?? false;
const perMinute = (r: Recipe): number => (r.outputs[0]![1] * TICKS_PER_MINUTE) / r.ticks;
/** Kommt die Ware in diesem Kapitel aus einem Gebäude? Sonst nur von Hand. */
const hasBuilding = (ware: WareKey, chapter: number): boolean => BUILDING_CHAPTER[buildingKey(TREE.get(ware)!)]! <= chapter;

/** Gebäude je Ware für diese Lieferraten je Minute, samt Zutaten und Bezahlung des Handels. */
export function machinesFor(rates: Goods, chapter: number): Goods {
  const demand: Goods = {};
  const want = (ware: WareKey, rate: number): void => {
    add(demand, ware, rate);
    if (!hasBuilding(ware, chapter)) return;
    const r = TREE.get(ware)!;
    for (const [input, n] of r.inputs) want(keyOf(input), (rate * n) / r.outputs[0]![1]);
    if (isFar(ware)) for (const [paid, n] of entries(TRADE.payment[ware]!)) want(paid, rate * n);
  };
  for (const [ware, rate] of entries(rates)) want(ware, rate);
  const machines: Goods = {};
  for (const [ware, rate] of entries(demand)) if (hasBuilding(ware, chapter)) machines[ware] = Math.ceil(rate / perMinute(TREE.get(ware)!) - 1e-9);
  return machines;
}

type Job =
  | { kind: 'building'; ware: WareKey; cost: Goods }
  | { kind: 'tool'; tool: ToolKey; cost: Goods }
  | { kind: 'crossing'; cost: Goods }
  | { kind: 'sample'; ware: WareKey; cost: Goods };


export function playChapters(options: PlayerOptions = {}): PlayerResult {
  const { buildSeconds = 60, lastChapter = CHAPTERS.length, reserves = {} } = options;
  const site: Site = createSite(testSite(SIDE, SIDE, { stockLimit: 500 }));
  const limit = site.spec.stockLimit;
  const stock = WARES.map(() => 0);
  const zero = (): number[] => WARES.map(() => 0);
  /** Außerhalb des Kerns: dazu von Hand, weg durch Bau, Großwerk und Handel. */
  const [gathered, spent, delivered, paid] = [zero(), zero(), zero(), zero()];
  const faults = new Set<string>();
  const park: Goods = {};
  const sampled = new Set<WareKey>();
  let tool: ToolKey = 'hand';
  let bridged = false;
  let busyUntil = 0;
  let turn = 0;
  const chapters: ChapterReport[] = [];
  const ranOut: PlayerResult['ranOut'] = {};
  const made = (ware: WareKey): number => site.produced[WARE[ware]]! + gathered[WARE[ware]]!;

  const place = (recipe: Recipe): void => {
    const n = site.machines;
    const across = Math.floor(SIDE / PITCH);
    const result = applyCommand(site, {
      kind: 'place', type: recipe.building, recipe: recipe.id, at: Math.floor(n / across) * PITCH * SIDE + (n % across) * PITCH,
    });
    if (!result.ok) throw new Error(`Kein Platz für ${buildingKey(recipe)}: ${result.reason}`);
  };

  for (const chapter of CHAPTERS.slice(0, lastChapter)) {
    const c = chapter.chapter;
    const start = site.tick;
    const report: ChapterReport = {
      chapter: c, name: chapter.name, hours: 0, target: chapter.hours, delivery: chapter.hours * chapter.greatWork.deliveryShare, buildHours: 0, machines: 0, built: 0,
      byHand: {}, taken: {}, far: {}, peaks: {}, waitedFor: {}, short: {}, blockedBuild: {},
    };
    const jobs = plan(chapter);
    const sections = chapter.greatWork.sections.map((section) => ({ ...section }));
    let section = 0;
    let built = 0;
    let progress = site.tick;
    let digging: { ware: WareKey; done: number } | null = null;

    while (section < sections.length) {
      advanceSite(site, site.tick + STEP);
      const machines = [...site.buildings.values()];
      collect(machines, report);

      // Bauen: immer nur das Nächste in der Liste, dafür wird das Material zurückgelegt.
      const job = jobs[0];
      if (job && site.tick >= busyUntil) {
        const missing = entries(job.cost).filter(([ware, n]) => stock[WARE[ware]]! < n);
        if (missing.length === 0) {
          for (const [ware, n] of entries(job.cost)) {
            stock[WARE[ware]]! -= n;
            spent[WARE[ware]]! += n;
          }
          finish(job, c);
          jobs.shift();
          built++;
          progress = site.tick;
          if (jobs.length === 0) report.buildHours = (site.tick - start) / (60 * TICKS_PER_MINUTE);
        } else for (const [ware] of missing) add(report.blockedBuild, ware, STEP / TICKS_PER_MINUTE);
      }

      // Das Material für den nächsten Bau rührt niemand an.
      const hold = jobs[0]?.cost ?? {};
      feed([...site.buildings.values()], hold, wanted(sections, jobs[0]), report);

      // Großwerk: was nicht für den Bau zurückliegt, geht in den laufenden Abschnitt.
      const open = sections[section]!;
      for (const [ware, need] of entries(open)) {
        if (WARE_CHAPTER[ware] > c) faults.add(`Kapitel ${c}: Großwerk verlangt ${ware}`);
        const n = Math.max(0, Math.min(need, stock[WARE[ware]]! - (hold[ware] ?? 0)));
        if (n > 0) {
          stock[WARE[ware]]! -= n;
          delivered[WARE[ware]]! += n;
          open[ware] = need - n;
          progress = site.tick;
        }
        if (open[ware]! > 0) add(report.waitedFor, ware, STEP / TICKS_PER_MINUTE);
      }
      if (Object.values(open).every((n) => n === 0)) section++;

      digging = dig(digging, open, jobs[0], c, report);
      for (const [ware, n] of entries(reserves)) if (!ranOut[ware] && made(ware) >= n) ranOut[ware] = { chapter: c, hours: site.tick / (60 * TICKS_PER_MINUTE) };

      for (const [ware, n] of stock.entries()) if (n < 0) faults.add(`Kapitel ${c}: Lager ${keyOf(ware)} ist ${n}`);
      if (site.tick - progress > STUCK) {
        const next = jobs[0] ? JSON.stringify(jobs[0]) : JSON.stringify(open);
        throw new Error(`Kapitel ${c}: kein Fortschritt, offen ${next}`);
      }
    }

    report.hours = (site.tick - start) / (60 * TICKS_PER_MINUTE);
    if (jobs.length > 0) report.buildHours = report.hours;
    report.machines = site.machines;
    report.built = built;
    for (const ware of Object.keys(SOURCES) as WareKey[]) if (!isFar(ware) && made(ware) > 0) report.taken[ware] = made(ware);
    for (const [ware, n] of entries(chapter.greatWork.bill)) {
      const sum = chapter.greatWork.sections.reduce((total, s) => total + (s[ware] ?? 0), 0);
      if (sum !== n) faults.add(`Kapitel ${c}: Abschnitte ergeben ${sum} ${ware} statt ${n}`);
    }
    check(c);
    chapters.push(report);
  }

  const totals = (lists: (readonly number[])[]): Goods =>
    Object.fromEntries(WARES.map((w) => [w.key, lists.reduce((n, list) => n + list[w.id]!, 0)] as const).filter(([, n]) => n > 0));
  return { chapters, made: totals([site.produced, gathered]), used: totals([site.consumed, spent, delivered, paid]), ranOut, faults: [...faults] };

  // ------------------------------------------------------------ Spielzüge

  /** Was in diesem Kapitel zu bauen ist, so geordnet, dass Zutaten und Baumaterial vorher da sind. */
  function plan(chapter: Chapter): Job[] {
    const c = chapter.chapter;
    const target = machinesFor(chapter.greatWork.ratePerMinute, c);
    const jobs: Job[] = [];
    const planned: Goods = { ...park };
    const visiting = new Set<WareKey>();
    const done = new Set<WareKey>();
    let crossing = bridged;
    const need = (cost: Goods): void => {
      for (const [ware] of entries(cost)) produce(ware);
    };
    /** Sorgt dafür, dass `ware` entsteht, mit so vielen Gebäuden wie geplant, mindestens einem. */
    function produce(ware: WareKey): void {
      if (done.has(ware) || visiting.has(ware) || !hasBuilding(ware, c)) return;
      visiting.add(ware);
      const r = TREE.get(ware)!;
      const key = buildingKey(r);
      const count = Math.max(target[ware] ?? 0, planned[ware] ? 0 : 1) - (planned[ware] ?? 0);
      for (const [input] of r.inputs) produce(keyOf(input));
      if (count > 0) need(priceOf(key));
      const sample = isFar(ware) && !sampled.has(ware);
      if (sample) for (const [paidWare] of entries(TRADE.payment[ware]!)) produce(paidWare);
      // Handelsposten und Wüstensand liegen über dem Fluss.
      const over = sample ? TRADE.crossing : SOURCES[ware]?.crossing;
      if (over && !crossing) {
        const { cost } = CROSSINGS.find((o) => o.key === over)!;
        need(cost);
        jobs.push({ kind: 'crossing', cost });
        crossing = true;
      }
      if (sample) jobs.push({ kind: 'sample', ware, cost: {} });
      for (let i = 0; i < count; i++) jobs.push({ kind: 'building', ware, cost: priceOf(key) });
      planned[ware] = (planned[ware] ?? 0) + Math.max(0, count);
      visiting.delete(ware);
      done.add(ware);
    }
    const tools = TOOLS.filter((t) => t.chapter === c && t.key !== 'hand');
    for (const t of tools.filter((o) => o.chapter === 1)) {
      need(t.cost);
      jobs.push({ kind: 'tool', tool: t.key, cost: t.cost });
    }
    for (const [ware] of entries(chapter.greatWork.bill)) produce(ware);
    for (const [ware] of entries(target)) produce(ware);
    for (const t of tools.filter((o) => o.chapter > 1)) {
      need(t.cost);
      jobs.push({ kind: 'tool', tool: t.key, cost: t.cost });
    }
    return jobs;
  }

  function finish(job: Job, c: number): void {
    busyUntil = site.tick + buildSeconds * TICKS_PER_SECOND;
    if (job.kind === 'tool') tool = job.tool;
    else if (job.kind === 'crossing') {
      bridged = true;
      if (CROSSINGS.find((o) => o.key === TRADE.crossing)!.chapter > c) faults.add(`Kapitel ${c}: Brücke zu früh`);
    } else if (job.kind === 'sample') {
      busyUntil = site.tick + TRADE.sample.minutes * TICKS_PER_MINUTE;
      sampled.add(job.ware);
      stock[WARE[job.ware]]! += TRADE.sample.amount;
      gathered[WARE[job.ware]]! += TRADE.sample.amount;
    } else {
      const r = TREE.get(job.ware)!;
      const key = buildingKey(r);
      if (BUILDING_CHAPTER[key]! > c || WARE_CHAPTER[job.ware] > c) faults.add(`Kapitel ${c}: ${key} für ${job.ware} zu früh`);
      for (const [ware] of r.inputs) if (WARE_CHAPTER[keyOf(ware)] > c) faults.add(`Kapitel ${c}: Rezept braucht ${keyOf(ware)}`);
      if (key === TRADE.building && (!bridged || !sampled.has(job.ware))) faults.add(`Kapitel ${c}: Handel mit ${job.ware} ohne Brücke oder Probe`);
      if (SOURCES[job.ware]?.crossing && !bridged) faults.add(`Kapitel ${c}: ${job.ware} ohne Brücke`);
      place(r);
      add(park, job.ware, 1);
    }
  }

  /** Fertiges ins Lager, soweit dort Platz ist. Der Handelsposten gibt nur gegen Bezahlung heraus. */
  function collect(machines: BuildingNode[], report: ChapterReport): void {
    for (const b of machines) {
      for (let i = 0; i < b.output.length; i++) {
        const ware = b.recipe!.outputs[i]![0];
        const key = keyOf(ware);
        let n = Math.min(b.output[i]!, limit - stock[ware]!);
        if (n <= 0) continue;
        const price = isFar(key) ? entries(TRADE.payment[key]!) : [];
        for (const [paidWare, each] of price) n = Math.min(n, Math.floor(stock[WARE[paidWare]]! / each));
        if (n <= 0) {
          for (const [paidWare] of price) add(report.short, paidWare, STEP / TICKS_PER_MINUTE);
          continue;
        }
        const got = takeFromMachine(site, b.id, n, ware)?.n ?? 0;
        for (const [paidWare, each] of price) {
          stock[WARE[paidWare]]! -= got * each;
          paid[WARE[paidWare]]! += got * each;
        }
        stock[ware]! += got;
        if (isFar(key)) add(report.far, key, got);
        if (stock[ware]! > (report.peaks[key] ?? 0)) report.peaks[key] = stock[ware]!;
      }
    }
  }

  /** So viel soll je Ware im Lager liegen: was Großwerk und nächster Bau noch brauchen, dazu der Vorrat für Verarbeitetes. */
  function wanted(sections: readonly Goods[], job: Job | undefined): number[] {
    const want = WARES.map((w) => (PROCESSED.has(w.key as WareKey) ? BUFFER : 0));
    for (const list of [...sections, job?.cost ?? {}]) for (const [ware, n] of entries(list)) want[WARE[ware]]! += n;
    return want.map((n) => Math.min(n, limit));
  }

  /** Zutaten aus dem Lager in die Gebäude, reihum beginnend, damit bei Knappheit nicht immer dasselbe leer ausgeht. */
  function feed(machines: BuildingNode[], reserved: Goods, want: readonly number[], report: ChapterReport): void {
    const empty = new Set<WareKey>();
    turn = (turn + 1) % Math.max(1, machines.length);
    for (let m = 0; m < machines.length; m++) {
      const b = machines[(turn + m) % machines.length]!;
      const { inputs, outputs } = b.recipe!;
      // Ist genug da, bleibt das Gebäude stehen, statt anderen die Zutaten wegzunehmen.
      if (outputs.every(([ware]) => stock[ware]! >= want[ware]!)) continue;
      for (let i = 0; i < inputs.length; i++) {
        const [ware, n] = inputs[i]!;
        const room = 2 * n - b.input[i]!;
        if (room <= 0) continue;
        const key = keyOf(ware);
        const have = Math.max(0, stock[ware]! - (reserved[key] ?? 0));
        if (have > 0) stock[ware]! -= giveToMachine(site, b.id, ware, Math.min(room, have));
        else if (b.input[i]! < n && b.busyUntil < 0) empty.add(key);
      }
    }
    for (const ware of empty) add(report.short, ware, STEP / TICKS_PER_MINUTE);
  }

  /** Von Hand abbauen, was noch kein Gebäude liefert: erst für den nächsten Bau, dann fürs Großwerk. */
  function dig(digging: { ware: WareKey; done: number } | null, open: Goods, job: Job | undefined, c: number, report: ChapterReport): typeof digging {
    if (site.tick < busyUntil) return digging;
    const rank = TOOLS.findIndex((t) => t.key === tool);
    const manual = (ware: WareKey): boolean => {
      const least = HAND_WARES[ware];
      return !park[ware] && !hasBuilding(ware, c) && least !== undefined && TOOLS.findIndex((t) => t.key === least) <= rank;
    };
    const short = (list: Goods): WareKey | undefined =>
      entries(list).find(([ware, n]) => manual(ware) && stock[WARE[ware]]! < Math.min(n, limit))?.[0];
    const ware = short(job?.cost ?? {}) ?? short(open);
    if (!ware) return null;
    const done = (digging?.ware === ware ? digging.done : 0) + STEP;
    const each = TOOLS[rank]!.secondsPerWare * TICKS_PER_SECOND;
    const n = Math.floor(done / each);
    stock[WARE[ware]]! += n;
    gathered[WARE[ware]]! += n;
    if (n > 0) add(report.byHand, ware, n);
    if (stock[WARE[ware]]! > (report.peaks[ware] ?? 0)) report.peaks[ware] = stock[WARE[ware]]!;
    return { ware, done: done - n * each };
  }

  /** Die Bilanz je Ware und die Regeln, die am Kapitelende gelten müssen. */
  function check(c: number): void {
    const inside = zero();
    for (const b of site.buildings.values()) {
      b.recipe!.inputs.forEach(([ware], i) => (inside[ware]! += b.input[i]!));
      b.recipe!.outputs.forEach(([ware], i) => (inside[ware]! += b.output[i]!));
    }
    for (const { id, key } of WARES) {
      const into = site.produced[id]! + gathered[id]!;
      const out = site.consumed[id]! + spent[id]! + delivered[id]! + paid[id]! + stock[id]! + inside[id]!;
      if (into !== out) faults.add(`Kapitel ${c}: Bilanz ${key}: ${into} hinein, ${out} hinaus oder da`);
      if (c <= 4 && isFar(key as WareKey) && into > 0) faults.add(`Kapitel ${c}: Fernware ${key}`);
    }
    if (c <= 4 && [...site.buildings.values()].some((b) => b.type.key === TRADE.building)) faults.add(`Kapitel ${c}: Handelsposten`);
    if (c < 2 && [...site.buildings.values()].some((b) => b.type.key === 'quarry')) faults.add(`Kapitel ${c}: Steinbruch`);
    if (site.machines > site.spec.maxMachines) faults.add(`Kapitel ${c}: ${site.machines} Gebäude`);
  }
}

// ---------------------------------------------------------------- Bericht

const names = new Map(WARES.map((w) => [w.key, w.name]));
const hours = (h: number): string => h.toFixed(1).replace('.', ',');
const list = (goods: Goods, unit: string, most = 3): string => entries(goods)
  .sort((a, b) => b[1] - a[1]).slice(0, most).map(([ware, n]) => `${names.get(ware)} ${Math.round(n)}${unit}`).join(', ') || 'nichts';

/** Abweichung von der geplanten Spielzeit, ab der der Bericht sie meldet. */
export const TOLERANCE = 0.25;

/** Rohstoffe, die in Lagern liegen und ausgehen können. */
export const MINED: readonly WareKey[] = ['limestone', 'clay', 'river-sand', 'bog-iron', 'oil-shale', 'salt'];

export function formatReport(result: PlayerResult): string {
  const lines = ['Kapitel          gemessen  Ziel   (Liefern)  davon Bau  Gebäude (neu)'];
  for (const r of result.chapters) {
    const off = r.hours / r.target - 1;
    lines.push(`${r.chapter} ${r.name.padEnd(14)} ${hours(r.hours).padStart(6)} h ${hours(r.target).padStart(4)} h   (${hours(r.delivery).padStart(4)} h) ${hours(r.buildHours).padStart(5)} h  ${String(r.machines).padStart(4)} (${r.built})${Math.abs(off) > TOLERANCE ? `  Abweichung ${Math.round(off * 100)} %` : ''}`);
  }
  const sum = (key: 'hours' | 'target'): number => result.chapters.reduce((n, r) => n + r[key], 0);
  lines.push(`Summe            ${hours(sum('hours')).padStart(6)} h ${hours(sum('target'))} h`, '');
  for (const r of result.chapters) {
    lines.push(
      `Kapitel ${r.chapter}: Großwerk wartet auf ${list(r.waitedFor, ' min')}`,
      `  Zutat im Lager leer: ${list(r.short, ' min')}`,
      `  Nächster Bau wartet auf ${list(r.blockedBuild, ' min')}`,
      `  Von Hand: ${list(r.byHand, '', 9)}; Fernhandel: ${list(r.far, '', 9)}`,
      `  Aus dem Boden seit Beginn: ${list(Object.fromEntries(entries(r.taken).filter(([ware]) => MINED.includes(ware))), '', 9)}`,
      `  Lagerspitzen: ${list(r.peaks, '', 8)}; am Anschlag (500): ${entries(r.peaks).filter(([, n]) => n >= 500).length} Waren`,
    );
  }
  lines.push('', result.faults.length ? `Verstöße:\n${result.faults.join('\n')}` : 'Alle Zusicherungen gehalten.');
  return lines.join('\n');
}
