/*
 * Die Fabrik im Gelände (#2577, Etappe D4, erster Teil): ein Werkort des Rechenkerns auf einem Stück echter Mutschelbacher Höhen.
 * Ebnet beim Bauen den Boden, hält beides gleich (Gelände in Punkten zu 2 m, Baufelder zu 1 m) und gräbt ab, was Steinbrüche
 * fördern. Rutschen lässt sie nichts: Neben Gebautem bliebe es ohnehin aus (Schutzstreifen), und freies Graben gibt es hier noch nicht.
 * Rein, ohne three und DOM. Den Speicherstand baut `save.ts`.
 */
import type { OrderGround } from '@brett-und-blatt/graben';
import { ANIMAL_WORDS, isYard, settleYards, yards } from './farms';
import type { Project } from './projects';
import type { Baustelle } from './baustellen';
import { aufSchauplatz } from '@brett-und-blatt/world-mutschelbach/schauplaetze';
import { riverSpot } from './river';
import { NO_SAMPLE, needsSample, tradeRecipe, tradeWare } from './trade';
import {
  BUILDING, BUILDINGS, HANG_SITE, MAX_RISE, MAX_UNEVEN, RECIPES, TAL_SITE, WARE, WARES, WORK_SITES, applyCommand, canClimb, changeDeposit, checkEdit, createFactory, createSite, defaultRecipe, depositTrouble, heightsFrom,
  isHeap, laneDir, levelOf, loadOf, neighbour, putDeposit, removeDeposit, siteOf, tipTrouble, type BuildingNode, type Deposit, type DepositSpec, type Edit, type Factory, type Plot, type Site, type TerrainSite,
} from '@brett-und-blatt/fabrik';
import { beltEdit, planBelt, plotAfter, shortestPath, wayBlocked } from '@brett-und-blatt/fabrik/plan';
import { CHAIN_HEIGHT, CHAIN_WIDTH, buildChain } from '@brett-und-blatt/fabrik/testing';
import { CELL_M, DigSite, TILE_CELLS, UNITS_PER_WARE, freezeGround, heapCapacity, heapRise, inRegion, regionIndex, toWares, type Cm, type FrozenGround, type HeightField, type LiveField, type MaterialId, type Region, type SiteState, type Strata } from '@brett-und-blatt/gelaende';
import { Ort } from './echazwerk/ort';
import type { Bau } from './echazwerk/protokoll';
import { GRUENDE, aenderungFuer, wasEsTut, type BauSpec, type Zug } from './echazwerk/zug';
import type { PlotRecord } from './plots';
import { Regrowth } from './regrow';
import { mixedBy } from './uebergabe';

/** Gebiet eines Platzes; `owner` setzt beim Sichern der Werkort. */
function regionOf({ region, tx, tz, tw, th }: TerrainSite): Region {
  return { id: region, layer: 'group', owner: 'probe', tx, tz, tw, th };
}

/** Kalkhang auf der Alb, 2 × 2 Kacheln, ohne Wege und Häuser: 76 bis 99 m hoch, höchstens 41 cm Höhe je 2 m. Der frühere Hang ist in der neuen Landschaft Hochfläche. */
export const REGION: Region = regionOf(HANG_SITE);
/** Erster Geländepunkt der Baufläche. Die äußersten Punkte des Gebiets sind fest, darum bleibt ringsum ein Streifen frei. */
export const ORIGIN = { i: REGION.tx * TILE_CELLS + 2, j: REGION.tz * TILE_CELLS + 2 } as const;
export const SIDE = HANG_SITE.side;
/** Ecke der Baufläche in Metern der Welt. */
export const CORNER = { x: ORIGIN.i * CELL_M, z: ORIGIN.j * CELL_M } as const;

/** Quellen, die es nur auf selbst angelegten Plätzen gibt: Am Hang und im Tal liegt kein Vorkommen für sie. */
/** So viele Felder darf ein Anleger vom Wasser entfernt stehen. */
const SHORE = 4;
export const NO_RIVER = 'Ein Anleger steht am Ufer von Neckar, Echaz oder Erms.';

export const FAR_SOURCES: readonly number[] = (['clay-pit', 'gravel-bank', 'sand-pit', 'ore-mine', 'shale-quarry', 'salt-spring'] as const).map((key) => BUILDING[key]);

export const SPEC: BauSpec = {
  ...WORK_SITES[0]!, id: HANG_SITE.id, key: 'fabrik-gelaende', name: 'Fabrik im Gelände', width: SIDE, height: SIDE, blocked: [], charged: false, maxMachines: 400,
  mined: [WARE.limestone], gesperrt: [BUILDING['hill-pasture'], ...FAR_SOURCES],
  // Die Quelle unterhalb der Grube (D6): Von hier holt sich ein Graben sein Wasser.
  streams: [{ cells: [51 * SIDE + 48], flow: 8 }],
};

/** Der kleine zweite Bauplatz weiter unten am Hang, eine Kachel (64 m) groß. Linien verbinden ihn mit dem Hang. */
export const TAL_REGION: Region = regionOf(TAL_SITE);
export const TAL_SPEC: BauSpec = { ...SPEC, id: TAL_SITE.id, key: 'fabrik-gelaende-tal', name: 'Talplatz', width: TAL_SITE.side, height: TAL_SITE.side, maxMachines: 100, streams: [] };

/** Ein Bauplatz: ein Werkort des Kerns auf seinem Stück Gelände. */
export interface Area {
  name: string;
  region: Region;
  /** Erster Geländepunkt der Baufläche. */
  origin: { i: number; j: number };
  /** Kantenlänge in Baufeldern. */
  side: number;
  /** Ecke der Baufläche in Metern der Welt. */
  corner: { x: number; z: number };
  spec: BauSpec;
  /** Die Grube am Hang: Ihr Boden wird mit der Förderung abgegraben. */
  pit: boolean;
  /**
   * Gemeinsamer Abbauberg oder eigenes Grabungsgebiet: Der sichtbare Boden bleibt, wie er ist. Häuser stehen auf einem Sockel in
   * Höhe der höchsten Stelle darunter; Gräben, Halden und Ebnen gibt es nicht.
   */
  keep?: boolean;
  /** Nur bei selbst angelegten Plätzen: was von ihnen im Stand steht. */
  plot?: PlotRecord;
}

export const HANG: Area = { name: 'Hang', region: REGION, origin: ORIGIN, side: SIDE, corner: CORNER, spec: SPEC, pit: true };
const talOrigin = { i: TAL_REGION.tx * TILE_CELLS + 2, j: TAL_REGION.tz * TILE_CELLS + 2 };
export const TAL: Area = {
  name: 'Talplatz', region: TAL_REGION, origin: talOrigin, side: TAL_SPEC.width, corner: { x: talOrigin.i * CELL_M, z: talOrigin.j * CELL_M }, spec: TAL_SPEC, pit: false,
};

/** Das Vorkommen in Punkten der Baufläche: Hier liegt der Kalk schon frei. */
const PIT = { a: 20, b: 11, w: 11, h: 9 } as const;
export const PIT_ID = 1;
const LIMESTONE: MaterialId = 4;
const SOIL: MaterialId = 1;
const QUARTZ_SAND: MaterialId = 7;
/** Oberboden und Lehm über dem Kalk. */
const COVER: Cm = 140;
/** So tief wird insgesamt gegraben, vom flachen Rand nach innen in Bänken. */
const PIT_DEPTH: Cm = 1_100;
const PIT_RIM: Cm = 60;
const BENCH: Cm = 240;
/** Böschung neben einem geebneten Platz je Punkt (2 m); eine Bahn schafft 100. */
const RAMP: Cm = 80;
const RAMP_POINTS = 5;
/** So viel darf das Ebnen einen Punkt heben oder senken. */
export const MAX_CUT: Cm = 200;

/** So hoch darf ein Sockel höchstens werden, wo der Boden bleibt. */
const MAX_PLINTH: Cm = 150;
const ON_RAIL = 'Hier liegt dein Gleis. Der Boden darunter bleibt, wie er ist. Such eine Stelle daneben oder bau das Gleis erst ab.';
const ON_PLAYGROUND = 'Hier ist ein Platz zum Spielen. Bau daneben.';
const KEEP_GROUND = 'Hier graben Leute von Hand. Darum lässt die Fabrik den Boden, wie er ist.';

export interface Ground {
  base: HeightField;
  strata: Strata;
}

/** Was vom Boden eines Platzes in den Spielstand geht: die festgeschriebenen Höhen und alles, was davon abweicht. */
export interface PitState {
  ground: FrozenGround;
  columns: SiteState['columns'];
  /** Nur beim Wiederherstellen: so viele Waren sind davon schon abgegraben, falls die Fabrik inzwischen weiter gefördert hat. */
  mined?: number;
}

/** Ein neuer Platz: Höhen und Vorkommen aus dem Zug, der ihn anlegt. */
export interface FreshPlot {
  ground: FrozenGround;
  deposits: readonly DepositSpec[];
}

/** Was mit dem Boden geschähe: neue Höhe je Punkt. */
interface Grade {
  level: Cm;
  points: Map<number, Cm>;
}

export type Trouble = 'blocked' | 'starved' | 'missing' | 'empty' | 'full' | 'noheap' | 'dry';

export const INTAKE_KEEP = 'Hier entspringt die Quelle. Bau daneben.';
/** So weit darf der Boden vom Wasserspiegel abweichen, damit dort noch ein Graben geht (er wird eben gegraben). */
const DITCH_REACH: Cm = 120;

export const isWheel = (b: BuildingNode): boolean => b.type.drive?.source === 'stream';

/** Ein Graben, wie er gegraben würde: die neuen Felder und die Höhen der Geländepunkte danach. */
export interface Ditch {
  cells: number[];
  points: Map<number, Cm>;
}

