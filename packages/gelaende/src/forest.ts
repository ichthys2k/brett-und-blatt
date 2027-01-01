/**
 * Wald, den man fällt und nachpflanzt. Wie beim Gelände führt genau einer (Gerät oder Server) und rechnet Befehle mit Takt.
 *
 * Bäume stehen auf Plätzen im Abstand von 4 m, höchstens einer je Platz. Der ursprüngliche Wald wird beim Erschließen festgeschrieben
 * (`freezeForest`) wie die Höhen, denn die Waldfunktion der Welt darf sich ändern. Gespeichert wird nur, was davon abweicht.
 *
 * Wachsen kostet nichts: Die Größe folgt allein aus dem Takt des Pflanzens, auch nach Wochen ohne Spiel. Ein Stumpf treibt nach
 * einer Weile von selbst wieder aus, damit ein kahler Hang nie das Ende ist; Nachpflanzen geht nur viel schneller.
 */
import { CELL_M, TILE_CELLS } from './grid';
import { editable, type Region } from './layers';

/** Punkte zwischen zwei Baumplätzen; Plätze liegen auf geraden Rasterpunkten. */
export const SLOT_CELLS = 2;
export const TILE_SLOTS = TILE_CELLS / SLOT_CELLS;

/** Feste Nummern, nie umsortieren; sie stehen in Spielständen. 0 = kein Baum. */
export type SpeciesId = 1 | 2;

export interface Species {
  id: SpeciesId;
  key: 'beech' | 'spruce';
  name: string;
  /** Waren Holz eines ausgewachsenen Baums. */
  wood: number;
  /** Schlagkraft, bis ein ausgewachsener Baum fällt. */
  work: number;
  /** Takte vom Setzling bis ausgewachsen. */
  growth: number;
}

const HOUR = 20 * 60 * 60;

/** Startwerte; Ausbeute und Zeiten gleicht B3 an. Neue Werte ändern auch stehende Bäume, aber nie, welche Art wo steht. */
export const SPECIES: Readonly<Record<SpeciesId, Species>> = {
  1: { id: 1, key: 'beech', name: 'Buche', wood: 6, work: 60, growth: 3 * HOUR },
  2: { id: 2, key: 'spruce', name: 'Fichte', wood: 4, work: 36, growth: 2 * HOUR },
};
export const isSpecies = (v: unknown): v is SpeciesId => v === 1 || v === 2;

/** Nach so vielen Takten treibt ein Stumpf von selbst aus. */
export const RESPROUT = 24 * HOUR;

/** 0 Stumpf, 1 Setzling, 2 junger Baum, 3 ausgewachsen. */
export type Stage = 0 | 1 | 2 | 3;
/** Anteil an Holz und Schlagkraft je Größe, in Vierteln. Aufgerundet, damit auch ein Setzling einen Schlag braucht. */
const STAGE_QUARTERS = [0, 0, 2, 4] as const;

export interface Tree {
  /** Rasterpunkt des Platzes. */
  i: number;
  j: number;
  species: SpeciesId;
  stage: Stage;
}

interface ForestCommandBase {
  tick: number;
  /** Fortlaufend je Absender, wie bei `TerrainCommand`. */
  seq: number;
  region: string;
  i: number;
  j: number;
}
export type ForestCommand = (ForestCommandBase & { kind: 'chop'; power: number }) | (ForestCommandBase & { kind: 'plant'; species: SpeciesId });

/** Höchste Schlagkraft eines einzelnen Befehls. */
export const MAX_CHOP_POWER = 200;

/** Prüft nur die Form, wie `validCommand`. */
export function validForestCommand(v: unknown): v is ForestCommand {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  if (![c.tick, c.seq, c.i, c.j].every((n) => typeof n === 'number' && Number.isSafeInteger(n))) return false;
  if ((c.tick as number) < 0 || (c.seq as number) < 0 || typeof c.region !== 'string' || c.region === '') return false;
  if (c.kind === 'chop') return Number.isSafeInteger(c.power) && (c.power as number) >= 1 && (c.power as number) <= MAX_CHOP_POWER;
  return c.kind === 'plant' && isSpecies(c.species);
}

/** Der ursprüngliche Wald eines Gebiets: je Platz die Art oder 0, Zeile für Zeile. */
export interface FrozenForest {
  width: number;
  height: number;
  species: Uint8Array;
}

/** Schreibt den Wald beim Erschließen fest; geschieht einmal, alle anderen bekommen die Abschrift. */
export function freezeForest(r: Region, treeAt: (i: number, j: number) => SpeciesId | null): FrozenForest {
  const width = r.tw * TILE_SLOTS;
  const height = r.th * TILE_SLOTS;
  const species = new Uint8Array(width * height);
  for (let b = 0; b < height; b++) {
    for (let a = 0; a < width; a++) {
      const i = r.tx * TILE_CELLS + a * SLOT_CELLS;
      const j = r.tz * TILE_CELLS + b * SLOT_CELLS;
      if (editable(r, i, j)) species[b * width + a] = treeAt(i, j) ?? 0;
    }
  }
  return { width, height, species };
}

