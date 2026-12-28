/*
 * Die Fabrik im Gelände (#2577, Etappe D4, erster Teil): ein Werkort des Rechenkerns auf einem Stück echter Mutschelbacher Höhen.
 * Ebnet beim Bauen den Boden, hält beides gleich (Gelände in Punkten zu 2 m, Baufelder zu 1 m) und gräbt ab, was Steinbrüche
 * fördern. Rutschen lässt sie nichts: Neben Gebautem bliebe es ohnehin aus (Schutzstreifen), und freies Graben gibt es hier noch nicht.
 * Rein, ohne three und DOM. Den Speicherstand baut `save.ts`.
 */
import {
  BUILDING, BUILDINGS, HANG_SITE, MAX_RISE, MAX_UNEVEN, TAL_SITE, WARE, WARES, WORK_SITES, applyCommand, canClimb, changeDeposit, createFactory, createSite, depositTrouble, heightsFrom,
  laneDir, levelOf, neighbour, putDeposit, siteOf, type BuildingNode, type Factory, type Plot, type Site, type TerrainSite,
} from '@brett-und-blatt/fabrik';
import { beltEdit, planBelt, plotAfter, shortestPath } from '@brett-und-blatt/fabrik/plan';
import { CHAIN_HEIGHT, CHAIN_WIDTH, buildChain } from '@brett-und-blatt/fabrik/testing';
import { CELL_M, DigSite, TILE_CELLS, UNITS_PER_WARE, freezeGround, inRegion, regionIndex, toWares, type Cm, type FrozenGround, type HeightField, type LiveField, type MaterialId, type Region, type SiteState, type Strata } from '@brett-und-blatt/gelaende';
import { Ort } from '../echazwerk/ort';
import type { Bau } from '../echazwerk/protokoll';
import { GRUENDE, aenderungFuer, wasEsTut, type BauSpec, type Zug } from '../echazwerk/zug';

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

export const SPEC: BauSpec = {
  ...WORK_SITES[0]!, id: HANG_SITE.id, key: 'fabrik-gelaende', name: 'Fabrik im Gelände', width: SIDE, height: SIDE, blocked: [], charged: false, maxMachines: 400,
  mined: [WARE.limestone], gesperrt: [BUILDING['hill-pasture']],
};

/** Der kleine zweite Bauplatz weiter unten am Hang, eine Kachel (64 m) groß. Linien verbinden ihn mit dem Hang. */
export const TAL_REGION: Region = regionOf(TAL_SITE);
export const TAL_SPEC: BauSpec = { ...SPEC, id: TAL_SITE.id, key: 'fabrik-gelaende-tal', name: 'Talplatz', width: TAL_SITE.side, height: TAL_SITE.side, maxMachines: 100 };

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
  /** Liegt hier das Kalkstein-Vorkommen? */
  pit: boolean;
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

/** Was mit dem Boden geschähe: neue Höhe je Punkt. */
interface Grade {
  level: Cm;
  points: Map<number, Cm>;
}

export type Trouble = 'blocked' | 'starved' | 'missing' | 'empty';

export class Hill {
  ort: Ort;
  readonly dig: DigSite;
  /** Die beim Erschließen festgeschriebenen Höhen. */
  private readonly frozen: FrozenGround;
  /** Höhen des Gebiets und ringsum das Grundgelände. */
  readonly field: LiveField;
  /** Steigt mit jeder Änderung am Boden der Baufläche. */
  groundVersion = 0;
  private seq = 0;
  private dug = 0;
  private order: number[] = [];
  private readonly floor = new Map<number, Cm>();
  private drawn: Bau | null = null;
  /** Merkt sich `keptPoints` bis zum nächsten Umbau. */
  private kept: Uint8Array | null = null;

  /** Punkte je Zeile der Baufläche. */
  private readonly wide: number;

