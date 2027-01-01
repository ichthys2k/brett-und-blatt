/**
 * Graben, Fällen und Bauen zu mehreren am selben Werkort. Jede Eingabe wird zu einem Handgriff in der gemeinsamen Reihe
 * (`@brett-und-blatt/werkort/live`); geändert wird erst, was von dort zurückkommt, auf allen Geräten gleich.
 */
import { WARES, type WareId } from '@brett-und-blatt/fabrik';
import { EMPTY_BAG, EMPTY_GEAR, disownHeaps, type Heap, type Pit, type Station, type StationKind, type Worksite } from '@brett-und-blatt/werkort';
import { HEIGHT_MAX, HEIGHT_MIN, MATERIALS, MAX_ORDER_POINTS, type TerrainOrder, MAX_ORDER_WORKERS } from '@brett-und-blatt/gelaende';
import { PLAN_STEP, planTargets, type PlanShape, DUMP_ONLY, dumpMaterialsOf } from './plan';
import type { Spot } from './aim';
import { LEAD, columnText, readColumn, readSoilKey, type Chronicle, type RestoreCommand, type RestoreStation } from './chronicle';
import type { Deed } from './deeds';
import { layAt } from './heaps';
import type { JobSite } from './jobs';
import { fieldsAhead, turnTo } from './stations';
import { UPGRADES, type Upgrade } from './tools';
import { WILD_WOOD, type WildSpecies } from './wild';
import { DigWork, STROKE_TICKS, TICKS_PER_SECOND, newHand, type Choice, type Hand, type WorkInput, type WorkPlace } from './work';

/** Stellen in ganzen Zentimetern: So rechnen alle Geräte mit derselben Zahl. */
type Cms = readonly [x: number, z: number];

export type DigCommand =
  | { k: 'dig'; aim: Cms | null; feet: Cms; tree?: readonly [i: number, j: number]; wild?: readonly [x: number, z: number, species: WildSpecies] }
  | { k: 'dump'; what: Choice; aim: Cms | null; feet: Cms }
  | { k: 'craft'; id: string; feet: Cms }
  | { k: 'put'; station: StationKind; i: number; j: number; turn: Station['turn'] }
  | { k: 'clear' | 'stoke' | 'unload'; i: number; j: number }
  | { k: 'bring' | 'finish'; job: string }
  /** Stelle in Dezimetern, wie im Stand. */
  | { k: 'drop'; ware: WareId; wares: number; x: number; z: number }
  | { k: 'pick'; ware: WareId; x: number; z: number; feet: Cms }
  /** Geländeauftrag: Alle rechnen die Sollpunkte selbst aus der Form. */
  | { k: 'order'; shape: PlanShape }
  | { k: 'orderChange'; id: string; paused?: boolean; prio?: 0 | 1 | 2; workers?: number }
  | { k: 'orderCancel'; id: string }
  /** Gilt nur, wenn der Server ihn als `LEAD` in die Reihe stellt. */
  | RestoreCommand
  | RestoreStation;

const cms = ({ x, z }: Spot): Cms => [Math.round(x * 100), Math.round(z * 100)];
const spot = ([x, z]: Cms): Spot => ({ x: x / 100, z: z / 100 });

const isInt = (v: unknown): v is number => Number.isSafeInteger(v);
const isPair = (v: unknown): boolean => Array.isArray(v) && v.length === 2 && v.every(isInt);

const isWild = (v: unknown): boolean => Array.isArray(v) && v.length === 3 && v.every(isInt) && Object.hasOwn(WILD_WOOD, v[2] as number);

const isWare = (v: unknown): boolean => isInt(v) && WARES[v] !== undefined;

const isStation = (c: Record<string, unknown>): boolean => (c.station === 'bench' || c.station === 'oven') && isInt(c.i) && isInt(c.j) && isInt(c.turn) && c.turn >= 0 && c.turn <= 3;

