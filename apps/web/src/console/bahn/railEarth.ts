/*
 * Erdbau der Bahn als Geländeauftrag (Paket B5): Aus einer Planung wird ein Auftrag, den die Arbeiter der Baustellen ausführen; ist
 * er fertig, entsteht das Gleis. Nur am eigenen Stand mit Graben daneben, nie in der gemeinsamen Stadt. Rein, ohne React und three.
 *
 * Gespeichert wird allein der Auftrag im Werkort. Planung und Gleis bleiben, wie sie sind, und finden ihn über eine Kennung, die
 * aus der Strecke gerechnet wird (`refOf`).
 */
import { isHandover } from '@brett-und-blatt/fabrik';
import { HALF_WIDTH, surveyTrack, type Alignment, type Site, type Survey, type Track } from '@brett-und-blatt/bahn';
import { lagerOrt } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { erreicht, type Ort } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Rail, RailPlan } from '@brett-und-blatt/fabrik-gelaende/rails';
import type { StoreRef, Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M, ORDER_STEP, ORDER_TOLERANCE, orderProgress, type LiveField, type OrderIssue, type OrderPoint, type TerrainOrder } from '@brett-und-blatt/gelaende';
import type { DigWork, OrderExtras, StandingRail } from '@brett-und-blatt/graben';
import { composeGround } from '../fabrikGelaende/ground';
import type { Runner } from '../fabrikGelaende/runner';
import { sound } from '../../lib/sound';
import { EARTH_LINES, GOODS_LINES } from './railGuide';
import { MAX_RAILS, blockedBy, earthwork, survey, trainTravel } from './railModel';
import type { RailGoods } from './railGoods';
import type { RailStore } from './railStore';

const CELL_CM = CELL_M * 100;
/** So weit (Meter) neben der geraden Linie kennt ein Vorschlag die Welt. */
const ALONG = 40;

/** Kennung einer Strecke: dieselben Punkte, dieselbe Kennung. Steht in Aufträgen im Werkort, darum nie ändern. */
export function refOf({ format, kind, points }: Track): string {
  const text = JSON.stringify([format, kind, points.map((p) => [p.x, p.z, p.y, p.radius ?? 0, p.build ?? '', p.rack === true ? 1 : 0])]);
  // Zwei FNV-Summen mit verschiedenem Anfang, zusammen 64 Bit.
  const parts = [0x811c9dc5, 0x9747b28c].map((start) => {
    let h = start;
    for (let n = 0; n < text.length; n++) h = Math.imul(h ^ text.charCodeAt(n), 0x01000193);
    return (h >>> 0).toString(16).padStart(8, '0');
  });
  return `gleis-${parts.join('')}`;
}

/** Rasterpunkte unter dem Gleis, `bridges`: auch unter Brücken. */
export function railPoints({ samples, legs }: Alignment, bridges: boolean): { i: number; j: number }[] {
  const found = new Map<string, { i: number; j: number }>();
  for (const s of samples) {
    if (!bridges && legs[s.leg]!.build === 'bridge') continue;
    for (let j = Math.ceil((s.z - HALF_WIDTH) / CELL_CM); j <= Math.floor((s.z + HALF_WIDTH) / CELL_CM); j++) {
      for (let i = Math.ceil((s.x - HALF_WIDTH) / CELL_CM); i <= Math.floor((s.x + HALF_WIDTH) / CELL_CM); i++) {
        if ((i * CELL_CM - s.x) ** 2 + (j * CELL_CM - s.z) ** 2 <= HALF_WIDTH * HALF_WIDTH) found.set(`${i},${j}`, { i: i + 0, j: j + 0 });
      }
    }
  }
  return [...found.values()];
}

/** Wie es um den Boden einer Planung steht. */
export interface EarthState {
  done: boolean;
  /** Punkte auf ihrer Höhe und alle. */
  level: number;
  points: number;
  /** Warum es nicht weitergeht; `null`: Die Arbeiter sind dran, oder der Boden ist fertig. */
  why: string | null;
}

