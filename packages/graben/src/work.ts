/**
 * Graben, Schütten, Fällen und Pflanzen von Hand am eigenen Werkort. Hält den Werkort und ist zugleich das Höhenfeld für Bühne, Physik und
 * Fabrik: im Gebiet gilt die Grube, sonst das Grundgelände. Gerechnet wird in Takten von 1/20 Sekunde, Boden und Beutel ändern
 * sich immer im selben Schritt.
 */
import {
  CELL_M, DigSite, MAX_ORDER_POINTS, checkOrder, orderProgress, Forest, Land, MATERIALS, MAX_REGION_TILES, SLOT_CELLS, SPECIES, TILE_CELLS, UNITS_PER_WARE, checkRegion, connectedLand, inRegion, landId, nearestPoint, nearestSlot, regionIndex, touches, validColumn,
  type Cm, type Column, type HeightField, type LandPiece, type LiveField, type MaterialId, type Region, type SpeciesId, type Strata, type TerrainCommand, type WorldVersions, type OrderIssue, type OrderPoint, type TerrainOrder, MAX_ORDER_WORKERS } from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, changeSaplings, changeSoil, changeWare, creditDug, openPit, putDug, saplingsOf, setTool, MAX_STATIONS, change, cornersOf, cutAt, freshCuts, freshHeaps, heapAt, withCut, withHeap, withoutHeap,
  type Account, type Bag, type Credit, type Gear, type Grove, type Heap, type JobRecord, type Pit, type SoilHeap, type Station, type StationKind, type WildCut, type Worksite } from '@brett-und-blatt/werkort';
import { checkJob, type JobState, type Scene } from '@brett-und-blatt/anliegen';
import { WARE, WARES, type WareId } from '@brett-und-blatt/fabrik';
import { REACH_M, distance, inReach, withinReach, type Spot } from './aim';
import { freeUnits } from './carry';
import type { BuildRefusal, Deed, Refusal } from './deeds';
import { planTargets, type PlanShape, isBatter, dumpMaterialsOf } from './plan';
import { heapSpot, nextOrderJob, orderState, renewJob, scopedSite, type OrderJob, type OrderScope, type OrderSite, type OrderState, spareUnits } from './orders';
import { layAt } from './heaps';
import { type Depot, broughtTo, goodsLeft, jobPoints, needsFactory, type JobSite } from './jobs';
import { canPay, give, pay, sizeOf, waresOf, type Need } from './recipes';
import type { RestoreStation } from './chronicle';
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
  /** Haufen, den man statt zu graben aufhebt. */
  heap?: Heap | null;
}

export interface WorkPlace {
  /** Grundgelände außerhalb der Gruben. */
  base: HeightField;
  strata: Strata;
  /**
   * Gebiete, die ein anderer führt, etwa Fabrikplätze in einer gemeinsamen Stadt: Das Graben hält dort keinen eigenen Boden, sonst
   * gäbe es zwei Stände, und beim Sichern ginge einer verloren.
   */
  foreign?: (region: Region) => boolean;
  /** Darf sich dieser Punkt ändern? Nein bei Gebäuden, Wegen, Wasser. Fehlt die Abfrage, ist alles im Gebiet frei. */
  mayChange?: (i: number, j: number) => boolean;
  /** Bleiben hier auch die Bäume stehen, die schon immer da waren (Meter)? */
  guarded?: (x: number, z: number) => boolean;
  /** Liegt hier sichtbar etwas im Weg, wo sich zwar graben, aber nichts aufstellen lässt (Felsen)? */
  cluttered?: (i: number, j: number) => boolean;
  /** Aufträge der Leute und ihre Plätze; sie überschneiden sich nicht. */
  jobs?: readonly JobSite[];
  /**
   * Zweite Plätze einiger Aufträge (neue Stadt, `stadt=neu`, in gemeinsamen Städten). Gemeinsame Regel, auf Server und Geräten
   * gleich: Fertig wird ein Auftrag auch, wenn er dort stimmt. Den Boden hält ein fertiger Auftrag weiter nur am ersten Platz.
   */
  jobsElsewhere?: readonly JobSite[];
  /** Nur Anzeige: Dieses Gerät zeigt und prüft die zweiten Plätze. */
  showElsewhere?: boolean;
  /** Was an dieser Stelle der Welt (Dezimeter) für ein Baum steht, den man fällen darf; `null` = keiner. */
  wildTree?: (x: number, z: number) => WildSpecies | null;
  /** Fällbare Bäume, deren Stamm an diesem Rasterpunkt steht; Geländeaufträge fällen sie zuerst. */
  wildOn?: (i: number, j: number) => readonly WildTree[];
  /** Uhrzeit in Millisekunden für den Wald, der auch ohne Spiel wächst. */
  clock?: () => number;
  /**
   * Erlaubt, offenes Land anzulegen (`openLand`); `closed`: Kacheln, die nie aufgehen (Abbauberge, Fabrikplätze). Noch setzt das
   * keine Welt: Speichern lässt sich offenes Land erst mit der neuen Fassung der Geländeaufträge (Paket G3).
   */
  land?: { world: WorldVersions; closed?: (tx: number, tz: number) => boolean };
}

/** Takte des Walds je Millisekunde. */
const FOREST_TICKS_PER_MS = TICKS_PER_SECOND / 1000;

/** Was zu einer Person gehört: Beutel, Werkzeug und wie weit ihr Drücken ist. */
export interface Hand {
  bag: Bag;
  gear: Gear;
  /** Takt des nächsten Stichs; −1 = Taste ist los. */
  strokeAt: number;
  /** Dieses Drücken ist verbraucht, etwa nach dem Fällen: Sonst grübe man gleich den Stumpf aus. */
  spent: boolean;
  /** Beim laufenden Drücken schon gemeldet. */
  told: boolean;
}
export const newHand = ({ bag, gear }: Pick<Worksite, 'bag' | 'gear'>): Hand => ({ bag, gear, strokeAt: -1, spent: false, told: false });

interface OpenPit {
  readonly pit: Pit;
  readonly site: DigSite;
  changes: number;
}

/**
 * Boden, den ein anderer führt und in den Geländeaufträge hineinreichen dürfen, etwa ein Fabrikplatz (Paket G7). Von Hand wird
 * dort nicht gegraben; `changed` meldet dem Besitzer jeden geänderten Punkt.
 */
export interface OrderGround {
  covers(tx: number, tz: number): boolean;
  site: DigSite;
  /** Unter Gebautem, auf Halden und in der Grube bleibt der Boden. */
  blocked(i: number, j: number): boolean;
  changed(i: number, j: number): void;
}

/** Was ein Auftrag außer seinen Sollpunkten mitbringt; ohne Angabe ist er von Hand geplant. */
export interface OrderExtras {
  origin?: TerrainOrder['origin'];
  /** Kennung dessen, wofür er ist (`[a-z0-9-]`, höchstens 40 Zeichen). */
  ref?: string;
  /** Von einer Stützmauer gehalten; hier rutscht nichts. */
  walled?: TerrainOrder['walled'];
  /** Was beim Aufschütten darauf darf; leer = alles. */
  dumpMaterials?: TerrainOrder['dumpMaterials'];
}

/** Ein gebautes Gleis: die Kennung seines Auftrags und die Punkte, auf denen es liegt. */
export interface StandingRail {
  ref: string;
  points: readonly { i: number; j: number }[];
}

const REF = /^[a-z0-9-]{0,40}$/;
const pointKey = (i: number, j: number): string => `${i},${j}`;

