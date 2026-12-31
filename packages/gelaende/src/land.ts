/**
 * Offenes Land aus einzelnen Kacheln, das wachsen kann (Geländeaufträge, Paket G2): Gegraben und geschüttet wird über jede
 * Kachelgrenze hinweg. Gespeichert wird je Stück (`LandPiece`) in seinen eigenen Punktnummern; ein Stück ist meist eine Kachel,
 * eine frühere Grube bleibt ein Rechteck. Gerechnet wird je zusammenhängender Fläche in einem `DigSite`; Kacheln, die sich auch
 * nur an einer Ecke berühren, gehören zusammen.
 */
import { TILE_CELLS, locate, tileKey, type Cm } from './grid';
import { editableIn, regionIndex, type FrozenGround, type Region } from './layers';
import { DigSite, SLIDE_BUDGET, type SiteState } from './site';
import type { Column, Strata } from './column';
import type { MaterialId } from './material';

export interface LandPiece extends SiteState {
  region: Region;
  ground: FrozenGround;
}

/** Kennung des Stücks für eine einzelne Kachel; `m` steht für das Minus, denn Kennungen kennen nur a–z, 0–9 und `-`. */
export const landId = (tx: number, tz: number): string => `land-${part(tx)}-${part(tz)}`;
const part = (n: number): string => (n < 0 ? `m${-n}` : `${n}`);
export const isLandId = (id: string): boolean => /^land-m?\d+-m?\d+$/.test(id);

/** Haben zwei Rechtecke eine gemeinsame Kante oder Ecke oder überdecken sie sich? */
export const touches = (a: Region, b: Region): boolean => a.tx <= b.tx + b.tw && b.tx <= a.tx + a.tw && a.tz <= b.tz + b.th && b.tz <= a.tz + a.th;

/**
 * Kennungen der Gebiete, die zum offenen Land gehören: die Kacheln selbst und alle Gruben, die sie (auch über andere Gruben)
 * berühren.
 */
export function connectedLand(regions: readonly Region[]): Set<string> {
  const found = regions.filter(({ id }) => isLandId(id));
  for (let n = 0; n < found.length; n++) {
    for (const region of regions) if (!found.includes(region) && touches(region, found[n]!)) found.push(region);
  }
  return new Set(found.map(({ id }) => id));
}

interface Cluster {
  site: DigSite;
  pieces: Region[];
}

export class Land {
  private readonly pieces = new Map<string, { region: Region; ground: FrozenGround }>();
  private readonly tiles = new Set<string>();
  private clusters: Cluster[] = [];
  private readonly at = new Map<string, Cluster>();
  /** Fassungen aus früheren Zuschnitten, damit `revision` nie zurückläuft. */
  private readonly before = new Map<string, number>();
  private slidEarlier = 0;
  private outside: ((tx: number, tz: number) => boolean) | null = null;

  constructor(private readonly strata: Strata, private readonly holds?: (i: number, j: number) => boolean) {}

  /** Naht zu Nachbargebieten (`DigSite.seam`): Kacheln, die schon jemand anderes führt, halten den Rand nicht fest. */
  seam(outside: (tx: number, tz: number) => boolean): void {
    this.outside = outside;
    for (const { site } of this.clusters) site.seam(outside);
  }

  /** Lädt gespeicherte Stücke, ohne etwas neu anzustoßen. */
  load(pieces: readonly LandPiece[]): void {
    this.rebuild(pieces, false);
  }

  /**
   * Nimmt neue Stücke dazu. Was bisher am Rand liegen blieb, darf danach weiterrutschen. Stücke, deren Kacheln schon offen sind,
   * werden übergangen; zurück kommen die aufgenommenen.
   */
  add(pieces: readonly LandPiece[]): Region[] {
    const taken = new Set(this.tiles);
    const fresh = pieces.filter(({ region }) => {
      const keys = [...tilesOf(region)];
      if (this.pieces.has(region.id) || keys.some((key) => taken.has(key))) return false;
      for (const key of keys) taken.add(key);
      return true;
    });
    if (fresh.length > 0) this.rebuild(fresh, true);
    return fresh.map((p) => p.region);
  }

