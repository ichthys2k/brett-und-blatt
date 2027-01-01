/*
 * Alle Bauplätze zusammen (#2577, Etappen T3 und F2): eine Fabrik mit einem Werkort je Platz, „Zurück“ über alle und die Linien
 * zwischen ihren Lagern. Die Regeln der Linien stehen im Kern (`lines.ts`, `traffic.ts`); hier stehen nur Bedienung und Fahrzeit.
 * Rein, ohne three und DOM. Den Speicherstand baut `save.ts`.
 */
import { FAR_WARES } from './trade';
import { MAX_RAILS, type Rail } from './rails';
import type { Track } from '@brett-und-blatt/bahn';
import {
  BUILDING, BUILDINGS, RECIPES, VEHICLE_LOADS, WARES, applyFactoryCommand, createFactory, defaultRecipe, isBand, isHandover, lineSpec, lineState,
  type BuildingNode, type Edit, type Factory, type Route, type RouteSpec, type Site,
} from '@brett-und-blatt/fabrik';
import { travelTicks, type Alignment } from '@brett-und-blatt/bahn';
import { TILE_CELLS, heightAt } from '@brett-und-blatt/gelaende';
import type { Zug } from './echazwerk/zug';
import { FAR_SOURCES, HANG, Hill, TAL, exampleHill, fullHill, quarryRecipe, type Ground } from './hill';
import { voyage, type Voyage } from './river';
import { Builders, MAX_PLOTS, PLOTS_FULL, PLOTS_FULL_GROUP, areaOf, recordOf, taken, unpackGround, unpackRuns, type FoundMove } from './plots';
import { Shares } from './shares';
import { liftsLines } from './projects';
import type { Fuhrwerk, Waren } from './fuhren';
import type { CityPlan } from './railPlans';
import type { Erdarbeit } from './erdarbeit';
import { applyParts, crossingParts, otherEnds, weave, type Crossing } from './uebergabe';

/** Ein Lager, in das man selbst legt und aus dem Linien fahren; die Übergaben der Bänder gehören nicht dazu. */
const isStore = (b: BuildingNode): boolean => b.type.kind === 'store' && !isHandover(b.type);
/** Das Lager mit dieser Nummer, falls es steht. */
function storeAt(site: Site, id: number): BuildingNode | null {
  const b = site.buildings.get(id);
  return b && isStore(b) ? b : null;
}

/** Ein Lager auf einem der Bauplätze. */
export interface StoreRef {
  area: number;
  id: number;
}

/** Was man an einer Linie einstellt. */
export interface Draft {
  from: StoreRef;
  to: StoreRef;
  ware: number;
  vehicle: LineVehicle;
  count: number;
  /** Fahren mit dem, was da ist, statt auf eine volle Ladung zu warten. */
  partial: boolean;
}

export const LINE_VEHICLES = ['porter', 'donkey', 'ox-cart', 'barge', 'griffin'] as const;
export type LineVehicle = (typeof LINE_VEHICLES)[number];
export const vehicleOf = (key: LineVehicle) => VEHICLE_LOADS.find((v) => v.key === key)!;
export const MOST_VEHICLES = 12;
/** Tempo des Greifs in cm/s, in gerader Linie durch die Luft: Berge und Flüsse halten ihn nicht auf. */
export const GRIFFIN_SPEED = 2000;
/** Längste erlaubte Fahrzeit je Richtung: eine halbe Stunde. */
export const TRAVEL_MAX = 36_000;

const tileNumber = (tx: number, tz: number): number => (tx + 512) * 1024 + tz + 512;

/** Eine Linie, wie sie die Oberfläche zeigt. `area` ist der Platz, von dem sie ausgeht. */
export interface Line {
  area: number;
  id: number;
  route: Route;
  from: BuildingNode | null;
  to: BuildingNode | null;
  draft: Draft;
}

/**
 * Reine Fahrzeit zurück aus der Fahrzeit einer Linie, die das Laden schon enthält. `lineSpec` macht daraus wieder genau dieselbe
 * Zahl; ohne den Abzug käme das Laden ein zweites Mal dazu.
 */