  /**
   * Mit `factory` kommt der Platz als weiterer Werkort dazu; dann rechnet eine Fabrik beide. Mit `saved` wird er aus einem
   * Spielstand wiederhergestellt: Dann steht er schon in `factory`, samt Vorkommen und Höhen.
   */
  constructor(ground: Ground, readonly area: Area = HANG, factory?: Factory, saved?: PitState) {
    const { region } = area;
    this.wide = area.side / CELL_M + 1;
    this.frozen = saved?.ground ?? freezeGround(region, (x, z) => ground.base.cm(x / CELL_M, z / CELL_M) / 100);
    this.dig = new DigSite(region, this.frozen, ground.strata, saved && { columns: saved.columns, sliding: [] });
    const { dig } = this;
    this.field = {
      cm: (i, j) => (inRegion(region, i, j) ? dig.cm(i, j) : ground.base.cm(i, j)),
      surface: (i, j) => (inRegion(region, i, j) ? dig.surface(i, j) : null),
      revision: (tx, tz) => dig.revision(tx, tz),
      covers: (tx, tz) => tx >= region.tx && tx < region.tx + region.tw && tz >= region.tz && tz < region.tz + region.th,
    };
    if (area.pit) this.planPit(saved === undefined);
    if (saved) {
      this.ort = new Ort(factory!);
      this.ort.wechsle(area.spec.id);
      // Gesichert wird erst nach `digPit`, also ist alles Geförderte abgegraben.
      this.dug = (saved.mined ?? this.site.deposits.get(PIT_ID)?.mined ?? 0) * UNITS_PER_WARE;
      return;
    }
    const site = createSite(area.spec);
    site.heights = this.readHeights();
    if (factory) factory.sites = createFactory([...factory.sites, site]).sites;
    this.ort = new Ort(factory ?? createFactory([site]));
    this.ort.wechsle(area.spec.id);
    if (area.pit) {
      const cells = this.order.flatMap((p) => this.cellsAt(p));
      putDeposit(site, { id: PIT_ID, ware: WARE.limestone, cells: [...new Set(cells)].sort((a, b) => a - b), amount: this.left(), limit: 100_000, grow: 0 });
    }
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

  // ---------------------------------------------------------------- Boden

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
  private setPoint(p: number, cm: Cm): void {
    const [i, j] = [this.area.origin.i + (p % this.wide), this.area.origin.j + Math.floor(p / this.wide)];
    const by = cm - this.dig.cm(i, j);
    if (by === 0) return;
    const command = { tick: 0, seq: this.seq++, region: this.area.region.id, i, j, units: Math.abs(by) };
    this.dig.apply(by < 0 ? { kind: 'dig', ...command } : { kind: 'dump', material: SOIL, ...command });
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

  /** Punkte unter Gebautem: Ihre Höhe ist fest, auch für den Steinbruch. */
  private keptPoints(): Uint8Array {
    const { site } = this;
    if (this.kept) return this.kept;
    const { side } = this.area;
    const kept = new Uint8Array(this.wide * this.wide);
    for (let cell = 0; cell < side * side; cell++) {
      if (!site.owner[cell] && !site.lanes[cell * 2] && !site.lanes[cell * 2 + 1]) continue;
      const [a, b] = [Math.floor((cell % side) / CELL_M), Math.floor(Math.floor(cell / side) / CELL_M)];
      kept[this.pointOf(a, b)] = kept[this.pointOf(a + 1, b)] = kept[this.pointOf(a, b + 1)] = kept[this.pointOf(a + 1, b + 1)] = 1;
    }
    return (this.kept = kept);
  }

  /** Plant einen ebenen Platz über den Feldern samt Böschung ringsum. Zurück kommt der Grund, wenn er nicht geht. */
  private gradeFor(at: number, width: number, height: number, most = MAX_CUT, fixed?: ReadonlySet<number>): Grade | string {
    const kept = this.keptPoints();
    const [x, y] = [at % this.area.side, Math.floor(at / this.area.side)];
    const [a0, b0] = [Math.floor(x / CELL_M), Math.floor(y / CELL_M)];
    const [a1, b1] = [Math.ceil((x + width) / CELL_M), Math.ceil((y + height) / CELL_M)];
    let [sum, n, low, high] = [0, 0, Infinity, -Infinity];
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const cm = this.cm(a, b);
      sum += cm;
      n++;
      if (kept[this.pointOf(a, b)]) [low, high] = [Math.min(low, cm), Math.max(high, cm)];
    }
    // Was daneben schon steht, gibt die Höhe vor.
    if (high - low > MAX_UNEVEN) return 'Direkt daneben steht schon etwas am Hang. Geh ein Feld weiter weg.';
    const level = high >= low ? high : Math.round(sum / n);
    const points = new Map<number, Cm>();
    for (let b = Math.max(0, b0 - RAMP_POINTS); b <= Math.min(this.wide - 1, b1 + RAMP_POINTS); b++) {
      for (let a = Math.max(0, a0 - RAMP_POINTS); a <= Math.min(this.wide - 1, a1 + RAMP_POINTS); a++) {
        const p = this.pointOf(a, b);
        const away = Math.max(a0 - a, a - a1, b0 - b, b - b1, 0);
        // Die Böschung lässt die Grube in Ruhe.
        if (kept[p] || fixed?.has(p) || (away > 0 && this.floor.has(p))) continue;
        const cm = this.cm(a, b);
        const next = Math.min(level + away * RAMP, Math.max(level - away * RAMP, cm));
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

  /** Der Bau, wie ihn die Hand prüft. Häuser prüft sie wie auf ebenem Grund, denn beim Setzen wird geebnet. */
  plot(flat: boolean): Plot {
    return { ...this.site, heights: flat ? null : this.site.heights };
  }

  /** Wo das Haus stünde und auf welcher Höhe, sonst der Grund. */
  foresee(type: number, cell: number, ware = -1): { at: number; level: Cm } | string {
    const { edit, grund } = aenderungFuer(this.plot(true), { art: 'haus', type, feld: cell, ware });
    if (!edit) return grund;
    const { at } = edit.addBuildings![0]!;
    const { width, height } = BUILDINGS[type]!;
    if (type === BUILDING.quarry && !this.reachesPit(at, width, height)) {
      return this.area.pit ? 'Ein Steinbruch braucht Kalkstein. Stell ihn an den Rand der hellen Fläche.' : 'Hier unten gibt es keinen Kalkstein. Brich ihn oben am Hang und bring ihn mit einer Linie her.';
    }
    const grade = this.gradeFor(at, width, height);
    return typeof grade === 'string' ? grade : { at, level: grade.level };
  }

  private reachesPit(at: number, width: number, height: number): boolean {
    const area = this.site.deposits.get(PIT_ID)?.area;
    if (!area) return false;
    for (let y = -1; y <= height; y++) for (let x = -1; x <= width; x++) {
      if ((x < 0 || x === width) && (y < 0 || y === height)) continue;
      if (area.has(at + y * this.area.side + x)) return true;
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
    }
    const reason = this.ort.baue(zug);
    this.rebuilt();
    return reason;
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
    const reason = this.ort.nimmZurueck();
    this.rebuilt();
    return reason;
  }

  redo(): string | null {
    const reason = this.ort.wiederhole();
    this.rebuilt();
    return reason;
  }

  /** Ebnet 4 × 4 Felder um das angetippte auf dessen Höhe, damit eine Bahn hinüberkommt. */
  level(cell: number): string | null {
    const { side } = this.area;
    const [x, y] = [cell % side, Math.floor(cell / side)];
    const at = Math.min(side - 4, Math.max(0, x - 1 - ((x + 1) % 2))) + Math.min(side - 4, Math.max(0, y - 1 - ((y + 1) % 2))) * side;
    if (this.touchesPit(at, 4, 4)) return 'Hier wird Kalkstein gebrochen. Ebne daneben.';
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
    if (!path) return 'Da führt kein freier Weg hin.';
    const plan = planBelt(plot, {
      allowed: () => true,
      build: (parts) => {
        const after = plotAfter(plot, beltEdit(plot, parts));
        return typeof after === 'string' ? null : after;
      },
    }, path);
    return plan.belt && !plan.reason ? this.build({ art: 'bahn', teile: plan.belt }) : plan.reason ?? GRUENDE.unknown;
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
    this.kept = null;
    this.drawn = null;
    if (this.area.pit) changeDeposit(this.site, PIT_ID, this.left() - this.stock);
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

  /** Der Boden für den Spielstand. Gräbt vorher ab, was gefördert ist. */
  pitState(): PitState {
    this.digPit();
    return { ground: this.frozen, columns: this.dig.state().columns };
  }

  // ---------------------------------------------------------------- Laufen

  /** Rechnet bis zum Takt, höchstens `budget` ms. */
  run(tick: number, budget?: number): void {
    const before = Math.floor(this.site.tick / 20);
    this.ort.rechne(tick, budget);
    // Der Boden folgt einmal je Sekunde, das reicht fürs Auge.
    if (Math.floor(this.site.tick / 20) !== before) this.digPit();
  }

  /** Rechnet am Stück vor, etwa für die Beispielfabrik. */
  skip(ticks: number): void {
    for (const end = this.site.tick + ticks; this.site.tick < end;) this.run(Math.min(end, this.site.tick + 20), Infinity);
  }

  /** Woran ein Haus gerade hängt; `null`, wenn es arbeitet oder nur kurz wartet. */
  trouble(b: BuildingNode): Trouble | null {
    if (b.type.kind !== 'machine') return null;
    const long = this.site.tick - b.since >= 200;
    if (b.status === 'blocked' && long) return 'blocked';
    const deposit = depositTrouble(this.site, b);
    if (deposit) return deposit === 'missing' ? 'missing' : 'empty';
    return b.status === 'starved' && long ? 'starved' : null;
  }

  /** Was die Hand beim Nachsehen liest. */
  explain(cell: number): string | null {
    const b = this.site.buildings.get(this.site.owner[cell]!);
    if (b?.type.kind === 'store') return `${b.type.name}: ${contentText(b)}.`;
    if (b) {
      const what = `${b.type.name} auf ${metres(levelOf(this.site, b.at, b.type))}: `;
      switch (this.trouble(b)) {
        case 'blocked': return `${what}Es steht still, weil die fertige Ware nicht wegkommt. Zieh eine Bahn weg oder mach das Ende frei.`;
        case 'starved': return `${what}Es wartet auf Zutaten.`;
        case 'missing': return `${what}Hier liegt kein Kalkstein.`;
        case 'empty': return `${what}Der Kalkstein ist hier zu Ende.`;
        default: return `${what}${b.type.id === BUILDING.quarry ? `bricht Kalkstein, noch ${this.stock} im Berg` : wasEsTut(b.type.id)}.`;
      }
    }
    if (this.site.lanes[cell * 2]) return `Bahn auf ${metres(this.site.heights?.[cell] ?? 0)}. ${slopeText(this.site, cell)}`;
    return this.site.deposits.get(PIT_ID)?.area.has(cell) ? `Kalkstein, noch ${this.stock} zu holen. Ein Steinbruch am Rand baut ihn ab.` : null;
  }
}

/** Was in einem Lager liegt, etwa „12 Kalkstein, 3 Holz (15 von 100)“. */
export function contentText(store: BuildingNode): string {
  const parts = store.input.flatMap((n, ware) => (n > 0 ? [`${n} ${WARES[ware]!.name}`] : []));
  const sum = store.input.reduce((a, b) => a + b, 0);
  return parts.length === 0 ? `noch leer (Platz für ${store.type.capacity})` : `${parts.join(', ')} (${sum} von ${store.type.capacity})`;
}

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
