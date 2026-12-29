/**
 * Graben, Schütten, Fällen und Pflanzen von Hand am eigenen Werkort. Hält den Werkort und ist zugleich das Höhenfeld für Bühne, Physik und
 * Fabrik: im Gebiet gilt die Grube, sonst das Grundgelände. Gerechnet wird in Takten von 1/20 Sekunde, Boden und Beutel ändern
 * sich immer im selben Schritt.
 */
import {
  CELL_M, DigSite, Forest, MATERIALS, SLOT_CELLS, SPECIES, TILE_CELLS, UNITS_PER_WARE, checkRegion, editable, inRegion, nearestPoint, nearestSlot, regionIndex,
  type Cm, type HeightField, type LiveField, type MaterialId, type SpeciesId, type Strata, type TerrainCommand,
} from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, changeSaplings, changeWare, creditDug, putDug, saplingsOf, setTool, MAX_STATIONS, change, cornersOf, cutAt, freshCuts, withCut,
  type Account, type Bag, type Credit, type Gear, type Grove, type JobRecord, type Pit, type Station, type StationKind, type WildCut, type Worksite } from '@brett-und-blatt/werkort';
import { checkJob, type JobState, type Scene } from '@brett-und-blatt/anliegen';
import { WARE, WARES } from '@brett-und-blatt/fabrik';
import { REACH_M, inReach, withinReach, type Spot } from './aim';
import { freeUnits } from './carry';
import type { BuildRefusal, Deed, Refusal } from './deeds';
import { broughtTo, goodsLeft, jobPoints, type JobSite } from './jobs';
import { canPay, give, pay, sizeOf, waresOf, type Need } from './recipes';
import { BUILDINGS, OVEN_MAX, SMELT, STATION_REACH_M, STATION_SLOPE_CM, centreOf, fieldsAhead, smelted, standsOn, turnTo } from './stations';
import type { SharedPit } from './shared';
import { ORE_TIER, TOOL_POWER, payFor, upgradeState, type Upgrade } from './tools';
import { WILD_WOOD, type WildSpecies, type WildTree } from './wild';

export const TICKS_PER_SECOND = 20;
/** Alle so viele Takte ein Stich, also vier je Sekunde; der erste sofort beim Drücken. */
export const STROKE_TICKS = 5;
/** Bäume stehen gezeichnet bis zu 1,6 m neben ihrem Platz. */
export const TREE_REACH_M = REACH_M + 2;
/** Setzlinge je gefälltem Baum nach Größe: Wer nachpflanzt, hat am Ende mehr Wald als vorher. */
const SAPLINGS = [0, 1, 1, 2] as const;
/** Gemeldet wird Rutschen erst, wenn in einer halben Sekunde so viel nachkommt, dann zwei Sekunden lang nicht mehr. */
const SLIDE_WINDOW_TICKS = 10;
const SLIDE_UNITS = 30;
const SLIDE_QUIET_TICKS = 40;
/** Höchstens so viele Takte je Bild, sonst schaukelt sich ein langsames Gerät auf. */
const MAX_TICKS = 4;

const ORES = new Set(MATERIALS.filter((m) => m.key === 'bog-iron' || m.key === 'copper-ore').map((m) => m.id));

/** Gezielter Punkt und seine vier geraden Nachbarn. */
const AROUND = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** Was man ausschüttet oder setzt. */
export type Choice = MaterialId | 'sapling';

export interface WorkInput {
  /** Gehalten: graben oder, mit `tree`, fällen. Geht dem Schütten vor. */
  dig: boolean;
  /** Gehalten: diesen Stoff schütten oder einen Setzling pflanzen. */
  dump: Choice | null;
  aim: Spot | null;
  feet: Spot;
  /** Rasterpunkt des Baums, auf den man zielt. */
  tree?: { i: number; j: number; wild?: WildTree } | null;
}

export interface WorkPlace {
  /** Grundgelände außerhalb der Gruben. */
  base: HeightField;
  strata: Strata;
  /** Darf sich dieser Punkt ändern? Nein bei Gebäuden, Wegen, Wasser. Fehlt die Abfrage, ist alles im Gebiet frei. */
  mayChange?: (i: number, j: number) => boolean;
  /** Liegt hier sichtbar etwas im Weg, wo sich zwar graben, aber nichts aufstellen lässt (Felsen)? */
  cluttered?: (i: number, j: number) => boolean;
  /** Aufträge der Leute und ihre Plätze; sie überschneiden sich nicht. */
  jobs?: readonly JobSite[];
  /** Was an dieser Stelle der Welt (Dezimeter) für ein Baum steht, den man fällen darf; `null` = keiner. */
  wildTree?: (x: number, z: number) => WildSpecies | null;
  /** Uhrzeit in Millisekunden für den Wald, der auch ohne Spiel wächst. */
  clock?: () => number;
}