/** In der öffentlichen Stadt hat jede Person höchstens so viele offene Aufträge. */
export const MAX_ORDERS_EACH = 4;
const ORDER_ID = /^[a-z0-9-]{1,40}$/;
/** So oft wird in der gemeinsamen Reihe nachgesehen, ob ein Auftrag fertig ist (Takte). */
const FINISH_TICKS = 20;
/** So oft tun die Arbeiter der Stadt ihre Handgriffe an den Geländeaufträgen. */
const CREW_TICKS = TICKS_PER_SECOND;
/** So viele Arbeiter hat eine Stadt; jeder schafft je Sekunde einen Handgriff. */
const CITY_CREW = 4;
/** Weiter als so weit reicht keine Ecke, damit niemand mit riesigen Zahlen rechnen lässt. */
const GRID_MAX = 1_000_000;
const PERSON = /^[0-9a-f]{8}$/;

const isSpot = (v: unknown): boolean => {
  const { i, j } = (typeof v === 'object' && v !== null ? v : {}) as { i?: unknown; j?: unknown };
  return isInt(i) && isInt(j) && Math.abs(i) <= GRID_MAX && Math.abs(j) <= GRID_MAX;
};

const isShape = (v: unknown): boolean => {
  const s = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return (s.kind === 'flat' || s.kind === 'ramp' || s.kind === 'dig' || s.kind === 'dump') && isInt(s.step) && Math.abs(s.step) <= 20
    && (s.level === undefined || (isInt(s.level) && s.level * PLAN_STEP >= HEIGHT_MIN && s.level * PLAN_STEP <= HEIGHT_MAX)) && (s.only === undefined || (typeof s.only === 'string' && Object.hasOwn(DUMP_ONLY, s.only))) && isSpot(s.a) && isSpot(s.b)
    && Math.abs((s.a as { i: number }).i - (s.b as { i: number }).i) < MAX_ORDER_POINTS && Math.abs((s.a as { j: number }).j - (s.b as { j: number }).j) < MAX_ORDER_POINTS;
};

/** Handgriffe kommen von fremden Geräten; was hier nicht passt, übergehen alle gleichermaßen. */
export function isDigCommand(v: unknown): v is DigCommand {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  const placed = (c.aim === null || isPair(c.aim)) && isPair(c.feet);
  switch (c.k) {
    case 'dig':
      return placed && (c.tree === undefined || isPair(c.tree)) && (c.wild === undefined || isWild(c.wild));
    case 'dump':
      return placed && (c.what === 'sapling' || MATERIALS.some((m) => m.id === c.what));
    case 'craft':
      return isPair(c.feet) && UPGRADES.some((u) => u.id === c.id);
    case 'put':
      return isStation(c);
    case 'clear':
    case 'stoke':
    case 'unload':
      return isInt(c.i) && isInt(c.j);
    case 'bring':
    case 'finish':
      return typeof c.job === 'string';
    case 'drop':
      return isWare(c.ware) && isInt(c.wares) && c.wares > 0 && isInt(c.x) && isInt(c.z);
    case 'pick':
      return isWare(c.ware) && isInt(c.x) && isInt(c.z) && isPair(c.feet);
    case 'restoreStation':
      return isStation(c) && typeof c.stands === 'boolean';
    case 'order':
      return isShape(c.shape);
    case 'orderChange':
      return typeof c.id === 'string' && ORDER_ID.test(c.id) && (c.paused === undefined || typeof c.paused === 'boolean') && (c.prio === undefined || c.prio === 0 || c.prio === 1 || c.prio === 2)
        && (c.workers === undefined || (isInt(c.workers) && c.workers >= 0 && c.workers <= MAX_ORDER_WORKERS));
    case 'orderCancel':
      return typeof c.id === 'string' && ORDER_ID.test(c.id);
    case 'restore':
      return typeof c.region === 'string' && Array.isArray(c.columns) && c.columns.every((v: unknown) => Array.isArray(v) && v.length === 2 && isInt(v[0]) && v[0] >= 0 && (v[1] === null || typeof v[1] === 'string'));
    default:
      return false;
  }
}

function treeOf({ tree, wild }: { tree?: readonly [number, number]; wild?: readonly [number, number, WildSpecies] }): WorkInput['tree'] {
  if (wild) return { i: 0, j: 0, wild: { x: wild[0], z: wild[1], species: wild[2] } };
  return tree ? { i: tree[0], j: tree[1] } : null;
}

/** Uhrzeit der gemeinsamen Reihe in Millisekunden. */
export interface LiveClock {
  ms: number;
}