export const wayTicks = (vehicle: LineVehicle, ticks: number): number =>
  Math.max(1, ticks - VEHICLE_LOADS.find((v) => v.key === vehicle)!.handling);

export class Works {
  /** Hang, Talplatz und danach die selbst angelegten Plätze in ihrer Reihenfolge. Die Liste wächst nur. */
  get hills(): readonly Hill[] {
    return this.all;
  }
  private readonly all: Hill[];
  /** Je Kachel der Platz, der dort den sichtbaren Boden führt. */
  private readonly tiles = new Map<number, Hill>();
  /** Auf welchen Plätzen die Umbauten lagen, jüngste zuletzt: „Zurück“ gilt über alle. Zuerst steht der, an dem gebaut wurde. */
  private readonly done: (readonly number[])[] = [];
  private readonly undone: (readonly number[])[] = [];

  /**
   * `tal`: der wiederhergestellte Talplatz aus derselben Fabrik; sonst wird er auf `tal` als Grund neu angelegt. `plots`: die
   * wiederhergestellten eigenen Plätze.
   */
  constructor(hang: Hill, tal: Ground | Hill, plots: readonly Hill[] = [], readonly builders = new Builders(), readonly shares = new Shares()) {
    this.all = [hang, tal instanceof Hill ? tal : new Hill(tal, TAL, hang.ort.factory), ...plots];
    for (const hill of this.all) this.lay(hill);
  }

  private lay(hill: Hill): void {
    hill.samples = () => this.samples;
    const { tx, tz, tw, th } = hill.area.region;
    for (let z = tz; z < tz + th; z++) for (let x = tx; x < tx + tw; x++) if (hill.field.covers(x, z)) this.tiles.set(tileNumber(x, z), hill);
  }

  /** Eigene Bahnen im gemeinsamen Stand. Allein bleibt die Liste leer; dort stehen sie auf dem Gerät. */
  rails: readonly Rail[] = [];

  /** Geplante Gleise einer gemeinsamen Stadt (`railPlans.ts`), sonst leer. */
  plans: readonly CityPlan[] = [];

  /** Arbeiter und ihre Fuhren (`baustellen.ts`). `null`: ohne Anlieferung, Häuser stehen sofort. */
  fuhrwerk: Fuhrwerk | null = null;

  /** Arbeiter an Geländeaufträgen, nur am eigenen Stand mit Graben daneben. Wird nie gesichert. */
  erdarbeit: Erdarbeit | null = null;

  /** Waren der Fernländer, von denen eine Probe da ist. */
  samples: readonly number[] = [];

  takeSample(ware: number): string | null {
    if (!FAR_WARES.includes(ware)) return 'Das gibt es hier nicht.';
    if (this.samples.includes(ware)) return 'Diese Probe hast du schon.';
    this.samples = FAR_WARES.filter((w) => w === ware || this.samples.includes(w));
    return null;
  }

  /** Linie und Gleis in einem; der Grund, wenn es nicht geht. */
  addRail(from: StoreRef, to: StoreRef, ware: number, travel: { there: number; back: number }, track: Track, delivered?: Waren): string | null {
    if (this.rails.length >= MAX_RAILS) return `Mehr als ${MAX_RAILS} Gleise gehen nicht.`;
    const line = this.saveRail(from, to, ware, travel);
    if (typeof line === 'string') return line;
    this.rails = [...this.rails, { track, from, to, line, ...(delivered ? { delivered } : {}) }];
    return null;
  }

  /** Liegt an dieser Kachel offenes Land zum Graben? Dort entsteht kein Platz; sonst ginge er darin auf. */
  nearOpenLand: (tx: number, tz: number) => boolean = () => false;

  /** Warum hier kein Platz mehr angelegt werden kann; `null`, wenn es geht. Was die Landschaft hergibt, sagt `areaAt`. */
  foreseeFound(tx: number, tz: number, group = false): string | null {
    const there = taken(this.all.map((hill) => hill.area), tx, tz);
    if (there) return `Hier ist schon ein Bauplatz: ${there.name}.`;
    if (this.nearOpenLand(tx, tz)) return 'Hier wird im Gelände gegraben. Such ein paar Schritte weiter.';
    return this.all.length >= 2 + MAX_PLOTS ? (group ? PLOTS_FULL_GROUP : PLOTS_FULL) : null;
  }

