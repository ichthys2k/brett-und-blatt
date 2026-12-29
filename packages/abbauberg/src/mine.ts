/**
 * Ein Abbauberg, wie ihn der Server führt: Boden, Konten und Nachwachsen. Ohne Bindung an einen Anbieter; wer ihn hält, reicht die
 * Uhr herein und legt ab, was `entries` und die Konten liefern. Boden und Konten müssen dabei in einem Vorgang geschrieben werden.
 */
import { DigSite, TILE_CELLS, columnTop, editable, newStamp, regionIndex, type Column, type FrozenGround, type Region, type WorldVersions } from '@brett-und-blatt/gelaende';
import { addTally, loadPit, pitEntries, type Pit, type SavedWorksite, type Tally } from '@brett-und-blatt/werkort';
import { MINE_SHAPE_VERSION, MINE_VERSION, freezeMine, mineDepths, mineRegion, mineStrata, type MineSpec } from './hill';

/** Grabkraft je Stich des besten Werkzeugs (Eisen). Mehr nimmt der Server nicht an; wer weniger hat, schickt weniger. */
export const MINE_MAX_POWER = 40;
/** Ein Stich je Viertelsekunde, wie beim Graben am eigenen Werkort. */
export const MINE_POWER_PER_SECOND = 4 * MINE_MAX_POWER;
/** So viel sammelt sich an, wenn das Netz stockt: zwei Sekunden. */
const BURST = 2 * MINE_POWER_PER_SECOND;

/** Ist nur noch so ein Teil übrig (ein Zwanzigstel), wächst der Berg nach. */
const EMPTY_SHARE = 20;
export const GROW_STEP_MS = 60 * 60 * 1000;
/** Stündliche Schritte in zwei Wochen. */
export const GROW_STEPS = 14 * 24;

/** Ein Konto ohne neuen Stich wird nach dieser Zeit gelöscht. */
export const ACCOUNT_TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** So viele Punkte rutschen höchstens je Durchgang; der Rest folgt im nächsten. */
const SLIDE_PER_ROUND = 20_000;

/** Was je Schlüssel gespeichert wird: kein Name, nur Mengen und der Tag des letzten Stichs. */
export interface MineAccount {
  serial: string;
  /** Nummer des letzten ausgeführten Stichs. */
  seq: number;
  /** Alles, was mit diesem Schlüssel hier je gegraben wurde. Zählt nur aufwärts. */
  total: Tally;
  at: number;
}

export interface Stroke {
  seq: number;
  i: number;
  j: number;
  power: number;
  /** So viele Einheiten passen noch in den Beutel. */
  room: number;
}

/** `full`: Der Server nimmt gerade keine neuen Konten an. */
export type StrokeRefusal = 'tempo' | 'bounds' | 'ground' | 'full';

interface Head {
  /** Seit wann der Berg nachwächst; `null` = er wächst nicht. */
  growing: number | null;
  /** So viele Schritte sind schon nachgewachsen. */
  grown: number;
}

const HEAD = 'berg';

/** Zeile einer Änderung: Nummer im Gebiet, Oberkante des Gewachsenen, dann je Lage Stoff und Dicke. Nur die Nummer = wieder unberührt. */
export type ColumnRow = readonly number[];
const rowOf = (index: number, column: Column | undefined): ColumnRow => (column ? [index, column.firm, ...column.loose.flat()] : [index]);

const wholeNumber = (v: unknown, min: number, max: number): boolean => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;

export function validStroke(v: unknown): v is Stroke {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Partial<Stroke>;
  return wholeNumber(s.seq, 1, Number.MAX_SAFE_INTEGER) && wholeNumber(s.i, -1e6, 1e6) && wholeNumber(s.j, -1e6, 1e6)
    && wholeNumber(s.power, 1, MINE_MAX_POWER) && wholeNumber(s.room, 1, 1e6);
}

export class SharedMine {
  readonly region: Region;
  private site!: DigSite;
  /** Säulen beim letzten `changes`. */
  private told = new Map<number, Column>();
  /** Je Punkt, wie viel sich dort abtragen lässt. */
  private readonly depths: Int16Array;
  /** Einheiten des unberührten Bergs. */
  readonly full: number;
  private readonly budgets = new Map<string, { left: number; at: number }>();

