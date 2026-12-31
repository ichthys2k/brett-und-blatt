/**
 * Ein Abbaugebiet in Bewegung (B1): Säulen, Graben, Schütten und das Rutschen je Stoff. Wer führt (Gerät oder Server), hält
 * genau ein solches Gebiet und rechnet; dieselben Befehle in derselben Reihenfolge ergeben überall dieselben Höhen.
 *
 * Rutschen: Steht ein Punkt höher über einem seiner acht Nachbarn, als sein oberster Stoff hält, wandert ein Teil dorthin, wo der
 * Überschuss am größten ist. Geprüft wird nur, wo sich etwas geändert hat (Warteschlange), mit festem Budget je Takt. Jeder
 * Schritt senkt die Lage höchstens um den halben Überschuss, also wird es immer flacher und hört sicher auf.
 *
 * Gewachsener Boden hält etwas mehr, als er von Natur aus steil war (`ROOT_HOLD`). So läuft ein Stich am Fuß eines Steilhangs nach
 * wenigen Punkten aus, statt den ganzen unberührten Hang mitzunehmen.
 */
import { addLoose, columnTop, takeFirm, takeLoose, topMaterial, type Column, type LooseLayer, type Strata } from './column';
import type { TerrainCommand } from './commands';
import type { HeightField } from './field';
import { HEIGHT_MAX, HEIGHT_MIN, TILE_CELLS, type Cm } from './grid';
import { editable, editableIn, inRegion, regionIndex, type FrozenGround, type Region } from './layers';
import { diagonalStep, materialOf, type MaterialId } from './material';

/** So viele Punkte prüft das Rutschen höchstens je Takt. */
export const SLIDE_BUDGET = 600;
/** So viel wandert höchstens auf einmal von einem Punkt (cm), damit man das Rutschen sieht. */
export const SLIDE_STEP: Cm = 40;

/** So viel steiler als von Natur aus hält gewachsener Boden (cm); jeder Punkt hangaufwärts fängt damit einen Teil des Rutschens auf. */
export const ROOT_HOLD: Cm = 50;

/** Nachbarn in fester Reihenfolge: erst die vier geraden, dann die vier schrägen. Bei gleichem Überschuss gewinnt der erste. */
const NEIGHBOURS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** Was sich vom Grundgelände unterscheidet; mehr braucht ein Stand nicht. Nummern sind `regionIndex`. */
export interface SiteState {
  columns: readonly (readonly [index: number, column: Column])[];
  /** Punkte, die das Rutschen noch prüft, in ihrer Reihenfolge. Ohne sie liefe ein geladener Stand anders weiter. */
  sliding: readonly number[];
}

/** Meldet jede geänderte Säule. `from`: Punkt, von dem es ausging, beim Rutschen der obere; `null` = unberührter Boden. */
export type ColumnWatch = (index: number, before: Column | null, after: Column | null, from: number) => void;

export class DigSite implements HeightField {
  /** Nur zum Mitschreiben; ändert am Rechnen nichts. */
  watch: ColumnWatch | null = null;
  private readonly width: number;
  private readonly columns = new Map<number, Column>();
  /** Oberkante je Punkt, damit das Rutschen nicht über Lagen summieren muss. */
  private readonly tops: Int16Array;
  /** Ringpuffer; jeder Punkt steht höchstens einmal darin, also reicht der Platz immer. */
  private readonly queue: Int32Array;
  private readonly queued: Uint8Array;
  private head = 0;
  private moved = 0;
  private count = 0;
  /** 1 = darf sich ändern; einmal ausgerechnet, weil das Rutschen je Punkt acht Nachbarn fragt. */
  private readonly free: Uint8Array;
  /** Fassung je Kachel, mit einem Ring aus Nachbarkacheln: Deren Naht hängt an unserem Rand. */
  private readonly revisions: Int32Array;