  /** Legt einen Platz an. Alles steht im Zug, nichts wird hier aus der Landschaft gerechnet. Zurück kommt `null` oder der Grund. */
  found(move: FoundMove, who = ''): string | null {
    const no = this.foreseeFound(move.tx, move.tz, who !== '');
    if (no) return no;
    const area = areaOf(recordOf(move, this.all.length - 2, who, this.all.map((hill) => hill.area.name)));
    const cells = area.side * area.side;
    const deposits = move.deposits.map(([ware, amount, limit, grow, rest, runs], n) => ({ id: n + 1, ware, amount, limit, grow, rest, cells: unpackRuns(runs, cells)! }));
    const hill = new Hill(this.all[0]!.ground, area, this.factory, undefined, { ground: unpackGround(move.ground)!, deposits });
    this.all.push(hill);
    this.lay(hill);
    return null;
  }

  get factory(): Factory {
    return this.hills[0]!.ort.factory;
  }

  build(area: number, zug: Zug): string | null {
    const ends = zug.art === 'abreissen' ? otherEnds(this.hills, area, zug.felder) : new Map<number, number[]>();
    const reason = this.hills[area]!.build(zug);
    if (reason !== null) return reason;
    for (const [other, felder] of ends) this.hills[other]!.build({ art: 'abreissen', felder });
    this.built([area, ...ends.keys()]);
    return null;
  }

  /** Zieht ein Band auf den Platz gegenüber: beide Übergaben und die Linie dazwischen entstehen von selbst. */
  cross(area: number, crossing: Crossing): string | null {
    const parts = crossingParts(this.hills, area, crossing);
    const reason = typeof parts === 'string' ? parts : applyParts(this.hills, parts);
    if (reason === null) this.built((parts as Exclude<typeof parts, string>).map((part) => part.area));
    return reason;
  }

  private built(areas: readonly number[]): void {
    this.done.push(areas);
    this.undone.length = 0;
    weave(this);
  }

  dig(area: number, cell: number): string | null {
    const reason = this.hills[area]!.digDitch(cell);
    if (reason === null) this.built([area]);
    return reason;
  }

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  undo(): string | null {
    return this.turn(this.done, this.undone, (hill) => hill.undo()) ?? null;
  }

  redo(): string | null {
    return this.turn(this.undone, this.done, (hill) => hill.redo()) ?? null;
  }

  /** Was „Zurück“ bzw. „Vor“ ändern würde, und auf welchem Platz. Übergaben auf anderen Plätzen kosten nichts und fehlen hier. */
  next(way: 'undo' | 'redo'): { area: number; edit: Edit } | null {
    const area = (way === 'undo' ? this.done : this.undone).at(-1)?.[0];
    if (area === undefined) return null;
    const { ort } = this.hills[area]!;
    const edit = way === 'undo' ? ort.gegen : ort.kommend;
    return edit && { area, edit };
  }

  private turn(from: (readonly number[])[], to: (readonly number[])[], act: (hill: Hill) => string | null): string | null {
    const areas = from.pop();
    if (!areas) return from === this.done ? 'Es gibt nichts zurückzunehmen.' : 'Es gibt nichts zu wiederholen.';
    const turned: number[] = [];
    let reason: string | null = null;
    for (const area of areas) {
      reason = act(this.hills[area]!);
      if (reason !== null) break;
      turned.push(area);
    }
    if (turned.length > 0) to.push(turned);
    weave(this);
    return reason;
  }

  /** Alle Werkorte rechnen in einer Fabrik; der Hang gräbt dabei seine Grube ab. */
  run(tick: number, budget?: number): void {
    const [first, ...others] = this.all;
    const before = Math.floor(first!.site.tick / 20);
    first!.run(tick, budget);
    if (Math.floor(first!.site.tick / 20) !== before) for (const hill of others) hill.follow();
  }

  skip(ticks: number): void {
    this.hills[0]!.skip(ticks);
  }

  // ---------------------------------------------------------------- Lager

  store(ref: StoreRef): BuildingNode | null {
    return storeAt(this.hills[ref.area]!.site, ref.id);
  }