/** Flächen, die sich als Halde markieren lassen, in Geländeschritten zu 2 m je Seite. */
export const HEAP_SIZES = [
  { points: 4, name: 'Klein (8 × 8 m)' },
  { points: 6, name: 'Mittel (12 × 12 m)' },
  { points: 10, name: 'Groß (20 × 20 m)' },
] as const;
/** Für eine Halde darf mehr abgetragen werden als für ein Haus: Sie braucht ebenen Grund. */
const HEAP_CUT: Cm = 600;
export const HEAP_KEEP = 'Hier liegt eine Halde. Auf ihr wird nicht gebaut.';
export const HEAP_FILLED = 'Auf der Halde liegt Erde. Stell einen Erdlader an ihren Rand: Er lädt sie auf eine Bahn, etwa zur Kippe einer anderen Halde. Erst die leere Halde lässt sich entfernen.';
export const SITE_KEEP = 'Hier ist eine Baustelle. Bau daneben oder reiß sie ab.';
const SITE_UNDO = 'Das geht nicht zurück: Dort ist jetzt eine Baustelle. Reiß sie zuerst ab.';
const HEAP_UNDO = 'Das geht nicht zurück: Dort liegt jetzt eine Halde. Entferne sie zuerst, solange sie leer ist.';

/** Eine Halde: Vorkommen aus Erde. Gespeichert werden nur seine Felder und die Menge; die Form folgt daraus. */
export interface Heap {
  id: number;
  /** Ecke oben links und Kantenlängen in Baufeldern. */
  x: number;
  y: number;
  width: number;
  height: number;
  amount: number;
  limit: number;
}

/** Steinbruch mit oder ohne Abraum. Ohne ist die Vorgabe. */
export const quarryRecipe = (soil: boolean): number =>
  (soil ? RECIPES.findIndex((r) => r.building === BUILDING.quarry && r.spoil !== undefined) : defaultRecipe(BUILDING.quarry));
/** Die Erzgrube auf Kupfer (V3). */
const COPPER_MINE = RECIPES.findIndex((r) => r.building === BUILDING['ore-mine'] && !r.retired && r.outputs[0]![0] === WARE['copper-ore']);
export const givesSoil = (b: BuildingNode): boolean => b.recipe?.spoil !== undefined;

export class Hill {
  ort: Ort;
  readonly dig: DigSite;
  /** Die beim Erschließen festgeschriebenen Höhen. */
  private readonly frozen: FrozenGround;
  /** Höhen des Gebiets und ringsum das Grundgelände. */
  readonly field: LiveField;
  /** Proben aus den Fernländern; `Works` setzt sie, sie gelten auf allen Plätzen. */
  samples: () => readonly number[] = () => [];
  /** Großprojekt auf diesem Platz (`projects.ts`). */
  project: Project | null = null;
  /** Häuser, für die noch Material kommt, in der Reihenfolge, in der sie gesetzt wurden (`baustellen.ts`). Ihre Felder sind gesperrt. */
  baustellen: readonly Baustelle[] = [];
  /** Steigt mit jeder Änderung am Boden der Baufläche. */
  groundVersion = 0;
  private seq = 0;
  private dug = 0;
  private order: number[] = [];
  private readonly floor = new Map<number, Cm>();
  private drawn: Bau | null = null;
  /** Eingeebnetes wächst wieder zu; nur fürs Aussehen. */
  private regrowth: Regrowth | null = null;
  /** Merkt sich `keptPoints` bis zum nächsten Umbau. */
  private kept: Uint8Array | null = null;

  /** Punkte je Zeile der Baufläche. */
  private readonly wide: number;

  /**
   * Mit `factory` kommt der Platz als weiterer Werkort dazu; dann rechnet eine Fabrik beide. Mit `saved` wird er aus einem
   * Spielstand wiederhergestellt: Dann steht er schon in `factory`, samt Vorkommen und Höhen.
   */
  constructor(readonly ground: Ground, readonly area: Area = HANG, factory?: Factory, saved?: PitState, fresh?: FreshPlot) {
    const { region } = area;
    this.wide = area.side / CELL_M + 1;
    this.frozen = saved?.ground ?? fresh?.ground ?? freezeGround(region, (x, z) => ground.base.cm(x / CELL_M, z / CELL_M) / 100);
    this.dig = new DigSite(region, this.frozen, ground.strata, saved && { columns: saved.columns, sliding: [] });
    const { dig } = this;
    this.field = area.keep ? { cm: (i, j) => ground.base.cm(i, j), surface: () => null, revision: () => 0, covers: () => false } : {
      cm: (i, j) => (inRegion(region, i, j) ? dig.cm(i, j) : ground.base.cm(i, j)),
      surface: (i, j) => {
        const top = inRegion(region, i, j) ? dig.surface(i, j) : null;
        const grown = top ? this.regrowth?.grown(i, j) : 0;
        return top && grown ? { ...top, grown } : top;
      },
      revision: (tx, tz) => dig.revision(tx, tz) + (this.regrowth?.revision(tx, tz) ?? 0),
      covers: (tx, tz) => tx >= region.tx && tx < region.tx + region.tw && tz >= region.tz && tz < region.tz + region.th,
    };
    if (area.pit) this.planPit(saved === undefined);
    if (saved) {
      this.ort = new Ort(factory!);
      this.ort.wechsle(area.spec.id);
      // Gesichert wird erst nach `digPit`, also ist alles Geförderte abgegraben.
      this.dug = (saved.mined ?? this.site.deposits.get(PIT_ID)?.mined ?? 0) * UNITS_PER_WARE;
      this.startRegrowth();
      return;
    }
    const site = createSite(area.spec, {}, fresh && factory ? factory.sites[0]!.tick : 0);
    site.heights = this.readHeights();
    if (factory) factory.sites = createFactory([...factory.sites, site]).sites;
    this.ort = new Ort(factory ?? createFactory([site]));
    this.ort.wechsle(area.spec.id);
    if (area.pit) {
      const cells = this.order.flatMap((p) => this.cellsAt(p));
      putDeposit(site, { id: PIT_ID, ware: WARE.limestone, cells: [...new Set(cells)].sort((a, b) => a - b), amount: this.left(), limit: 100_000, grow: 0 });
    }
    for (const deposit of fresh?.deposits ?? []) putDeposit(site, deposit);
    this.startRegrowth();
  }

  /** Unter Gebautem, auf Halden und in der Grube bleibt es Erde. */
  private startRegrowth(): void {
    const { origin } = this.area;
    this.regrowth = new Regrowth(this.dig, this.area.region, (i, j) => {
      const [a, b] = [i - origin.i, j - origin.j];
      if (a < 0 || b < 0 || a >= this.wide || b >= this.wide) return false;
      const p = this.pointOf(a, b);
      return this.keptPoints()[p] === 1 || this.floor.has(p);
    }, this.site.tick);
  }

  get site(): Site {
    return siteOf(this.ort.factory, this.area.spec.id)!;
  }

  private pointOf(a: number, b: number): number {
    return b * this.wide + a;
  }

  /** Der Bau für die Bühne; dasselbe Ding, bis umgebaut wird. */
  get bau(): Bau {
    return (this.drawn ??= this.ort.bau());
  }

  /** Kalkstein, der noch zu holen ist, in Waren. */
  get stock(): number {
    return this.site.deposits.get(PIT_ID)?.amount ?? 0;
  }

  cm(a: number, b: number): Cm {
    return this.dig.cm(this.area.origin.i + a, this.area.origin.j + b);
  }

  /** Höhe eines Punkts der Baufläche, als der Platz angelegt wurde. Ändert sich nie. */
  firstCm(a: number, b: number): Cm {
    return this.frozen.cm[regionIndex(this.area.region, this.area.origin.i + a, this.area.origin.j + b)] ?? 0;
  }

  // ---------------------------------------------------------------- Boden

  private shared: OrderGround | null = null;

  /**
   * Der Platz als Nachbar des offenen Lands: Geländeaufträge reichen ohne Stufe hinein (Paket G7). `null`, wo die Fabrik den Boden
   * lässt (`keep`). Unter Gebautem, auf Halden, in der Grube, an der Quelle und auf Schauplätzen bleibt er.
   */
  get orderGround(): OrderGround | null {
    const { area, dig } = this;
    if (area.keep) return null;
    const { origin, region } = area;
    const pointAt = (i: number, j: number): number | null => {
      const [a, b] = [i - origin.i, j - origin.j];
      return a < 0 || b < 0 || a >= this.wide || b >= this.wide ? null : this.pointOf(a, b);
    };
    return (this.shared ??= {
      site: dig,
      covers: (tx, tz) => tx >= region.tx && tx < region.tx + region.tw && tz >= region.tz && tz < region.tz + region.th,
      blocked: (i, j) => {
        if (aufSchauplatz(i * CELL_M, j * CELL_M)) return true;
        const p = pointAt(i, j);
        return p !== null && (this.keptPoints()[p] === 1 || this.floor.has(p) || this.water.some((cell) => this.quad(cell).includes(p)));
      },
      changed: (i, j) => {
        const p = pointAt(i, j);
        const before = this.groundVersion;
        if (p !== null) this.copyHeights([p]);
        // Auch außerhalb der Baufläche neu zeichnen.
        if (this.groundVersion === before) this.groundVersion++;
      },
    });
  }

  private readHeights(): Int16Array | null {
    const { origin, side } = this.area;
    return heightsFrom(this.dig, origin.i, origin.j, side, side);
  }

  /** Baufelder, die ein Punkt berührt. */
  private cellsAt(p: number): number[] {
    const { side } = this.area;
    const [x, y] = [(p % this.wide) * CELL_M, Math.floor(p / this.wide) * CELL_M];
    const cells: number[] = [];
    for (let dy = -2; dy < 2; dy++) for (let dx = -2; dx < 2; dx++) {
      if (x + dx >= 0 && y + dy >= 0 && x + dx < side && y + dy < side) cells.push((y + dy) * side + x + dx);
    }
    return cells;
  }