  /**
   * `holds`: Diese Punkte bleiben beim Rutschen, wie sie sind (unter Bauten und Wegen). Muss überall dasselbe antworten.
   * `open`: Nur diese Kacheln des Rechtecks sind offen (mitwachsendes Gebiet, `Land`). Dann rutscht es nach der Lage der Punkte
   * statt nach ihrem Alter: Der Stand braucht so keine Reihenfolge und lässt sich in Kacheln zerlegen.
   */
  constructor(readonly region: Region, private readonly ground: FrozenGround, private readonly strata: Strata, state?: SiteState, private readonly holds?: (i: number, j: number) => boolean, private readonly open?: (tx: number, tz: number) => boolean) {
    this.width = ground.width;
    this.tops = Int16Array.from(ground.cm);
    this.queue = new Int32Array(ground.cm.length);
    this.queued = new Uint8Array(ground.cm.length);
    this.free = Uint8Array.from(ground.cm, (_, index) => {
      const { i, j } = this.point(index);
      return (open ? editableIn(open, i, j) : editable(region, i, j)) ? 1 : 0;
    });
    this.revisions = new Int32Array((region.tw + 2) * (region.th + 2));
    for (const [index, column] of state?.columns ?? []) {
      this.columns.set(index, column);
      this.tops[index] = columnTop(column);
    }
    for (const index of state?.sliding ?? []) this.enqueue(index);
  }

  /**
   * Naht zu einem Nachbargebiet (Fabrikplatz neben offenem Land, Paket G7): Kacheln, die `outside` nennt, gelten für den Rand als
   * offen. So lassen sich die äußersten Punkte ändern, und zwischen beiden bleibt keine Stufe. Rutschen bleibt im eigenen Gebiet.
   */
  seam(outside: (tx: number, tz: number) => boolean): void {
    const { region } = this;
    const own = this.open ?? ((tx: number, tz: number) => tx >= region.tx && tx < region.tx + region.tw && tz >= region.tz && tz < region.tz + region.th);
    const either = (tx: number, tz: number): boolean => own(tx, tz) || outside(tx, tz);
    for (let index = 0; index < this.free.length; index++) {
      const { i, j } = this.point(index);
      this.free[index] = own(Math.floor(i / TILE_CELLS), Math.floor(j / TILE_CELLS)) && editableIn(either, i, j) ? 1 : 0;
    }
  }

  /** Einheiten, die seit dem Laden gerutscht sind; nur für Klang und Anzeige, nicht Teil des Stands. */
  get slid(): number {
    return this.moved;
  }

  state(): SiteState {
    return {
      columns: [...this.columns].sort(([a], [b]) => a - b),
      sliding: this.open ? this.pending() : Array.from({ length: this.count }, (_, k) => this.queue[(this.head + k) % this.queue.length]!),
    };
  }

  /** Darf sich dieser Punkt ändern? */
  canEdit(i: number, j: number): boolean {
    return inRegion(this.region, i, j) && this.free[regionIndex(this.region, i, j)] === 1;
  }

  /** Lässt das Rutschen den Punkt noch einmal prüfen, etwa wenn daneben eine Kachel aufgegangen ist. */
  wake(i: number, j: number): void {
    if (this.canEdit(i, j)) this.enqueue(regionIndex(this.region, i, j));
  }

  private pending(): number[] {
    const out: number[] = [];
    for (let index = 0; out.length < this.count; index++) if (this.queued[index]) out.push(index);
    return out;
  }

  /** Punkte, die das Rutschen noch prüft; 0 = alles liegt still. */
  get waiting(): number {
    return this.count;
  }

  column(i: number, j: number): Column {
    return this.at(this.index(i, j));
  }

  cm(i: number, j: number): Cm {
    return this.tops[this.index(i, j)]!;
  }

  /** Unberührte Punkte zeigen das Grundgelände (`null`), auch im Gebiet: Dort wächst noch Gras. */
  surface(i: number, j: number): { material: MaterialId; loose: boolean } | null {
    const column = this.columns.get(this.index(i, j));
    return column ? topMaterial(column, this.bands(i, j)) : null;
  }

  /** Oberster Stoff, auch wo noch niemand gegraben hat. */
  top(i: number, j: number): { material: MaterialId; loose: boolean } {
    return topMaterial(this.column(i, j), this.bands(i, j));
  }