  stores(): { ref: StoreRef; store: BuildingNode; name: string }[] {
    return this.hills.flatMap((hill, area) => [...hill.site.buildings.values()]
      .filter(isStore)
      .sort((a, b) => a.id - b.id)
      .map((store) => ({ ref: { area, id: store.id }, store, name: this.storeName({ area, id: store.id }) })));
  }

  /** „Hang: Stapelplatz 2“: je Platz und Art durchgezählt. */
  storeName({ area, id }: StoreRef): string {
    const hill = this.hills[area]!;
    const store = storeAt(hill.site, id);
    if (!store) return `${hill.area.name}: (abgerissen)`;
    const same = [...hill.site.buildings.values()].filter((b) => b.type.id === store.type.id && b.id <= id).length;
    return `${hill.area.name}: ${store.type.name} ${same}`;
  }

  /** Werkstätten, die der Träger dieses Halteplatzes bedient. */
  served(ref: StoreRef): number {
    return this.store(ref)?.near.length ?? 0;
  }

  /** Legt fest, welche Ware ein Lager annimmt, `-1` = alles. */
  sort({ area, id }: StoreRef, ware: number): string | null {
    // Die Ware eines Bands über den Rand steht an beiden Enden fest.
    const b = this.hills[area]!.site.buildings.get(id);
    if (b && isHandover(b.type)) return 'Das geht hier nicht.';
    const r = applyFactoryCommand(this.factory, { site: this.hills[area]!.site.id, command: { kind: 'configure', id, filter: ware < 0 ? null : ware } });
    return r.ok || r.reason === 'nothing' ? null : 'Das geht hier nicht.';
  }

  /** Stellt einen Steinbruch auf Abbau mit oder ohne Abraum um. */
  setSoil({ area, id }: StoreRef, soil: boolean): string | null {
    const r = applyFactoryCommand(this.factory, { site: this.hills[area]!.site.id, command: { kind: 'configure', id, recipe: quarryRecipe(soil) } });
    return r.ok || r.reason === 'nothing' ? null : 'Das geht hier nicht.';
  }

  /** Waren, die auf diesem Platz vorkommen: zuerst was im Lager liegt, dann was die Häuser dort herstellen. */
  waresAt(ref: StoreRef): number[] {
    const site = this.hills[ref.area]!.site;
    const store = storeAt(site, ref.id);
    const found = new Set<number>(store?.input.flatMap((n, ware) => (n > 0 ? [ware] : [])) ?? []);
    if (store && store.filter >= 0) found.add(store.filter);
    for (const b of site.buildings.values()) if (b.type.kind === 'machine') for (const [ware] of b.recipe?.outputs ?? []) found.add(ware);
    return [...found];
  }

  // ---------------------------------------------------------------- Linien

  /** Alle Linien, die man selbst einstellt. Die Bänder über Ränder stehen nicht darin (`uebergabe.ts`). */
  lines(): Line[] {
    return this.hills.flatMap((hill, area) => [...hill.site.routes.values()].filter((r) => !r.closed && !isBand(r)).map((route) => {
      const to = this.hills.findIndex((h) => h.site.id === route.to);
      const draft: Draft = {
        from: { area, id: route.from! }, to: { area: to, id: route.stop! }, ware: route.ware,
        vehicle: (VEHICLE_LOADS[(route.vehicle ?? 1) - 1]!.key) as LineVehicle, count: route.vehicles ?? 1, partial: route.partial === true,
      };
      return { area, id: route.id, route, from: this.store(draft.from), to: this.store(draft.to), draft };
    }));
  }

