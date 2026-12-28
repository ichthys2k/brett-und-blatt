/**
 * Graben und Schütten von Hand an den eigenen Gruben. Hält den Werkort und ist zugleich das Höhenfeld für Bühne, Physik und
 * Fabrik: im Gebiet gilt die Grube, sonst das Grundgelände. Gerechnet wird in Takten von 1/20 Sekunde, Boden und Beutel ändern
 * sich immer im selben Schritt.
 */
import {
  CELL_M, DigSite, TILE_CELLS, UNITS_PER_WARE, checkRegion, editable, inRegion, nearestPoint,
  type Cm, type HeightField, type LiveField, type MaterialId, type Strata, type TerrainCommand,
} from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, putDug, type Bag, type Pit, type Worksite } from '@brett-und-blatt/werkort';
import { inReach, type Spot } from './aim';
import { freeUnits } from './carry';
import type { Deed, Refusal } from './deeds';

export const TICKS_PER_SECOND = 20;
/** Alle so viele Takte ein Stich, also vier je Sekunde; der erste sofort beim Drücken. */
export const STROKE_TICKS = 5;
/** Grabkraft der bloßen Hände je Stich: Erde 10 cm, Lehm 5, Kalkstein 2. Werkzeuge (D2) geben mehr. */
export const HAND_POWER = 10;
/** Gemeldet wird Rutschen erst, wenn in einer halben Sekunde so viel nachkommt, dann zwei Sekunden lang nicht mehr. */
const SLIDE_WINDOW_TICKS = 10;
const SLIDE_UNITS = 30;
const SLIDE_QUIET_TICKS = 40;
/** Höchstens so viele Takte je Bild, sonst schaukelt sich ein langsames Gerät auf. */
const MAX_TICKS = 4;

/** Gezielter Punkt und seine vier geraden Nachbarn. */
const AROUND = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const;

export interface WorkInput {
  /** Gehalten: graben. Geht dem Schütten vor. */
  dig: boolean;
  /** Gehalten: diesen Stoff schütten. */
  dump: MaterialId | null;
  aim: Spot | null;
  feet: Spot;
  power?: number;
}

export interface WorkPlace {
  /** Grundgelände außerhalb der Gruben. */
  base: HeightField;
  strata: Strata;
  /** Darf sich dieser Punkt ändern? Nein bei Gebäuden, Wegen, Wasser. Fehlt die Abfrage, ist alles im Gebiet frei. */
  mayChange?: (i: number, j: number) => boolean;
}

interface OpenPit {
  readonly pit: Pit;
  readonly site: DigSite;
  changes: number;
}

export class DigWork implements LiveField {
  private readonly pits: OpenPit[] = [];
  private bagNow: Bag;
  private tick: number;
  private nextSeq: number;
  private rest = 0;
  /** Takt des nächsten Stichs; −1 = Taste ist los. */
  private strokeAt = -1;
  /** Beim laufenden Drücken schon gemeldet. */
  private told = false;
  private count = 0;
  private slidUnits = 0;
  /** Takt, ab dem das laufende Messfenster zählt. */
  private slideFrom = 0;