  has(tx: number, tz: number): boolean {
    return this.tiles.has(tileKey(tx, tz));
  }

  get sites(): readonly DigSite[] {
    return this.clusters.map((c) => c.site);
  }

  /** Das Feld, in dem der Punkt liegt; `null` = kein offenes Land. */
  siteAt(i: number, j: number): DigSite | null {
    const { tx, tz } = locate(i, j);
    return this.at.get(tileKey(tx, tz))?.site ?? null;
  }

  /** Darf sich der Punkt ändern? */
  canEdit(i: number, j: number): boolean {
    const { tx, tz } = locate(i, j);
    return this.has(tx, tz) && editableIn((a, b) => this.has(a, b) || this.outside?.(a, b) === true, i, j);
  }

  cm(i: number, j: number): Cm | null {
    return this.siteAt(i, j)?.cm(i, j) ?? null;
  }

  surface(i: number, j: number): { material: MaterialId; loose: boolean } | null {
    return this.siteAt(i, j)?.surface(i, j) ?? null;
  }

  revision(tx: number, tz: number): number {
    return this.clusters.reduce((sum, { site }) => sum + site.revision(tx, tz), this.before.get(tileKey(tx, tz)) ?? 0);
  }

  get waiting(): number {
    return this.clusters.reduce((sum, { site }) => sum + site.waiting, 0);
  }

  get slid(): number {
    return this.clusters.reduce((sum, { site }) => sum + site.slid, this.slidEarlier);
  }

  /** Ein Takt Rutschen; das Budget gilt für alle Flächen zusammen, in fester Reihenfolge. */
  slide(budget = SLIDE_BUDGET): number {
    let left = budget;
    for (const { site } of this.clusters) {
      if (left <= 0) break;
      left -= site.slide(left);
    }
    return budget - left;
  }

  settle(): void {
    while (this.waiting > 0) this.slide();
  }

  /** Alle Stücke, wie sie gespeichert werden, nach Kennung geordnet. */
  states(): LandPiece[] {
    return this.clusters.flatMap((cluster) => this.split(cluster)).sort((a, b) => (a.region.id < b.region.id ? -1 : 1));
  }

  private split({ site, pieces }: Cluster): LandPiece[] {
    const { columns, sliding } = site.state();
    const out = new Map(pieces.map((region) => [region.id, { region, ground: this.pieces.get(region.id)!.ground, columns: [] as [number, Column][], sliding: [] as number[] }]));
    const width = site.region.tw * TILE_CELLS;
    const owner = new Map(pieces.flatMap((region) => [...tilesOf(region)].map((key) => [key, out.get(region.id)!] as const)));
    const place = (index: number) => {
      const i = site.region.tx * TILE_CELLS + (index % width);
      const j = site.region.tz * TILE_CELLS + Math.floor(index / width);
      const { tx, tz } = locate(i, j);
      const piece = owner.get(tileKey(tx, tz))!;
      return { piece, local: regionIndex(piece.region, i, j) };
    };
    for (const [index, column] of columns) {
      const { piece, local } = place(index);
      piece.columns.push([local, column]);
    }
    for (const index of sliding) {
      const { piece, local } = place(index);
      piece.sliding.push(local);
    }
    for (const piece of out.values()) {
      piece.columns.sort(([a], [b]) => a - b);
      piece.sliding.sort((a, b) => a - b);
    }
    return [...out.values()];
  }