const REASONS: Record<OrderIssue['kind'], string> = {
  blocked: EARTH_LINES.kept,
  steep: 'Der Hang ist hier zu steil, die Erde würde rutschen. Führ das Gleis woanders entlang.',
  overlap: 'Hier läuft schon ein anderer Auftrag im Gelände. Warte, bis er fertig ist.',
  'too-many-orders': 'Es sind schon zu viele Aufträge offen.',
  'too-many-points': 'So viel Boden auf einmal geht nicht. Nimm eine kürzere Strecke.',
  outside: EARTH_LINES.kept,
  edge: EARTH_LINES.kept,
  shape: EARTH_LINES.kept,
};

export class RailEarth {
  private rails: readonly Rail[] = [];
  private bed: ReadonlySet<string> | null = null;
  private readonly surveys = new WeakMap<Rail, Survey>();
  private above: readonly Survey[] = [];
  private readonly wanted = new WeakMap<Track, boolean>();
  private stalled = { key: '', why: new Map<string, string | null>() };

  /** Strecken, aus denen von selbst kein Gleis wurde; von Hand geht es weiter. */
  readonly failed = new Set<string>();

  /** `planned`: In dieser Welt gibt es Geländeaufträge. `shown`: der Boden, wie man ihn sieht. */
  constructor(private readonly works: Works, readonly work: DigWork, private readonly planned: boolean) {
    this.shown = this.ground = composeGround(work, works.field);
  }

  private readonly ground: LiveField;
  shown: LiveField;

  /** Führen Arbeiter den Erdbau aus? Sonst entsteht ein Gleis wie bisher sofort. */
  get ordering(): boolean {
    return this.planned && this.works.fuhrwerk !== null && this.works.erdarbeit !== null;
  }

  /**
   * Gleicht mit den Gleisen ab, die gerade stehen, und mit den fertigen Aufträgen; ohne Neues geschieht nichts. `visible`: Man
   * sieht die Gleise auch; sonst zählt nur, wessen Auftrag bleiben muss.
   */
  sync(rails: readonly Rail[], visible: boolean): void {
    const { work, works } = this;
    if (rails !== this.rails || work.railbed !== this.bed) {
      const surveys = rails.map((rail) => ({ rail, survey: this.surveyed(rail) }));
      const above = visible ? surveys.filter(({ rail }) => !this.finished(rail.track)).map((s) => s.survey) : [];
      // Ein neues Höhenfeld zeichnet die Welt ganz neu, darum nur, wenn sich etwas ändert.
      if (above.length !== this.above.length || above.some((s, n) => s !== this.above[n])) this.shown = earthwork(this.ground, above);
      this.above = above;
      this.rails = rails;
      work.rails = surveys.map(({ rail, survey: s }): StandingRail => ({
        ref: refOf(rail.track),
        points: visible && s.line ? [...railPoints(s.line, true), ...(above.includes(s) ? s.targets : [])] : [],
      }));
      this.bed = work.railbed;
    }
    for (const hill of works.hills) hill.keepRailbed(work.railbed);
  }

  /** Wie ohne Aufträge vermessen, damit alte Strecken genau so liegen wie bisher. */
  private surveyed(rail: Rail): Survey {
    let s = this.surveys.get(rail);
    if (!s) this.surveys.set(rail, (s = survey(this.works, rail.track)));
    return s;
  }

  private orderOf(track: Track): TerrainOrder | undefined {
    const ref = refOf(track);
    return this.work.orders.find((o) => o.origin === 'rail' && o.ref === ref);
  }

  /** Ist der Boden dieser Strecke wirklich gegraben? Dann braucht sie kein Erdprofil darüber. */
  finished(track: Track): boolean {
    return this.orderOf(track)?.done === true;
  }

  /** Darf hier das Gleis liegen? Ein Auftrag muss fertig sein; ohne ihn nur, wo es keinen braucht. */
  private bedded(track: Track): boolean {
    const order = this.orderOf(track);
    if (order || !this.ordering) return order?.done ?? true;
    // Ob es unter dem Gleis Boden zu halten gibt, ändert sich nicht.
    let wanted = this.wanted.get(track);
    if (wanted === undefined) this.wanted.set(track, (wanted = this.needed(surveyTrack(track, this.site))));
    return !wanted;
  }

  /** Ist alles da, was diese Planung zum Gleis macht? Mit `goods` auch das Material, sonst nur der bestellte Boden. */
  ready(plan: RailPlan, goods: RailGoods | null = null): boolean {
    if (!goods?.asks(plan)) return this.finished(plan.track);
    return goods.stateOf(plan)?.done === true && this.bedded(plan.track);
  }