  constructor(private readonly worksite: Worksite, private readonly place: WorkPlace) {
    this.bagNow = worksite.bag;
    this.tick = worksite.tick;
    this.nextSeq = worksite.nextSeq;
    for (const pit of worksite.pits) this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, place.strata, pit), changes: 0 });
  }

  get bag(): Bag {
    return this.bagNow;
  }

  /** Steigt mit jeder Änderung an Boden oder Beutel; wer sichert, vergleicht damit. */
  get changes(): number {
    return this.count;
  }

  /** Punkte, die noch rutschen könnten. */
  get sliding(): number {
    return this.pits.reduce((sum, { site }) => sum + site.waiting, 0);
  }

  /** Erschließt ein Gebiet (`openPit`). `false`: Es passt nicht zu den vorhandenen oder gehört jemand anderem. */
  open(pit: Pit): boolean {
    if (pit.region.owner !== this.worksite.id || checkRegion(this.pits.map((p) => p.pit.region), pit.region) !== null) return false;
    this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, this.place.strata, pit), changes: 0 });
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
      pits: this.pits.map(({ pit, site, changes }) => ({ ...pit, ...site.state(), stamp: { ...pit.stamp, revision: pit.stamp.revision + changes } })),
    };
  }

  cm(i: number, j: number): Cm {
    return (this.siteAt(i, j) ?? this.place.base).cm(i, j);
  }

  surface(i: number, j: number): { material: MaterialId; loose: boolean } | null {
    return (this.siteAt(i, j) ?? this.place.base).surface(i, j);
  }

  revision(tx: number, tz: number): number {
    return this.pits.reduce((sum, { site }) => sum + site.revision(tx, tz), this.place.base.revision(tx, tz));
  }

  /** Kommen die Höhen dieser Kachel aus einer Grube? Gilt ab dem Öffnen, auch bei Fassung 0. */
  covers(tx: number, tz: number): boolean {
    return this.siteAt(tx * TILE_CELLS, tz * TILE_CELLS) !== null;
  }

  /** Einmal je Bild; `dt` in Sekunden. */
  step(dt: number, input: WorkInput): Deed[] {
    const deeds: Deed[] = [];
    this.rest = Math.min(MAX_TICKS, this.rest + Math.max(0, dt) * TICKS_PER_SECOND);
    const held = input.dig || input.dump !== null;
    if (!held) {
      this.strokeAt = -1;
      this.told = false;
    } else if (this.strokeAt < 0) this.strokeAt = this.tick;
    for (; this.rest >= 1; this.rest--) {
      if (held && this.tick >= this.strokeAt) {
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
    if (!aim || !inReach(feet, aim)) return refuse('far');
    const digs = input.dig;
    const have = dump === null ? 0 : amountOf(this.bagNow.materials, dump);
    if (digs && freeUnits(this.bagNow) === 0) return tell({ kind: 'bagFull' });
    if (!digs && have === 0) return refuse('empty');
    const target = this.target(aim, feet, digs);
    if (typeof target === 'string') return refuse(target);

    const { entry, i, j } = target;
    const units = digs ? Math.min(entry.site.unitsFor(i, j, input.power ?? HAND_POWER), freeUnits(this.bagNow)) : Math.min(have, UNITS_PER_WARE);
    if (units === 0) return refuse('bounds');
    const command = { tick: this.tick, seq: this.nextSeq++, region: entry.pit.region.id, i, j, units };
    const moved = entry.site.apply((digs ? { ...command, kind: 'dig' } : { ...command, kind: 'dump', material: dump! }) satisfies TerrainCommand);
    if (moved.length === 0) return refuse('bounds');
    this.changed(entry);
    this.told = false;
    const before = this.bagNow;
    this.bagNow = digs ? putDug(before, moved) : changeMaterial(before, dump!, -moved[0]![1]);
    for (const [material, n] of moved) {
      const wares = Math.abs(wholeWares(this.bagNow, material) - wholeWares(before, material));
      deeds.push({ kind: digs ? 'dug' : 'dumped', i, j, material, units: n, wares });
    }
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
      const higher = best ? this.cm(i, j) - this.cm(best.i, best.j) : 0;
      if (!best || (digs ? higher > 0 : higher < 0)) best = { entry, i, j };
    }
    return best ?? refusal;
  }

  private changed(entry: { changes: number }): void {
    entry.changes++;
    this.count++;
  }

  private siteAt(i: number, j: number): DigSite | null {
    for (const { pit, site } of this.pits) if (inRegion(pit.region, i, j)) return site;
    return null;
  }
}

const wholeWares = (bag: Bag, material: MaterialId): number => Math.floor(amountOf(bag.materials, material) / UNITS_PER_WARE);