  private constructor(private readonly spec: MineSpec, private pit: Pit, private head: Head) {
    this.region = pit.region;
    this.depths = mineDepths(spec, pit.ground);
    this.full = this.depths.reduce((sum, d) => sum + d, 0);
    this.open(pit);
    this.told = new Map(pit.columns);
  }

  static fresh(spec: MineSpec, world: Pick<WorldVersions, 'ground'>, groundM: (x: number, z: number) => number): SharedMine {
    const pit: Pit = { region: mineRegion(spec), stamp: newStamp({ ground: world.ground, strata: MINE_VERSION }), ground: freezeMine(spec, groundM), columns: [], sliding: [] };
    return new SharedMine(spec, pit, { growing: null, grown: 0 });
  }

  /**
   * Liest einen abgelegten Berg. `outdated`: Landschaft, Lage oder Form (nicht nur das Gestein) haben sich geändert, er muss neu angelegt werden (niemandem
   * gehört etwas daran). `newer`: von einem neueren Server geschrieben, liegen lassen.
   */
  static load(spec: MineSpec, world: Pick<WorldVersions, 'ground'>, saved: SavedWorksite): SharedMine | 'newer' | 'outdated' | 'broken' {
    try {
      const { [HEAD]: text, ...entries } = saved;
      const pit = loadPit(entries, spec.id, { ground: world.ground, strata: MINE_VERSION });
      if (typeof pit === 'string') return pit;
      const { region, stamp } = pit;
      const wanted = mineRegion(spec);
      if (stamp.ground !== world.ground || stamp.strata < MINE_SHAPE_VERSION || (Object.keys(wanted) as (keyof Region)[]).some((k) => region[k] !== wanted[k])) return 'outdated';
      const { growing, grown } = JSON.parse(text!) as Head;
      if ((growing !== null && !Number.isSafeInteger(growing)) || !wholeNumber(grown, 0, GROW_STEPS)) return 'broken';
      // Neues Gestein bei gleicher Form: Löcher und Loses bleiben, nur der Stempel zieht nach.
      return new SharedMine(spec, { ...pit, stamp: { ...stamp, strata: MINE_VERSION } }, { growing, grown });
    } catch {
      return 'broken';
    }
  }

  /** Alles, was abgelegt werden muss, ohne die Konten. */
  entries(): SavedWorksite {
    return { ...pitEntries({ ...this.pit, ...this.site.state() }), [HEAD]: JSON.stringify(this.head) };
  }

  get ground(): FrozenGround {
    return this.pit.ground;
  }

  get stamp(): Pit['stamp'] {
    return this.pit.stamp;
  }

  get growing(): number | null {
    return this.head.growing;
  }

  /** Punkte, die noch rutschen könnten. */
  get sliding(): number {
    return this.site.waiting;
  }

  /** Einheiten, die noch da sind. Was nur verrutscht ist, zählt weiter mit, auch neben dem Umriss. */
  get left(): number {
    return this.site.state().columns.reduce((sum, [index, column]) => sum + columnTop(column) - this.pit.ground.cm[index]!, this.full);
  }

  rows(): ColumnRow[] {
    return this.site.state().columns.map(([index, column]) => rowOf(index, column));
  }

  /**
   * Führt einen Stich aus. Antwort: das neue Konto oder warum nicht. Ein schon ausgeführter Stich ändert nichts und gibt dasselbe
   * Konto zurück; wer keine Antwort bekam, schickt ihn also gefahrlos noch einmal.
   */
  dig(key: string, account: MineAccount | null, stroke: Stroke, now: number, serial: () => string): MineAccount | StrokeRefusal {
    if (account && stroke.seq <= account.seq) return account;
    const { i, j } = stroke;
    if (!editable(this.region, i, j)) return 'bounds';
    const index = regionIndex(this.region, i, j);
    const above = this.site.cm(i, j) - this.floor(index);
    if (above <= 0) return 'ground';
    if (!this.take(key, stroke.power, now)) return 'tempo';
    const units = Math.min(this.site.unitsFor(i, j, stroke.power), stroke.room, above);
    if (units <= 0) return 'bounds';
    const dug = this.site.apply({ kind: 'dig', tick: 0, seq: stroke.seq, region: this.region.id, i, j, units });
    this.changed();
    return { serial: account?.serial ?? serial(), seq: stroke.seq, total: addTally(account?.total ?? [], dug), at: now };
  }

