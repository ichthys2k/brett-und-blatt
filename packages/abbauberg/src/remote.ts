/**
 * Der Abbauberg auf dem Gerät: zeigt, was der Server schickt, und ist damit das Höhenfeld für Bühne und Physik. Schickt Stiche und
 * wiederholt nach einem Abbruch den einen, dessen Antwort fehlt.
 */
import { TILE_CELLS, columnTop, inRegion, regionIndex, tileKey, topMaterial, type Cm, type Column, type HeightField, type LiveField, type TileKey, type MaterialId, type Region, type Strata } from '@brett-und-blatt/gelaende';
import type { Account } from '@brett-und-blatt/werkort';
import { mineDepths, mineRegion, mineStrata, type MineSpec } from './hill';
import type { ColumnRow, Stroke, StrokeRefusal } from './mine';
import { unpackGround, type AccountView, type FromMine, type ToMine } from './wire';

/** `account`: gehört sofort mit `creditDug` in den Werkort; `refused`: warum der letzte Stich nichts brachte. */
export interface MineNews {
  account: Account | null;
  refused: StrokeRefusal | null;
}

export class RemoteMine implements LiveField {
  readonly region: Region;
  private readonly strata: Strata;
  private ground: Int16Array = new Int16Array(0);
  private depths: Int16Array = new Int16Array(0);
  private readonly columns = new Map<number, Column>();
  /** Zählt je Kachel; die Naht und ihre Neigung hängen auch an Punkten der Nachbarkacheln. */
  private readonly revisions = new Map<TileKey, number>();
  private seq = 0;
  private open: Stroke | null = null;
  /** Einheiten des unberührten Bergs; mit `left` ergibt das den Füllstand. */
  full = 0;
  /** Noch übrig, in Einheiten. */
  left = 0;
  /** Seit wann der Berg nachwächst (Uhrzeit des Servers) oder `null`. */
  growing: number | null = null;

  /** `base`: Gelände außerhalb des Bergs. */
  constructor(private readonly spec: MineSpec, private readonly base: HeightField) {
    this.region = mineRegion(spec);
    this.strata = mineStrata(spec);
  }

  /** Ist der Boden da? Vorher gibt es keine Höhen. */
  get ready(): boolean {
    return this.ground.length > 0;
  }

  /** Wartet noch ein Stich auf Antwort? Dann nimmt `dig` keinen neuen. */
  get waiting(): boolean {
    return this.open !== null;
  }

  dig(stroke: Omit<Stroke, 'seq'>): ToMine | null {
    if (!this.ready || this.open) return null;
    this.open = { ...stroke, seq: this.seq + 1 };
    return { t: 'stich', ...this.open };
  }

  /** Nimmt eine Nachricht des Servers. `send` ist gesetzt, wenn etwas noch einmal hinaus muss. */
  receive(m: FromMine): MineNews & { send: ToMine | null } {
    if (m.t === 'boden') {
      this.change(m.rows);
      this.left = m.left;
      this.growing = m.growing;
      return { account: null, refused: null, send: null };
    }
    if (m.t === 'berg') {
      this.ground = unpackGround(m.ground);
      this.depths = mineDepths(this.spec, { width: this.region.tw * TILE_CELLS, height: this.region.th * TILE_CELLS, cm: this.ground });
      this.columns.clear();
      const { tx, tz, tw, th } = this.region;
      for (let b = -1; b <= th; b++) for (let a = -1; a <= tw; a++) this.touch(tx + a, tz + b);
      this.change(m.rows);
      this.full = m.full;
      this.left = m.left;
      this.growing = m.growing;
    } else if (this.open?.seq !== m.seq) return { account: this.account(m.account), refused: null, send: null };
    else this.open = null;
    this.seq = m.account?.seq ?? 0;
    // Nach einem Abbruch: Der Stich ist entweder schon gezählt, oder er geht mit derselben Nummer noch einmal hinaus.
    if (this.open && this.open.seq <= this.seq) this.open = null;
    if (this.open) this.open = { ...this.open, seq: this.seq + 1 };
    return { account: this.account(m.account), refused: m.t === 'stich' ? m.refused : null, send: this.open ? { t: 'stich', ...this.open } : null };
  }

  cm(i: number, j: number): Cm {
    if (!this.ready || !inRegion(this.region, i, j)) return this.base.cm(i, j);
    const index = regionIndex(this.region, i, j);
    const column = this.columns.get(index);
    return column ? columnTop(column) : this.ground[index]!;
  }

  surface(i: number, j: number): { material: MaterialId; loose: boolean } | null {
    if (!this.ready || !inRegion(this.region, i, j)) return this.base.surface(i, j);
    const index = regionIndex(this.region, i, j);
    const column = this.columns.get(index);
    return column ? topMaterial(column, this.strata.bands(i, j, this.ground[index]!)) : null;
  }

  /** Einheiten bis zur Sohle, wie sie auch der Server rechnet. */
  above(i: number, j: number): number {
    if (!this.ready || !inRegion(this.region, i, j)) return 0;
    const index = regionIndex(this.region, i, j);
    return Math.max(0, this.cm(i, j) - this.ground[index]! + this.depths[index]!);
  }

  /** Oberster Stoff, auch wo noch niemand gegraben hat. */
  top(i: number, j: number): { material: MaterialId; loose: boolean } {
    const index = regionIndex(this.region, i, j);
    const ground = this.ground[index]!;
    return topMaterial(this.columns.get(index) ?? { firm: ground, loose: [] }, this.strata.bands(i, j, ground));
  }

  revision(tx: number, tz: number): number {
    return this.base.revision(tx, tz) + (this.revisions.get(tileKey(tx, tz)) ?? 0);
  }

  covers(tx: number, tz: number): boolean {
    return this.ready && inRegion(this.region, tx * TILE_CELLS, tz * TILE_CELLS);
  }

  private account(view: AccountView | null): Account | null {
    return view && { mine: this.spec.id, serial: view.serial, total: view.total };
  }

  private change(rows: readonly ColumnRow[]): void {
    const { region } = this;
    const width = region.tw * TILE_CELLS;
    const touched = new Map<TileKey, [number, number]>();
    for (const [at, firm, ...flat] of rows) {
      const index = at!;
      if (firm === undefined) this.columns.delete(index);
      else this.columns.set(index, { firm, loose: Array.from({ length: flat.length / 2 }, (_, k) => [flat[2 * k]!, flat[2 * k + 1]!] as const) });
      const i = region.tx * TILE_CELLS + (index % width);
      const j = region.tz * TILE_CELLS + Math.floor(index / width);
      for (let tz = Math.ceil((j - TILE_CELLS - 1) / TILE_CELLS); tz <= Math.floor((j + 1) / TILE_CELLS); tz++) {
        for (let tx = Math.ceil((i - TILE_CELLS - 1) / TILE_CELLS); tx <= Math.floor((i + 1) / TILE_CELLS); tx++) touched.set(tileKey(tx, tz), [tx, tz]);
      }
    }
    for (const [tx, tz] of touched.values()) this.touch(tx, tz);
  }

  private touch(tx: number, tz: number): void {
    const key = tileKey(tx, tz);
    this.revisions.set(key, (this.revisions.get(key) ?? 0) + 1);
  }
}