  // ---------------------------------------------------------------- Planen

  /** Boden und Grenzen für `surveyTrack`: flacher als sonst, damit nichts rutscht, und nur, wo sich der Boden ändern lässt. */
  get site(): Site & { field: LiveField } {
    const built = blockedBy(this.works);
    return {
      field: this.shown,
      maxStep: ORDER_STEP,
      blocked: (i, j) => {
        if (built(i, j) || this.siteUnder(i, j)) return 'protected';
        // An Gleisen und Lagern zählt nur, was sich wirklich ändern müsste: Das prüft der Auftrag.
        if (this.work.mayChange(i, j) || this.work.railAt(i, j)) return null;
        const on = this.under(i, j);
        return on === 'store' ? null : on === 'house' ? 'protected' : 'water';
      },
    };
  }

  /**
   * Für „Weg vorschlagen“: Wege, Wasser und Häuser der Welt nur in der Nähe der geraden Linie, denn jede Stelle zum ersten Mal zu
   * fragen dauert. Was weiter draußen im Weg ist, meldet danach die Vermessung.
   */
  siteAlong(a: { x: number; z: number }, b: { x: number; z: number }): Site & { field: LiveField } {
    const { site } = this;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = dx * dx + dz * dz || 1;
    return {
      ...site,
      blocked: (i, j) => {
        const [x, z] = [i * CELL_M - a.x, j * CELL_M - a.z];
        const t = Math.max(0, Math.min(1, (x * dx + z * dz) / long));
        return (x - t * dx) ** 2 + (z - t * dz) ** 2 > ALONG * ALONG ? null : site.blocked!(i, j);
      },
    };
  }

  /** Baufeld südöstlich des Punkts, samt Platz; `null` neben den Bauflächen. */
  private cellAt(i: number, j: number): { hill: Hill; x: number; y: number } | null {
    for (const hill of this.works.hills) {
      const { corner, side } = hill.area;
      const [x, y] = [Math.floor(i * CELL_M - corner.x), Math.floor(j * CELL_M - corner.z)];
      if (x >= 0 && y >= 0 && x <= side && y <= side) return { hill, x, y };
    }
    return null;
  }

  private siteUnder(i: number, j: number): boolean {
    const at = this.cellAt(i, j);
    if (!at || at.hill.baustellen.length === 0) return false;
    const { side } = at.hill.area;
    return [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => {
      const [x, y] = [at.x + dx!, at.y + dy!];
      return x >= 0 && y >= 0 && x < side && y < side && at.hill.baustelleAt(y * side + x) !== null;
    });
  }

  /** Was hier den Boden festhält. Ein Haus hält ihn bis zum nächsten Rasterpunkt, also bis zu 2 m neben sich. */
  private under(i: number, j: number): 'house' | 'store' | null {
    const at = this.cellAt(i, j);
    if (!at) return null;
    const { site, area: { side } } = at.hill;
    let store = false;
    for (let y = Math.max(0, at.y - CELL_M); y < Math.min(side, at.y + CELL_M); y++) {
      for (let x = Math.max(0, at.x - CELL_M); x < Math.min(side, at.x + CELL_M); x++) {
        const cell = y * side + x;
        const owner = site.buildings.get(site.owner[cell]!);
        if (owner?.type.kind === 'store' && !isHandover(owner.type)) store = true;
        else if (owner || site.lanes[cell * 2] || site.lanes[cell * 2 + 1]) return 'house';
      }
    }
    return store ? 'store' : null;
  }

