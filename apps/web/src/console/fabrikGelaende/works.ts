/*
 * Beide Bauplätze zusammen (#2577, Etappe T3): eine Fabrik mit zwei Werkorten, „Zurück“ über beide und die Linien zwischen
 * ihren Lagern. Die Regeln der Linien stehen im Kern (`lines.ts`, `traffic.ts`); hier stehen nur Bedienung und Fahrzeit.
 * Rein, ohne three und DOM. Den Speicherstand baut `save.ts`.
 */
import {
  BUILDING, BUILDINGS, RECIPES, VEHICLE_LOADS, WARES, applyFactoryCommand, createFactory, defaultRecipe, lineSpec, lineState,
  type BuildingNode, type Edit, type Factory, type Route, type RouteSpec, type Site,
} from '@brett-und-blatt/fabrik';
import { travelTicks, type Alignment } from '@brett-und-blatt/bahn';
import { heightAt } from '@brett-und-blatt/gelaende';
import type { Zug } from '../echazwerk/zug';
import { HANG, Hill, TAL, exampleHill, fullHill, quarryRecipe, type Ground } from './hill';

/** Das Lager mit dieser Nummer, falls es steht. */
function storeAt(site: Site, id: number): BuildingNode | null {
  const b = site.buildings.get(id);
  return b?.type.kind === 'store' ? b : null;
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

export const LINE_VEHICLES = ['porter', 'donkey', 'ox-cart'] as const;
export type LineVehicle = (typeof LINE_VEHICLES)[number];
export const vehicleOf = (key: LineVehicle) => VEHICLE_LOADS.find((v) => v.key === key)!;
export const MOST_VEHICLES = 12;

/** Eine Linie, wie sie die Oberfläche zeigt. `area` ist der Platz, von dem sie ausgeht. */
export interface Line {
  area: number;
  id: number;
  route: Route;
  from: BuildingNode | null;
  to: BuildingNode | null;
  draft: Draft;
}

export class Works {
  /** Oben der Hang, darunter der Talplatz. */
  readonly hills: readonly Hill[];
  /** In welchem Platz die Umbauten lagen, jüngste zuletzt: „Zurück“ gilt über beide. */
  private readonly done: number[] = [];
  private readonly undone: number[] = [];

  /** `tal`: der wiederhergestellte Talplatz aus derselben Fabrik; sonst wird er auf `tal` als Grund neu angelegt. */
  constructor(hang: Hill, tal: Ground | Hill) {
    this.hills = [hang, tal instanceof Hill ? tal : new Hill(tal, TAL, hang.ort.factory)];
  }

  get factory(): Factory {
    return this.hills[0]!.ort.factory;
  }

  build(area: number, zug: Zug): string | null {
    const reason = this.hills[area]!.build(zug);
    if (reason === null) {
      this.done.push(area);
      this.undone.length = 0;
    }
    return reason;
  }

  dig(area: number, cell: number): string | null {
    const reason = this.hills[area]!.digDitch(cell);
    if (reason === null) {
      this.done.push(area);
      this.undone.length = 0;
    }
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

  /** Was „Zurück“ bzw. „Vor“ ändern würde, und auf welchem Platz. */
  next(way: 'undo' | 'redo'): { area: number; edit: Edit } | null {
    const area = (way === 'undo' ? this.done : this.undone).at(-1);
    if (area === undefined) return null;
    const { ort } = this.hills[area]!;
    const edit = way === 'undo' ? ort.gegen : ort.kommend;
    return edit && { area, edit };
  }

  private turn(from: number[], to: number[], act: (hill: Hill) => string | null): string | null {
    const area = from.pop();
    if (area === undefined) return from === this.done ? 'Es gibt nichts zurückzunehmen.' : 'Es gibt nichts zu wiederholen.';
    const reason = act(this.hills[area]!);
    if (reason === null) to.push(area);
    return reason;
  }

  /** Beide Werkorte rechnen in einer Fabrik; der Hang gräbt dabei seine Grube ab. */
  run(tick: number, budget?: number): void {
    this.hills[0]!.run(tick, budget);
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
      .filter((b) => b.type.kind === 'store')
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

  lines(): Line[] {
    return this.hills.flatMap((hill, area) => [...hill.site.routes.values()].filter((r) => !r.closed).map((route) => {
      const to = this.hills.findIndex((h) => h.site.id === route.to);
      const draft: Draft = {
        from: { area, id: route.from! }, to: { area: to, id: route.stop! }, ware: route.ware,
        vehicle: (VEHICLE_LOADS[(route.vehicle ?? 1) - 1]!.key) as LineVehicle, count: route.vehicles ?? 1, partial: route.partial === true,
      };
      return { area, id: route.id, route, from: this.store(draft.from), to: this.store(draft.to), draft };
    }));
  }

  /** Der Verlauf am Boden: gerade von Mitte zu Mitte, alle 2 m ein Punkt. Wege und Brücken kommen später (T2). */
  course(from: StoreRef, to: StoreRef): Alignment {
    const [a, b] = [this.centre(from), this.centre(to)];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(length / 2));
    const samples = Array.from({ length: n + 1 }, (_, i) => {
      const [x, z] = [a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n];
      return { x: Math.round(x * 100), z: Math.round(z * 100), s: Math.round((length * 100 * i) / n), y: Math.round(this.heightAt(x, z) * 100), leg: 0 };
    });
    const rise = samples[n]!.y - samples[0]!.y;
    return { samples, legs: [{ from: 0, to: samples[n]!.s, length: samples[n]!.s, rise, grade: 0, build: 'ground', rack: false }], length: samples[n]!.s };
  }

  /** Höhe des Bodens in Metern, auf beiden Plätzen samt Gegrabenem. */
  heightAt(x: number, z: number): number {
    return heightAt(this.field, x, z);
  }

  /** Höhen beider Plätze und ringsum das Grundgelände. */
  get field(): Hill['field'] {
    const [hang, tal] = [this.hills[0]!.field, this.hills[1]!.field];
    const pick = (i: number, j: number): Hill['field'] => (tal.surface(i, j) ? tal : hang);
    return this.joined ??= {
      cm: (i, j) => pick(i, j).cm(i, j),
      surface: (i, j) => hang.surface(i, j) ?? tal.surface(i, j),
      revision: (tx, tz) => (tal.covers(tx, tz) ? tal : hang).revision(tx, tz),
      covers: (tx, tz) => hang.covers(tx, tz) || tal.covers(tx, tz),
    };
  }
  private joined: Hill['field'] | undefined;

  centre({ area, id }: StoreRef): { x: number; z: number } {
    const hill = this.hills[area]!;
    const b = hill.site.buildings.get(id)!;
    const { corner, side } = hill.area;
    return { x: corner.x + (b.at % side) + b.type.width / 2, z: corner.z + Math.floor(b.at / side) + b.type.height / 2 };
  }

  /** Reine Fahrzeit hin und zurück in Takten. Der Träger geht den Weg des Esels, aber ein Viertel langsamer. */
  travel(from: StoreRef, to: StoreRef, vehicle: LineVehicle): { there: number; back: number } {
    const t = travelTicks(this.course(from, to), 'path', vehicle === 'porter' ? 'donkey' : vehicle)!;
    return vehicle === 'porter' ? { there: Math.ceil((t.there * 5) / 4), back: Math.ceil((t.back * 5) / 4) } : t;
  }

  /** Die Angaben für den Kern, oder was noch fehlt. `travel`: schon bekannte Fahrzeit (`shared/`). */
  spec(draft: Draft, travel?: { there: number; back: number }): RouteSpec | string {
    const { from, to } = draft;
    if (!this.store(from)) return 'Wähle ein Lager als Start.';
    if (!this.store(to)) return 'Wähle ein Lager als Ziel.';
    if (from.area === to.area) return 'Eine Linie führt auf den anderen Platz. Auf demselben Platz helfen Bahnen und Träger.';
    if (!WARES[draft.ware]) return 'Wähle eine Ware.';
    return lineSpec({
      to: this.hills[to.area]!.site.id, ware: draft.ware, vehicle: draft.vehicle, count: draft.count,
      travel: travel ?? this.travel(from, to, draft.vehicle), partial: draft.partial, from: from.id, stop: to.id,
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
export const HOUSES: readonly number[] = (['quarry', 'stonemason', 'crusher', 'undershot-wheel', 'shaft', 'stack-yard', 'warehouse', 'store', 'target', 'woodlot', 'sawmill', 'field', 'well', 'mill', 'kneading-room', 'oven', 'sorter', 'tip'] as const).map((key) => BUILDING[key]);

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