  /** Setzt einen Punkt auf eine Höhe: abgraben oder mit Erde auffüllen. */
  /** Womit aufgeschüttet wird: Wo der ganze Boden aus Sand ist, mit Sand. Folgt aus dem festgeschriebenen Platz, darum überall gleich. */
  private get filler(): MaterialId {
    return this.area.plot && !this.area.spec.mined?.includes(WARE['quartz-sand']) ? QUARTZ_SAND : SOIL;
  }

  private setPoint(p: number, cm: Cm): void {
    const [i, j] = [this.area.origin.i + (p % this.wide), this.area.origin.j + Math.floor(p / this.wide)];
    const by = cm - this.dig.cm(i, j);
    if (by === 0) return;
    const command = { tick: 0, seq: this.seq++, region: this.area.region.id, i, j, units: Math.abs(by) };
    this.dig.apply(by < 0 ? { kind: 'dig', ...command } : { kind: 'dump', material: this.filler, ...command });
  }

  /** Bringt die Höhen des Kerns auf den Stand des Geländes. Unter Gebautem hat sich nie etwas geändert. */
  private copyHeights(points: Iterable<number>): void {
    const next = this.readHeights();
    const { site } = this;
    const heights: [number, Cm][] = [];
    const seen = new Set<number>();
    for (const p of points) for (const cell of this.cellsAt(p)) {
      if (seen.has(cell)) continue;
      seen.add(cell);
      const cm = next?.[cell] ?? 0;
      if (cm !== (site.heights?.[cell] ?? 0)) heights.push([cell, cm]);
    }
    if (heights.length === 0) return;
    const r = applyCommand(site, { kind: 'edit', edit: { heights } });
    if (!r.ok) throw new Error(`Boden und Baufläche passen nicht mehr zusammen: ${r.reason}`);
    this.groundVersion++;
  }

  /** Felder mit offenem Wasser: die Quelle oder, auf neuen Plätzen, Fluss und See. */
  get water(): readonly number[] {
    return this.site.spec.streams?.[0]?.cells ?? [];
  }

  /** Das Feld der Quelle, falls dieser Platz eine hat (alte Stände mit Gebautem darauf haben keine). Fluss und See sind keine. */
  get intake(): number | null {
    return this.water.length === 1 ? this.water[0]! : null;
  }

  /** Das Vorkommen unter einem Feld; Halden zählen nicht. */
  depositAt(cell: number): Deposit | null {
    let found: Deposit | null = null;
    for (const d of this.site.deposits.values()) if (!isHeap(d.ware, d.grow, d.rest) && d.area.has(cell) && (!found || d.id < found.id)) found = d;
    return found;
  }

  /** Steht ein Haus auf diesen Feldern am Ufer eines Flusses, auf dem Kähne fahren? */
  private atRiver(at: number, width: number, height: number): boolean {
    const { side, corner } = this.area;
    const [x, y] = [at % side, Math.floor(at / side)];
    if (!riverSpot(corner.x + x + width / 2, corner.z + y + height / 2)) return false;
    return this.water.some((cell) => {
      const [wx, wy] = [cell % side, Math.floor(cell / side)];
      return wx >= x - SHORE && wx < x + width + SHORE && wy >= y - SHORE && wy < y + height + SHORE;
    });
  }

  /** Welche Ware dieses Haus aus einem Vorkommen holen müsste; `null`, wenn es keines braucht. */
  needs(type: number): number | null {
    const recipe = RECIPES[defaultRecipe(type)];
    const ware = recipe && recipe.inputs.length === 0 ? recipe.outputs[0]?.[0] : undefined;
    return ware !== undefined && this.site.spec.mined?.includes(ware) ? ware : null;
  }

  /** Lohnt sich dieses Haus hier? Quellen gibt es nur, wo ihr Vorkommen liegt oder der ganze Boden daraus ist. */
  offers(type: number): boolean {
    if (this.area.spec.gesperrt?.includes(type)) return false;
    // Anleger nur, wo mehr Wasser liegt als eine Quelle.
    if (type === BUILDING.landing) return this.water.length > 1;
    const ware = this.needs(type);
    const wares = type === BUILDING['ore-mine'] ? [ware, WARE['copper-ore']] : [ware];
    return ware === null || !this.area.plot || [...this.site.deposits.values()].some((d) => wares.includes(d.ware));
  }

  /** Steht diese Erzgrube auf Kupfer statt auf Bohnerz? */
  private onCopper(type: number, at: number, width: number, height: number): boolean {
    const iron = this.needs(type);
    return type === BUILDING['ore-mine'] && iron !== null && !this.reaches(iron, at, width, height) && this.reaches(WARE['copper-ore'], at, width, height);
  }

  /** Mit welchem Rezept dieses Haus hier entstünde; wie in `build`. */
  recipeFor({ type, at, recipe }: Pick<Baustelle, 'type' | 'at' | 'recipe'>): number {
    const { width, height } = BUILDINGS[type]!;
    if (recipe !== undefined) return recipe;
    if (this.onCopper(type, at, width, height)) return COPPER_MINE;
    const [sample] = this.samples();
    return type === BUILDING['trading-post'] && sample !== undefined ? tradeRecipe(sample) : defaultRecipe(type);
  }

  private coversIntake(at: number, width: number, height: number): boolean {
    const { intake } = this;
    if (intake === null) return false;
    const { side } = this.area;
    const [x, y] = [(intake % side) - (at % side), Math.floor(intake / side) - Math.floor(at / side)];
    return x >= 0 && y >= 0 && x < width && y < height;
  }

  /** Die vier Geländepunkte um ein Baufeld. */
  private quad(cell: number): number[] {
    const [a, b] = [Math.floor((cell % this.area.side) / CELL_M), Math.floor(Math.floor(cell / this.area.side) / CELL_M)];
    return [this.pointOf(a, b), this.pointOf(a + 1, b), this.pointOf(a, b + 1), this.pointOf(a + 1, b + 1)];
  }

  private railbed: ReadonlySet<string> | null = null;

  /**
   * Punkte (`i,j` der Welt) unter Gleisen, deren Boden als Geländeauftrag entstand: Auch die Fabrik lässt sie, wie sie sind. Nur
   * am eigenen Stand; gemeinsame Städte setzen das nie.
   */
  keepRailbed(points: ReadonlySet<string>): void {
    if (points === this.railbed) return;
    this.railbed = points;
    this.kept = null;
  }

  private onRailbed(p: number): boolean {
    if (!this.railbed?.size || this.floor.has(p)) return false;
    return this.railbed.has(`${this.area.origin.i + (p % this.wide)},${this.area.origin.j + Math.floor(p / this.wide)}`);
  }

  private railUnder(at: number, width: number, height: number): boolean {
    const [x, y] = [at % this.area.side, Math.floor(at / this.area.side)];
    for (let b = Math.floor(y / CELL_M); b <= Math.ceil((y + height) / CELL_M); b++) {
      for (let a = Math.floor(x / CELL_M); a <= Math.ceil((x + width) / CELL_M); a++) if (this.onRailbed(this.pointOf(a, b))) return true;
    }
    return false;
  }

  /** Punkte unter Gebautem: Ihre Höhe ist fest, auch für den Steinbruch. */
  private keptPoints(): Uint8Array {
    const { site } = this;
    if (this.kept) return this.kept;
    const { wide } = this;
    const { side } = this.area;
    const { owner, lanes } = site;
    const kept = new Uint8Array(wide * wide);
    // Läuft nach jedem Umbau über alle Felder, deshalb ohne Zwischenlisten.
    for (let y = 0, cell = 0; y < side; y++) {
      const row = Math.floor(y / CELL_M) * wide;
      for (let x = 0; x < side; x++, cell++) {
        if (!owner[cell] && !lanes[cell * 2] && !lanes[cell * 2 + 1]) continue;
        const p = row + Math.floor(x / CELL_M);
        kept[p] = kept[p + 1] = kept[p + wide] = kept[p + wide + 1] = 1;
      }
    }
    for (const h of this.heaps) {
      for (let b = h.y / CELL_M; b <= (h.y + h.height) / CELL_M; b++) for (let a = h.x / CELL_M; a <= (h.x + h.width) / CELL_M; a++) kept[this.pointOf(a, b)] = 1;
    }
    if (this.railbed?.size) for (let p = 0; p < kept.length; p++) if (this.onRailbed(p)) kept[p] = 1;
    return (this.kept = kept);
  }