  /** Sollpunkte samt dem Boden unter dem Gleis, der schon stimmt: Auch den hält die Bahn danach. */
  private planOf(s: Survey): { targets: OrderPoint[]; extras: Pick<OrderExtras, 'walled'> } {
    const all = new Map<string, OrderPoint>(s.targets.map((t) => [`${t.i},${t.j}`, t]));
    for (const { i, j } of s.line ? railPoints(s.line, false) : []) if (!all.has(`${i},${j}`)) all.set(`${i},${j}`, { i, j, cm: this.shown.cm(i, j) });
    const targets = [...all.values()]
      .filter(({ i, j, cm }) => this.work.mayChange(i, j) || Math.abs(this.shown.cm(i, j) - cm) > ORDER_TOLERANCE)
      .sort((a, b) => a.j - b.j || a.i - b.i);
    // Auch der Boden direkt an der Mauer bleibt stehen.
    const walled = new Map<string, { i: number; j: number }>();
    for (const w of s.walled) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) walled.set(`${w.i + di},${w.j + dj}`, { i: w.i + di, j: w.j + dj });
    return { targets, extras: { walled: [...walled.values()] } };
  }

  /** Was gegen den Erdbau dieser Strecke spricht; `instead`: die Strecke, die sie ersetzt. */
  problems(s: Survey, instead?: Track): string[] {
    if (!s.line || s.issues.length > 0) return [];
    const { targets, extras } = this.planOf(s);
    const issues = this.work.orderIssues(targets, extras, instead && this.orderOf(instead)?.id);
    return [...new Set(issues.map((issue) => (issue.kind === 'blocked' && issue.reason === 'rail' ? EARTH_LINES.rail : REASONS[issue.kind])))];
  }

  /** Gibt es für diese Strecke Boden zu ebnen oder zu halten? Eine reine Brücke braucht keinen Auftrag. */
  needed(s: Survey): boolean {
    return this.planOf(s).targets.length > 0;
  }

  /** Gibt den Erdbau in Auftrag; `null` oder warum es nicht geht. `instead`: Dessen Auftrag geht vorher zurück. */
  start(track: Track, instead?: Track): string | null {
    if (this.orderOf(track)) return null;
    const s = surveyTrack(track, this.site);
    const [no] = this.problems(s, instead);
    if (no) return no;
    if (!s.line || s.issues.length > 0) return EARTH_LINES.kept;
    if (instead) this.drop(instead);
    const { targets, extras } = this.planOf(s);
    return this.work.giveOrder(targets, { ...extras, origin: 'rail', ref: refOf(track) }) ? null : EARTH_LINES.closed;
  }

  /** Nimmt den Auftrag einer Planung zurück. Der Boden bleibt, wie er gerade ist. */
  drop(track: Track): void {
    const order = this.orderOf(track);
    if (order) this.work.cancelOrder(order.id);
  }

  // ---------------------------------------------------------------- Fortschritt

  /** `null`: Für diese Planung gibt es keinen Auftrag. */
  stateOf(track: Track): EarthState | null {
    const order = this.orderOf(track);
    if (!order) return null;
    const { pointsDone, points } = orderProgress(order, this.work);
    return { done: order.done, level: pointsDone, points, why: order.done ? null : order.paused ? EARTH_LINES.paused : this.stall(order) };
  }

  private stall(order: TerrainOrder): string | null {
    const { work, works } = this;
    // Fuhrwerk und Aufträge gehören zum selben Stand; ohne Arbeiter ginge es nie weiter.
    if (!works.fuhrwerk) return EARTH_LINES.nobody;
    const key = `${work.changes},${this.homes().length}`;
    if (this.stalled.key !== key) this.stalled = { key, why: new Map() };
    const known = this.stalled.why.get(order.id);
    if (known !== undefined) return known;
    const next = work.nextOrderJob();
    const state = work.orderState(order.id);
    const why = next ? (this.within() ? null : EARTH_LINES.far)
      : state === 'no-material' ? EARTH_LINES.missing : state === 'no-destination' ? EARTH_LINES.spare : state === 'blocked' ? EARTH_LINES.stuck : null;
    this.stalled.why.set(order.id, why);
    return why;
  }

  /** Woher Arbeiter kommen; solange noch keine da sind, von jedem Platz. */
  private homes(): Ort[] {
    const { erdarbeit, hills } = this.works;
    const homes = new Map((erdarbeit?.arbeiter ?? []).map(({ heim }) => [`${heim.i},${heim.j}`, heim]));
    return homes.size > 0 ? [...homes.values()] : hills.map(({ area }) => lagerOrt(area));
  }

  /** Kommt jemand bis zu etwas, das zu tun ist? Dieselbe Reichweite wie in `erdarbeit.ts`. */
  private within(): boolean {
    const { work } = this;
    return this.homes().some((home) => {
      return work.nextOrderJob({ soil: work.soil.filter(([i, j]) => erreicht(home, { i, j })), free: (_, i, j) => erreicht(home, { i, j }) }) !== null;
    });
  }

  /** Die Lager einer Planung als Nummern der Plätze; `null`, wenn eines weg ist. */
  endsOf({ from, to }: RailPlan): { from: StoreRef; to: StoreRef } | null {
    const at = ({ site, id }: RailPlan['from']): StoreRef => ({ area: this.works.hills.findIndex((hill) => hill.site.id === site), id });
    const ends = { from: at(from), to: at(to) };
    return [ends.from, ends.to].every((ref) => ref.area >= 0 && this.works.store(ref)) ? ends : null;
  }

  /** Warum auf fertigem Boden noch kein Gleis liegt; `null`: Es fehlt nur die Wahl der Ware oder nichts. */
  waits(plan: RailPlan): string | null {
    if (this.rails.length >= MAX_RAILS) return EARTH_LINES.full;
    const ends = this.endsOf(plan);
    if (!ends) return EARTH_LINES.store;
    return this.works.waresAt(ends.from).length === 0 ? EARTH_LINES.empty : null;
  }

  /** Gibt es diese Strecke schon, als Gleis oder als andere Planung? */
  taken(track: Track, others: readonly RailPlan[]): boolean {
    const ref = refOf(track);
    return [...this.rails, ...others].some((other) => refOf(other.track) === ref);
  }

  /** Was Mats über Boden und Material zu sagen hat; `null`: nichts. Woran es hängt, geht vor. */
  line(plans: readonly RailPlan[], goods: RailGoods | null = null): string | null {
    const lines = plans.flatMap((plan): string[] => {
      const state = this.stateOf(plan.track);
      const load = goods?.stateOf(plan) ?? null;
      if (!state && !load) return [];
      if (this.ready(plan, goods)) return [this.waits(plan) ?? EARTH_LINES.choose];
      return [
        ...(state && !state.done ? [state.why ?? EARTH_LINES.working] : []),
        ...(load ? (load.done ? [] : [load.why ? GOODS_LINES.missing : GOODS_LINES.working]) : goods?.on ? [GOODS_LINES.order] : []),
      ];
    });
    return lines.find((line) => line !== EARTH_LINES.working && line !== GOODS_LINES.working) ?? lines[0] ?? null;
  }
}