const isEmpty = ({ bag, gear }: Hand): boolean =>
  bag.materials.length === 0 && bag.wares.length === 0 && gear.saplings.length === 0 && gear.tools.hoe === 0 && gear.tools.axe === 0;

export class LiveDigWork extends DigWork {
  private readonly hands = new Map<string, Hand>();
  private others: { who: string; deed: Deed }[] = [];
  /** Takte seit dem Drücken bis zum nächsten Stich; `null` = Taste ist los. */
  private wait: number | null = null;
  private done = false;
  private told = false;
  private chronicle: Chronicle | null = null;
  /** Wo die Arbeiter der Stadt zuletzt Hand angelegt haben, nur zum Zeigen: gehört nicht zum Stand und ändert nichts am Rechnen. */
  crew: readonly { order: string; i: number; j: number }[] = [];
  /**
   * `all`: Abgelegtes liegt für alle da, der Stand merkt sich niemanden. `own`: Nur wer es hingelegt hat, hebt es auf; dafür steht
   * die Kennung am Haufen. `gone`: Abgelegtes ist weg.
   */
  heapRule: 'all' | 'own' | 'gone' = 'all';
  /**
   * Geländeaufträge: `none` in Gruppen (ihr Datenschutztext nennt sie nicht), `all` in Klassenstädten, `own` in der öffentlichen
   * Stadt, wo nur die Person selbst (und die Rücknahme) einen Auftrag anfasst.
   */
  orderRule: 'none' | 'all' | 'own' = 'none';

  constructor(worksite: Worksite, place: WorkPlace, private readonly clock: LiveClock, private readonly me: string, private readonly send: (command: DigCommand) => void) {
    super(worksite, { ...place, clock: () => clock.ms });
    for (const { member, bag, gear } of worksite.hands) this.hands.set(member, newHand({ bag, gear }));
    this.hand = this.handOf(me);
  }

  private handOf(who: string): Hand {
    let hand = this.hands.get(who);
    if (!hand) this.hands.set(who, (hand = newHand({ bag: EMPTY_BAG, gear: EMPTY_GEAR })));
    return hand;
  }

  /** Schreibt ab jetzt mit. Nur für den Server; der Stand hängt nicht davon ab. */
  follow(chronicle: Chronicle): void {
    this.chronicle = chronicle;
    for (const site of this.sites) chronicle.attach(site);
  }

  override open(pit: Pit): boolean {
    const opened = super.open(pit);
    if (opened) this.chronicle?.attach(this.sites.at(-1)!);
    return opened;
  }

  /** Der jetzige Wert eines Schlüssels aus dem Protokoll. */
  savedValue(key: string): string | null {
    const at = readSoilKey(key);
    return columnText((at && this.sites.find(({ region }) => region.id === at.region)?.saved(at.index)) ?? null);
  }

  /** Ein Takt der gemeinsamen Reihe; `ms` ist die Uhrzeit danach. */
  liveTick(ms: number): void {
    this.clock.ms = ms;
    this.chronicle?.acting(null, ms);
    this.settle(this.arrived);
    if (this.tick % CREW_TICKS === 0) this.labour();
    if (this.tick % FINISH_TICKS === 0 && this.ordersNow.some((o) => !o.done)) this.finishOrders();
    if (this.sliding === 0) this.chronicle?.still();
  }

  /**
   * Die Arbeiter der Stadt: je Aufruf ein Handgriff je Arbeiter, am dringendsten Auftrag zuerst und an keinem mehr, als er haben
   * darf. Alles hängt nur am gemeinsamen Stand, so rechnen Server
   * und alle Geräte dasselbe, ohne dass etwas dazu gesichert wird. Ins Protokoll kommt die Änderung unter der Kennung am Auftrag.
   */
  private labour(): void {
    const at: { order: string; i: number; j: number }[] = [];
    this.crew = at;
    if (this.orderRule === 'none' || !this.ordersNow.some((o) => !o.done && !o.paused)) return;
    const mine = this.hand;
    // Mit leeren Händen, nicht mit dem Werkzeug dessen, der gerade rechnet.
    this.hand = newHand({ bag: EMPTY_BAG, gear: EMPTY_GEAR });
    const used = new Map<string, number>();
    const full = new Set<string>();
    try {
      for (let n = 0; n < CITY_CREW; n++) {
        const job = this.nextOrderJob({ soil: this.soil, free: () => true, full });
        if (!job) return;
        const order = this.ordersNow.find((o) => o.id === job.order)!;
        this.chronicle?.acting(order.by || null, this.clock.ms);
        if (!this.workOrder(job)) return;
        at.push({ order: job.order, i: job.i, j: job.j });
        used.set(order.id, (used.get(order.id) ?? 0) + 1);
        if (used.get(order.id)! >= (order.workers ?? CITY_CREW)) full.add(order.id);
      }
    } finally {
      this.hand = mine;
      this.chronicle?.acting(null, this.clock.ms);
    }
  }