  /** Plant einen ebenen Platz über den Feldern samt Böschung ringsum. Zurück kommt der Grund, wenn er nicht geht. */
  private gradeFor(at: number, width: number, height: number, most = MAX_CUT, fixed?: ReadonlySet<number>): Grade | string {
    let kept = this.keptPoints();
    // Die Quelle behält ihre Höhe, sonst liefe der Graben trocken. Nur der Graben selbst ebnet an ihr.
    if (this.water.length > 0) {
      kept = kept.slice();
      for (const cell of this.water) for (const p of this.quad(cell)) kept[p] = 1;
    }
    const [x, y] = [at % this.area.side, Math.floor(at / this.area.side)];
    const [a0, b0] = [Math.floor(x / CELL_M), Math.floor(y / CELL_M)];
    const [a1, b1] = [Math.ceil((x + width) / CELL_M), Math.ceil((y + height) / CELL_M)];
    let [sum, n, low, high, bottom, top] = [0, 0, Infinity, -Infinity, Infinity, -Infinity];
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const cm = this.cm(a, b);
      sum += cm;
      n++;
      [bottom, top] = [Math.min(bottom, cm), Math.max(top, cm)];
      if (kept[this.pointOf(a, b)]) [low, high] = [Math.min(low, cm), Math.max(high, cm)];
    }
    // Was daneben schon steht, gibt die Höhe vor.
    if (high - low > MAX_UNEVEN) return 'Direkt daneben steht schon etwas am Hang. Geh ein Feld weiter weg.';
    const { keep } = this.area;
    const level = high >= low ? high : keep ? top : Math.round(sum / n);
    if (keep && level - bottom > MAX_PLINTH) return 'Hier ist es zu steil. Such eine flachere Stelle.';
    const points = new Map<number, Cm>();
    for (let b = Math.max(0, b0 - RAMP_POINTS); b <= Math.min(this.wide - 1, b1 + RAMP_POINTS); b++) {
      for (let a = Math.max(0, a0 - RAMP_POINTS); a <= Math.min(this.wide - 1, a1 + RAMP_POINTS); a++) {
        const p = this.pointOf(a, b);
        const away = Math.max(a0 - a, a - a1, b0 - b, b - b1, 0);
        // Die Böschung lässt die Grube in Ruhe.
        if (kept[p] || fixed?.has(p) || (away > 0 && this.floor.has(p))) continue;
        const cm = this.cm(a, b);
        const next = keep && away > 0 ? Math.max(level - away * RAMP, cm) : Math.min(level + away * RAMP, Math.max(level - away * RAMP, cm));
        if (away === 0 && Math.abs(next - cm) > most) return 'Hier ist der Hang zu steil für ein Haus. Such eine flachere Stelle.';
        if (next !== cm) points.set(p, next);
      }
    }
    return { level, points };
  }

  private grade({ points }: Grade): void {
    for (const [p, cm] of points) this.setPoint(p, cm);
    this.copyHeights(points.keys());
  }

  // ---------------------------------------------------------------- Bauen

  /** Der Bau, wie ihn die Hand prüft. Häuser prüft sie wie auf ebenem Grund, denn beim Setzen wird geebnet. `without`: Baustellen, die nicht sperren. */
  plot(flat: boolean, without: readonly Baustelle[] = []): Plot {
    const { site } = this;
    let { blocked } = site;
    const heaps = this.heaps;
    if (heaps.length + this.baustellen.length > 0) {
      blocked = blocked.slice();
      for (const h of heaps) for (const cell of this.heapCells(h)) blocked[cell] = 1;
      for (const b of this.baustellen) if (!without.includes(b)) for (const cell of this.heapCells(this.rectOf(b))) blocked[cell] = 1;
    }
    return { ...site, blocked, heights: flat ? null : site.heights };
  }

  /** Wo das Haus stünde und auf welcher Höhe, sonst der Grund. */
  foresee(type: number, cell: number, ware = -1): { at: number; level: Cm } | string {
    // Ohne die Sperre der Halden und Baustellen prüfen, damit ihr eigener Grund genannt wird.
    // Auch die Quelle sperrt der Kern; hier wird sie erst danach geprüft, mit eigenem Grund.
    let { blocked } = this.site;
    if (this.intake !== null) {
      blocked = blocked.slice();
      blocked[this.intake] = 0;
    }
    const { edit, grund } = aenderungFuer({ ...this.site, blocked, heights: null }, { art: 'haus', type, feld: cell, ware });
    if (!edit) return grund;
    const { at } = edit.addBuildings![0]!;
    const { width, height } = BUILDINGS[type]!;
    if (this.onSchauplatz(at, width, height)) return ON_PLAYGROUND;
    if (this.onHeap(at, width, height)) return HEAP_KEEP;
    if (this.onBaustelle(at, width, height)) return SITE_KEEP;
    if (this.railUnder(at, width, height)) return ON_RAIL;
    if (this.coversIntake(at, width, height)) return INTAKE_KEEP;
    if (type === BUILDING['trading-post'] && this.samples().length === 0) return NO_SAMPLE;
    if (type === BUILDING.landing && !this.atRiver(at, width, height)) return NO_RIVER;
    if (type === BUILDING.tip && !this.heaps.some((h) => this.borders(at, width, height, h))) {
      return 'Eine Kippe gehört an den Rand einer Halde. Markiere zuerst mit „Halde“ eine Fläche.';
    }
    if (type === BUILDING['earth-loader'] && !this.heaps.some((h) => this.borders(at, width, height, h))) {
      return 'Ein Erdlader gehört an den Rand einer Halde. Er lädt ihre Erde auf eine Bahn.';
    }
    const source = this.needs(type);
    if (source !== null && !this.reaches(source, at, width, height) && !this.onCopper(type, at, width, height)) {
      if (this.area.pit) return 'Ein Steinbruch braucht Kalkstein. Stell ihn an den Rand der hellen Fläche.';
      if (!this.area.plot) return 'Hier unten gibt es keinen Kalkstein. Brich ihn oben am Hang und bring ihn mit einer Linie her.';
      return this.offers(type)
        ? `${BUILDINGS[type]!.name}: Hier liegt kein Vorkommen (${WARES[source]!.name}). Stell das Haus auf die farbige Fläche.`
        : `${BUILDINGS[type]!.name}: Auf diesem Platz gibt es kein Vorkommen (${WARES[source]!.name}). Such dafür einen anderen Bauplatz.`;
    }
    const grade = this.gradeFor(at, width, height);
    return typeof grade === 'string' ? grade : { at, level: grade.level };
  }

  /** Liegt ein Vorkommen dieser Ware unter den Feldern oder an einer ihrer Kanten? So ordnet auch der Kern zu. */
  private reaches(ware: number, at: number, width: number, height: number): boolean {
    const areas = [...this.site.deposits.values()].filter((d) => d.ware === ware).map((d) => d.area);
    const [left, top] = [at % this.area.side, Math.floor(at / this.area.side)];
    for (let y = -1; y <= height; y++) for (let x = -1; x <= width; x++) {
      if ((x < 0 || x === width) && (y < 0 || y === height)) continue;
      if (left + x < 0 || left + x >= this.area.side || top + y < 0 || top + y >= this.area.side) continue;
      if (areas.some((area) => area.has(at + y * this.area.side + x))) return true;
    }
    return false;
  }

  /** Baut, ebnet vorher den Boden und sagt, warum es nicht geht. „Zurück“ nimmt das Haus weg, der Platz bleibt eben. */
  build(zug: Zug): string | null {
    if (zug.art === 'haus') {
      const place = this.foresee(zug.type, zug.feld, zug.ware);
      if (typeof place === 'string') return place;
      const { width, height } = BUILDINGS[zug.type]!;
      this.grade(this.gradeFor(place.at, width, height) as Grade);
      zug = { ...zug, feld: place.at };
      if (zug.recipe === undefined && this.onCopper(zug.type, place.at, width, height)) zug = { ...zug, recipe: COPPER_MINE };
      if (zug.type === BUILDING['trading-post']) {
        const ware = zug.recipe === undefined ? this.samples()[0]! : tradeWare(zug.recipe);
        if (ware === null || !this.samples().includes(ware)) return ware === null ? NO_SAMPLE : needsSample(ware);
        zug = { ...zug, recipe: tradeRecipe(ware) };
      }
    }
    // Mehrere Häuser auf einmal (Wellen, Baupläne, Auffalten).
    if (zug.art === 'wellen' || zug.art === 'bauplan' || zug.art === 'entfalten') {
      const added = aenderungFuer(this.site, zug).edit?.addBuildings ?? [];
      if (added.some((b) => this.onSchauplatz(b.at, BUILDINGS[b.type]!.width, BUILDINGS[b.type]!.height))) return ON_PLAYGROUND;
      if (added.some((b) => this.onBaustelle(b.at, BUILDINGS[b.type]!.width, BUILDINGS[b.type]!.height))) return SITE_KEEP;
    }
    if (zug.art === 'bahn') {
      const edit = beltEdit(this.site, zug.teile);
      const trouble = this.beltTrouble([...(edit.lanes ?? []).map(([lane]) => lane >> 1), ...(edit.addBuildings ?? []).map((b) => b.at)]) ?? mixedBy(this, edit);
      if (trouble) return trouble;
    }
    const reason = this.ort.baue(zug);
    this.rebuilt();
    return reason;
  }

  /** Warum auf diesen Feldern keine Bahn liegen darf, auch wenn sie frei sind. */
  beltTrouble(cells: readonly number[]): string | null {
    if (cells.some((cell) => this.onSchauplatz(cell, 1, 1))) return ON_PLAYGROUND;
    if (cells.some((cell) => this.heapAt(cell))) return 'Hier liegt eine Halde. Führ die Bahn außen herum.';
    if (cells.some((cell) => this.baustelleAt(cell))) return SITE_KEEP;
    if (this.intake === null && cells.some((cell) => this.water.includes(cell))) return 'Hier ist Wasser. Führ die Bahn außen herum.';
    if (cells.some((cell) => cell === this.intake)) return 'Hier entspringt die Quelle. Führ die Bahn außen herum.';
    return null;
  }

  /** Liegt eines der Felder auf einem Schauplatz? Gezählt wird die Feldmitte. */
  private onSchauplatz(at: number, width: number, height: number): boolean {
    const { side, corner } = this.area;
    const [x, z] = [corner.x + (at % side), corner.z + Math.floor(at / side)];
    for (let b = 0; b < height; b++) for (let a = 0; a < width; a++) if (aufSchauplatz(x + a + 0.5, z + b + 0.5)) return true;
    return false;
  }

  /** Liegt ein Punkt der Grube unter den Feldern oder an ihrem Rand? */
  private touchesPit(at: number, width: number, height: number): boolean {
    const [x, y] = [at % this.area.side, Math.floor(at / this.area.side)];
    return this.order.some((p) => {
      const [px, py] = [(p % this.wide) * CELL_M, Math.floor(p / this.wide) * CELL_M];
      return px >= x - 1 && px <= x + width + 1 && py >= y - 1 && py <= y + height + 1;
    });
  }

  /** Setzt bis zu `count` Mutschelketten auf ebene Terrassen, wo der Hang noch frei ist. Nur zum Messen. */
  terraces(count: number): number {
    const fixed = new Set<number>();
    const spots: [number, number][] = [];
    const { side } = this.area;
    for (let y = 0; y + CHAIN_HEIGHT <= side; y += CHAIN_HEIGHT + 2) for (let x = 0; x + CHAIN_WIDTH <= side && spots.length < count; x += CHAIN_WIDTH + 4) {
      const at = y * side + x;
      const kept = this.keptPoints();
      const points: number[] = [];
      for (let b = y / CELL_M; b <= (y + CHAIN_HEIGHT) / CELL_M; b++) for (let a = x / CELL_M; a <= (x + CHAIN_WIDTH) / CELL_M; a++) points.push(this.pointOf(a, b));
      if (points.some((p) => kept[p]) || this.touchesPit(at, CHAIN_WIDTH, CHAIN_HEIGHT)) continue;
      const grade = this.gradeFor(at, CHAIN_WIDTH, CHAIN_HEIGHT, 600, fixed);
      if (typeof grade === 'string') continue;
      this.grade(grade);
      for (const p of points) fixed.add(p);
      spots.push([x, y]);
    }
    for (const [x, y] of spots) buildChain(this.site, x, y);
    // An `Ort` vorbei gebaut: Ein neuer sieht den ganzen Bau.
    this.ort = new Ort(this.ort.factory, 1000);
    this.ort.wechsle(this.area.spec.id);
    this.rebuilt();
    return spots.length;
  }

  undo(): string | null {
    let reason = this.ort.nimmZurueck();
    // Ein zurückgeholtes Haus oder Band darf nicht in einer Halde oder Baustelle stehen.
    const buried = reason ? null : this.buried();
    if (buried) {
      this.ort.wiederhole();
      reason = buried;
    }
    this.rebuilt();
    return reason;
  }

  redo(): string | null {
    let reason = this.ort.wiederhole();
    const buried = reason ? null : this.buried();
    if (buried) {
      this.ort.nimmZurueck();
      reason = buried;
    }
    this.rebuilt();
    return reason;
  }

  /** Wie `undo`, aber mit einer Gegenänderung, die sich `verlauf.ts` gemerkt hat. `back` kehrt sie um; `null`: Es war nichts zu ändern. */
  revert(edit: Edit): { back: Edit | null } | string {
    let reason = this.ort.aendere(edit);
    if (reason === GRUENDE.nothing) return { back: null };
    const buried = reason ? null : this.buried();
    const back = this.ort.gegen;
    if (buried) {
      this.ort.nimmZurueck();
      reason = buried;
    }
    this.rebuilt();
    return reason ?? { back };
  }

  /** Wendet eine fertige Änderung an, die nicht in Halden, Baustellen oder auf die Quelle reicht. Der Boden bleibt, wie er ist. */
  change(edit: Edit): string | null {
    const trouble = checkEdit(this.plot(false), edit);
    if (trouble) return GRUENDE[trouble];
    const reason = this.ort.aendere(edit);
    this.rebuilt();
    return reason;
  }

  /** Ebnet 4 × 4 Felder um das angetippte auf dessen Höhe, damit eine Bahn hinüberkommt. */
  level(cell: number): string | null {
    if (this.area.keep) return KEEP_GROUND;
    const { side } = this.area;
    const [x, y] = [cell % side, Math.floor(cell / side)];
    const at = Math.min(side - 4, Math.max(0, x - 1 - ((x + 1) % 2))) + Math.min(side - 4, Math.max(0, y - 1 - ((y + 1) % 2))) * side;
    if (this.onSchauplatz(at, 4, 4)) return ON_PLAYGROUND;
    if (this.touchesPit(at, 4, 4)) return 'Hier wird Kalkstein gebrochen. Ebne daneben.';
    if (this.onHeap(at, 4, 4)) return 'Hier liegt eine Halde. Ebne daneben.';
    if (this.railUnder(at, 4, 4)) return ON_RAIL;
    const grade = this.gradeFor(at, 4, 4);
    if (typeof grade === 'string') return grade;
    if (grade.points.size === 0) return 'Hier ist es schon eben.';
    this.grade(grade);
    this.rebuilt();
    return null;
  }

  /** Zieht eine Bahn auf dem kürzesten Weg, der nicht zu steil ist. */
  connect(from: number, to: number): string | null {
    const plot = this.plot(false);
    const path = shortestPath(plot, from, to);
    if (!path) return `Da führt kein freier Weg hin. ${wayBlocked(plot, from, to)}`;
    const plan = planBelt(plot, {
      allowed: () => true,
      build: (parts) => {
        const after = plotAfter(plot, beltEdit(plot, parts));
        return typeof after === 'string' ? null : after;
      },
    }, path);
    return plan.belt && !plan.reason ? this.build({ art: 'bahn', teile: plan.belt }) : plan.reason ?? GRUENDE.unknown;
  }

  // ---------------------------------------------------------------- Wassergraben

  /**
   * Plant einen Graben von der Quelle oder einem nassen Graben bis zum Feld, auf dem kürzesten freien Weg. Er wird auf der Höhe
   * des Wassers eben in den Hang gegraben, also fließt das Wasser nie bergauf. Unter einer einzelnen Bahn läuft er durch.
   * Zurück kommt der Grund, wenn das nicht geht.
   */
  ditch(target: number): Ditch | string {
    const { intake, site } = this;
    const { side } = this.area;
    if (this.area.keep) return KEEP_GROUND;
    const open = new Set(intake === null ? this.water : []);
    if (intake === null && open.size === 0) return this.area.plot ? 'Hier gibt es kein Wasser. Gräben gehen nur auf Plätzen an einem Fluss oder See.' : this.area.pit ? 'Auf der Quelle steht etwas. Reiß es ab und lade neu.' : 'Hier unten gibt es keine Quelle. Gräben gehen nur oben am Hang.';
    const heaps = this.heaps;
    const height = (cell: number): Cm => site.heights?.[cell] ?? 0;
    const taken = (cell: number): string | null => {
      if (open.has(cell)) return 'Hier ist schon Wasser. Tippe auf die Stelle, bis zu der der Graben laufen soll.';
      if (this.onSchauplatz(cell, 1, 1)) return ON_PLAYGROUND;
      if (cell === intake) return 'Das ist die Quelle. Tippe auf die Stelle, bis zu der der Graben laufen soll.';
      const b = site.buildings.get(site.owner[cell]!);
      if (b?.type.kind === 'channel') return 'Hier ist schon ein Graben.';
      if (b || site.lanes[cell * 2] || site.lanes[cell * 2 + 1]) return 'Hier steht schon etwas. Tippe auf eine freie Stelle.';
      if (this.baustelleAt(cell)) return SITE_KEEP;
      const [x, y] = [cell % side, Math.floor(cell / side)];
      if (heaps.some((h) => x >= h.x && y >= h.y && x < h.x + h.width && y < h.y + h.height)) return HEAP_KEEP;
      if (this.quad(cell).some((p) => this.onRailbed(p))) return ON_RAIL;
      return this.quad(cell).some((p) => this.floor.has(p)) ? 'Hier wird Kalkstein gebrochen. Grab daneben.' : null;
    };
    const no = taken(target);
    if (no) return no;
    // Von Fluss und See zählt nur das Ufer.
    const shore = [...open].filter((cell) => [0, 1, 2, 3].some((dir) => {
      const next = neighbour(cell, dir, side, side);
      return next >= 0 && !open.has(next);
    }));
    const sources = [...(intake === null ? shore : [intake]), ...[...site.buildings.values()].filter((b) => b.type.kind === 'channel' && b.flow > 0).map((b) => b.at)];
    const kept = this.keptPoints();
    const [i0, j0] = [this.area.origin.i, this.area.origin.j];
    /** So hoch läge ein Feld, wenn man seine freien Punkte auf den Wasserspiegel gräbt; wie der Kern gerechnet. */
    const dugHeight = (cell: number, level: Cm): Cm => {
      const [x, y] = [cell % side, Math.floor(cell / side)];
      const [a, b] = [Math.floor(x / CELL_M), Math.floor(y / CELL_M)];
      const field = { cm: (i: number, j: number) => {
        const p = this.pointOf(i - i0, j - j0);
        return kept[p] || this.floor.has(p) ? this.dig.cm(i, j) : level;
      } };
      return heightsFrom(field, i0 + a, j0 + b, CELL_M, CELL_M)?.[(y % CELL_M) * CELL_M + (x % CELL_M)] ?? 0;
    };
    // Auch die Quelle wird eben gegraben. Hält etwas Gebautes ihre Punkte fest, liegt sie danach etwas tiefer: Dort beginnt der Graben.
    const springAt = (level: Cm): Cm => {
      const points = this.ditchPoints([intake!], level);
      return heightsFrom({ cm: (i, j) => points.get(this.pointOf(i - i0, j - j0)) ?? this.dig.cm(i, j) }, i0, j0, side, side)?.[intake!] ?? 0;
    };
    let spring = intake === null ? 0 : height(intake);
    if (intake !== null) for (let n = 0; n < 8 && springAt(spring) !== spring; n++) spring = springAt(spring);
    /** Je erreichtem Feld: woher das Wasser kommt, auf welcher Höhe der Graben läuft und wie hoch das Feld dann liegt. */
    const from = new Map<number, { back: number; level: Cm; top: Cm }>(sources.map((cell) => {
      const level = cell === intake ? spring : height(cell);
      return [cell, { back: -1, level, top: level }];
    }));
    const todo = [...sources];
    for (let n = 0; n < todo.length && !from.has(target); n++) {
      const cell = todo[n]!;
      const { level, top } = from.get(cell)!;
      for (let dir = 0; dir < 4; dir++) {
        let next = neighbour(cell, dir, site.width, site.height);
        if (next >= 0 && !site.owner[next] && site.lanes[next * 2] && !site.lanes[next * 2 + 1] && height(next) <= top) next = neighbour(next, dir, site.width, site.height);
        if (next < 0 || from.has(next) || Math.abs(height(next) - level) > DITCH_REACH || taken(next)) continue;
        const dug = dugHeight(next, level);
        // Nie bergauf: Sonst käme das Wasser dort nicht an.
        if (dug > top) continue;
        from.set(next, { back: cell, level, top: dug });
        todo.push(next);
      }
    }
    const end = from.get(target);
    if (!end) {
      if (intake === null) return 'Dorthin läuft das Wasser nicht: Ein Graben bleibt auf der Höhe von Fluss oder See. Such eine Stelle näher am Ufer.';
      const level = height(intake);
      if (height(target) > level + DITCH_REACH) return 'Dort liegt der Boden höher als die Quelle: Wasser fließt nicht bergauf.';
      if (height(target) < level - DITCH_REACH) return 'Dort liegt der Boden viel tiefer. Der Graben läuft eben am Hang: Such eine Stelle auf der Höhe der Quelle.';
      return 'Dorthin führt kein freier Weg, der auf der Höhe des Wassers bleibt.';
    }
    const cells: number[] = [];
    for (let cell = target; from.get(cell)!.back >= 0; cell = from.get(cell)!.back) cells.unshift(cell);
    const points = this.ditchPoints(intake === null ? cells : [intake, ...cells], end.level);
    const after = heightsFrom({ cm: (i, j) => points.get(this.pointOf(i - i0, j - j0)) ?? this.dig.cm(i, j) }, i0, j0, side, side);
    if (intake === null) {
      // Der erste Graben darf nicht höher liegen als das Wasser neben ihm.
      const start = from.get(cells[0]!)!.back;
      if ((after?.[cells[0]!] ?? 0) > (after?.[start] ?? 0)) return 'Hier käme das Wasser nicht hin: Das Ufer ist zu steil. Such eine andere Stelle.';
      return { cells, points };
    }
    const top = after?.[intake] ?? 0;
    // Liegt die Quelle danach tiefer als ein Graben, der schon Wasser hat, liefe er trocken.
    if ((after?.[cells[0]!] ?? 0) > top && sources.includes(intake) && from.get(cells[0]!)!.back === intake || sources.some((cell) => cell !== intake && height(cell) > top)) {
      return 'Hier käme das Wasser nicht hin: Daneben liegt etwas höher am Hang.';
    }
    return { cells, points };
  }

  /** Die Punkte unter dem Graben kommen auf den Wasserspiegel, ringsum entsteht eine Böschung. Festes bleibt. */
  private ditchPoints(cells: readonly number[], level: Cm): Map<number, Cm> {
    const kept = this.keptPoints();
    const away = new Map<number, number>();
    for (const cell of cells) for (const p of this.quad(cell)) away.set(p, 0);
    let ring = [...away.keys()];
    for (let d = 1; d <= RAMP_POINTS; d++) {
      const next: number[] = [];
      for (const p of ring) for (let db = -1; db <= 1; db++) for (let da = -1; da <= 1; da++) {
        const [a, b] = [(p % this.wide) + da, Math.floor(p / this.wide) + db];
        if (a < 0 || b < 0 || a >= this.wide || b >= this.wide || away.has(this.pointOf(a, b))) continue;
        away.set(this.pointOf(a, b), d);
        next.push(this.pointOf(a, b));
      }
      ring = next;
    }
    const points = new Map<number, Cm>();
    for (const [p, d] of away) {
      if (kept[p] || this.floor.has(p)) continue;
      const cm = this.cm(p % this.wide, Math.floor(p / this.wide));
      const next = Math.min(level + d * RAMP, Math.max(level - d * RAMP, cm));
      if (next !== cm) points.set(p, next);
    }
    return points;
  }

  /** Gräbt den Graben bis zum Feld. „Zurück“ nimmt ihn weg, der Boden bleibt, wie er gegraben ist. */
  digDitch(target: number): string | null {
    const plan = this.ditch(target);
    if (typeof plan === 'string') return plan;
    this.grade({ level: 0, points: plan.points });
    this.kept = null;
    return this.build({ art: 'wellen', felder: plan.cells, type: BUILDING.channel });
  }

  /** Warum ein Wasserrad an dieser Stelle kein Wasser hat; `null`, wenn ein nasser Graben passend daneben liegt. */
  dryReason(at: number, type: number): string | null {
    const { site } = this;
    const { width, height } = BUILDINGS[type]!;
    const level = site.heights?.[at] ?? 0;
    let [found, near] = [false, false];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let dir = 0; dir < 4; dir++) {
      const cell = at + y * site.width + x;
      let next = neighbour(cell, dir, site.width, site.height);
      if (next >= 0 && !site.owner[next] && site.lanes[next * 2]) next = neighbour(next, dir, site.width, site.height);
      if (next < 0) continue;
      const water = this.water.includes(next) ? 1 : site.buildings.get(site.owner[next]!)?.type.kind === 'channel' ? site.buildings.get(site.owner[next]!)!.flow : -1;
      if (water < 0) continue;
      found = true;
      if (!canClimb(site.heights?.[next] ?? 0, level)) continue;
      near = true;
      if (water > 0) return null;
    }
    if (!found) return 'Kein Graben am Rad: Grab mit „Graben“ von der Quelle bis direkt neben das Rad.';
    if (!near) return `Der Graben am Rad liegt zu hoch oder zu tief (höchstens ${MAX_RISE} cm Unterschied).`;
    return 'Der Graben am Rad ist trocken: Er hängt nicht mehr an der Quelle.';
  }

  /** Wasserräder, die stillstehen. */
  get dryWheels(): number {
    return [...this.site.buildings.values()].filter((b) => isWheel(b) && b.flow === 0).length;
  }

  // ---------------------------------------------------------------- Halden

  get heaps(): Heap[] {
    const { side } = this.area;
    const heaps: Heap[] = [];
    for (const d of this.site.deposits.values()) {
      if (!isHeap(d.ware, d.grow, d.rest)) continue;
      let [x0, y0, x1, y1] = [side, side, 0, 0];
      for (const cell of d.cells) {
        const [x, y] = [cell % side, Math.floor(cell / side)];
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
      }
      heaps.push({ id: d.id, x: x0, y: y0, width: x1 - x0, height: y1 - y0, amount: d.amount, limit: d.limit });
    }
    return heaps.sort((a, b) => a.id - b.id);
  }

  heapAt(cell: number): Heap | null {
    const [x, y] = [cell % this.area.side, Math.floor(cell / this.area.side)];
    return this.heaps.find((h) => x >= h.x && y >= h.y && x < h.x + h.width && y < h.y + h.height) ?? null;
  }

  private heapCells(h: { x: number; y: number; width: number; height: number }): number[] {
    return Array.from({ length: h.width * h.height }, (_, n) => (h.y + Math.floor(n / h.width)) * this.area.side + h.x + (n % h.width));
  }

  /** Liegt eines der Felder in einer Halde? */
  private onHeap(at: number, width: number, height: number): boolean {
    return this.heaps.some((h) => this.covers(h, at, width, height));
  }

  /** Überdecken sich die Fläche und die Felder? */
  private covers(h: { x: number; y: number; width: number; height: number }, at: number, width: number, height: number): boolean {
    const [x, y] = [at % this.area.side, Math.floor(at / this.area.side)];
    return x < h.x + h.width && x + width > h.x && y < h.y + h.height && y + height > h.y;
  }

  /** Grenzen die Felder an eine Seite der Halde (nicht nur über Eck), wie der Kern Kippe und Erdlader zuordnet? */
  private borders(at: number, width: number, height: number, h: Heap): boolean {
    const [x, y] = [at % this.area.side, Math.floor(at / this.area.side)];
    const across = x < h.x + h.width && x + width > h.x;
    const along = y < h.y + h.height && y + height > h.y;
    return (across && (y + height === h.y || y === h.y + h.height)) || (along && (x + width === h.x || x === h.x + h.width));
  }

  private rectOf({ type, at }: Baustelle): { x: number; y: number; width: number; height: number } {
    const { width, height } = BUILDINGS[type]!;
    return { x: at % this.area.side, y: Math.floor(at / this.area.side), width, height };
  }

  baustelleAt(cell: number): Baustelle | null {
    return this.baustellen.find((b) => this.covers(this.rectOf(b), cell, 1, 1)) ?? null;
  }

  private onBaustelle(at: number, width: number, height: number): boolean {
    return this.baustellen.some((b) => this.covers(this.rectOf(b), at, width, height));
  }

  /** Warum Zurückgeholtes hier nicht stehen darf: Es läge in einer Halde oder Baustelle. */
  private buried(): string | null {
    const { owner, lanes } = this.site;
    const used = (area: { x: number; y: number; width: number; height: number }): boolean => this.heapCells(area).some((cell) => owner[cell] || lanes[cell * 2] || lanes[cell * 2 + 1]);
    if (this.heaps.some(used)) return HEAP_UNDO;
    return this.baustellen.some((b) => used(this.rectOf(b))) ? SITE_UNDO : null;
  }

  /** Wo eine Halde dieser Größe läge, wenn man `cell` antippt: möglichst darum herum, auf ganzen Geländeschritten. */
  heapPlace(cell: number, points: number): { at: number; size: number } {
    const { side } = this.area;
    const size = points * CELL_M;
    const snap = (v: number): number => Math.max(0, Math.min(side - size, Math.round((v - size / 2) / CELL_M) * CELL_M));
    return { at: snap(Math.floor(cell / side)) * side + snap(cell % side), size };
  }

  /** Warum dort keine Halde geht, sonst `null`. */
  foreseeHeap(cell: number, points: number): string | null {
    const { at, size } = this.heapPlace(cell, points);
    const grade = this.heapGrade(at, size);
    return typeof grade === 'string' ? grade : null;
  }

  private heapGrade(at: number, size: number): Grade | string {
    const { side } = this.area;
    if (this.area.keep) return KEEP_GROUND;
    if (this.onSchauplatz(at, size, size)) return ON_PLAYGROUND;
    if (this.onHeap(at, size, size)) return 'Hier liegt schon eine Halde.';
    if (this.railUnder(at, size, size)) return ON_RAIL;
    if (this.onBaustelle(at, size, size)) return 'Hier ist eine Baustelle. Such für die Halde eine freie Fläche.';
    const [x, y] = [at % side, Math.floor(at / side)];
    const limestone = this.area.pit ? this.site.deposits.get(PIT_ID)?.area : undefined;
    const wet = new Set(this.intake === null ? this.water : []);
    if (this.coversIntake(at, size, size)) return INTAKE_KEEP;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      const cell = at + dy * side + dx;
      if (this.site.owner[cell] || this.site.lanes[cell * 2] || this.site.lanes[cell * 2 + 1]) return 'Hier steht schon etwas. Such für die Halde eine freie Fläche.';
      if (wet.has(cell)) return 'Hier ist Wasser. Such für die Halde trockenen Boden.';
      if (limestone?.has(cell)) return 'Hier wird Kalkstein gebrochen. Leg die Halde daneben.';
    }
    for (let b = y / CELL_M; b <= (y + size) / CELL_M; b++) for (let a = x / CELL_M; a <= (x + size) / CELL_M; a++) {
      if (this.floor.has(this.pointOf(a, b))) return 'Hier wird Kalkstein gebrochen. Leg die Halde daneben.';
    }
    const grade = this.gradeFor(at, size, size, HEAP_CUT);
    return typeof grade === 'string' ? 'Hier geht keine Halde: Der Hang ist zu steil oder direkt daneben steht etwas.' : grade;
  }

  /** Ebnet die Fläche und legt dort eine leere Halde an. */
  markHeap(cell: number, points: number): string | null {
    const { at, size } = this.heapPlace(cell, points);
    const grade = this.heapGrade(at, size);
    if (typeof grade === 'string') return grade;
    this.grade(grade);
    const id = 1 + Math.max(PIT_ID, ...this.site.deposits.keys());
    const cells = this.heapCells({ x: at % this.area.side, y: Math.floor(at / this.area.side), width: size, height: size });
    putDeposit(this.site, { id, ware: WARE.soil, cells, amount: 0, limit: heapCapacity(points, points), grow: 0 });
    this.rebuilt();
    return null;
  }

  /** Nur eine leere Halde lässt sich entfernen: Erde verschwindet nie. Die ebene Fläche bleibt. */
  removeHeap(id: number): string | null {
    const heap = this.heaps.find((h) => h.id === id);
    if (!heap) return 'Hier liegt keine Halde.';
    if (heap.amount > 0) return HEAP_FILLED;
    removeDeposit(this.site, id);
    this.rebuilt();
    return null;
  }

  /**
   * Formt die Halden nach ihrer Menge. Der Rand bleibt auf dem Boden und gibt die Höhe des Grunds vor, gesetzt werden nur die
   * Punkte im Innern. Aus der gespeicherten Menge entsteht so immer dieselbe Form.
   */
  private pourHeaps(): void {
    const touched: number[] = [];
    for (const h of this.heaps) {
      const [a0, b0, wide, high] = [h.x / CELL_M, h.y / CELL_M, h.width / CELL_M, h.height / CELL_M];
      const rise = heapRise(wide, high, h.amount * UNITS_PER_WARE);
      const base = this.cm(a0, b0);
      for (let j = 1; j < high; j++) for (let i = 1; i < wide; i++) {
        const [a, b] = [a0 + i, b0 + j];
        const cm = base + rise[j * (wide + 1) + i]!;
        if (this.cm(a, b) === cm) continue;
        this.setPoint(this.pointOf(a, b), cm);
        touched.push(this.pointOf(a, b));
      }
    }
    if (touched.length > 0) this.copyHeights(touched);
  }

  // ---------------------------------------------------------------- Steinbruch

  /** Merkt sich je Punkt, wie tief dort gegraben wird, aus den festgeschriebenen Höhen. Mit `strip` wird der Kalk freigelegt. */
  private planPit(strip: boolean): void {
    const points: number[] = [];
    for (let b = 0; b < PIT.h; b++) for (let a = 0; a < PIT.w; a++) {
      const p = this.pointOf(PIT.a + a, PIT.b + b);
      const inside = Math.min(a, b, PIT.w - 1 - a, PIT.h - 1 - b);
      const ground = this.frozen.cm[regionIndex(this.area.region, this.area.origin.i + PIT.a + a, this.area.origin.j + PIT.b + b)]!;
      if (strip) this.setPoint(p, ground - COVER);
      this.floor.set(p, ground - Math.min(PIT_DEPTH, COVER + PIT_RIM + inside * BENCH));
      points.push(p);
    }
    // Bank für Bank, von der Talseite aus.
    this.order = points.sort((p, q) => q - p);
  }

  /** Punkte der Grube, die frei liegen. Unter Häusern und Bahnen bleibt der Fels stehen. */
  private openPoints(): number[] {
    const kept = this.keptPoints();
    return this.order.filter((p) => !kept[p]);
  }

  private depthLeft(p: number): Cm {
    return Math.max(0, this.cm(p % this.wide, Math.floor(p / this.wide)) - this.floor.get(p)!);
  }

  /** Waren, die noch in den freien Punkten stecken, ohne die schon geförderten. */
  private left(): number {
    const units = this.openPoints().reduce((n, p) => n + this.depthLeft(p), 0);
    return Math.max(0, toWares(units - this.owed()).wares);
  }

  /** Gefördert, aber noch nicht abgegraben, in Einheiten. */
  private owed(): number {
    return (this.site.deposits.get(PIT_ID)?.mined ?? 0) * UNITS_PER_WARE - this.dug;
  }

  /** Neues Haus auf der Grube oder Rand geebnet: Dann ist weniger (oder wieder mehr) zu holen. */
  private rebuilt(): void {
    this.farms();
    this.kept = null;
    this.drawn = null;
    if (this.area.pit) changeDeposit(this.site, PIT_ID, this.left() - this.stock);
  }

  /** Höfe zählen ihre Tiere und Äcker neu (`farms.ts`). */
  farms(): void {
    settleYards(this.ort.factory, this.site);
  }

  /** Gräbt ab, was die Steinbrüche gefördert haben, immer am höchsten freien Stück der Grube. */
  private digPit(): void {
    if (!this.area.pit) return;
    let owed = this.owed();
    if (owed <= 0) return;
    const points = this.openPoints();
    const touched = new Set<number>();
    while (owed > 0) {
      let best = -1;
      let most = 0;
      for (const p of points) {
        const bench = Math.ceil(this.depthLeft(p) / (BENCH / 2));
        if (bench > most) [best, most] = [p, bench];
      }
      if (best < 0) break;
      const [a, b] = [best % this.wide, Math.floor(best / this.wide)];
      const units = Math.min(owed, this.depthLeft(best) - (most - 1) * (BENCH / 2));
      this.setPoint(best, this.cm(a, b) - units);
      this.dug += units;
      owed -= units;
      touched.add(best);
    }
    this.copyHeights(touched);
  }

  /**
   * Bringt den Boden auf den Stand der Förderung und gleicht den Merker ab, wie es Sichern und Laden täten: Wer abreißt, während
   * ein Steinbruch arbeitet, gibt eine schon abgegrabene Ware zurück. Danach rechnet dieser Platz weiter wie ein frisch geladener.
   */
  settle(): void {
    this.digPit();
    this.pourHeaps();
    this.regrowth?.check(this.site.tick);
    if (!this.area.pit || this.owed() === 0) return;
    this.dug += this.owed();
    this.rebuilt();
  }

  /** Halden und Zugewachsenes einmal je Sekunde nachziehen, wenn ein anderer Platz die gemeinsame Fabrik rechnet. */
  follow(): void {
    this.pourHeaps();
    this.regrowth?.check(this.site.tick);
  }

  /** Der Boden für den Spielstand. Gräbt vorher ab, was gefördert ist. */
  pitState(): PitState {
    this.digPit();
    this.pourHeaps();
    return { ground: this.frozen, columns: this.dig.state().columns };
  }

  // ---------------------------------------------------------------- Laufen

  /** Rechnet bis zum Takt, höchstens `budget` ms. */
  run(tick: number, budget?: number): void {
    const before = Math.floor(this.site.tick / 20);
    this.ort.rechne(tick, budget);
    // Der Boden folgt einmal je Sekunde, das reicht fürs Auge.
    if (Math.floor(this.site.tick / 20) !== before) {
      this.digPit();
      this.pourHeaps();
      this.regrowth?.check(this.site.tick);
    }
  }

  /** Rechnet am Stück vor, etwa für die Beispielfabrik. */
  skip(ticks: number): void {
    for (const end = this.site.tick + ticks; this.site.tick < end;) this.run(Math.min(end, this.site.tick + 20), Infinity);
  }

  /** Woran ein Haus gerade hängt; `null`, wenn es arbeitet oder nur kurz wartet. */
  trouble(b: BuildingNode): Trouble | null {
    if (isWheel(b) && b.flow === 0) return 'dry';
    const tip = tipTrouble(this.site, b);
    if (tip) return tip === 'full' ? 'full' : 'noheap';
    if (b.type.kind === 'scoop') return b.deposit ? null : 'noheap';
    if (b.type.kind !== 'machine') return null;
    const long = this.site.tick - b.since >= 200;
    if (b.status === 'blocked' && long) return 'blocked';
    const deposit = depositTrouble(this.site, b);
    if (deposit) return deposit === 'missing' ? 'missing' : 'empty';
    return b.status === 'starved' && long ? 'starved' : null;
  }

  /** Was ein Erdlader mit seiner Halde macht. */
  private loading(b: BuildingNode): string {
    const left = b.deposit!.amount;
    // Auch der Abraum eines Steinbruchs kann dort ankommen; dass es im Kreis geht, wäre nur geraten.
    const refilled = [...this.site.buildings.values()].some((t) => t.type.kind === 'tip' && t.deposit === b.deposit);
    const note = refilled ? ' Auf dieselbe Halde schüttet auch eine Kippe. Solange dort Erde ankommt, wird sie nicht leer.' : '';
    if (left === 0) return `Die Halde ist leer.${note || ' Du kannst sie jetzt entfernen.'}`;
    return `lädt Erde von der Halde auf die Bahn, noch ${left} da.${b.outs.length === 0 ? ' Zieh eine Bahn von ihm weg.' : ''}${note}`;
  }

  private yardText(b: BuildingNode): string {
    const { taken } = yards(this.site).get(b.id)!;
    const n = b.herd;
    if (b.type.id === BUILDING['farm-field']) {
      return n > 0 ? `${b.type.name}: ${n} ${n === 1 ? 'Ackerstück' : 'Ackerstücke'}. Mehr davon bringen mehr Ernte.`
        : `${b.type.name}: Hier hängt noch kein Ackerstück. Leg welche direkt daneben.`;
    }
    const animals = ANIMAL_WORDS[b.type.id]!;
    if (n > 0) return `${b.type.name}: ${n} ${animals} im Gehege. Ein größeres Gehege bringt mehr.`;
    if (taken) return `${b.type.name}: Dieses Gehege gehört schon einem anderen Hof. Bau ein eigenes.`;
    return `${b.type.name}: Hier sind noch keine ${animals}. Bau mit Zäunen ein Gehege daran, ringsum zu und mit Platz für zwei Tiere.`;
  }

  /** Was die Hand beim Nachsehen liest. */
  explain(cell: number): string | null {
    const b = this.site.buildings.get(this.site.owner[cell]!);
    if (b?.type.kind === 'store') return `${b.type.name}: ${contentText(b)}.`;
    if (cell === this.intake) return `Quelle auf ${metres(this.site.heights?.[cell] ?? 0)}: Von hier holt ein Graben sein Wasser.`;
    if (b?.type.kind === 'channel') {
      return `Graben auf ${metres(levelOf(this.site, b.at, b.type))}: ${b.flow > 0 ? 'Das Wasser fließt.' : 'trocken, er hängt nicht an der Quelle.'}`;
    }
    if (b && isWheel(b)) {
      return `Wasserrad: ${b.flow > 0 ? `dreht sich und gibt ${b.points} Kraftpunkte. Werkstätten direkt daneben oder über Wellen laufen schneller.` : this.dryReason(b.at, b.type.id)}`;
    }
    if (b && isYard(b.type.id) && b.recipe?.herd) return this.yardText(b);
    if (b?.type.id === BUILDING.fence) return 'Zaun. Ringsum geschlossen wird daraus ein Gehege.';
    if (b?.type.id === BUILDING['field-plot']) return 'Ackerstück. Es zählt, wenn es an einem bestellten Acker hängt.';
    if (b?.type.kind === 'shaft') return 'Welle: bringt die Kraft vom Wasserrad zu den Werkstätten.';
    if (b) {
      const what = `${b.type.name} auf ${metres(levelOf(this.site, b.at, b.type))}: `;
      switch (this.trouble(b)) {
        case 'blocked': return givesSoil(b)
          ? `${what}Es steht still, weil Stein oder Erde nicht wegkommen. Beide fahren auf derselben Bahn: Trenn sie mit einer Sortierweiche und bring die Erde zu einer Kippe.`
          : `${what}Es steht still, weil die fertige Ware nicht wegkommt. Zieh eine Bahn weg oder mach das Ende frei.`;
        case 'full': return `${what}Die Halde ist voll. Darum nimmt die Kippe nichts mehr an und die Bahn staut sich.`;
        case 'noheap': return `${what}Hier liegt keine Halde daneben. Markiere eine mit „Halde“.`;
        case 'starved': return `${what}Es wartet auf Zutaten.`;
        case 'missing': return `${what}Hier liegt kein ${digs(b)}.`;
        case 'empty': return this.area.plot
          ? `${what}Das Vorkommen (${digs(b)}) ist hier leer. Ganz langsam kommt noch etwas nach.`
          : `${what}Der Kalkstein ist hier zu Ende.`;
        default: if (b.type.kind === 'scoop') return `${what}${this.loading(b)}`;
          return `${what}${b.type.id === BUILDING.quarry
          ? `bricht Kalkstein${givesSoil(b) ? ' mit Abraum (jedes vierte Mal dazu 1 Erde)' : ''}, noch ${b.deposit?.amount ?? 0} im Berg`
          : `${wasEsTut(b.type.id)}${b.deposit ? `, noch ${b.deposit.amount} im Boden` : ''}`}.${driven(b)}`;
      }
    }
    const heap = this.heapAt(cell);
    if (heap) return `Halde: ${heap.amount} von ${heap.limit} Erde${heap.amount >= heap.limit ? '. Sie ist voll' : ''}.`;
    if (this.site.lanes[cell * 2]) return `Bahn auf ${metres(this.site.heights?.[cell] ?? 0)}. ${slopeText(this.site, cell)}`;
    if (this.area.pit) return this.site.deposits.get(PIT_ID)?.area.has(cell) ? `Kalkstein, noch ${this.stock} zu holen. Ein Steinbruch am Rand baut ihn ab.` : null;
    if (this.water.includes(cell)) return 'Wasser: Von hier holt ein Graben sein Wasser, und Räder direkt daneben drehen sich.';
    const deposit = this.depositAt(cell);
    return deposit && `${WARES[deposit.ware]!.name}, noch ${deposit.amount} zu holen.`;
  }
}

