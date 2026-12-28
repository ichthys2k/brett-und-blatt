/**
 * Graben, Schütten, Fällen und Pflanzen von Hand am eigenen Werkort. Hält den Werkort und ist zugleich das Höhenfeld für Bühne, Physik und
 * Fabrik: im Gebiet gilt die Grube, sonst das Grundgelände. Gerechnet wird in Takten von 1/20 Sekunde, Boden und Beutel ändern
 * sich immer im selben Schritt.
 */
import {
  CELL_M, DigSite, Forest, SLOT_CELLS, SPECIES, TILE_CELLS, UNITS_PER_WARE, checkRegion, editable, inRegion, nearestPoint, nearestSlot,
  type Cm, type HeightField, type LiveField, type MaterialId, type SpeciesId, type Strata, type TerrainCommand,
} from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, changeSaplings, changeWare, putDug, saplingsOf, setTool, type Bag, type Gear, type Grove, type Pit, type Worksite } from '@brett-und-blatt/werkort';
import { WARE } from '@brett-und-blatt/fabrik';
import { REACH_M, inReach, type Spot } from './aim';
import { freeUnits } from './carry';
import type { Deed, Refusal } from './deeds';
import { TOOL_POWER, payFor, upgradeState, type Upgrade } from './tools';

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
  tree?: { i: number; j: number } | null;
}

export interface WorkPlace {
  /** Grundgelände außerhalb der Gruben. */
  base: HeightField;
  strata: Strata;
  /** Darf sich dieser Punkt ändern? Nein bei Gebäuden, Wegen, Wasser. Fehlt die Abfrage, ist alles im Gebiet frei. */
  mayChange?: (i: number, j: number) => boolean;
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
  private bagNow: Bag;
  private gearNow: Gear;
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

  constructor(private readonly worksite: Worksite, private readonly place: WorkPlace) {
    this.bagNow = worksite.bag;
    this.gearNow = worksite.gear;
    const mayGrow = place.mayChange ?? (() => true);
    this.grove = worksite.groves[0] ?? null;
    this.forest = this.grove && new Forest(this.grove.region, this.grove.natural, mayGrow, this.grove.state);
    this.forestTick = this.grove?.tick ?? 0;
    this.tick = worksite.tick;
    this.nextSeq = worksite.nextSeq;
    for (const pit of worksite.pits) this.pits.push({ pit, site: new DigSite(pit.region, pit.ground, place.strata, pit), changes: 0 });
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

  /** Baut ein Werkzeug aus dem, was im Beutel ist; `null` = geht gerade nicht. */
  craft(upgrade: Upgrade): Deed | null {
    if (upgradeState(upgrade, this.bagNow, this.gearNow) !== 'ready') return null;
    this.bagNow = payFor(upgrade, this.bagNow);
    this.gearNow = setTool(this.gearNow, upgrade.tool, upgrade.tier);
    this.count++;
    return { kind: 'crafted', upgrade };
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
      gear: this.gearNow,
      groves: this.worksite.groves.map((g) => (g === this.grove ? { ...g, state: this.forest!.state(), tick: this.forestNow } : g)),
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
    if (digs && input.tree) return this.chop(input.tree, feet, tell, deeds);
    if (!aim || !inReach(feet, aim)) return refuse('far');
    if (!digs && dump === 'sapling') return this.plant(aim, tell, deeds);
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

  private chop({ i, j }: { i: number; j: number }, feet: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const { forest, forestNow: now } = this;
    const tree = forest?.at(i, j, now);
    if (!forest || !tree || tree.stage < 2) return;
    if (Math.hypot(i * CELL_M - feet.x, j * CELL_M - feet.z) > TREE_REACH_M) return tell({ kind: 'refused', reason: 'far' });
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

  private plant(aim: Spot, tell: (deed: Deed) => void, deeds: Deed[]): void {
    const { forest, forestNow: now } = this;
    const species = nextSapling(this.gearNow);
    if (!forest || species === null) return tell({ kind: 'refused', reason: 'empty' });
    const { i, j } = nearestSlot(aim.x, aim.z);
    const refusal = forest.plantRefusal(i, j, now);
    if (refusal) return tell({ kind: 'refused', reason: refusal === 'edge' ? 'bounds' : refusal === 'taken' ? 'taken' : 'kept' });
    forest.apply({ kind: 'plant', tick: now, seq: this.nextSeq++, region: forest.region.id, i, j, species });
    this.gearNow = changeSaplings(this.gearNow, species, -1);
    this.count++;
    // Wer weiter hält, soll nicht hören, dass hier schon etwas wächst.
    this.told = true;
    deeds.push({ kind: 'planted', i, j, species });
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

  private siteAt(i: number, j: number): DigSite | null {
    for (const { pit, site } of this.pits) if (inRegion(pit.region, i, j)) return site;
    return null;
  }
}

/** Gepflanzt wird die Art, von der man mehr hat; `null` = keine Setzlinge. */
export const nextSapling = (gear: Gear): SpeciesId | null =>
  ([1, 2] as const).reduce<SpeciesId | null>((best, s) => (saplingsOf(gear, s) > (best === null ? 0 : saplingsOf(gear, best)) ? s : best), null);

const wholeWares = (bag: Bag, material: MaterialId): number => Math.floor(amountOf(bag.materials, material) / UNITS_PER_WARE);