  /** Ein Handgriff aus der gemeinsamen Reihe, auch der eigene. */
  apply(who: string, command: DigCommand): void {
    this.chronicle?.acting(who, this.clock.ms);
    if (command.k === 'restore') {
      if (who === LEAD) this.restore(command.region, command.columns.map(([index, text]) => [index, text === null ? null : readColumn(text)]));
      return;
    }
    if (command.k === 'restoreStation') {
      if (who === LEAD) this.restoreStation(command);
      return;
    }
    if (command.k === 'order' || command.k === 'orderChange' || command.k === 'orderCancel') {
      this.applyOrder(who, command);
      return;
    }
    const mine = this.hand;
    this.hand = this.handOf(who);
    this.hand.told = false;
    const deeds: Deed[] = [];
    try {
      const deed = this.run(who, command, deeds);
      if (deed) deeds.push(deed);
    } finally {
      this.hand = mine;
    }
    for (const deed of deeds) {
      if (who !== this.me) this.others.push({ who, deed });
      else if (this.hears(deed)) this.arrived.push(deed);
    }
  }

  /** Abgelehntes hört man beim Halten nur einmal. */
  private hears(deed: Deed): boolean {
    if (deed.kind === 'felled' || deed.kind === 'wildFelled' || deed.kind === 'planted') this.done = deed.kind !== 'planted' || this.done;
    const refusal = deed.kind === 'refused' || deed.kind === 'bagFull';
    const quiet = refusal && this.told;
    this.told = refusal || deed.kind === 'planted';
    return !quiet;
  }

  private applyOrder(who: string, c: Extract<DigCommand, { k: 'order' | 'orderChange' | 'orderCancel' }>): void {
    if (this.orderRule === 'none') return;
    const by = PERSON.test(who) ? who : '';
    if (c.k === 'order') {
      if (this.orderRule === 'own' && this.ordersNow.filter((o) => !o.done && o.by === by).length >= MAX_ORDERS_EACH) return;
      const targets = planTargets(this, c.shape);
      // Ohne etwas zu tun wäre der Auftrag sofort fertig; so füllte niemand die Liste.
      if (!targets?.some(({ i, j, cm }) => this.cm(i, j) !== cm)) return;
      const before = this.ordersNow;
      this.ordersNow = before.filter((o) => !o.done);
      const order = super.giveOrder(targets, { dumpMaterials: dumpMaterialsOf(c.shape) });
      if (!order) {
        this.ordersNow = before;
        return;
      }
      // Die Nummer kommt nie wieder, sonst träfe eine Rücknahme einen fremden Auftrag.
      const id = `auftrag-${this.nextSeq++}`;
      this.ordersNow = this.ordersNow.map((o) => (o === order ? { ...o, id, by } : o));
      return;
    }
    const order = this.ordersNow.find((o) => o.id === c.id);
    if (!order || (who !== LEAD && !this.allows(order, who))) return;
    if (c.k === 'orderCancel') super.cancelOrder(order.id);
    else super.changeOrder(order.id, { ...(c.paused === undefined ? {} : { paused: c.paused }), ...(c.prio === undefined ? {} : { prio: c.prio }), ...(c.workers === undefined ? {} : { workers: c.workers }) });
  }

  private allows(order: TerrainOrder, who: string): boolean {
    return this.orderRule === 'all' || (this.orderRule === 'own' && order.by !== '' && order.by === who);
  }

  /** In der gemeinsamen Stadt bleibt jeder Auftrag, wie er gegeben wurde. */
  protected override yields(order: TerrainOrder): boolean {
    return this.orderRule === 'none' && super.yields(order);
  }

  override mayChangeOrder(order: TerrainOrder): boolean {
    return this.allows(order, this.me);
  }