  /** Der Verlauf am Boden: gerade von Mitte zu Mitte, alle 2 m ein Punkt. Wege und Brücken kommen später (T2). */
  course(from: StoreRef, to: StoreRef, vehicle?: LineVehicle): Alignment {
    const points = (vehicle === 'barge' ? this.voyage(from, to)?.points : null) ?? [this.centre(from), this.centre(to)];
    const spots: { x: number; z: number; s: number }[] = [{ ...points[0]!, s: 0 }];
    let length = 0;
    for (let p = 1; p < points.length; p++) {
      const [a, b] = [points[p - 1]!, points[p]!];
      const part = Math.hypot(b.x - a.x, b.z - a.z);
      const count = Math.max(1, Math.ceil(part / 2));
      for (let i = 1; i <= count; i++) spots.push({ x: a.x + ((b.x - a.x) * i) / count, z: a.z + ((b.z - a.z) * i) / count, s: length + (part * i) / count });
      length += part;
    }
    const n = spots.length - 1;
    const samples = spots.map(({ x, z, s }) => ({ x: Math.round(x * 100), z: Math.round(z * 100), s: Math.round(s * 100), y: Math.round(this.heightAt(x, z) * 100), leg: 0 }));
    const rise = samples[n]!.y - samples[0]!.y;
    return { samples, legs: [{ from: 0, to: samples[n]!.s, length: samples[n]!.s, rise, grade: 0, build: 'ground', rack: false }], length: samples[n]!.s };
  }

  /** Höhe des Bodens in Metern, auf beiden Plätzen samt Gegrabenem. */
  heightAt(x: number, z: number): number {
    return heightAt(this.field, x, z);
  }

  /** Höhen aller Plätze und ringsum das Grundgelände. Dasselbe Ding, auch wenn ein Platz dazukommt. */
  readonly field: Hill['field'] = {
    cm: (i, j) => (this.tileOf(i, j)?.field ?? this.all[0]!.ground.base).cm(i, j),
    surface: (i, j) => this.tileOf(i, j)?.field.surface(i, j) ?? null,
    // Neben einem Platz zählt auch dessen Rand: Ein Auftrag kann ihn ändern, und die Nachbarkachel zeichnet die Naht mit.
    revision: (tx, tz) => this.tiles.get(tileNumber(tx, tz))?.field.revision(tx, tz) ?? this.all.reduce((sum, { area, dig }) => (area.keep ? sum : sum + dig.revision(tx, tz)), 0),
    covers: (tx, tz) => this.tiles.has(tileNumber(tx, tz)),
  };

  private tileOf(i: number, j: number): Hill | undefined {
    return this.tiles.get(tileNumber(Math.floor(i / TILE_CELLS), Math.floor(j / TILE_CELLS)));
  }

  centre({ area, id }: StoreRef): { x: number; z: number } {
    const hill = this.hills[area]!;
    const b = hill.site.buildings.get(id)!;
    const { corner, side } = hill.area;
    return { x: corner.x + (b.at % side) + b.type.width / 2, z: corner.z + Math.floor(b.at / side) + b.type.height / 2 };
  }

  /** Die Fahrt übers Wasser, wenn an beiden Enden ein Anleger steht. */
  voyage(from: StoreRef, to: StoreRef): Voyage | null {
    if ([from, to].some((ref) => this.store(ref)?.type.id !== BUILDING.landing)) return null;
    return voyage(this.centre(from), this.centre(to));
  }

  /** Ob an beiden Enden ein Greifenhorst steht. */
  roosts(from: StoreRef, to: StoreRef): boolean {
    return [from, to].every((ref) => this.store(ref)?.type.id === BUILDING['griffin-roost']);
  }