/** Takte des Walds je Millisekunde. */
const FOREST_TICKS_PER_MS = TICKS_PER_SECOND / 1000;

interface OpenPit {
  readonly pit: Pit;
  readonly site: DigSite;
  changes: number;
}

export class DigWork implements LiveField {
  private readonly pits: OpenPit[] = [];
  /** Erschlossen und bespielbar ist bisher ein Waldgebiet. */
  private readonly grove: Grove | null;
  readonly forest: Forest | null;
  private wildNow: readonly WildCut[];
  private bagNow: Bag;
  private gearNow: Gear;
  private creditsNow: readonly Credit[];
  private shared: SharedPit | null = null;
  /** Wohin der Stich ging, der gerade unterwegs ist. */
  private sent: { i: number; j: number } | null = null;
  /** Taten aus Antworten des Servers; der nächste Schritt meldet sie, jede einmal. */
  private arrived: Deed[] = [];
  private stationsNow: readonly Station[];
  private jobsNow: readonly JobRecord[];
  /** Rasterpunkt → Auftrag, dessen Platz er ist. */
  private readonly jobAt = new Map<string, string>();
  private tick: number;
  private forestTick: number;
  private nextSeq: number;
  private rest = 0;
  /** Takt des nächsten Stichs; −1 = Taste ist los. */
  private strokeAt = -1;
  /** Dieses Drücken ist verbraucht, etwa nach dem Fällen: Sonst grübe man gleich den Stumpf aus. */
  private spent = false;
  /** Beim laufenden Drücken schon gemeldet. */
  private told = false;
  private count = 0;
  private slidUnits = 0;
  /** Takt, ab dem das laufende Messfenster zählt. */
  private slideFrom = 0;

  /** Unter Bauten und Wegen, unter den eigenen Stationen und auf fertigen Aufträgen rutscht nichts weg und nichts darüber. */
  private readonly holds = (i: number, j: number): boolean => standsOn(this.stationsNow, i, j) || this.helpedAt(i, j) || this.place.mayChange?.(i, j) === false;