/** Passt eine Abschrift aus fremden Daten zum Gebiet? */
export const validForest = (r: Region, f: FrozenForest): boolean =>
  f.width === r.tw * TILE_SLOTS && f.height === r.th * TILE_SLOTS && f.species.length === f.width * f.height && f.species.every((s) => s === 0 || isSpecies(s));

/** Ein veränderter Platz: `felled` = seit `since` Stumpf, sonst seit `since` gepflanzt; `work` = schon geschlagene Kraft. Art 0 = weggegraben. */
interface Slot {
  species: SpeciesId | 0;
  felled: boolean;
  since: number;
  work: number;
}

/** `[Platz, Art oder 0, gefällt 0/1, seit Takt, Schlagkraft]`, nach Platz sortiert. */
export type ForestState = readonly (readonly [slot: number, species: SpeciesId | 0, felled: 0 | 1, since: number, work: number])[];

/** `edge`: Rand oder außerhalb des Gebiets. `taken`: Dort wächst schon etwas. `soil`: Weg, Wasser, Fels oder Bau. */
export type PlantRefusal = 'edge' | 'taken' | 'soil';

/** Ein Baum, der schon immer dort stand; älter als jede Wachszeit, damit er auch angeschlagen und gespeichert ausgewachsen bleibt. */
const ALWAYS = -RESPROUT;

type Standing = Slot & { species: SpeciesId };

function stageOf(s: Standing, now: number): Stage {
  const { growth } = SPECIES[s.species];
  const age = now - s.since - (s.felled ? RESPROUT : 0);
  if (age < 0) return s.felled ? 0 : 1;
  return age >= growth ? 3 : age * 2 >= growth ? 2 : 1;
}

/** Prüft einen Stand aus fremden Daten. */
export const validForestState = (r: Region, v: unknown): v is ForestState => {
  const size = r.tw * r.th * TILE_SLOTS * TILE_SLOTS;
  let last = -1;
  return Array.isArray(v) && v.every((e: unknown) => {
    if (!Array.isArray(e) || e.length !== 5 || !e.every((n) => Number.isSafeInteger(n))) return false;
    const [slot, species, felled, since, work] = e as number[];
    const ok = slot! > last && slot! < size && (species === 0 || isSpecies(species)) && (felled === 0 || felled === 1) && since! >= ALWAYS && work! >= 0;
    last = slot!;
    return ok;
  });
};

export class Forest {
  private readonly slots = new Map<number, Slot>();
  private readonly changes: Int32Array;

  /** `soil`: Darf an diesem Punkt überhaupt etwas wachsen? */
  constructor(readonly region: Region, private readonly natural: FrozenForest, private readonly soil: (i: number, j: number) => boolean = () => true, state: ForestState = []) {
    this.changes = new Int32Array(region.tw * region.th);
    for (const [slot, species, felled, since, work] of state) this.slots.set(slot, { species, felled: felled === 1, since, work });
  }

  state(): ForestState {
    return [...this.slots].sort(([a], [b]) => a - b).map(([n, s]) => [n, s.species, s.felled ? 1 : 0, s.since, s.work] as const);
  }

  /** Was zum Takt `now` auf dem Platz steht; `null` = nichts. */
  at(i: number, j: number, now: number): Tree | null {
    const n = this.slotIndex(i, j);
    if (n === null) return null;
    const s = this.slot(n);
    return s ? { i, j, species: s.species, stage: stageOf(s, now) } : null;
  }

  /** Steht auf diesem Platz ein selbst gepflanzter Baum (kein ursprünglicher und kein nachgewachsener)? */
  planted(i: number, j: number): boolean {
    const n = this.slotIndex(i, j);
    const s = n === null ? undefined : this.slots.get(n);
    return s !== undefined && s.species !== 0 && !s.felled && s.since > ALWAYS;
  }

  /** Alle Bäume und Stümpfe einer Kachel, in fester Reihenfolge. */
  trees(tx: number, tz: number, now: number): Tree[] {
    const out: Tree[] = [];
    for (let b = 0; b < TILE_SLOTS; b++) {
      for (let a = 0; a < TILE_SLOTS; a++) {
        const t = this.at(tx * TILE_CELLS + a * SLOT_CELLS, tz * TILE_CELLS + b * SLOT_CELLS, now);
        if (t) out.push(t);
      }
    }
    return out;
  }