  revision(tx: number, tz: number): number {
    const { region } = this;
    const a = tx - region.tx + 1;
    const b = tz - region.tz + 1;
    return a < 0 || b < 0 || a >= region.tw + 2 || b >= region.th + 2 ? 0 : this.revisions[b * (region.tw + 2) + a]!;
  }

  /**
   * Führt einen geprüften Befehl aus und gibt zurück, was dabei bewegt wurde: beim Graben die Ausbeute von oben nach unten, beim
   * Schütten das wirklich Aufgeschüttete. Am festen Rand und an den Höhengrenzen kann das weniger sein als verlangt, auch nichts.
   */
  apply(command: TerrainCommand): LooseLayer[] {
    const { i, j, units } = command;
    if (command.region !== this.region.id || !this.canEdit(i, j)) return [];
    const index = regionIndex(this.region, i, j);
    if (command.kind === 'dump') {
      const n = Math.min(units, HEIGHT_MAX - this.tops[index]!);
      if (n <= 0) return [];
      this.set(i, j, addLoose(this.at(index), command.material, n));
      return [[command.material, n]];
    }
    const loose = takeLoose(this.at(index), units);
    const left = units - sum(loose.taken);
    const firm = left > 0 ? takeFirm(loose.column, this.bands(i, j), left) : { column: loose.column, taken: [] };
    const taken = [...loose.taken, ...firm.taken];
    if (taken.length) this.set(i, j, firm.column);
    return taken;
  }

  /** Wie viele Einheiten schafft `power` Grabkraft an diesem Punkt? Lockeres kostet 1 je Einheit, Gewachsenes seine Härte. */
  unitsFor(i: number, j: number, power: number): number {
    const column = this.column(i, j);
    let left = Math.max(0, Math.floor(power));
    let units = Math.min(left, sum(column.loose));
    left -= units;
    let at = column.firm;
    for (const { material, bottom } of left > 0 ? this.bands(i, j) : []) {
      const end = Math.max(HEIGHT_MIN, bottom);
      if (end >= at) continue;
      const { hardness } = materialOf(material);
      const n = Math.min(at - end, Math.floor(left / hardness));
      units += n;
      left -= n * hardness;
      at -= n;
      if (at > end) break;
    }
    return units;
  }

  /** Setzt eine Säule auf einen früheren Stand, `null` = unberührt. `false`: Dort darf sich nichts ändern. Danach rutscht es wie sonst. */
  restore(index: number, column: Column | null): boolean {
    const { i, j } = this.point(index);
    if (!this.free[index] || this.holds?.(i, j)) return false;
    this.set(i, j, column);
    return true;
  }

  /** Die Säule, wie sie im Stand steht; `null` = unberührt. */
  saved(index: number): Column | null {
    return this.columns.get(index) ?? null;
  }

  /** Höhe des festgeschriebenen Bodens; `null` = kein Punkt dieses Gebiets. */
  groundAt(index: number): Cm | null {
    return this.ground.cm[index] ?? null;
  }

  /** Ein Takt Rutschen. Gibt zurück, wie viele Punkte geprüft wurden. */
  slide(budget = SLIDE_BUDGET): number {
    const steps = Math.min(this.count, budget);
    // Offenes Land: Die Auswahl des Takts steht vorher fest und folgt allein aus der Menge der wartenden Punkte.
    const chosen = this.open && steps > 0 ? this.pending().slice(0, steps) : null;
    for (let k = 0; k < steps; k++) {
      let index: number;
      if (chosen) index = chosen[k]!;
      else {
        index = this.queue[this.head]!;
        this.head = (this.head + 1) % this.queue.length;
      }
      this.count--;
      this.queued[index] = 0;
      this.slidePoint(index);
    }
    return steps;
  }

  /**
   * Rechnet, bis alles still liegt, etwa beim Nachholen. Im Rechteck ändert das Budget je Takt nichts am Ergebnis; im offenen Land
   * zählt die Auswahl je Takt, darum wird dort mit demselben Budget nachgeholt wie im Spiel.
   */
  settle(): void {
    while (this.count > 0) this.slide(this.open ? SLIDE_BUDGET : this.count);
  }