  constructor(private readonly worksite: Worksite, private readonly place: WorkPlace) {
    this.bagNow = worksite.bag;
    this.gearNow = worksite.gear;
    this.creditsNow = worksite.credits;
    this.stationsNow = worksite.stations;
    this.wildNow = worksite.wild;
    this.jobsNow = worksite.jobs;
    for (const site of place.jobs ?? []) for (const { i, j } of jobPoints(site)) this.jobAt.set(`${i},${j}`, site.job.id);
    const mayGrow = place.mayChange ?? (() => true);
    this.grove = worksite.groves[0] ?? null;
    this.forest = this.grove && new Forest(this.grove.region, this.grove.natural, mayGrow, this.grove.state);
    this.forestTick = this.grove?.tick ?? 0;
    this.tick = worksite.tick;
    this.nextSeq = worksite.nextSeq;
    for (const pit of worksite.pits) this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, place.strata, pit, this.holds), changes: 0 });
  }

  /** Zufällige Kennung des Werkorts. */
  get id(): string {
    return this.worksite.id;
  }

  /** Öffnet einen gemeinsamen Berg oder schließt ihn wieder. */
  share(pit: SharedPit | null): void {
    this.shared = pit;
    this.sent = null;
  }

  /** Bucht, was der Server gutgeschrieben hat; derselbe Kontostand zählt nur einmal. */
  credit(account: Account): void {
    const before = this.bagNow;
    const next = creditDug({ ...this.worksite, bag: before, credits: this.creditsNow }, account);
    if (next.bag === before) return;
    this.bagNow = next.bag;
    this.creditsNow = next.credits;
    this.count++;
    // Nach einem Neuladen kommt an, was zuletzt nicht mehr gesichert wurde: Das ist keine neue Tat.
    if (!this.sent) return;
    for (const [material, now] of next.bag.materials) {
      const units = now - amountOf(before.materials, material);
      if (units > 0) this.arrived.push({ kind: 'dug', ...this.sent, material, units, wares: wholeWares(next.bag, material) - wholeWares(before, material) });
    }
    this.sent = null;
    this.told = false;
  }

  /** Der Server hat den Stich abgelehnt. */
  refused(reason: Refusal): void {
    this.sent = null;
    if (!this.told) this.arrived.push({ kind: 'refused', reason });
    this.told = true;
  }

  get bag(): Bag {
    return this.bagNow;
  }

  get gear(): Gear {
    return this.gearNow;
  }

  /** Takt des Walds; folgt der Uhr und läuft nie zurück. */
  get forestNow(): number {
    if (this.grove) this.forestTick = Math.max(this.forestTick, Math.floor(((this.place.clock ?? Date.now)() - this.grove.openedAt) * FOREST_TICKS_PER_MS));
    return this.forestTick;
  }

  /** Bäume draußen, die gerade fehlen oder angeschlagen sind. Bleibt dieselbe Liste, bis sich etwas ändert. */
  get wildCuts(): readonly WildCut[] {
    return (this.wildNow = freshCuts(this.wildNow, this.forestNow));
  }

  /** Baut ein Werkzeug aus dem, was im Beutel ist; `null` = geht gerade nicht. */
  craft(upgrade: Upgrade, feet: Spot): Deed | null {
    if (upgradeState(upgrade, this.bagNow, this.gearNow, this.near('bench', feet) !== null) !== 'ready') return null;
    this.bagNow = payFor(upgrade, this.bagNow);
    this.gearNow = setTool(this.gearNow, upgrade.tool, upgrade.tier);
    this.count++;
    return { kind: 'crafted', upgrade };
  }

  get stations(): readonly Station[] {
    return this.stationsNow;
  }

  /** Uhrzeit, nach der der Ofen rechnet. */
  get now(): number {
    return (this.place.clock ?? Date.now)();
  }

  /** Die nächste Werkbank oder der nächste Ofen in Reichweite. */
  near(kind: StationKind, feet: Spot): Station | null {
    const far = (s: Station): number => Math.hypot(centreOf(s).x - feet.x, centreOf(s).z - feet.z);
    return this.stationsNow.filter((s) => s.kind === kind && far(s) <= STATION_REACH_M).sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** Stellt etwas auf das beste freie Feld vor der Figur; `null` = im Beutel fehlt etwas. */
  build(kind: StationKind, feet: Spot, yaw: number): Deed | null {
    const { needs } = BUILDINGS[kind];
    if (!canPay(needs, this.bagNow) || this.stationsNow.length >= MAX_STATIONS) return null;
    let reason: BuildRefusal = 'blocked';
    for (const field of fieldsAhead(feet, yaw)) {
      const corners = cornersOf(field);
      if (!this.free(field, corners)) continue;
      const heights = corners.map(([i, j]) => this.cm(i, j));
      if (Math.max(...heights) - Math.min(...heights) > STATION_SLOPE_CM) {
        reason = 'steep';
        continue;
      }
      this.bagNow = pay(needs, this.bagNow);
      this.stationsNow = [...this.stationsNow, { kind, ...field, turn: turnTo(field, feet), load: 0, since: 0 }];
      this.count++;
      return { kind: 'built', station: kind };
    }
    return { kind: 'noRoom', reason };
  }

  private free({ i, j }: { i: number; j: number }, corners: readonly (readonly [number, number])[]): boolean {
    if (!this.pits.some(({ pit }) => corners.every(([a, b]) => editable(pit.region, a, b)))) return false;
    if (corners.some(([a, b]) => this.place.mayChange?.(a, b) === false || this.place.cluttered?.(a, b) === true)) return false;
    if (corners.some(([a, b]) => this.jobAt.has(`${a},${b}`))) return false;
    if (this.stationsNow.some((s) => Math.abs(s.i - i) < 2 && Math.abs(s.j - j) < 2)) return false;
    // Auch kein Setzling, der später hineinwüchse.
    const now = this.forestNow;
    for (let b = j - 1; b <= j + 2; b++) for (let a = i - 1; a <= i + 2; a++) if (this.forest?.at(a, b, now)) return false;
    return true;
  }

  /** Räumt etwas weg und gibt alles zurück, auch den Inhalt des Ofens. */
  clear(station: Station): Deed | null {
    if (!this.stationsNow.includes(station)) return null;
    const done = smelted(station, this.now);
    const back = [...BUILDINGS[station.kind].needs, ...(done > 0 ? [{ ...SMELT.gives, count: done }] : []), ...times(SMELT.needs, station.load - done)];
    if (freeUnits(this.bagNow) < sizeOf(back)) return { kind: 'bagFull' };
    this.bagNow = give(back, this.bagNow);
    this.stationsNow = this.stationsNow.filter((s) => s !== station);
    this.count++;
    return { kind: 'cleared', station: station.kind };
  }

  /** Füllt den Ofen mit allem, was der Beutel hergibt und hineinpasst. */
  stoke(oven: Station): Deed | null {
    let n = 0;
    while (oven.load + n < OVEN_MAX && canPay(times(SMELT.needs, n + 1), this.bagNow)) n++;
    if (n === 0 || !this.stationsNow.includes(oven)) return null;
    this.bagNow = pay(times(SMELT.needs, n), this.bagNow);
    // War alles fertig, fängt das Neue erst jetzt an.
    const { now } = this;
    const idle = smelted(oven, now) === oven.load;
    this.swap(oven, { ...oven, load: oven.load + n, since: idle ? now - oven.load * SMELT.ms : oven.since });
    return { kind: 'stoked', iron: n };
  }

  /** Nimmt fertiges Eisen heraus, so viel in den Beutel passt. */
  unload(oven: Station): Deed | null {
    const done = smelted(oven, this.now);
    if (done === 0 || !this.stationsNow.includes(oven)) return null;
    const n = Math.min(done, Math.floor(freeUnits(this.bagNow) / UNITS_PER_WARE));
    if (n === 0) return { kind: 'bagFull' };
    this.bagNow = give([{ ...SMELT.gives, count: n }], this.bagNow);
    this.swap(oven, { ...oven, load: oven.load - n, since: oven.load === n ? 0 : oven.since + n * SMELT.ms });
    return { kind: 'smelted', iron: n };
  }

  private swap(from: Station, to: Station): void {
    this.stationsNow = this.stationsNow.map((s) => (s === from ? to : s));
    this.count++;
  }

  get jobSites(): readonly JobSite[] {
    return this.place.jobs ?? [];
  }

  jobRecord(id: string): JobRecord | undefined {
    return this.jobsNow.find((job) => job.id === id);
  }

  /** Ist der Auftrag, auf dessen Platz dieser Punkt liegt, abgeschlossen? */
  private helpedAt(i: number, j: number): boolean {
    const id = this.jobAt.get(`${i},${j}`);
    return id !== undefined && this.jobRecord(id)?.done === true;
  }

  /** Was ein Auftrag vom Gelände wissen muss. */
  sceneOf({ job }: JobSite): Scene {
    const now = this.forestNow;
    return {
      field: this,
      ground: (i, j) => {
        const pit = this.pits.find((p) => inRegion(p.pit.region, i, j))?.pit;
        return pit ? pit.ground.cm[regionIndex(pit.region, i, j)]! : this.place.base.cm(i, j);
      },
      tree: (i, j) => this.forest?.at(i, j, now) ?? null,
      brought: broughtTo(this.jobRecord(job.id)),
    };
  }

  checkSite(site: JobSite): JobState {
    return checkJob(site.job, site.at, this.sceneOf(site));
  }

  /** Gibt ab, was der Beutel von den fehlenden Waren hergibt; `null` = nichts davon dabei. */
  bring({ job }: JobSite): Deed | null {
    const record = this.jobRecord(job.id) ?? { id: job.id, done: false, brought: [] };
    if (record.done) return null;
    const given = goodsLeft(job, record).map((n) => ({ ...n, count: Math.min(n.count, waresOf(this.bagNow, n.key)) })).filter(({ count }) => count > 0);
    if (given.length === 0) return null;
    this.bagNow = pay(given, this.bagNow);
    this.keep({ ...record, brought: given.reduce((sum, { key, count }) => change(sum, WARES.find((w) => w.key === key)!.id, count), record.brought) });
    return { kind: 'brought', job: job.id, wares: given.reduce((sum, { count }) => sum + count, 0) };
  }

  /** Schließt einen Auftrag ab, an dem alles stimmt. Danach bleibt der Platz, wie er ist. */
  finish(site: JobSite): Deed | null {
    const { job } = site;
    const record = this.jobRecord(job.id);
    if (record?.done || !this.checkSite(site).done) return null;
    this.keep({ id: job.id, brought: record?.brought ?? [], done: true });
    return { kind: 'helped', job: job.id, title: job.title };
  }

  private keep(record: JobRecord): void {
    this.jobsNow = [...this.jobsNow.filter(({ id }) => id !== record.id), record];
    this.count++;
  }

  /** Wirft Holz weg, damit der Beutel nie verstopft. */
  discardWood(wares: number): void {
    const n = Math.min(wares, amountOf(this.bagNow.wares, WARE.wood));
    if (n <= 0) return;
    this.bagNow = changeWare(this.bagNow, WARE.wood, -n);
    this.count++;
  }

  /** Steigt mit jeder Änderung an Boden, Wald, Beutel oder Werkzeug; wer sichert, vergleicht damit. */
  get changes(): number {
    return this.count;
  }

  /** Die eigenen Gruben, wie sie gerade stehen. */
  pitStates(): Pick<Pit, 'region' | 'ground' | 'columns'>[] {
    return this.pits.map(({ pit, site }) => ({ region: pit.region, ground: pit.ground, columns: site.state().columns }));
  }

  /** Lässt sich hier überhaupt graben, oder steht etwas darauf? */
  mayChange(i: number, j: number): boolean {
    return this.place.mayChange?.(i, j) !== false;
  }

  /** Punkte, die noch rutschen könnten. */
  get sliding(): number {
    return this.pits.reduce((sum, { site }) => sum + site.waiting, 0);
  }

  /** Erschließt ein Gebiet (`openPit`). `false`: Es passt nicht zu den vorhandenen oder gehört jemand anderem. */
  open(pit: Pit): boolean {
    if (pit.region.owner !== this.worksite.id || checkRegion(this.pits.map((p) => p.pit.region), pit.region) !== null) return false;
    this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, this.place.strata, pit, this.holds), changes: 0 });
    this.count++;
    return true;
  }

  /** Der ganze Stand zum Sichern, Boden und Beutel vom selben Takt. */
  snapshot(): Worksite {
    return {
      ...this.worksite,
      tick: this.tick,
      nextSeq: this.nextSeq,
      bag: this.bagNow,
      credits: this.creditsNow,
      gear: this.gearNow,
      stations: this.stationsNow,
      jobs: this.jobsNow,
      wild: this.wildCuts,
      groves: this.worksite.groves.map((g) => (g === this.grove ? { ...g, state: this.forest!.state(), tick: this.forestNow } : g)),
      pits: this.pits.map(({ pit, site, changes }) => ({ ...pit, ...site.state(), stamp: { ...pit.stamp, revision: pit.stamp.revision + changes } })),
    };
  }

  cm(i: number, j: number): Cm {
    return (this.siteAt(i, j) ?? this.sharedAt(i, j) ?? this.place.base).cm(i, j);
  }

  surface(i: number, j: number): { material: MaterialId; loose: boolean } | null {
    return (this.siteAt(i, j) ?? this.sharedAt(i, j) ?? this.place.base).surface(i, j);
  }

  revision(tx: number, tz: number): number {
    return this.pits.reduce((sum, { site }) => sum + site.revision(tx, tz), (this.shared ?? this.place.base).revision(tx, tz));
  }

  /** Kommen die Höhen dieser Kachel aus einer Grube oder dem gemeinsamen Berg? Gilt ab dem Öffnen, auch bei Fassung 0. */
  covers(tx: number, tz: number): boolean {
    return (this.siteAt(tx * TILE_CELLS, tz * TILE_CELLS) ?? this.sharedAt(tx * TILE_CELLS, tz * TILE_CELLS)) !== null;
  }

  /** Einmal je Bild; `dt` in Sekunden. */
  step(dt: number, input: WorkInput): Deed[] {
    const deeds = this.arrived;
    this.arrived = [];
    this.rest = Math.min(MAX_TICKS, this.rest + Math.max(0, dt) * TICKS_PER_SECOND);
    const held = input.dig || input.dump !== null;
    if (!held) {
      this.strokeAt = -1;
      this.told = false;
      this.spent = false;
    } else if (this.strokeAt < 0) this.strokeAt = this.tick;
    for (; this.rest >= 1; this.rest--) {
      if (held && !this.spent && this.tick >= this.strokeAt) {
        this.strokeAt = this.tick + STROKE_TICKS;
        this.stroke(input, deeds);
      }
      for (const entry of this.pits) {
        if (entry.site.waiting === 0) continue;
        const before = entry.site.slid;
        entry.site.slide();
        this.slidUnits += entry.site.slid - before;
        this.changed(entry);
      }
      this.tick++;
      this.tellSlide(deeds);
    }
    return deeds;
  }

  private tellSlide(deeds: Deed[]): void {
    if (this.tick < this.slideFrom) this.slidUnits = 0;
    else if (this.slidUnits >= SLIDE_UNITS) {
      deeds.push({ kind: 'slid', units: this.slidUnits });
      this.slideFrom = this.tick + SLIDE_QUIET_TICKS;
      this.slidUnits = 0;
    } else if (this.tick - this.slideFrom >= SLIDE_WINDOW_TICKS) {
      this.slideFrom = this.tick;
      this.slidUnits = 0;
    }
  }

  private stroke(input: WorkInput, deeds: Deed[]): void {
    const tell = (deed: Deed) => {
      if (!this.told) deeds.push(deed);
      this.told = true;
    };
    const refuse = (reason: Refusal) => tell({ kind: 'refused', reason });
    const { aim, feet, dump } = input;
    const digs = input.dig;
    if (digs && input.tree?.wild) return this.chopWild(input.tree.wild, feet, tell, deeds);
    if (digs && input.tree) return this.chop(input.tree, feet, tell, deeds);
    if (!aim || !inReach(feet, aim)) return refuse('far');
    if (!digs && dump === 'sapling') return this.plant(aim, tell, deeds);
    if (this.shared && this.atShared(aim)) return digs ? this.digShared(this.shared, aim, tell) : refuse('shared');
    const have = typeof dump !== 'number' ? 0 : amountOf(this.bagNow.materials, dump);
    if (digs && freeUnits(this.bagNow) === 0) return tell({ kind: 'bagFull' });
    if (!digs && have === 0) return refuse('empty');
    const target = this.target(aim, feet, digs);
    if (typeof target === 'string') return refuse(target);

    const { entry, i, j } = target;
    const units = digs ? Math.min(entry.site.unitsFor(i, j, TOOL_POWER.hoe[this.gearNow.tools.hoe]), freeUnits(this.bagNow)) : Math.min(have, UNITS_PER_WARE);
    if (units === 0) return refuse('bounds');
    const command = { tick: this.tick, seq: this.nextSeq++, region: entry.pit.region.id, i, j, units };
    const moved = entry.site.apply((digs ? { ...command, kind: 'dig' } : { ...command, kind: 'dump', material: dump as MaterialId }) satisfies TerrainCommand);
    if (moved.length === 0) return refuse('bounds');
    this.changed(entry);
    this.told = false;
    if (digs) this.uproot(i, j);
    const before = this.bagNow;
    this.bagNow = digs ? putDug(before, moved) : changeMaterial(before, dump as MaterialId, -moved[0]![1]);
    for (const [material, n] of moved) {
      const wares = Math.abs(wholeWares(this.bagNow, material) - wholeWares(before, material));
      deeds.push({ kind: digs ? 'dug' : 'dumped', i, j, material, units: n, wares });
    }
  }

  private atShared({ x, z }: Spot): boolean {
    const { i, j } = nearestPoint(x, z);
    return this.sharedAt(i, j) !== null;
  }

  /**
   * Wo ein Stich am gemeinsamen Berg landet: an der gewünschten Stelle, höchstens so weit, wie die Figur reicht. Haben andere dort
   * schon alles abgetragen, die nächste Stelle in Reichweite, an der noch etwas liegt. Am eigenen Hang bleibt das Ziel, wie es ist.
   */
  digAim(aim: Spot, feet: Spot): Spot {
    const { shared } = this;
    const near = withinReach(feet, aim);
    if (!shared || !this.atShared(near)) return aim;
    const centre = nearestPoint(near.x, near.z);
    const lies = (i: number, j: number) => this.sharedAt(i, j) !== null && shared.above(i, j) > 0;
    if (AROUND.some(([di, dj]) => lies(centre.i + di, centre.j + dj))) return near;
    const n = Math.ceil(REACH_M / CELL_M);
    const from = nearestPoint(feet.x, feet.z);
    let best: Spot | null = null;
    for (let j = from.j - n; j <= from.j + n; j++) {
      for (let i = from.i - n; i <= from.i + n; i++) {
        const spot = { x: i * CELL_M, z: j * CELL_M };
        if (inReach(feet, spot) && lies(i, j) && (!best || Math.hypot(spot.x - near.x, spot.z - near.z) < Math.hypot(best.x - near.x, best.z - near.z))) best = spot;
      }
    }
    return best ?? near;
  }

  /** Gräbt am höchsten der fünf Punkte, an dem noch etwas liegt. In den Beutel kommt es erst mit der Antwort (`credit`). */
  private digShared(shared: SharedPit, aim: Spot, tell: (deed: Deed) => void): void {
    if (shared.waiting) {
      // Gleich im nächsten Takt wieder, sonst kostete jede Antwort einen ganzen Stich.
      this.strokeAt = this.tick + 1;
      return;
    }
    const room = freeUnits(this.bagNow);
    if (room === 0) return tell({ kind: 'bagFull' });
    const centre = nearestPoint(aim.x, aim.z);
    let best: { i: number; j: number } | null = null;
    let refusal: Refusal = 'cleared';
    for (const [di, dj] of AROUND) {
      const [i, j] = [centre.i + di, centre.j + dj];
      if (shared.above(i, j) <= 0) continue;
      const top = shared.top(i, j);
      if (this.gearNow.tools.hoe < ORE_TIER && ORES.has(top.material) && !top.loose) refusal = 'hard';
      else if (!best || shared.cm(i, j) > shared.cm(best.i, best.j)) best = { i, j };
    }
    if (!best) return tell({ kind: 'refused', reason: refusal });
    if (shared.dig({ ...best, power: TOOL_POWER.hoe[this.gearNow.tools.hoe], room })) this.sent = best;
    else tell({ kind: 'refused', reason: 'offline' });
  }

  private chop({ i, j }: { i: number; j: number }, feet: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const { forest, forestNow: now } = this;
    const tree = forest?.at(i, j, now);
    if (!forest || !tree || tree.stage < 2) return;
    if (Math.hypot(i * CELL_M - feet.x, j * CELL_M - feet.z) > TREE_REACH_M) return tell({ kind: 'refused', reason: 'far' });
    if (this.helpedAt(i, j)) return tell({ kind: 'refused', reason: 'job' });
    // Vor dem ersten Schlag: Holz, das nicht in den Beutel passt, ginge verloren.
    if (freeUnits(this.bagNow) < SPECIES[tree.species].wood * UNITS_PER_WARE) return tell({ kind: 'bagFull' });
    const { wood, felled } = forest.apply({ kind: 'chop', tick: now, seq: this.nextSeq++, region: forest.region.id, i, j, power: TOOL_POWER.axe[this.gearNow.tools.axe] });
    this.count++;
    if (!felled) {
      deeds.push({ kind: 'chopped', i, j });
      return;
    }
    const saplings = SAPLINGS[felled.stage];
    this.bagNow = changeWare(this.bagNow, WARE.wood, wood);
    this.gearNow = changeSaplings(this.gearNow, felled.species, saplings);
    this.spent = true;
    deeds.push({ kind: 'felled', i, j, species: felled.species, stage: felled.stage, wood, saplings });
  }

  private chopWild({ x, z }: WildTree, feet: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const now = this.forestNow;
    const species = this.place.wildTree?.(x, z) ?? null;
    const before = cutAt(this.wildCuts, x, z);
    if (species === null || before?.[3] === 0) return;
    const at = { x: x / 10, z: z / 10 };
    if (Math.sqrt((at.x - feet.x) ** 2 + (at.z - feet.z) ** 2) > TREE_REACH_M) return tell({ kind: 'refused', reason: 'far' });
    const { wood, work, saplings } = WILD_WOOD[species];
    // Vor dem ersten Schlag, wie im Wäldchen.
    if (freeUnits(this.bagNow) < wood * UNITS_PER_WARE) return tell({ kind: 'bagFull' });
    const done = (before?.[3] ?? 0) + TOOL_POWER.axe[this.gearNow.tools.axe];
    const falls = done >= work;
    this.wildNow = withCut(this.wildNow, x, z, now, falls ? 0 : done);
    this.count++;
    if (!falls) {
      deeds.push({ kind: 'wildChopped', ...at });
      return;
    }
    this.bagNow = changeWare(this.bagNow, WARE.wood, wood);
    if (species !== 0) this.gearNow = changeSaplings(this.gearNow, species, saplings);
    this.spent = true;
    deeds.push({ kind: 'wildFelled', ...at, species, wood, saplings });
  }

  private plant(aim: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const { forest, forestNow: now } = this;
    const { i, j } = nearestSlot(aim.x, aim.z);
    const species = this.wantedSapling(i, j) ?? nextSapling(this.gearNow);
    if (!forest || species === null) return tell({ kind: 'refused', reason: 'empty' });
    if (this.helpedAt(i, j)) return tell({ kind: 'refused', reason: 'job' });
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) if (standsOn(this.stationsNow, i + a, j + b)) return tell({ kind: 'refused', reason: 'station' });
    const refusal = forest.plantRefusal(i, j, now);
    if (refusal) return tell({ kind: 'refused', reason: refusal === 'edge' ? 'bounds' : refusal === 'taken' ? 'taken' : 'kept' });
    forest.apply({ kind: 'plant', tick: now, seq: this.nextSeq++, region: forest.region.id, i, j, species });
    this.gearNow = changeSaplings(this.gearNow, species, -1);
    this.count++;
    // Wer weiter hält, soll nicht hören, dass hier schon etwas wächst.
    this.told = true;
    deeds.push({ kind: 'planted', i, j, species });
  }

  /** Auf dem Platz eines Auftrags kommt die Art dran, die dort gewünscht ist, wenn man sie hat. */
  private wantedSapling(i: number, j: number): SpeciesId | null {
    const id = this.jobAt.get(`${i},${j}`);
    const wish = id && this.jobSites.find(({ job }) => job.id === id)?.job.needs.find((n) => n.kind === 'trees')?.species;
    return ([1, 2] as const).find((s) => SPECIES[s].key === wish && saplingsOf(this.gearNow, s) > 0) ?? null;
  }

  /** Stümpfe und Setzlinge gehen mit der Erde weg; Setzlinge kommen zurück zu den übrigen. */
  private uproot(i: number, j: number): void {
    const { forest, forestNow: now } = this;
    if (!forest) return;
    for (let b = j - 1; b <= j + 1; b++) {
      for (let a = i - 1; a <= i + 1; a++) {
        if (a % SLOT_CELLS !== 0 || b % SLOT_CELLS !== 0) continue;
        const young = forest.at(a, b, now);
        if (young?.stage === 1) this.gearNow = changeSaplings(this.gearNow, young.species, 1);
      }
    }
    forest.uproot(i, j, now);
  }

  /**
   * Gegraben wird am höchsten der fünf Punkte, geschüttet am tiefsten: So entsteht eine Fläche statt eines Lochs oder Turms.
   * Nie geschüttet wird auf die Ecken des Felds, in dem die Figur steht.
   */
  private target(aim: Spot, feet: Spot, digs: boolean): { entry: OpenPit; i: number; j: number } | Refusal {
    const centre = nearestPoint(aim.x, aim.z);
    let best: { entry: OpenPit; i: number; j: number } | null = null;
    let refusal: Refusal = 'bounds';
    for (const [di, dj] of AROUND) {
      const i = centre.i + di;
      const j = centre.j + dj;
      const entry = this.pits.find(({ pit }) => editable(pit.region, i, j));
      if (!entry) continue;
      const underFeet = !digs && Math.abs(i * CELL_M - feet.x) < CELL_M && Math.abs(j * CELL_M - feet.z) < CELL_M;
      if (underFeet || this.place.mayChange?.(i, j) === false) {
        refusal = 'kept';
        continue;
      }
      if (standsOn(this.stationsNow, i, j)) {
        refusal = 'station';
        continue;
      }
      if (this.helpedAt(i, j)) {
        refusal = 'job';
        continue;
      }
      const top = entry.site.top(i, j);
      if (digs && this.gearNow.tools.hoe < ORE_TIER && ORES.has(top.material) && !top.loose) {
        refusal = 'hard';
        continue;
      }
      if (digs && this.forest?.blocksDigging(i, j, this.forestNow)) {
        refusal = 'tree';
        continue;
      }
      const higher = best ? this.cm(i, j) - this.cm(best.i, best.j) : 0;
      if (!best || (digs ? higher > 0 : higher < 0)) best = { entry, i, j };
    }
    return best ?? refusal;
  }

  private changed(entry: { changes: number }): void {
    entry.changes++;
    this.count++;
  }

  private sharedAt(i: number, j: number): SharedPit | null {
    return this.shared?.covers(Math.floor(i / TILE_CELLS), Math.floor(j / TILE_CELLS)) ? this.shared : null;
  }

  private siteAt(i: number, j: number): DigSite | null {
    for (const { pit, site } of this.pits) if (inRegion(pit.region, i, j)) return site;
    return null;
  }
}

/** Dieselbe Liste, `n`-mal so viel. */
const times = (needs: readonly Need[], n: number): Need[] => needs.map((need) => ({ ...need, count: need.count * n })).filter(({ count }) => count > 0);

/** Gepflanzt wird die Art, von der man mehr hat; `null` = keine Setzlinge. */
export const nextSapling = (gear: Gear): SpeciesId | null =>
  ([1, 2] as const).reduce<SpeciesId | null>((best, s) => (saplingsOf(gear, s) > (best === null ? 0 : saplingsOf(gear, best)) ? s : best), null);

const wholeWares = (bag: Bag, material: MaterialId): number => Math.floor(amountOf(bag.materials, material) / UNITS_PER_WARE);