  private rebuild(fresh: readonly LandPiece[], wake: boolean): void {
    const all = [...this.clusters.flatMap((cluster) => this.split(cluster)), ...fresh].sort((a, b) => (a.region.tz - b.region.tz) || (a.region.tx - b.region.tx));
    for (const cluster of this.clusters) {
      this.slidEarlier += cluster.site.slid;
      const { tx, tz, tw, th } = cluster.site.region;
      // Samt dem Ring ringsum, dessen Naht `DigSite` mitzählt.
      for (let b = tz - 1; b <= tz + th; b++) {
        for (let a = tx - 1; a <= tx + tw; a++) {
          const n = cluster.site.revision(a, b);
          if (n > 0) this.before.set(tileKey(a, b), (this.before.get(tileKey(a, b)) ?? 0) + n);
        }
      }
    }
    for (const { region, ground } of fresh) {
      this.pieces.set(region.id, { region, ground });
      for (const key of tilesOf(region)) {
        this.tiles.add(key);
        this.before.set(key, (this.before.get(key) ?? 0) + 1);
      }
    }
    const groups: LandPiece[][] = [];
    for (const piece of all) {
      const near = groups.filter((g) => g.some((other) => touches(other.region, piece.region)));
      if (near.length === 0) groups.push([piece]);
      else {
        near[0]!.push(piece, ...near.slice(1).flat());
        for (const g of near.slice(1)) groups.splice(groups.indexOf(g), 1);
      }
    }
    this.at.clear();
    this.clusters = groups.map((group) => this.join(group));
    for (const cluster of this.clusters) for (const region of cluster.pieces) for (const key of tilesOf(region)) this.at.set(key, cluster);
    if (!wake) return;
    for (const { region } of fresh) {
      // Die Punkte der Nachbarschaft, die bisher am Rand festlagen oder daneben lagen.
      for (let j = region.tz * TILE_CELLS - 2; j < (region.tz + region.th) * TILE_CELLS + 2; j++) {
        for (let i = region.tx * TILE_CELLS - 2; i < (region.tx + region.tw) * TILE_CELLS + 2; i++) {
          const site = this.siteAt(i, j);
          if (site && site.canEdit(i, j) && site.saved(regionIndex(site.region, i, j))) {
            for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) site.wake(i + a, j + b);
          }
        }
      }
    }
  }

  private join(group: readonly LandPiece[]): Cluster {
    const tx = Math.min(...group.map((p) => p.region.tx));
    const tz = Math.min(...group.map((p) => p.region.tz));
    const tw = Math.max(...group.map((p) => p.region.tx + p.region.tw)) - tx;
    const th = Math.max(...group.map((p) => p.region.tz + p.region.th)) - tz;
    const region: Region = { id: 'land', layer: 'group', owner: group[0]!.region.owner, tx, tz, tw, th };
    const width = tw * TILE_CELLS;
    const cm = new Int16Array(width * th * TILE_CELLS);
    const columns: [number, Column][] = [];
    const sliding: number[] = [];
    for (const piece of group) {
      const { region: r, ground } = piece;
      const move = (local: number): number => regionIndex(region, r.tx * TILE_CELLS + (local % ground.width), r.tz * TILE_CELLS + Math.floor(local / ground.width));
      for (let row = 0; row < ground.height; row++) cm.set(ground.cm.subarray(row * ground.width, (row + 1) * ground.width), move(row * ground.width));
      for (const [index, column] of piece.columns) columns.push([move(index), column]);
      for (const index of piece.sliding) sliding.push(move(index));
    }
    const open = new Set(group.flatMap((p) => [...tilesOf(p.region)]));
    const site = new DigSite(region, { width, height: th * TILE_CELLS, cm }, this.strata, { columns, sliding }, this.holds, (a, b) => open.has(tileKey(a, b)));
    if (this.outside) site.seam(this.outside);
    return { site, pieces: group.map((p) => p.region) };
  }
}

function* tilesOf(region: Region): Generator<string> {
  for (let b = 0; b < region.th; b++) for (let a = 0; a < region.tw; a++) yield tileKey(region.tx + a, region.tz + b);
}