  /** Ändert sich, sobald in der Kachel ein Baum fällt, gepflanzt wird oder eine Größe weiter ist; dann zeichnet die Bühne neu. */
  revision(tx: number, tz: number, now: number): number {
    const a = tx - this.region.tx;
    const b = tz - this.region.tz;
    if (a < 0 || b < 0 || a >= this.region.tw || b >= this.region.th) return 0;
    let grown = 0;
    for (const n of this.slots.keys()) {
      const s = this.tileOf(n) === b * this.region.tw + a ? this.slot(n) : null;
      if (s) grown += stageOf(s, now);
    }
    // Eine Kachel hat 256 Plätze mit höchstens Größe 3, also bleibt die Summe unter dem Schritt.
    return this.changes[b * this.region.tw + a]! * 1024 + grown;
  }

  /** Warum hier jetzt nichts gepflanzt werden kann; `null` = es geht. Auf einem Stumpf darf man pflanzen. */
  plantRefusal(i: number, j: number, now: number): PlantRefusal | null {
    const n = this.slotIndex(i, j);
    if (n === null || !editable(this.region, i, j)) return 'edge';
    const s = this.slot(n);
    if (s && stageOf(s, now) > 0) return 'taken';
    return this.soil(i, j) ? null : 'soil';
  }

  /** Verhindert ein Baum in der Nähe das Graben an diesem Rasterpunkt? Stümpfe und Setzlinge nicht, die gehen mit der Erde weg (`uproot`). */
  blocksDigging(i: number, j: number, now: number): boolean {
    return this.around(i, j).some((n) => stageOf(this.slot(n)!, now) >= 2);
  }

  /** Nach dem Graben: Stümpfe und Setzlinge, unter denen die Erde fehlt, verschwinden. */
  uproot(i: number, j: number, now: number): void {
    for (const n of this.around(i, j)) {
      if (stageOf(this.slot(n)!, now) >= 2) continue;
      this.set(n, { species: 0, felled: false, since: 0, work: 0 });
    }
  }

  /** Führt einen geprüften Befehl aus. `wood` ist die Ausbeute in Waren, `felled` der Baum, der gerade fiel. */
  apply(command: ForestCommand): { wood: number; felled: Tree | null; planted: boolean } {
    const nothing = { wood: 0, felled: null, planted: false };
    const { i, j, tick } = command;
    const n = command.region === this.region.id ? this.slotIndex(i, j) : null;
    if (n === null) return nothing;
    if (command.kind === 'plant') {
      if (this.plantRefusal(i, j, tick)) return nothing;
      this.set(n, { species: command.species, felled: false, since: tick, work: 0 });
      return { ...nothing, planted: true };
    }
    const s = this.slot(n);
    const stage = s ? stageOf(s, tick) : 0;
    if (!s || stage === 0) return nothing;
    const { wood, work } = SPECIES[s.species];
    const part = STAGE_QUARTERS[stage];
    const done = s.work + command.power;
    if (done < Math.max(1, Math.ceil((work * part) / 4))) {
      this.slots.set(n, { ...s, work: done });
      return nothing;
    }
    this.set(n, { species: s.species, felled: true, since: tick, work: 0 });
    return { wood: Math.floor((wood * part) / 4), felled: { i, j, species: s.species, stage }, planted: false };
  }

  private slot(n: number): Standing | null {
    const s = this.slots.get(n);
    if (s) return s.species === 0 ? null : (s as Standing);
    const species = this.natural.species[n];
    return isSpecies(species) ? { species, felled: false, since: ALWAYS, work: 0 } : null;
  }

  private set(n: number, s: Slot): void {
    this.slots.set(n, s);
    this.changes[this.tileOf(n)]!++;
  }

  /** Nummer des Platzes an diesem Rasterpunkt; `null` außerhalb oder zwischen den Plätzen. */
  private slotIndex(i: number, j: number): number | null {
    const a = (i - this.region.tx * TILE_CELLS) / SLOT_CELLS;
    const b = (j - this.region.tz * TILE_CELLS) / SLOT_CELLS;
    return Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a < this.natural.width && b < this.natural.height ? b * this.natural.width + a : null;
  }

  private tileOf(n: number): number {
    const { width } = this.natural;
    return Math.floor(Math.floor(n / width) / TILE_SLOTS) * this.region.tw + Math.floor((n % width) / TILE_SLOTS);
  }

  /** Belegte Plätze höchstens einen Rasterpunkt weit weg. */
  private around(i: number, j: number): number[] {
    const out: number[] = [];
    for (let b = j - 1; b <= j + 1; b++) {
      for (let a = i - 1; a <= i + 1; a++) {
        const n = this.slotIndex(a, b);
        if (n !== null && this.slot(n)) out.push(n);
      }
    }
    return out;
  }
}

/** Nächster Baumplatz zu einer Stelle der Welt. */
export const nearestSlot = (x: number, z: number): { i: number; j: number } => ({
  i: Math.round(x / (CELL_M * SLOT_CELLS)) * SLOT_CELLS + 0,
  j: Math.round(z / (CELL_M * SLOT_CELLS)) * SLOT_CELLS + 0,
});