/** Was in einem Lager liegt, etwa „12 Kalkstein, 3 Holz (15 von 100)“. */
export function contentText(store: BuildingNode): string {
  const parts = store.input.flatMap((n, ware) => (n > 0 ? [`${n} ${WARES[ware]!.name}`] : []));
  const sum = store.input.reduce((a, b) => a + b, 0);
  return parts.length === 0 ? `noch leer (Platz für ${store.type.capacity})` : `${parts.join(', ')} (${sum} von ${store.type.capacity})`;
}

/** Was eine Quelle aus dem Boden holt. */
const digs = (b: BuildingNode): string => WARES[b.recipe!.outputs[0]![0]]!.name;

/** Satz zur Wasserkraft einer Werkstatt, sonst leer. */
const driven = (b: BuildingNode): string => (b.powered && b.net && b.net.supply > 0 && loadOf(b) > 0
  ? ` Läuft mit Wasserkraft, ${b.net.supply >= b.net.demand ? 'doppelt so schnell' : 'etwas schneller'}.` : '');

const metres = (cm: Cm): string => `${(cm / 100).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m Höhe`;

function slopeText(site: Site, cell: number): string {
  const next = neighbour(cell, laneDir(site.lanes[cell * 2]!), site.width, site.height);
  const rise = next < 0 || !site.heights ? 0 : site.heights[next]! - site.heights[cell]!;
  if (next >= 0 && !canClimb(rise, 0)) return `Zum nächsten Feld ist es zu steil (höchstens ${MAX_RISE} cm).`;
  return Math.abs(rise) < 5 ? 'Sie läuft eben.' : `Sie ${rise > 0 ? 'steigt' : 'fällt'} ${Math.abs(rise)} cm auf dem nächsten Meter.`;
}