  /** Abschicken; gebaut wird, sobald es in der Reihe steht. `false`: Hier lässt sich das nicht in Auftrag geben. */
  override givePlan(shape: PlanShape): boolean {
    const targets = planTargets(this, shape);
    if (this.orderRule === 'none' || !targets || !this.canOrder(targets)) return false;
    if (this.orderRule === 'own' && this.ordersNow.filter((o) => !o.done && o.by === this.me).length >= MAX_ORDERS_EACH) return false;
    this.send({ k: 'order', shape });
    return true;
  }

  override changeOrder(id: string, { paused, prio, workers }: Partial<Pick<TerrainOrder, 'paused' | 'prio' | 'workers'>>): void {
    this.send({ k: 'orderChange', id, ...(paused === undefined ? {} : { paused }), ...(prio === undefined ? {} : { prio }), ...(workers === undefined ? {} : { workers }) });
  }

  override cancelOrder(id: string): void {
    this.send({ k: 'orderCancel', id });
  }

  private run(who: string, c: Exclude<DigCommand, RestoreCommand | RestoreStation | { k: 'order' | 'orderChange' | 'orderCancel' }>, deeds: Deed[]): Deed | null | void {
    switch (c.k) {
      case 'dig':
      case 'dump':
        return this.stroke({
          dig: c.k === 'dig', dump: c.k === 'dump' ? c.what : null, aim: c.aim && spot(c.aim), feet: spot(c.feet),
          tree: c.k === 'dig' ? treeOf(c) : null,
        }, deeds);
      case 'craft':
        return super.craft(UPGRADES.find((u) => u.id === c.id)!, spot(c.feet));
      case 'put': {
        if (!this.affords(c.station)) return null;
        const refusal = this.fits(c);
        return refusal ? { kind: 'noRoom', reason: refusal } : this.put(c.station, { i: c.i, j: c.j, turn: c.turn });
      }
      case 'clear':
      case 'stoke':
      case 'unload': {
        const station = this.stations.find((s) => s.i === c.i && s.j === c.j);
        return station ? super[c.k](station) : null;
      }
      case 'bring':
      case 'finish': {
        const site = this.jobSites.find(({ job }) => job.id === c.job);
        return site ? super[c.k](site) : null;
      }
      case 'drop':
        return this.leavesHeaps ? this.lay(c.ware, c.wares, c.x, c.z, this.heapRule === 'own' ? who : undefined) : this.discard(c.ware, c.wares);
      case 'pick': {
        const heap = this.heaps.find((h) => h[0] === c.x && h[1] === c.z && h[2] === c.ware);
        return heap && this.isFor(heap, who) ? super.pick(heap, spot(c.feet)) : null;
      }
    }
  }

  /** Der Beutel von `who`, zum Bezahlen aus der gemeinsamen Reihe. */
  purseOf(who: string): { count(key: string): number; take(key: string, n: number): number; give(key: string, n: number): number } {
    const as = <T>(act: () => T): T => {
      const mine = this.hand;
      this.hand = this.handOf(who);
      try {
        return act();
      } finally {
        this.hand = mine;
      }
    };
    return { count: (key) => as(() => this.goods(key)), take: (key, n) => as(() => this.takeGoods(key, n)), give: (key, n) => as(() => this.giveGoods(key, n)) };
  }

  override get leavesHeaps(): boolean {
    return this.heapRule !== 'gone';
  }

  private isFor(heap: Heap, who: string): boolean {
    return heap[5] === undefined || heap[5] === who;
  }

  /** `who` hat die Gruppe verlassen: Beutel und Werkzeug gehen mit, Abgelegtes bleibt für alle liegen. */
  forget(who: string): void {
    this.hands.delete(who);
    // Öffentlich könnte sonst niemand den Auftrag mehr abbrechen; in der Klasse bleibt er ohne Kennung stehen.
    if (this.ordersNow.some((o) => o.by === who)) {
      this.ordersNow = this.orderRule === 'own' ? this.ordersNow.filter((o) => o.by !== who) : this.ordersNow.map((o) => (o.by === who ? { ...o, by: '' } : o));
      this.count++;
    }
    if (this.heapsNow.some((h) => h[5] === who)) this.heapsNow = disownHeaps(this.heapsNow, who);
  }