  private slidePoint(index: number): void {
    const { i, j } = this.point(index);
    if (this.holds?.(i, j)) return;
    const column = this.at(index);
    const top = this.tops[index]!;
    const layer = column.loose[column.loose.length - 1];
    const bands = layer ? [] : this.bands(i, j);
    const { material, loose } = topMaterial(column, bands);
    const { looseStep, firmStep } = materialOf(material);
    const step = loose ? looseStep : firmStep;
    if (step === null) return;
    let excess = 0;
    let target: readonly [number, number] | null = null;
    for (let k = 0; k < NEIGHBOURS.length; k++) {
      const [di, dj] = NEIGHBOURS[k]!;
      const other = index + dj * this.width + di;
      // An einer Naht liegt der Nachbar eines Randpunkts schon im anderen Gebiet.
      if (!inRegion(this.region, i + di, j + dj) || !this.free[other]) continue;
      const holds = k < 4 ? step : diagonalStep(step);
      const limit = loose ? holds : Math.max(holds, this.ground.cm[index]! - this.ground.cm[other]! + ROOT_HOLD);
      const over = top - this.tops[other]! - limit;
      if (over > excess && !this.holds?.(i + di, j + dj)) {
        excess = over;
        target = [i + di, j + dj];
      }
    }
    if (!target) return;
    // Nur der oberste Stoff rutscht, was darunter liegt, hat eine eigene Böschung.
    const available = layer ? layer[1] : column.firm - Math.max(HEIGHT_MIN, bands.find((b) => b.bottom < column.firm)?.bottom ?? HEIGHT_MIN);
    const amount = Math.min(available, SLIDE_STEP, (excess + 1) >> 1);
    if (amount <= 0) return;
    const { column: rest } = layer ? takeLoose(column, amount) : takeFirm(column, bands, amount);
    this.moved += amount;
    this.set(i, j, rest);
    this.set(target[0], target[1], addLoose(this.column(target[0], target[1]), material, amount), index);
  }

  private at(index: number): Column {
    return this.columns.get(index) ?? { firm: this.ground.cm[index]!, loose: [] };
  }

  private bands(i: number, j: number) {
    return this.strata.bands(i, j, this.ground.cm[regionIndex(this.region, i, j)]!);
  }

  private index(i: number, j: number): number {
    if (!inRegion(this.region, i, j)) throw new Error(`Punkt ${i}, ${j} liegt nicht im Gebiet ${this.region.id}`);
    return regionIndex(this.region, i, j);
  }

  private point(index: number): { i: number; j: number } {
    return { i: this.region.tx * TILE_CELLS + (index % this.width), j: this.region.tz * TILE_CELLS + Math.floor(index / this.width) };
  }

  private set(i: number, j: number, column: Column | null, from?: number): void {
    const { region } = this;
    const index = regionIndex(this.region, i, j);
    this.watch?.(index, this.saved(index), column, from ?? index);
    if (column) this.columns.set(index, column);
    else this.columns.delete(index);
    this.tops[index] = column ? columnTop(column) : this.ground.cm[index]!;
    this.enqueue(index);
    for (const [di, dj] of NEIGHBOURS) {
      const other = index + dj * this.width + di;
      if (inRegion(region, i + di, j + dj) && this.free[other]) this.enqueue(other);
    }
    // Eine Kachel zeichnet auch die Punkte ihrer Naht und rechnet deren Neigung mit den Nachbarn dahinter.
    for (let tz = Math.ceil((j - TILE_CELLS - 1) / TILE_CELLS); tz <= Math.floor((j + 1) / TILE_CELLS); tz++) {
      for (let tx = Math.ceil((i - TILE_CELLS - 1) / TILE_CELLS); tx <= Math.floor((i + 1) / TILE_CELLS); tx++) {
        this.revisions[(tz - region.tz + 1) * (region.tw + 2) + tx - region.tx + 1]!++;
      }
    }
  }

  private enqueue(index: number): void {
    if (this.queued[index]) return;
    this.queued[index] = 1;
    if (!this.open) this.queue[(this.head + this.count) % this.queue.length] = index;
    this.count++;
  }
}

const sum = (layers: readonly LooseLayer[]): number => layers.reduce((total, [, n]) => total + n, 0);