// ---------------------------------------------------------------- Beispielfabriken

const cellAt = (x: number, y: number): number => y * SIDE + x;

/** Ein Haus oder eine Bahn der Beispielfabrik muss gehen, sonst stimmt das Gelände nicht mehr. */
function need(reason: string | null): void {
  if (reason) throw new Error(`Beispielfabrik: ${reason}`);
}

/** Zwei Steinbrüche liefern den Hang hinunter ans Ziel, der dritte füllt ein Lager, bis sich alles staut. */
function quarries(hill: Hill): void {
  const house = (key: keyof typeof BUILDING, x: number, y: number): number => {
    need(hill.build({ art: 'haus', type: BUILDING[key], feld: cellAt(x, y), ware: -1 }));
    return cellAt(x, y);
  };
  const from = [house('quarry', 46, 40), house('quarry', 54, 40), house('quarry', 40, 32)];
  const to = [house('target', 50, 64), house('target', 74, 54), house('store', 24, 44)];
  from.forEach((cell, i) => need(hill.connect(cell, to[i]!)));
}

export function exampleHill(ground: Ground): Hill {
  const hill = new Hill(ground);
  quarries(hill);
  // So lange, bis das Lager voll ist und der Stau zu sehen ist.
  hill.skip(20 * 300);
  return hill;
}

/** Volle Fabrik zum Messen: Mutschelketten auf Terrassen am ganzen Hang, dazu die Steinbrüche der Beispielfabrik. */
export function fullHill(ground: Ground, chains = 40): Hill {
  const hill = new Hill(ground);
  quarries(hill);
  hill.terraces(chains);
  hill.skip(20 * 120);
  return hill;
}