export class DigWork implements LiveField {
  private readonly pits: OpenPit[] = [];
  /** Offene Kacheln und die Gruben, die an sie stoßen; ohne offenes Land leer. */
  private readonly land: Land;
  private readonly landed = new Set<string>();
  /** Erschlossen und bespielbar ist bisher ein Waldgebiet. */
  private readonly grove: Grove | null;
  readonly forest: Forest | null;
  /** Wer gerade handelt. */
  protected hand: Hand;
  private wildNow: readonly WildCut[];
  protected heapsNow: readonly Heap[];
  private creditsNow: readonly Credit[];
  private shared: SharedPit | null = null;
  /** Wohin der Stich ging, der gerade unterwegs ist. */
  private sent: { i: number; j: number } | null = null;
  /** Taten aus Antworten des Servers; der nächste Schritt meldet sie, jede einmal. */
  protected arrived: Deed[] = [];
  private stationsNow: readonly Station[];
  private jobsNow: readonly JobRecord[];
  protected ordersNow: readonly TerrainOrder[];
  private soilNow: readonly SoilHeap[];
  /** Rasterpunkt → Auftrag, dessen Platz er ist. */
  private readonly jobAt = new Map<string, string>();
  protected tick: number;
  private forestTick: number;
  protected nextSeq: number;
  protected rest = 0;
  protected count = 0;
  private slidUnits = 0;
  /** Takt, ab dem das laufende Messfenster zählt. */
  private slideFrom = 0;

  /** Unter Bauten, Wegen und Gleisen, an Stützmauern, unter den eigenen Stationen und auf fertigen Aufträgen rutscht nichts weg und nichts darüber. */
  private readonly holds = (i: number, j: number): boolean => standsOn(this.stationsNow, i, j) || this.helpedAt(i, j) || this.railAt(i, j) || this.kept.walled.has(pointKey(i, j)) || this.place.mayChange?.(i, j) === false;