  /** Reine Fahrzeit hin und zurück in Takten; `null`, wenn es unterwegs zu steil ist oder ein Kahn nicht fahren kann. Der Träger geht den Weg des Esels, aber ein Viertel langsamer. */
  travel(from: StoreRef, to: StoreRef, vehicle: LineVehicle): { there: number; back: number } | null {
    if (vehicle === 'barge') {
      const way = this.voyage(from, to);
      return way && { there: way.there, back: way.back };
    }
    if (vehicle === 'griffin') {
      if (!this.roosts(from, to)) return null;
      const [a, b] = [this.centre(from), this.centre(to)];
      const ticks = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.z - a.z) * 2000) / GRIFFIN_SPEED));
      return { there: ticks, back: ticks };
    }
    const course = this.course(from, to);
    // Ein fertiger Lastenaufzug an einem der beiden Enden nimmt den Anstieg ab.
    if ([from, to].some(({ area }) => liftsLines(this.hills[area]!))) course.samples.forEach((p) => { p.y = 0; });
    const t = travelTicks(course, 'path', vehicle === 'porter' ? 'donkey' : vehicle);
    if (!t) return null;
    return vehicle === 'porter' ? { there: Math.ceil((t.there * 5) / 4), back: Math.ceil((t.back * 5) / 4) } : t;
  }

  /** Die Angaben für den Kern, oder was noch fehlt. `travel`: schon bekannte Fahrzeit (`shared/`). */
  spec(draft: Draft, travel?: { there: number; back: number }): RouteSpec | string {
    const { from, to } = draft;
    if (!this.store(from)) return 'Wähle ein Lager als Start.';
    if (!this.store(to)) return 'Wähle ein Lager als Ziel.';
    if (from.area === to.area) return 'Eine Linie führt auf einen anderen Platz. Auf demselben Platz helfen Bahnen und Träger.';
    if (!WARES[draft.ware]) return 'Wähle eine Ware.';
    const way = travel ?? this.travel(from, to, draft.vehicle);
    if (!way) return draft.vehicle === 'barge' ? 'Ein Kahn fährt nur von Anleger zu Anleger.' : draft.vehicle === 'griffin' ? 'Ein Greif fliegt nur von Horst zu Horst.' : 'Dazwischen ist es zu steil. Such ein anderes Ziel.';
    if (Math.max(way.there, way.back) > TRAVEL_MAX) return 'Das ist zu weit: Eine Fahrt würde länger als eine halbe Stunde dauern. Leg dazwischen einen Platz mit einem Lager an.';
    return lineSpec({
      to: this.hills[to.area]!.site.id, ware: draft.ware, vehicle: draft.vehicle, count: draft.count,
      travel: way, partial: draft.partial, from: from.id, stop: to.id,
    })!;
  }

  /** Legt eine Linie an oder stellt `old` um. Zurück kommt `null` oder der Grund. */
  saveLine(draft: Draft, old?: { area: number; id: number }, travel?: { there: number; back: number }): string | null {
    const spec = this.spec(draft, travel);
    if (typeof spec === 'string') return spec;
    const site = this.hills[draft.from.area]!.site.id;
    // Von einem anderen Platz aus gehört die Linie einem anderen Ort: alte entfernen, neue anlegen.
    const same = old !== undefined && old.area === draft.from.area;
    const r = applyFactoryCommand(this.factory, { site, command: same ? { kind: 'reroute', id: old.id, route: spec } : { kind: 'route', route: spec } });
    if (!r.ok) return 'Diese Linie geht nicht.';
    if (old && !same) this.removeLine(old);
    return null;
  }

  /**
   * Der Zug einer eigenen Bahn (D7): eine Linie wie die anderen, mit dem Fahrzeug „Zug“. `travel` kommt aus der abgesteckten
   * Strecke. Zurück kommt die Linie oder der Grund.
   */
  saveRail(from: StoreRef, to: StoreRef, ware: number, travel: { there: number; back: number }): { area: number; id: number } | string {
    if (!this.store(from) || !this.store(to) || from.area === to.area) return 'Die Bahn braucht ein Lager auf jedem Platz.';
    const site = this.hills[from.area]!.site;
    const spec = lineSpec({ to: this.hills[to.area]!.site.id, ware, vehicle: 'train', count: 1, travel, partial: true, from: from.id, stop: to.id });
    if (!spec) return 'Diese Linie geht nicht.';
    // Ein Zug lädt höchstens, was in das Lager passt.
    spec.capacity = Math.min(spec.capacity, this.store(from)!.type.capacity!, this.store(to)!.type.capacity!);
    const id = site.nextRoute;
    const r = applyFactoryCommand(this.factory, { site: site.id, command: { kind: 'route', route: spec } });
    return r.ok ? { area: from.area, id } : 'Diese Linie geht nicht.';
  }

  removeLine({ area, id }: { area: number; id: number }): void {
    this.rails = this.rails.filter((r) => r.line.area !== area || r.line.id !== id);
    applyFactoryCommand(this.factory, { site: this.hills[area]!.site.id, command: { kind: 'unroute', id } });
  }

  /** Waren je Minute, wenn immer genug da ist und am Ziel Platz bleibt. */
  perMinute(spec: RouteSpec): number {
    return ((spec.vehicles ?? 1) * spec.capacity * 1200) / (spec.travelTicks + (spec.backTicks ?? spec.travelTicks));
  }

  /** Wo es gerade eng ist, in Worten. */
  state(line: Line): { text: string; good: boolean } {
    const bad = (text: string) => ({ text, good: false });
    const ware = WARES[line.route.ware]!.name;
    if (!line.from) return bad('Am Start steht kein Lager mehr. Stell die Linie um oder entferne sie.');
    if (!line.to) return bad('Am Ziel steht kein Lager mehr. Stell die Linie um oder entferne sie.');
    if (line.to.filter >= 0 && line.to.filter !== line.route.ware) return bad(`Das Ziel nimmt nur ${WARES[line.to.filter]!.name} an.`);
    const [site, target] = [this.hills[line.area]!.site, this.hills[line.draft.to.area]!.site];
    switch (lineState(site, target, line.route)) {
      case 'goods': return bad(`Am Start fehlt ${ware}.`);
      case 'destination': return bad('Am Ziel ist kein Platz.');
      case 'vehicles': return line.route.docked < 1
        ? { text: 'Unterwegs. Mehr Fahrzeuge bringen mehr.', good: true }
        : { text: 'Läuft.', good: true };
    }
  }
}