  /** Was die anderen seit dem letzten Aufruf getan haben, für Klang und Bild. Zählt nie für eigene Quests. */
  override takeOthers(): { who: string; deed: Deed }[] {
    const { others } = this;
    this.others = [];
    return others;
  }

  /** Einmal je Bild. Gerechnet wird hier nichts, das tut die gemeinsame Reihe. */
  override step(dt: number, input: WorkInput): Deed[] {
    const deeds = this.arrived;
    this.arrived = [];
    if (!input.dig && input.dump === null) {
      this.wait = null;
      this.done = false;
      this.told = false;
      return deeds;
    }
    this.wait = this.wait === null ? 0 : this.wait - Math.max(0, dt) * TICKS_PER_SECOND;
    if (this.wait > 0 || this.done) return deeds;
    this.wait = Math.max(0, this.wait + STROKE_TICKS);
    const at = { aim: input.aim && cms(input.aim), feet: cms(input.feet) };
    const wild = input.tree?.wild;
    if (input.dig && input.heap) {
      this.pick(input.heap, input.feet);
      this.done = true;
    } else if (input.dig && wild) {
      const species = this.place.wildTree?.(wild.x, wild.z) ?? null;
      if (species !== null) this.send({ k: 'dig', ...at, wild: [wild.x, wild.z, species] });
    } else if (input.dig) this.send({ k: 'dig', ...at, ...(input.tree ? { tree: [input.tree.i, input.tree.j] as const } : {}) });
    else this.send({ k: 'dump', what: input.dump!, ...at });
    return deeds;
  }

  // Bedienung: abschicken; die Tat meldet `step`, sobald sie in der Reihe steht.

  override craft(upgrade: Upgrade, feet: Spot): null {
    this.send({ k: 'craft', id: upgrade.id, feet: cms(feet) });
    return null;
  }

  /** Das Feld sucht schon dieses Gerät aus: Blickrichtungen rechnet nicht jeder Browser gleich. */
  override build(kind: StationKind, feet: Spot, yaw: number): Deed | null {
    if (!this.affords(kind)) return null;
    const refusals = [];
    for (const field of fieldsAhead(feet, yaw)) {
      const refusal = this.fits(field);
      if (refusal === null) {
        this.send({ k: 'put', station: kind, i: field.i, j: field.j, turn: turnTo(field, feet) });
        return null;
      }
      refusals.push(refusal);
    }
    return { kind: 'noRoom', reason: refusals.includes('steep') ? 'steep' : 'blocked' };
  }

  override clear({ i, j }: Station): null {
    this.send({ k: 'clear', i, j });
    return null;
  }

  override stoke({ i, j }: Station): null {
    this.send({ k: 'stoke', i, j });
    return null;
  }

  override unload({ i, j }: Station): null {
    this.send({ k: 'unload', i, j });
    return null;
  }

  override bring({ job }: JobSite): null {
    this.send({ k: 'bring', job: job.id });
    return null;
  }

  override finish({ job }: JobSite): null {
    this.send({ k: 'finish', job: job.id });
    return null;
  }

  override mayPick(heap: Heap): boolean {
    return this.isFor(heap, this.me);
  }

  /** Die Stelle sucht dieses Gerät aus, wie bei `build`. */
  override drop(ware: WareId, wares: number, feet: Spot, yaw: number): null {
    const at = layAt(this.heaps.filter((h) => this.mayPick(h)), this.heaps, ware, feet, yaw);
    this.send({ k: 'drop', ware, wares, ...at });
    return null;
  }

  override pick([x, z, ware]: Parameters<DigWork['pick']>[0], feet: Spot): null {
    this.send({ k: 'pick', x, z, ware, feet: cms(feet) });
    return null;
  }

  /** Beutel je Person; wer nichts hat, steht nicht darin, sonst hinge der Stand davon ab, welches Gerät ihn schreibt. */
  override snapshot(): Worksite {
    const hands = [...this.hands].filter(([, hand]) => !isEmpty(hand)).map(([member, { bag, gear }]) => ({ member, bag, gear }));
    return { ...super.snapshot(), bag: this.worksite.bag, gear: this.worksite.gear, hands: hands.sort((a, b) => (a.member < b.member ? -1 : 1)) };
  }
}