  constructor(protected readonly worksite: Worksite, protected readonly place: WorkPlace) {
    this.hand = newHand(worksite);
    this.creditsNow = worksite.credits;
    this.stationsNow = worksite.stations;
    this.wildNow = worksite.wild;
    this.heapsNow = worksite.heaps;
    this.jobsNow = worksite.jobs;
    this.ordersNow = worksite.orders;
    this.soilNow = worksite.soil;
    for (const site of place.jobs ?? []) for (const { i, j } of jobPoints(site)) this.jobAt.set(`${i},${j}`, site.job.id);
    const mayGrow = place.mayChange ?? (() => true);
    this.grove = worksite.groves[0] ?? null;
    this.forest = this.grove && new Forest(this.grove.region, this.grove.natural, mayGrow, this.grove.state);
    this.forestTick = this.grove?.tick ?? 0;
    this.tick = worksite.tick;
    this.nextSeq = worksite.nextSeq;
    this.land = new Land(place.strata, this.holds);
    this.foreign = worksite.pits.filter(({ region }) => place.foreign?.(region) === true);
    const own = worksite.pits.filter((pit) => !this.foreign.includes(pit));
    const inLand = connectedLand(own.map(({ region }) => region));
    this.land.load(own.filter(({ region }) => inLand.has(region.id)));
    for (const pit of own) {
      if (inLand.has(pit.region.id)) this.pits.push(this.landEntry(pit));
      else this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, place.strata, pit, this.holds), changes: 0 });
    }
  }

  /** Gruben, die ein anderer führt (`WorkPlace.foreign`): Sie gehen unverändert wieder in den Stand, gegraben wird dort nur über `grounds`. */
  private readonly foreign: readonly Pit[];
  private railsNow: readonly StandingRail[] | null = null;
  private railPoints: ReadonlySet<string> = new Set();
  private keptNow: { orders: readonly TerrainOrder[]; bed: ReadonlySet<string>; walled: ReadonlySet<string> } | null = null;

  /**
   * Die Gleise, die gerade stehen; `null`, solange es niemand weiß. Ihre Punkte bleiben, und ihr Auftrag lässt sich nicht
   * abbrechen. Verschwindet ein Gleis, geht sein Auftrag mit; der Boden bleibt, wie er ist.
   */
  set rails(list: readonly StandingRail[]) {
    const gone = new Set((this.railsNow ?? []).map(({ ref }) => ref));
    for (const { ref } of list) gone.delete(ref);
    this.railsNow = list;
    this.railPoints = new Set(list.flatMap(({ points }) => points.map(({ i, j }) => pointKey(i, j))));
    for (const { id, origin, ref } of this.ordersNow) if (origin === 'rail' && gone.has(ref)) this.cancelOrder(id);
  }

  private get kept() {
    if (this.keptNow?.orders === this.ordersNow) return this.keptNow;
    const rails = this.ordersNow.filter((o) => o.origin === 'rail');
    const keys = (points: readonly { i: number; j: number }[]): string[] => points.map(({ i, j }) => pointKey(i, j));
    return (this.keptNow = {
      orders: this.ordersNow,
      bed: new Set(rails.filter((o) => o.done).flatMap((o) => keys(o.targets))),
      walled: new Set(rails.flatMap((o) => keys(o.walled))),
    });
  }

  /** Punkte (`i,j`) fertiger Bahnaufträge. Dasselbe Ding, bis sich an den Aufträgen etwas ändert. */
  get railbed(): ReadonlySet<string> {
    return this.kept.bed;
  }

  /** Liegt hier ein Gleis oder der fertige Boden dafür? Dann bleibt der Punkt, wie er ist. */
  railAt(i: number, j: number): boolean {
    const key = pointKey(i, j);
    return this.kept.bed.has(key) || this.railPoints.has(key);
  }

  private groundsNow: readonly OrderGround[] = [];

  /** Nachbargebiete für Aufträge; setzt die Naht auf beiden Seiten. */
  set grounds(list: readonly OrderGround[]) {
    if (list.length === this.groundsNow.length && list.every((g, n) => g === this.groundsNow[n])) return;
    this.groundsNow = list;
    this.seam();
  }

  private groundAtPoint(i: number, j: number): OrderGround | null {
    const tx = Math.floor(i / TILE_CELLS);
    const tz = Math.floor(j / TILE_CELLS);
    return this.groundsNow.find((g) => g.covers(tx, tz)) ?? null;
  }

  private seam(): void {
    this.land.seam((tx, tz) => this.groundsNow.some((g) => g.covers(tx, tz)));
    for (const ground of this.groundsNow) ground.site.seam((tx, tz) => this.land.has(tx, tz));
  }

  /** Wo ein Auftrag an diesem Punkt arbeiten darf: eigene Grube oder ein Nachbargebiet. */
  private orderEntry(i: number, j: number): { site: DigSite; done: () => void } | null {
    const ground = this.groundAtPoint(i, j);
    if (ground) return ground.site.canEdit(i, j) && !ground.blocked(i, j) ? { site: ground.site, done: () => (ground.changed(i, j), void this.count++) } : null;
    const entry = this.entryAt(i, j);
    return entry ? { site: entry.site, done: () => this.changed(entry) } : null;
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
    const before = this.hand.bag;
    const next = creditDug({ ...this.worksite, bag: before, credits: this.creditsNow }, account);
    if (next.bag === before) return;
    this.hand.bag = next.bag;
    this.creditsNow = next.credits;
    this.count++;
    // Nach einem Neuladen kommt an, was zuletzt nicht mehr gesichert wurde: Das ist keine neue Tat.
    if (!this.sent) return;
    for (const [material, now] of next.bag.materials) {
      const units = now - amountOf(before.materials, material);
      if (units > 0) this.arrived.push({ kind: 'dug', ...this.sent, material, units, wares: wholeWares(next.bag, material) - wholeWares(before, material) });
    }
    this.sent = null;
    this.hand.told = false;
  }

  /** Der Server hat den Stich abgelehnt. */
  refused(reason: Refusal): void {
    this.sent = null;
    if (!this.hand.told) this.arrived.push({ kind: 'refused', reason });
    this.hand.told = true;
  }

  get bag(): Bag {
    return this.hand.bag;
  }

  get gear(): Gear {
    return this.hand.gear;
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

  /** Abgelegte Waren. Bleibt dieselbe Liste, bis sich etwas ändert. */
  get heaps(): readonly Heap[] {
    return (this.heapsNow = freshHeaps(this.heapsNow, this.forestNow));
  }

  /** Bleibt Abgelegtes liegen? */
  get leavesHeaps(): boolean {
    return true;
  }

  /** Darf, wer hier spielt, diesen Haufen aufheben? */
  mayPick(_heap: Heap): boolean {
    return true;
  }

  /** Legt Waren neben die Figur; `null` = nichts davon im Beutel. */
  drop(ware: WareId, wares: number, feet: Spot, yaw: number): Deed | null {
    const { x, z } = layAt(this.heaps.filter((h) => this.mayPick(h)), this.heaps, ware, feet, yaw);
    return this.lay(ware, wares, x, z);
  }

  protected lay(ware: WareId, wares: number, x: number, z: number, owner?: string): Deed | null {
    const n = Math.min(wares, amountOf(this.hand.bag.wares, ware));
    if (n <= 0) return null;
    const now = this.forestNow;
    const heaps = withHeap(this.heaps, owner === undefined ? [x, z, ware, n, now] : [x, z, ware, n, now, owner]);
    if (!heaps) return { kind: 'heapsFull' };
    this.heapsNow = heaps;
    this.hand.bag = changeWare(this.hand.bag, ware, -n);
    this.count++;
    return { kind: 'dropped', ware, wares: n };
  }

  /** Wirft Waren weg; `null` = nichts davon im Beutel. */
  protected discard(ware: WareId, wares: number): Deed | null {
    const n = Math.min(wares, amountOf(this.hand.bag.wares, ware));
    if (n <= 0) return null;
    this.hand.bag = changeWare(this.hand.bag, ware, -n);
    this.count++;
    return { kind: 'discarded', ware, wares: n };
  }

  /** Hebt auf, so viel in den Beutel passt. */
  pick([x, z, ware]: readonly [x: number, z: number, ware: WareId, ...rest: unknown[]], feet: Spot): Deed | null {
    const heap = heapAt(this.heaps, x, z, ware);
    if (!heap) return null;
    if (!inReach(feet, { x: x / 10, z: z / 10 })) return { kind: 'refused', reason: 'far' };
    const n = Math.min(heap[3], Math.floor(freeUnits(this.hand.bag) / UNITS_PER_WARE));
    if (n === 0) return { kind: 'bagFull' };
    this.heapsNow = withoutHeap(this.heaps, heap, n);
    this.hand.bag = changeWare(this.hand.bag, ware, n);
    this.count++;
    return { kind: 'picked', ware, wares: n, left: heap[3] - n };
  }

  /** Ganze Waren im Beutel, zum Bezahlen außerhalb des Grabens (Fabrik). */
  goods(key: string): number {
    return waresOf(this.hand.bag, key);
  }

  /** Nimmt höchstens `n` ganze Waren heraus; zurück kommt, wie viele es waren. */
  takeGoods(key: string, n: number): number {
    const taken = Math.min(n, this.goods(key));
    if (taken <= 0) return 0;
    this.hand.bag = pay([{ key, name: '', count: taken }], this.hand.bag);
    this.count++;
    return taken;
  }

  /** Legt höchstens `n` ganze Waren hinein, so viel noch passt; zurück kommt, wie viele es waren. */
  giveGoods(key: string, n: number): number {
    const ware = WARES.find((w) => w.key === key)?.id;
    const given = Math.min(n, Math.floor(freeUnits(this.hand.bag) / UNITS_PER_WARE));
    if (ware === undefined || given <= 0) return 0;
    this.hand.bag = changeWare(this.hand.bag, ware, given);
    this.count++;
    return given;
  }

  /** Baut ein Werkzeug aus dem, was im Beutel ist; `null` = geht gerade nicht. */
  craft(upgrade: Upgrade, feet: Spot): Deed | null {
    if (upgradeState(upgrade, this.hand.bag, this.hand.gear, this.near('bench', feet) !== null) !== 'ready') return null;
    this.hand.bag = payFor(upgrade, this.hand.bag);
    this.hand.gear = setTool(this.hand.gear, upgrade.tool, upgrade.tier);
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
    const far = (s: Station): number => distance(centreOf(s), feet);
    return this.stationsNow.filter((s) => s.kind === kind && far(s) <= STATION_REACH_M).sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** Stellt etwas auf das beste freie Feld vor der Figur; `null` = im Beutel fehlt etwas. */
  build(kind: StationKind, feet: Spot, yaw: number): Deed | null {
    if (!this.affords(kind)) return null;
    let reason: BuildRefusal = 'blocked';
    for (const field of fieldsAhead(feet, yaw)) {
      const refusal = this.fits(field);
      if (refusal === null) return this.put(kind, { ...field, turn: turnTo(field, feet) });
      if (refusal === 'steep') reason = refusal;
    }
    return { kind: 'noRoom', reason };
  }

  protected affords(kind: StationKind): boolean {
    return canPay(BUILDINGS[kind].needs, this.hand.bag) && this.stationsNow.length < MAX_STATIONS;
  }

  /** `null` = hier ist Platz. */
  protected fits(field: { i: number; j: number }): BuildRefusal | null {
    const corners = cornersOf(field);
    if (!this.free(field, corners)) return 'blocked';
    const heights = corners.map(([i, j]) => this.cm(i, j));
    return Math.max(...heights) - Math.min(...heights) > STATION_SLOPE_CM ? 'steep' : null;
  }

  protected put(kind: StationKind, at: Pick<Station, 'i' | 'j' | 'turn'>): Deed {
    this.hand.bag = pay(BUILDINGS[kind].needs, this.hand.bag);
    this.stationsNow = [...this.stationsNow, { kind, ...at, load: 0, since: 0 }];
    this.count++;
    return { kind: 'built', station: kind };
  }

  private free({ i, j }: { i: number; j: number }, corners: readonly (readonly [number, number])[]): boolean {
    if (!corners.every(([a, b]) => this.entryAt(a, b) !== null)) return false;
    if (corners.some(([a, b]) => this.place.mayChange?.(a, b) === false || this.place.cluttered?.(a, b) === true)) return false;
    if (corners.some(([a, b]) => this.jobAt.has(`${a},${b}`) || this.railAt(a, b))) return false;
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
    if (freeUnits(this.hand.bag) < sizeOf(back)) return { kind: 'bagFull' };
    this.hand.bag = give(back, this.hand.bag);
    this.stationsNow = this.stationsNow.filter((s) => s !== station);
    this.count++;
    return { kind: 'cleared', station: station.kind };
  }

  /** Füllt den Ofen mit allem, was der Beutel hergibt und hineinpasst. */
  stoke(oven: Station): Deed | null {
    let n = 0;
    while (oven.load + n < OVEN_MAX && canPay(times(SMELT.needs, n + 1), this.hand.bag)) n++;
    if (n === 0 || !this.stationsNow.includes(oven)) return null;
    this.hand.bag = pay(times(SMELT.needs, n), this.hand.bag);
    // War alles fertig, fängt das Neue erst jetzt an.
    const { now } = this;
    const idle = smelted(oven, now) === oven.load;
    this.swap(oven, { ...oven, load: oven.load + n, since: idle ? now - oven.load * SMELT.ms : oven.since });
    return { kind: 'stoked', iron: n };
  }

  /** Gibt es hier eine Fabrik? Ohne sie erscheinen nur Aufträge, die man von Hand schafft, und schon begonnene. */
  factory = false;

  /** Nimmt fertiges Eisen heraus, so viel in den Beutel passt. */
  unload(oven: Station): Deed | null {
    const done = smelted(oven, this.now);
    if (done === 0 || !this.stationsNow.includes(oven)) return null;
    const n = Math.min(done, Math.floor(freeUnits(this.hand.bag) / UNITS_PER_WARE));
    if (n === 0) return { kind: 'bagFull' };
    this.hand.bag = give([{ ...SMELT.gives, count: n }], this.hand.bag);
    this.swap(oven, { ...oven, load: oven.load - n, since: oven.load === n ? 0 : oven.since + n * SMELT.ms });
    return { kind: 'smelted', iron: n };
  }

  private swap(from: Station, to: Station): void {
    this.stationsNow = this.stationsNow.map((s) => (s === from ? to : s));
    this.count++;
  }

  get jobSites(): readonly JobSite[] {
    const { jobs = [], jobsElsewhere = [], showElsewhere } = this.place;
    const shown = showElsewhere ? jobs.map((site) => jobsElsewhere.find(({ job }) => job.id === site.job.id) ?? site) : jobs;
    return shown.filter((site) => this.factory || !needsFactory(site) || this.jobRecord(site.job.id));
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

  /** Gibt ab, was Beutel und danach `depot` von den fehlenden Waren hergeben; `null` = nirgends etwas davon. */
  bring({ job }: JobSite, depot?: Depot): Deed | null {
    const record = this.jobRecord(job.id) ?? { id: job.id, done: false, brought: [] };
    if (record.done) return null;
    const left = goodsLeft(job, record);
    const carried = left.map((n) => ({ ...n, count: Math.min(n.count, waresOf(this.hand.bag, n.key)) })).filter(({ count }) => count > 0);
    if (carried.length > 0) this.hand.bag = pay(carried, this.hand.bag);
    const given = left.map((n) => {
      const own = carried.find(({ key }) => key === n.key)?.count ?? 0;
      return { ...n, count: own + (own < n.count ? (depot?.take(n.key, n.count - own) ?? 0) : 0) };
    }).filter(({ count }) => count > 0);
    if (given.length === 0) return null;
    this.keep({ ...record, brought: given.reduce((sum, { key, count }) => change(sum, WARES.find((w) => w.key === key)!.id, count), record.brought) });
    return { kind: 'brought', job: job.id, wares: given.reduce((sum, { count }) => sum + count, 0) };
  }

  /** Schließt einen Auftrag ab, an dem alles stimmt. Danach bleibt der Platz, wie er ist. */
  finish(site: JobSite): Deed | null {
    const { job } = site;
    const record = this.jobRecord(job.id);
    // Beide Plätze zählen, egal welchen das Gerät zeigt: So rechnen alle dasselbe.
    const second = this.place.jobsElsewhere?.find((other) => other.job.id === job.id);
    const first = second && this.place.jobs?.find((other) => other.job.id === job.id);
    if (record?.done || !(first && second ? [first, second] : [site]).some((s) => this.checkSite(s).done)) return null;
    this.keep({ id: job.id, brought: record?.brought ?? [], done: true });
    return { kind: 'helped', job: job.id, title: job.title };
  }

  private keep(record: JobRecord): void {
    this.jobsNow = [...this.jobsNow.filter(({ id }) => id !== record.id), record];
    this.count++;
  }

  /** Steigt mit jeder Änderung an Boden, Wald, Beutel oder Werkzeug; wer sichert, vergleicht damit. */
  get changes(): number {
    return this.count;
  }

  /** Die eigenen Gruben, wie sie gerade stehen. */
  pitStates(): Pick<Pit, 'region' | 'ground' | 'columns'>[] {
    return this.states().map(({ pit, state }) => ({ region: pit.region, ground: pit.ground, columns: state.columns }));
  }

  private states() {
    const land = new Map<string, LandPiece>(this.land.states().map((p) => [p.region.id, p]));
    return this.pits.map((entry) => ({ ...entry, state: land.get(entry.pit.region.id) ?? entry.site.state() }));
  }

  /** Gruben mit eigenem Feld. Offenes Land schreibt noch niemand ins Protokoll der gemeinsamen Stadt (Paket G6). */
  protected get sites(): readonly DigSite[] {
    return this.own.map(({ site }) => site);
  }

  private get own(): OpenPit[] {
    return this.pits.filter(({ pit }) => !this.landed.has(pit.region.id));
  }

  /** Eintrag eines Stücks im offenen Land; sein Feld wechselt, wenn das Land wächst. */
  private landEntry(pit: Pit): OpenPit {
    const land = this.land;
    const { tx, tz } = pit.region;
    this.landed.add(pit.region.id);
    return { pit, get site() { return land.siteAt(tx * TILE_CELLS, tz * TILE_CELLS)!; }, changes: 0 };
  }

  /** Gruben, die an offenes Land stoßen, gehen darin auf: Sonst bliebe an der Naht ein Steg stehen. */
  private absorb(): void {
    const inLand = connectedLand(this.pits.map(({ pit }) => pit.region));
    for (const entry of this.own) {
      if (!inLand.has(entry.pit.region.id)) continue;
      const { region, ground } = entry.pit;
      this.land.add([{ region, ground, ...entry.site.state() }]);
      this.pits[this.pits.indexOf(entry)] = { ...this.landEntry(entry.pit), changes: entry.changes };
    }
  }

  /**
   * Öffnet die Kacheln des Rechtecks und eine Kachel Rand ringsum, soweit noch nicht offen; ihre Höhen werden dabei
   * festgeschrieben. Geschlossene Kacheln im Rand bleiben zu; geschlossen ist auch, was an einen Fabrikplatz stößt. `false` und nichts geschieht: Die Welt erlaubt kein offenes Land,
   * das Rechteck selbst berührt eine geschlossene Kachel, oder es würden mehr als `MAX_REGION_TILES` Kacheln.
   */
  openLand({ tx, tz, tw, th }: Pick<Region, 'tx' | 'tz' | 'tw' | 'th'>): boolean {
    const rule = this.place.land;
    if (!rule || tw < 1 || th < 1) return false;
    const covered = (a: number, b: number): boolean => this.groundsNow.some((g) => g.covers(a, b)) || this.pits.some(({ pit: { region: r } }) => a >= r.tx && a < r.tx + r.tw && b >= r.tz && b < r.tz + r.th);
    // Ein eigener Platz unter den Gruben, der ans offene Land stößt, ginge darin auf. Kennt man ihn als Nachbargebiet, gibt es eine Naht.
    const plots = this.pits.filter(({ pit: { region: r } }) => r.id.startsWith('fabrik-') && !this.groundsNow.some((g) => g.covers(r.tx, r.tz)));
    const closed = (a: number, b: number): boolean => rule.closed?.(a, b) === true || plots.some(({ pit: { region: r } }) => touches(r, { ...r, tx: a, tz: b, tw: 1, th: 1 }));
    const fresh: Pit[] = [];
    for (let b = tz - 1; b <= tz + th; b++) {
      for (let a = tx - 1; a <= tx + tw; a++) {
        if (covered(a, b)) continue;
        if (closed(a, b)) {
          if (a >= tx && a < tx + tw && b >= tz && b < tz + th) return false;
          continue;
        }
        const region: Region = { id: landId(a, b), layer: 'group', owner: this.worksite.id, tx: a, tz: b, tw: 1, th: 1 };
        const cm = Int16Array.from({ length: TILE_CELLS * TILE_CELLS }, (_, n) => this.place.base.cm(a * TILE_CELLS + (n % TILE_CELLS), b * TILE_CELLS + Math.floor(n / TILE_CELLS)));
        fresh.push(openPit(region, { width: TILE_CELLS, height: TILE_CELLS, cm }, rule.world));
      }
    }
    const open = this.pits.reduce((sum, { pit }) => (this.landed.has(pit.region.id) ? sum + pit.region.tw * pit.region.th : sum), 0);
    if (open + fresh.length > MAX_REGION_TILES) return false;
    if (fresh.length === 0) return true;
    this.land.add(fresh);
    for (const pit of fresh) this.pits.push(this.landEntry(pit));
    this.absorb();
    this.seam();
    this.count++;
    return true;
  }

  /** Ist diese Kachel oder eine ihrer Nachbarn offenes Land? */
  nearLand(tx: number, tz: number): boolean {
    for (let b = tz - 1; b <= tz + 1; b++) for (let a = tx - 1; a <= tx + 1; a++) if (this.land.has(a, b)) return true;
    return false;
  }

  /** Liegen alle Punkte schon dort, wo man arbeiten darf? Öffnet nichts. */
  protected canOrder(targets: readonly OrderPoint[]): boolean {
    return this.orderIssues(targets).length === 0 && (this.place.land !== undefined || targets.every(({ i, j }) => this.orderEntry(i, j) !== null));
  }

  /** Der Punkt, wenn man ihn ändern darf, samt Grube. */
  private entryAt(i: number, j: number): OpenPit | null {
    return this.pits.find((entry) => inRegion(entry.pit.region, i, j) && entry.site.canEdit(i, j)) ?? null;
  }

  /** Setzt Säulen einer Grube zurück. Was unbekannt ist, nicht zum Boden passt oder unter einem Bau liegt, bleibt. */
  protected restore(region: string, columns: readonly (readonly [index: number, column: Column | null])[]): void {
    const entry = this.pits.find(({ pit }) => pit.region.id === region);
    // Offenes Land zählt seine Punkte anders; die Rücknahme dafür kommt mit der gemeinsamen Stadt (Paket G6).
    if (!entry || this.landed.has(region)) return;
    for (const [index, column] of columns) {
      const ground = entry.site.groundAt(index);
      if (ground !== null && (column === null || validColumn(column, ground)) && entry.site.restore(index, column)) this.changed(entry);
    }
  }

  /** Kann die Leitung diese Werkbank oder diesen Ofen zurückholen bzw. wegnehmen? In einem Ofen bleibt fremdes Eisen, wo es ist. */
  canRestore({ stands, station, i, j }: Omit<RestoreStation, 'k'>): boolean {
    if (stands) return this.stationsNow.length < MAX_STATIONS && this.fits({ i, j }) === null;
    return this.stationsNow.some((s) => s.kind === station && s.i === i && s.j === j && s.load === 0);
  }

  /** Ohne Material: Die Rücknahme der Leitung kostet nichts und bringt nichts ein. */
  protected restoreStation(c: RestoreStation): void {
    if (!this.canRestore(c)) return;
    const { station: kind, i, j, turn } = c;
    this.stationsNow = c.stands ? [...this.stationsNow, { kind, i, j, turn, load: 0, since: 0 }] : this.stationsNow.filter((s) => s.i !== i || s.j !== j);
    this.count++;
  }

  /** Lässt sich hier überhaupt graben, oder steht etwas darauf? */
  mayChange(i: number, j: number): boolean {
    if (this.railAt(i, j)) return false;
    const ground = this.groundAtPoint(i, j);
    if (ground) return !ground.blocked(i, j);
    return this.place.mayChange?.(i, j) !== false;
  }

  /** Punkte, die noch rutschen könnten. */
  get sliding(): number {
    return this.own.reduce((sum, { site }) => sum + site.waiting, this.land.waiting);
  }

  /** Erschließt ein Gebiet (`openPit`). `false`: Es passt nicht zu den vorhandenen oder gehört jemand anderem. */
  open(pit: Pit): boolean {
    if (pit.region.owner !== this.worksite.id || checkRegion(this.pits.map((p) => p.pit.region), pit.region) !== null) return false;
    this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, this.place.strata, pit, this.holds), changes: 0 });
    this.absorb();
    this.count++;
    return true;
  }

  /** Geländeaufträge dieses Werkorts, in der Reihenfolge ihres Anlegens. */
  get orders(): readonly TerrainOrder[] {
    return this.ordersNow;
  }

  /** Gibt in Auftrag, was in der Oberfläche geplant wurde; `false` = es geht nicht. */
  givePlan(shape: PlanShape): boolean {
    const targets = planTargets(this, shape);
    return targets !== null && this.giveOrder(targets, { dumpMaterials: dumpMaterialsOf(shape) }) !== null;
  }

  /** Darf diese Person den Auftrag anhalten, umstellen oder abbrechen? */
  mayChangeOrder(_order: TerrainOrder): boolean {
    return true;
  }

  /** Darf eine neue Fläche diesem Auftrag Punkte seiner Böschung abnehmen? */
  protected yields(_order: TerrainOrder): boolean {
    return true;
  }

  /** Die Aufträge, wie sie neben diesen Sollpunkten weiterliefen: Wo die neue Fläche in eine Böschung reicht, gilt nur noch sie. */
  private clearedFor(targets: readonly OrderPoint[]): readonly TerrainOrder[] {
    const taken = new Set(targets.map(({ i, j }) => `${i},${j}`));
    return this.ordersNow.flatMap((order) => {
      if (order.done || order.origin === 'rail' || !this.yields(order) || !order.targets.some(({ i, j }) => taken.has(`${i},${j}`))) return [order];
      const left = order.targets.filter((p) => !taken.has(`${p.i},${p.j}`) || !isBatter(this, order, p));
      return left.length === 0 ? [] : [left.length === order.targets.length ? order : { ...order, targets: left }];
    });
  }

  /** Was gegen diese Sollpunkte spricht; leer = sie lassen sich in Auftrag geben (ob Kacheln geschlossen sind, zeigt erst `giveOrder`). `instead`: Kennung des Auftrags, den sie ersetzen sollen. */
  orderIssues(targets: readonly OrderPoint[], extras: OrderExtras = {}, instead = 'neu'): OrderIssue[] {
    return checkOrder(newOrder(instead, targets, extras), this, (i, j) => (this.mayChange(i, j) ? null : this.railAt(i, j) ? 'rail' : 'built'), { others: this.clearedFor(targets) });
  }

  /**
   * Gibt die Sollpunkte in Auftrag und öffnet dafür Land, wo nötig. `null` = es geht nicht: Mängel nach `orderIssues`, keine
   * Punkte, oder dort bleibt der Boden zu (kein offenes Land, Abbauberg, Fabrikplatz, zu viele Kacheln).
   */
  giveOrder(targets: readonly OrderPoint[], extras: OrderExtras = {}): TerrainOrder | null {
    if (targets.length === 0 || this.orderIssues(targets, extras).length > 0) return null;
    // Was das Speicherformat nicht annimmt, machte den ganzen Stand unlesbar.
    if (!REF.test(extras.ref ?? '') || (extras.walled?.length ?? 0) > MAX_ORDER_POINTS) return null;
    if (targets.some(({ i, j }) => !this.orderEntry(i, j))) {
      const tiles = targets.map(({ i, j }) => ({ tx: Math.floor(i / TILE_CELLS), tz: Math.floor(j / TILE_CELLS) }));
      const [tx, tz] = [Math.min(...tiles.map((t) => t.tx)), Math.min(...tiles.map((t) => t.tz))];
      const [tw, th] = [Math.max(...tiles.map((t) => t.tx)) - tx + 1, Math.max(...tiles.map((t) => t.tz)) - tz + 1];
      if (!this.openLand({ tx, tz, tw, th }) || targets.some(({ i, j }) => !this.orderEntry(i, j))) return null;
    }
    const last = this.ordersNow.reduce((max, { id }) => Math.max(max, Number(/^auftrag-(\d+)$/.exec(id)?.[1] ?? 0)), 0);
    const order = newOrder(`auftrag-${last + 1}`, targets, extras);
    this.ordersNow = [...this.clearedFor(targets), order];
    this.count++;
    return order;
  }

  /** Pause, Vorrang und Arbeiterzahl (0 = keine Grenze). */
  changeOrder(id: string, { workers, ...change }: Partial<Pick<TerrainOrder, 'paused' | 'prio' | 'workers'>>): void {
    this.ordersNow = this.ordersNow.map((o) => {
      if (o.id !== id) return o;
      const { workers: before, ...rest } = { ...o, ...change };
      const limit = workers ?? before ?? 0;
      return limit > 0 ? { ...rest, workers: Math.min(limit, MAX_ORDER_WORKERS) } : rest;
    });
    this.count++;
  }

  /** Lässt sich der Auftrag abbrechen? Nicht, solange sein Gleis steht. */
  mayCancelOrder({ origin, ref, done }: TerrainOrder): boolean {
    return origin !== 'rail' || !(this.railsNow ? this.railsNow.some((rail) => rail.ref === ref) : done);
  }

  /** Nimmt den Auftrag zurück; der Boden bleibt, wie er gerade ist. */
  cancelOrder(id: string): void {
    if (this.ordersNow.some((o) => o.id === id && !this.mayCancelOrder(o))) return;
    this.ordersNow = this.ordersNow.filter((o) => o.id !== id);
    this.count++;
  }

  /** Erdhaufen der Geländeaufträge. */
  get soil(): readonly SoilHeap[] {
    return this.soilNow;
  }

  /** Der nächste Handgriff an den Aufträgen (`orders.ts`); `null` = gerade ist nichts zu tun. `scope`: nur, was es zulässt. */
  nextOrderJob(scope?: OrderScope): OrderJob | null {
    this.finishOrders();
    return nextOrderJob(this.ordersNow, scope?.soil ?? this.soilNow, scope ? scopedSite(this.orderSite, scope) : this.orderSite, scope?.full);
  }

  /** Welche Stoffe ein Lager nimmt; setzt, wer die Aufträge abarbeiten lässt. */
  keeps: ((material: MaterialId, i: number, j: number) => boolean) | null = null;

  /** So viele Einheiten dieses Stoffs liegen übrig und können ins Lager. */
  spare(material: MaterialId): number {
    return spareUnits(this.ordersNow, this.soilNow, this.orderSite, material);
  }

  /** Nimmt höchstens `units` aus einem Aushubhaufen; zurück kommt, wie viele es waren. */
  takeSoil(i: number, j: number, material: MaterialId, units: number): number {
    const there = this.soilNow.find((h) => h[0] === i && h[1] === j && h[2] === material)?.[3] ?? 0;
    const taken = Math.min(units, there);
    if (taken <= 0) return 0;
    this.soilNow = changeSoil(this.soilNow, i, j, material, -taken)!;
    this.count++;
    return taken;
  }

  orderState(id: string): OrderState | null {
    this.finishOrders();
    const order = this.ordersNow.find((o) => o.id === id);
    return order ? orderState(order, this.ordersNow, this.soilNow, this.orderSite) : null;
  }

  /** Wie `orderState`, schreibt aber nichts mit: für die gemeinsame Stadt, in der nur die Reihe den Stand ändert. */
  peekOrderState(id: string): OrderState | null {
    const order = this.ordersNow.find((o) => o.id === id);
    return order ? orderState(order, this.ordersNow, this.soilNow, this.orderSite) : null;
  }

  /**
   * Führt den nächsten Handgriff aus und gibt ihn zurück; `null` = nichts zu tun. Boden und Haufen ändern sich zusammen.
   * Nachrutschen rechnet wie immer `step`. `planned`: genau diesen Handgriff aus `nextOrderJob`, soweit er noch geht.
   */
  workOrder(planned?: OrderJob): OrderJob | null {
    const job = planned ? renewJob(planned, this.ordersNow, this.soilNow, this.orderSite) : this.nextOrderJob();
    if (!job) return null;
    const done = job.kind === 'fell' ? this.fellForOrder(job.tree!) : job.kind === 'dig' ? this.digForOrder(job) : this.dumpForOrder(job);
    return done ? job : null;
  }

  private get orderSite(): OrderSite {
    return {
      cm: (i, j) => this.cm(i, j),
      top: (i, j) => this.orderEntry(i, j)?.site.top(i, j).material ?? null,
      keeps: (material, i, j) => this.keeps?.(material, i, j) ?? false,
      blocked: (kind, i, j) => {
        const entry = this.orderEntry(i, j);
        if (!entry || !this.mayChange(i, j) || standsOn(this.stationsNow, i, j) || this.helpedAt(i, j)) return true;
        if (this.forest?.blocksDigging(i, j, this.forestNow)) return true;
        if (kind !== 'dig') return false;
        const top = entry.site.top(i, j);
        return this.hand.gear.tools.hoe < ORE_TIER && ORES.has(top.material) && !top.loose;
      },
      trees: (i, j) => (this.mayChange(i, j) ? (this.place.wildOn?.(i, j) ?? []).filter(({ x, z }) => cutAt(this.wildCuts, x, z)?.[3] !== 0) : []),
    };
  }

  private digForOrder({ order, i, j, units }: OrderJob): boolean {
    const entry = this.orderEntry(i, j)!;
    const at = heapSpot(this.ordersNow.find((o) => o.id === order)!);
    // Vor dem Graben prüfen, ob der Haufen Platz hat: Verloren gehen darf nichts.
    let room = this.soilNow;
    for (const material of MATERIALS) {
      const next = changeSoil(room, at.i, at.j, material.id, 1);
      if (!next) return false;
      room = next;
    }
    const moved = entry.site.apply({ kind: 'dig', tick: this.tick, seq: this.nextSeq++, region: entry.site.region.id, i, j, units });
    if (moved.length === 0) return false;
    for (const [material, n] of moved) this.soilNow = changeSoil(this.soilNow, at.i, at.j, material, n)!;
    entry.done();
    this.uproot(i, j);
    return true;
  }

  private dumpForOrder({ i, j, units, from }: OrderJob): boolean {
    const entry = this.orderEntry(i, j)!;
    const [a, b, material] = from!;
    const moved = entry.site.apply({ kind: 'dump', tick: this.tick, seq: this.nextSeq++, region: entry.site.region.id, i, j, units, material });
    if (moved.length === 0) return false;
    this.soilNow = changeSoil(this.soilNow, a, b, material, -moved[0]![1])!;
    entry.done();
    return true;
  }

  /** Wie ein Schlag mit dem einfachen Beil; das Holz bleibt als Haufen am Stumpf liegen. */
  private fellForOrder({ x, z, species: said }: WildTree): boolean {
    const species = said ?? this.place.wildTree?.(x, z) ?? null;
    if (species === null) return false;
    const now = this.forestNow;
    const { wood, work } = WILD_WOOD[species];
    const done = (cutAt(this.wildCuts, x, z)?.[3] ?? 0) + TOOL_POWER.axe[0]!;
    if (done >= work) {
      const heaps = withHeap(freshHeaps(this.heapsNow, now), [x, z, WARE.wood, wood, now]);
      if (!heaps) return false;
      this.heapsNow = heaps;
    }
    this.wildNow = withCut(this.wildNow, x, z, now, done >= work ? 0 : done);
    this.count++;
    return true;
  }

  /** Erreichte Aufträge bleiben fertig, auch wenn sich der Boden später wieder ändert; erst wenn nichts mehr rutscht. */
  protected finishOrders(): void {
    if (this.sliding > 0) return;
    for (const order of this.ordersNow) {
      if (order.done || !orderProgress(order, this).done) continue;
      this.ordersNow = this.ordersNow.map((o) => (o.id === order.id ? { ...o, done: true, by: '' } : o));
      this.count++;
    }
  }

  /** Der ganze Stand zum Sichern, Boden und Beutel vom selben Takt. */
  snapshot(): Worksite {
    return {
      ...this.worksite,
      tick: this.tick,
      nextSeq: this.nextSeq,
      bag: this.hand.bag,
      credits: this.creditsNow,
      gear: this.hand.gear,
      stations: this.stationsNow,
      jobs: this.jobsNow,
      orders: this.ordersNow,
      soil: this.soilNow,
      wild: this.wildCuts,
      heaps: this.heaps,
      groves: this.worksite.groves.map((g) => (g === this.grove ? { ...g, state: this.forest!.state(), tick: this.forestNow } : g)),
      pits: [...this.states().map(({ pit, state, changes }) => ({ ...pit, columns: state.columns, sliding: state.sliding, stamp: { ...pit.stamp, revision: pit.stamp.revision + changes } })), ...this.foreign],
    };
  }

  cm(i: number, j: number): Cm {
    return (this.groundAtPoint(i, j)?.site ?? this.siteAt(i, j) ?? this.sharedAt(i, j) ?? this.place.base).cm(i, j);
  }

  surface(i: number, j: number): { material: MaterialId; loose: boolean } | null {
    return (this.siteAt(i, j) ?? this.sharedAt(i, j) ?? this.place.base).surface(i, j);
  }

  revision(tx: number, tz: number): number {
    return this.own.reduce((sum, { site }) => sum + site.revision(tx, tz), (this.shared ?? this.place.base).revision(tx, tz) + this.land.revision(tx, tz));
  }

  /** Kommen die Höhen dieser Kachel aus einer Grube oder dem gemeinsamen Berg? Gilt ab dem Öffnen, auch bei Fassung 0. */
  covers(tx: number, tz: number): boolean {
    return (this.siteAt(tx * TILE_CELLS, tz * TILE_CELLS) ?? this.sharedAt(tx * TILE_CELLS, tz * TILE_CELLS)) !== null;
  }

  /** Was andere seit dem letzten Aufruf am selben Werkort getan haben (nur in einer Gruppe). */
  takeOthers(): { who: string; deed: Deed }[] {
    return [];
  }

  /** Einmal je Bild; `dt` in Sekunden. */
  step(dt: number, input: WorkInput): Deed[] {
    const deeds = this.arrived;
    this.arrived = [];
    this.rest = Math.min(MAX_TICKS, this.rest + Math.max(0, dt) * TICKS_PER_SECOND);
    const held = input.dig || input.dump !== null;
    if (!held) {
      this.hand.strokeAt = -1;
      this.hand.told = false;
      this.hand.spent = false;
    } else if (this.hand.strokeAt < 0) this.hand.strokeAt = this.tick;
    for (; this.rest >= 1; this.rest--) {
      if (held && !this.hand.spent && this.tick >= this.hand.strokeAt) {
        this.hand.strokeAt = this.tick + STROKE_TICKS;
        this.stroke(input, deeds);
      }
      this.settle(deeds);
    }
    return deeds;
  }

  /** Ein Takt: Loses rutscht nach. */
  protected settle(deeds: Deed[]): void {
    for (const entry of this.own) {
      if (entry.site.waiting === 0) continue;
      const before = entry.site.slid;
      entry.site.slide();
      this.slidUnits += entry.site.slid - before;
      this.changed(entry);
    }
    this.settleLand();
    this.tick++;
    this.tellSlide(deeds);
  }

  private settleLand(): void {
    const { land } = this;
    if (land.waiting === 0) return;
    const pieces = this.pits.filter(({ pit }) => this.landed.has(pit.region.id));
    const revisions = (): number[] => pieces.map(({ pit: { region }, site }) => {
      let sum = 0;
      for (let b = 0; b < region.th; b++) for (let a = 0; a < region.tw; a++) sum += site.revision(region.tx + a, region.tz + b);
      return sum;
    });
    const before = revisions();
    const slid = land.slid;
    land.slide();
    this.slidUnits += land.slid - slid;
    revisions().forEach((now, n) => {
      if (now !== before[n]) this.changed(pieces[n]!);
    });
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

  protected stroke(input: WorkInput, deeds: Deed[]): void {
    const tell = (deed: Deed) => {
      if (!this.hand.told) deeds.push(deed);
      this.hand.told = true;
    };
    const refuse = (reason: Refusal) => tell({ kind: 'refused', reason });
    const { aim, feet, dump } = input;
    const digs = input.dig;
    if (digs && input.heap) {
      const deed = this.pick(input.heap, feet);
      if (deed?.kind === 'picked') deeds.push(deed);
      else if (deed) tell(deed);
      // Sonst grübe man gleich dort, wo der Haufen lag.
      this.hand.spent = true;
      return;
    }
    if (digs && input.tree?.wild) return this.chopWild(input.tree.wild, feet, tell, deeds);
    if (digs && input.tree) return this.chop(input.tree, feet, tell, deeds);
    if (!aim || !inReach(feet, aim)) return refuse('far');
    if (!digs && dump === 'sapling') return this.plant(aim, tell, deeds);
    if (this.shared && this.atShared(aim)) return digs ? this.digShared(this.shared, aim, tell) : refuse('shared');
    const have = typeof dump !== 'number' ? 0 : amountOf(this.hand.bag.materials, dump);
    if (digs && freeUnits(this.hand.bag) === 0) return tell({ kind: 'bagFull' });
    if (!digs && have === 0) return refuse('empty');
    const target = this.target(aim, feet, digs);
    if (typeof target === 'string') return refuse(target);

    const { entry, i, j } = target;
    const units = digs ? Math.min(entry.site.unitsFor(i, j, TOOL_POWER.hoe[this.hand.gear.tools.hoe]), freeUnits(this.hand.bag)) : Math.min(have, UNITS_PER_WARE);
    if (units === 0) return refuse('bounds');
    const command = { tick: this.tick, seq: this.nextSeq++, region: entry.site.region.id, i, j, units };
    const moved = entry.site.apply((digs ? { ...command, kind: 'dig' } : { ...command, kind: 'dump', material: dump as MaterialId }) satisfies TerrainCommand);
    if (moved.length === 0) return refuse('bounds');
    this.changed(entry);
    this.hand.told = false;
    if (digs) this.uproot(i, j);
    const before = this.hand.bag;
    this.hand.bag = digs ? putDug(before, moved) : changeMaterial(before, dump as MaterialId, -moved[0]![1]);
    for (const [material, n] of moved) {
      const wares = Math.abs(wholeWares(this.hand.bag, material) - wholeWares(before, material));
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
        if (inReach(feet, spot) && lies(i, j) && (!best || distance(spot, near) < distance(best, near))) best = spot;
      }
    }
    return best ?? near;
  }

  /** Gräbt am höchsten der fünf Punkte, an dem noch etwas liegt. In den Beutel kommt es erst mit der Antwort (`credit`). */
  private digShared(shared: SharedPit, aim: Spot, tell: (deed: Deed) => void): void {
    if (shared.waiting) {
      // Gleich im nächsten Takt wieder, sonst kostete jede Antwort einen ganzen Stich.
      this.hand.strokeAt = this.tick + 1;
      return;
    }
    const room = freeUnits(this.hand.bag);
    if (room === 0) return tell({ kind: 'bagFull' });
    const centre = nearestPoint(aim.x, aim.z);
    let best: { i: number; j: number } | null = null;
    let refusal: Refusal = 'cleared';
    for (const [di, dj] of AROUND) {
      const [i, j] = [centre.i + di, centre.j + dj];
      if (shared.above(i, j) <= 0) continue;
      const top = shared.top(i, j);
      if (this.hand.gear.tools.hoe < ORE_TIER && ORES.has(top.material) && !top.loose) refusal = 'hard';
      else if (!best || shared.cm(i, j) > shared.cm(best.i, best.j)) best = { i, j };
    }
    if (!best) return tell({ kind: 'refused', reason: refusal });
    if (shared.dig({ ...best, power: TOOL_POWER.hoe[this.hand.gear.tools.hoe], room })) this.sent = best;
    else tell({ kind: 'refused', reason: 'offline' });
  }

  private chop({ i, j }: { i: number; j: number }, feet: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const { forest, forestNow: now } = this;
    const tree = forest?.at(i, j, now);
    if (!forest || !tree || tree.stage < 2) return;
    if (distance({ x: i * CELL_M, z: j * CELL_M }, feet) > TREE_REACH_M) return tell({ kind: 'refused', reason: 'far' });
    if (this.helpedAt(i, j)) return tell({ kind: 'refused', reason: 'job' });
    // Vor dem ersten Schlag: Holz, das nicht in den Beutel passt, ginge verloren.
    if (freeUnits(this.hand.bag) < SPECIES[tree.species].wood * UNITS_PER_WARE) return tell({ kind: 'bagFull' });
    const { wood, felled } = forest.apply({ kind: 'chop', tick: now, seq: this.nextSeq++, region: forest.region.id, i, j, power: TOOL_POWER.axe[this.hand.gear.tools.axe] });
    this.count++;
    if (!felled) {
      deeds.push({ kind: 'chopped', i, j });
      return;
    }
    const saplings = SAPLINGS[felled.stage];
    this.hand.bag = changeWare(this.hand.bag, WARE.wood, wood);
    this.hand.gear = changeSaplings(this.hand.gear, felled.species, saplings);
    this.hand.spent = true;
    deeds.push({ kind: 'felled', i, j, species: felled.species, stage: felled.stage, wood, saplings });
  }

  private chopWild({ x, z, species: said }: WildTree, feet: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const now = this.forestNow;
    const species = said ?? this.place.wildTree?.(x, z) ?? null;
    const before = cutAt(this.wildCuts, x, z);
    if (species === null || before?.[3] === 0) return;
    const at = { x: x / 10, z: z / 10 };
    if (Math.sqrt((at.x - feet.x) ** 2 + (at.z - feet.z) ** 2) > TREE_REACH_M) return tell({ kind: 'refused', reason: 'far' });
    if (this.place.guarded?.(at.x, at.z)) return tell({ kind: 'refused', reason: 'kept' });
    const { wood, work, saplings } = WILD_WOOD[species];
    // Vor dem ersten Schlag, wie im Wäldchen.
    if (freeUnits(this.hand.bag) < wood * UNITS_PER_WARE) return tell({ kind: 'bagFull' });
    const done = (before?.[3] ?? 0) + TOOL_POWER.axe[this.hand.gear.tools.axe];
    const falls = done >= work;
    this.wildNow = withCut(this.wildNow, x, z, now, falls ? 0 : done);
    this.count++;
    if (!falls) {
      deeds.push({ kind: 'wildChopped', ...at });
      return;
    }
    this.hand.bag = changeWare(this.hand.bag, WARE.wood, wood);
    if (species !== 0) this.hand.gear = changeSaplings(this.hand.gear, species, saplings);
    this.hand.spent = true;
    deeds.push({ kind: 'wildFelled', ...at, species, wood, saplings });
  }

  private plant(aim: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const { forest, forestNow: now } = this;
    const { i, j } = nearestSlot(aim.x, aim.z);
    const species = this.wantedSapling(i, j) ?? nextSapling(this.hand.gear);
    if (!forest || species === null) return tell({ kind: 'refused', reason: 'empty' });
    if (this.helpedAt(i, j)) return tell({ kind: 'refused', reason: 'job' });
    if (this.railAt(i, j)) return tell({ kind: 'refused', reason: 'rail' });
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) if (standsOn(this.stationsNow, i + a, j + b)) return tell({ kind: 'refused', reason: 'station' });
    const refusal = forest.plantRefusal(i, j, now);
    if (refusal) return tell({ kind: 'refused', reason: refusal === 'edge' ? 'bounds' : refusal === 'taken' ? 'taken' : 'kept' });
    forest.apply({ kind: 'plant', tick: now, seq: this.nextSeq++, region: forest.region.id, i, j, species });
    this.hand.gear = changeSaplings(this.hand.gear, species, -1);
    this.count++;
    // Wer weiter hält, soll nicht hören, dass hier schon etwas wächst.
    this.hand.told = true;
    deeds.push({ kind: 'planted', i, j, species });
  }

  /** Auf dem Platz eines Auftrags kommt die Art dran, die dort gewünscht ist, wenn man sie hat. */
  private wantedSapling(i: number, j: number): SpeciesId | null {
    const id = this.jobAt.get(`${i},${j}`);
    const wish = id && this.jobSites.find(({ job }) => job.id === id)?.job.needs.find((n) => n.kind === 'trees')?.species;
    return ([1, 2] as const).find((s) => SPECIES[s].key === wish && saplingsOf(this.hand.gear, s) > 0) ?? null;
  }

  /** Stümpfe und Setzlinge gehen mit der Erde weg; Setzlinge kommen zurück zu den übrigen. */
  private uproot(i: number, j: number): void {
    const { forest, forestNow: now } = this;
    if (!forest) return;
    for (let b = j - 1; b <= j + 1; b++) {
      for (let a = i - 1; a <= i + 1; a++) {
        if (a % SLOT_CELLS !== 0 || b % SLOT_CELLS !== 0) continue;
        const young = forest.at(a, b, now);
        if (young?.stage === 1) this.hand.gear = changeSaplings(this.hand.gear, young.species, 1);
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
      if (this.railAt(i, j)) {
        refusal = 'rail';
        continue;
      }
      const entry = this.entryAt(i, j);
      if (!entry) {
        // Dort führt die Fabrik den Boden.
        if (this.groundAtPoint(i, j)) refusal = 'plot';
        continue;
      }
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
      if (digs && this.hand.gear.tools.hoe < ORE_TIER && ORES.has(top.material) && !top.loose) {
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

const newOrder = (id: string, targets: readonly OrderPoint[], { origin = 'manual', ref = '', walled = [], dumpMaterials = [] }: OrderExtras = {}): TerrainOrder =>
  ({ id, origin, ref, by: '', prio: 1, paused: false, done: false, dumpMaterials, targets, walled });

/** Dieselbe Liste, `n`-mal so viel. */
const times = (needs: readonly Need[], n: number): Need[] => needs.map((need) => ({ ...need, count: need.count * n })).filter(({ count }) => count > 0);

/** Gepflanzt wird die Art, von der man mehr hat; `null` = keine Setzlinge. */
export const nextSapling = (gear: Gear): SpeciesId | null =>
  ([1, 2] as const).reduce<SpeciesId | null>((best, s) => (saplingsOf(gear, s) > (best === null ? 0 : saplingsOf(gear, best)) ? s : best), null);

const wholeWares = (bag: Bag, material: MaterialId): number => Math.floor(amountOf(bag.materials, material) / UNITS_PER_WARE);