/** Sind Boden und Material fertig, wird die Planung zum Gleis, sobald klar ist, was der Zug fährt: Es gibt nur eine Ware, oder sie wurde beim Bauen gewählt. */
export function layReady(runner: Runner, store: RailStore, earth: RailEarth, goods: RailGoods | null = null): void {
  if (runner.locked !== null) return;
  const { plans, editing } = store.get();
  const index = plans.findIndex((plan, n) => n !== editing && !earth.failed.has(refOf(plan.track)) && wareOf(runner.works, store, earth, goods, plan) !== null);
  if (index < 0) return;
  // Vorher vermerkt: Das Verlegen meldet sich bei allen, auch bei dem, der hier aufruft.
  const ref = refOf(plans[index]!.track);
  earth.failed.add(ref);
  if (layPlan(runner, store, earth, index, wareOf(runner.works, store, earth, goods, plans[index]!)!, goods)) earth.failed.delete(ref);
}

function wareOf(works: Works, store: RailStore, earth: RailEarth, goods: RailGoods | null, plan: RailPlan): number | null {
  if (!earth.ready(plan, goods) || earth.waits(plan) !== null) return null;
  const wares = works.waresAt(earth.endsOf(plan)!.from);
  const wish = store.wishes.get(refOf(plan.track));
  return wish !== undefined && wares.includes(wish) ? wish : wares.length === 1 ? wares[0]! : null;
}

export function layPlan(runner: Runner, store: RailStore, earth: RailEarth, index: number, ware: number, goods: RailGoods | null = null): boolean {
  const plan = store.get().plans[index];
  if (!plan || !earth.ready(plan, goods)) return false;
  const ends = earth.endsOf(plan);
  const line = survey(runner.works, plan.track).line;
  if (!ends || !line) return false;
  return runner.saveRail(ends.from, ends.to, ware, trainTravel(line), plan.track, (made, delivered) => {
    sound.play('aufbau-band');
    store.settle({ track: plan.track, ...ends, line: made, ...(delivered ? { delivered } : {}) }, index);
  }, goods?.orderOf(plan)?.id);
}