  /** Lässt nachrutschen und nachwachsen. Antwort: Hat sich etwas geändert, das abgelegt werden muss? */
  tend(now: number): boolean {
    let changed = false;
    if (this.site.waiting > 0) {
      this.site.slide(SLIDE_PER_ROUND);
      this.changed();
      changed = true;
    }
    if (this.head.growing === null && this.left * EMPTY_SHARE <= this.full) {
      this.head = { growing: now, grown: 0 };
      changed = true;
    }
    if (this.head.growing !== null) {
      const steps = Math.min(GROW_STEPS, Math.floor((now - this.head.growing) / GROW_STEP_MS));
      if (steps > this.head.grown) {
        this.grow(steps);
        changed = true;
      }
    }
    return changed;
  }

  /** Wann `tend` spätestens wieder etwas zu tun hat; `null` = erst nach dem nächsten Stich. */
  due(): number | null {
    return this.head.growing === null ? null : this.head.growing + (this.head.grown + 1) * GROW_STEP_MS;
  }

  /** Stellt den ganzen Berg sofort wieder her. Konten bleiben: Was gegraben wurde, gehört den Leuten. */
  reset(): void {
    this.head = { growing: null, grown: 0 };
    this.reopen([]);
  }

  /** Säulen, die sich seit dem letzten Aufruf geändert haben. */
  changes(): ColumnRow[] {
    const now = new Map(this.site.state().columns);
    const rows: ColumnRow[] = [];
    for (const [index, column] of now) if (this.told.get(index) !== column) rows.push(rowOf(index, column));
    for (const index of this.told.keys()) if (!now.has(index)) rows.push(rowOf(index, undefined));
    this.told = now;
    return rows;
  }

  /** Jeder Punkt wächst mindestens bis zu seinem Anteil. Was höher liegt, bleibt; lockere Reste darunter werden wieder Gestein. */
  private grow(steps: number): void {
    const done = steps === GROW_STEPS;
    this.head = done ? { growing: null, grown: 0 } : { ...this.head, grown: steps };
    this.reopen(done ? [] : this.site.state().columns.flatMap(([index, column]): [number, Column][] => {
      const target = this.floor(index) + Math.floor((this.depths[index]! * steps) / GROW_STEPS);
      return [[index, this.top(index) < target ? { firm: target, loose: [] } : column]];
    }));
  }

  private reopen(columns: Pit['columns']): void {
    this.open({ ...this.pit, columns, sliding: [] });
    this.changed();
  }

  private open(pit: Pit): void {
    this.site = new DigSite(pit.region, pit.ground, mineStrata(this.spec), pit);
  }

  private changed(): void {
    this.pit = { ...this.pit, stamp: { ...this.pit.stamp, revision: this.pit.stamp.revision + 1 } };
  }

  private top(index: number): number {
    const width = this.pit.ground.width;
    return this.site.cm(this.region.tx * TILE_CELLS + (index % width), this.region.tz * TILE_CELLS + Math.floor(index / width));
  }

  /** Tiefer wird hier nicht gegraben. */
  private floor(index: number): number {
    return this.pit.ground.cm[index]! - this.depths[index]!;
  }

  /** Tempogrenze je Schlüssel. Nur im Speicher: Nach einer Pause ist sie ohnehin wieder voll. */
  private take(key: string, power: number, now: number): boolean {
    const last = this.budgets.get(key);
    const left = last ? Math.min(BURST, last.left + (Math.max(0, now - last.at) * MINE_POWER_PER_SECOND) / 1000) : BURST;
    if (left < power) return false;
    this.budgets.set(key, { left: left - power, at: now });
    if (this.budgets.size > 1000) for (const [other, { at }] of this.budgets) if (now - at > 2000) this.budgets.delete(other);
    return true;
  }
}

export const accountExpired = (account: MineAccount, now: number): boolean => account.at + ACCOUNT_TTL_MS <= now;