export const number1 = (n: number): string => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Häuser, an denen eine Reichweite sichtbar wird. */
export const reachOf = (type: number): number | undefined => BUILDINGS[type]?.reach;

/** Was ein Haus zum Holen oder Bringen nimmt, für die Auswahl beim Sortieren. */
export const COMMON_WARES: readonly number[] = [...new Set((['quarry', 'stonemason', 'crusher', 'woodlot', 'sawmill', 'field', 'well', 'mill', 'kneading-room', 'oven'] as const)
  .flatMap((key) => RECIPES[defaultRecipe(BUILDING[key])]!.outputs.map(([ware]) => ware)))];

/** Was es im Gelände zu bauen gibt: nur Häuser, die schon eine Gestalt haben. */
export const HOUSES: readonly number[] = [...(['quarry', 'stonemason', 'crusher', 'undershot-wheel', 'shaft', 'stack-yard', 'warehouse', 'store', 'target', 'woodlot', 'sawmill', 'field', 'well', 'mill', 'kneading-room', 'oven', 'sorter', 'tip', 'trading-post', 'charcoal-pile', 'copper-works', 'foundry', 'rag-collector', 'paper-mill', 'print-shop', 'retort', 'ink-kitchen', 'flax-field', 'ropery', 'scaffold-works', 'pasture', 'spinning-room', 'loom', 'belt-maker', 'earth-loader', 'landing', 'griffin-roost', 'farm-field', 'hen-run', 'sheep-pen', 'goat-pen', 'cow-pen', 'field-plot', 'fence', 'ranch', 'pottery', 'kiln', 'brickworks', 'lime-kiln', 'mortar-hut', 'glassworks', 'ash-house', 'furnace', 'nail-forge', 'smithy', 'gear-forge', 'rolling-mill', 'wheelwright', 'carpentry', 'sleeper-works', 'tannery', 'book-press', 'dye-works', 'joinery', 'lathe', 'sewing-room', 'game-packer'] as const).map((key) => BUILDING[key]), ...FAR_SOURCES];

// ---------------------------------------------------------------- Fertige Fabriken

/** Die Beispielfabrik am Hang; unten im Tal wartet schon ein Steinmetz mit leerem Stapelplatz. */
export function exampleWorks(ground: Ground): Works {
  const works = new Works(exampleHill(ground), ground);
  const tal = works.hills[1]!;
  const put = (key: keyof typeof BUILDING, x: number, y: number): void => {
    const reason = tal.build({ art: 'haus', type: BUILDING[key], feld: y * TAL.side + x, ware: -1 });
    if (reason) throw new Error(`Talplatz: ${reason}`);
  };
  put('stack-yard', 22, 14);
  put('stonemason', 26, 14);
  return works;
}

export function fullWorks(ground: Ground): Works {
  return new Works(fullHill(ground), ground);
}

export { HANG, TAL };
