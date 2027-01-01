import { hasKenneyModel, placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { nearestPoint } from '@brett-und-blatt/gelaende';
import { toWild, type DigWork, type Spot, type TreeSpot, type WildSpecies } from '@brett-und-blatt/graben';
import type { WildCut } from '@brett-und-blatt/werkort';
import { albwegDistance } from './ferne';
import type { FernKachel, FernKacheln } from './fernKacheln';
import { forestSource } from './forst';
import { hochwegDistance } from './gebirge';
import { burgwegDistance, landstrasseAbstand } from './geo/heimat';
import { bambusWegWelt, urwaldWegWelt, wuestenWegWelt } from './geo/laender';
import { inOrtschaft, ortswegAbstand } from './geo/ortschaften';
import { seewegAbstand } from './geo/stausee';
import { landwegDistance } from './kranz';
import { ABSCHNITT } from './physik';
import { STADT_R } from './spec';
import type { Krone } from './trauf';

/*
 * Holz aus der ganzen Welt (#2577): Welche der ohnehin gezeichneten Bäume man fällen darf und welche gerade gefällt sind.
 * Stadtbäume, Bäume an Orten und Bäume an Wegen bleiben stehen. Im Stand liegen nur die gefällten (`WildCut`); alles andere
 * ergibt sich aus der Welt. Rein, ohne three.
 */

export interface WildStand extends Spot {
  /** Dezimeter der Welt und Baumart, wie im Stand. */
  key: string;
  species: WildSpecies;
  /** Boden am Stamm, Mitte und Halbmesser der Krone (Meter). */
  y: number;
  crown: number;
  r: number;
  /** Womit er gezeichnet wird: ein Kenney-Teil oder eine Krone vom Albtrauf mit ihrer Nummer. */
  part?: KenneyPlacement;
  krone?: Krone;
}

/** So weit bleiben Bäume neben Wegen und rund um Orte stehen (Meter). */
const WAY_M = 8;
const PLACE_M = 12;
const TREE = /^tree/;
/** Nur Gestreutes: Bäume, die zu einem Ort gehören, tragen dessen Namen statt eines Rasterfelds. */
const SCATTERED = /-\d+--?\d+_-?\d+$/;
const CELL = 16;

const keyOf = (x: number, z: number): string => {
  const w = toWild(x, z);
  return `${w.x},${w.z}`;
};

/** Steht der Baum weit genug weg von Stadt, Orten und Wegen? */
export function mayFell(x: number, z: number): boolean {
  if (Math.max(Math.abs(x), Math.abs(z)) < STADT_R + PLACE_M || inOrtschaft(x, z, PLACE_M)) return false;
  return [landstrasseAbstand, landwegDistance, albwegDistance, burgwegDistance, seewegAbstand, hochwegDistance, ortswegAbstand, bambusWegWelt, urwaldWegWelt, wuestenWegWelt].every((d) => d(x, z) >= WAY_M);
}

/** Länder, in denen keine Buchen wachsen. */
const NO_BEECH = /^biom-(regenwald|savanne|wueste|bambusberge)-/;

/** Eichen, Obstbäume, Palmen und alles in den warmen Ländern sind weder Buche noch Fichte. */
export function wildSpecies(model: string, id = ''): WildSpecies {
  if (/^tree$|pine/.test(model)) return 2;
  return NO_BEECH.test(id) || /palm|plateau|oak|fat/.test(model) ? 0 : 1;
}

type Part = KenneyPlacement & { id?: string; from?: string };

function fromPart(p: Part): WildStand {
  const { min, max } = placementBox(p);
  const [x, y, z] = p.pos;
  return { key: keyOf(x, z), species: wildSpecies(p.model, p.id), x, z, y, crown: y + (max[1] - y) * 0.65, r: Math.max(max[0] - min[0], max[2] - min[2]) / 2, part: p };
}

class Index {
  private readonly cells = new Map<string, WildStand[]>();
  readonly byKey = new Map<string, WildStand>();

  constructor(stands: readonly WildStand[]) {
    for (const s of stands) {
      if (this.byKey.has(s.key)) continue;
      this.byKey.set(s.key, s);
      const cell = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
      const list = this.cells.get(cell);
      if (list) list.push(s);
      else this.cells.set(cell, [s]);
    }
  }

  *around(x: number, z: number, reach: number): Generator<WildStand> {
    for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i += 1) {
      for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j += 1) {
        for (const s of this.cells.get(`${i},${j}`) ?? []) if (Math.hypot(s.x - x, s.z - z) <= reach) yield s;
      }
    }
  }
}

/** Alle fällbaren Bäume einer Welt: `parts` stehen fest, die des fernen Landes entstehen mit ihren Kacheln. */
export class WildWood {
  private readonly fixed: Index;
  private readonly tiles = new WeakMap<FernKachel, Index>();
  private readonly allowed = new Map<string, boolean>();

  constructor(parts: readonly Part[], kronen: readonly Krone[], height: (x: number, z: number) => number, private readonly far: Pick<FernKacheln, 'at'> | null) {
    this.fixed = new Index([
      ...parts.filter((p) => TREE.test(p.model) && (p.from === 'wald' || (p.from === 'biom' && SCATTERED.test(p.id ?? ''))) && hasKenneyModel(p)).map(fromPart),
      ...kronen.map((k): WildStand => {
        const y = height(k.x, k.z);
        return { key: keyOf(k.x, k.z), species: k.nadel ? 2 : 1, x: k.x, z: k.z, y, crown: y + k.r * (k.nadel ? 1.6 : 1.25), r: k.r, krone: k };
      }),
    ]);
  }

  private tile(ix: number, iz: number): Index | null {
    const tile = this.far?.at(ix, iz);
    if (!tile) return null;
    let index = this.tiles.get(tile);
    if (!index) this.tiles.set(tile, (index = new Index(tile.gross.filter((p) => TREE.test(p.model) && hasKenneyModel(p)).map(fromPart))));
    return index;
  }

  /** Bäume um die Stelle, die man fällen darf; ob sie noch stehen, weiß `WildSource`. */
  around(x: number, z: number, reach: number): WildStand[] {
    const out = [...this.fixed.around(x, z, reach)];
    for (let ix = Math.floor((x - reach) / ABSCHNITT); ix <= Math.floor((x + reach) / ABSCHNITT); ix += 1) {
      for (let iz = Math.floor((z - reach) / ABSCHNITT); iz <= Math.floor((z + reach) / ABSCHNITT); iz += 1) out.push(...(this.tile(ix, iz)?.around(x, z, reach) ?? []));
    }
    return out.filter((s) => this.free(s));
  }

  /** Der Baum an dieser Stelle (Dezimeter), wenn man ihn fällen darf. */
  at(x: number, z: number): WildStand | null {
    const key = `${x},${z}`;
    const s = this.fixed.byKey.get(key) ?? this.tile(Math.floor(x / 10 / ABSCHNITT), Math.floor(z / 10 / ABSCHNITT))?.byKey.get(key);
    return s && this.free(s) ? s : null;
  }

  private free(s: WildStand): boolean {
    let ok = this.allowed.get(s.key);
    if (ok === undefined) this.allowed.set(s.key, (ok = mayFell(s.x, s.z)));
    // Im Wäldchen gelten dessen eigene Bäume.
    return ok && !forestSource.covers(s.x, s.z);
  }
}

/** Fläche in Weltmetern, auf der keine Bäume stehen (Bauplätze der Fabrik, Trasse der Bahn). */
export interface TreeFreeRect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const inside = (r: TreeFreeRect, x: number, z: number, margin: number): boolean => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin;

/**
 * Die Bäume der Welt, die auf freien Flächen stehen, als Schlüssel wie im Stand. Kronen zählen schon, wenn sie halb hineinragen.
 * Fernes pflanzt `FernKacheln` dort gar nicht erst.
 */
export function clearedTrees(parts: readonly Part[], kronen: readonly Krone[], frei: readonly TreeFreeRect[]): ReadonlySet<string> {
  const out = new Set<string>();
  if (frei.length === 0) return out;
  for (const { model, pos: [x, , z] } of parts) if (TREE.test(model) && frei.some((r) => inside(r, x, z, 0))) out.add(keyOf(x, z));
  for (const k of kronen) if (frei.some((r) => inside(r, k.x, k.z, k.r / 2))) out.add(keyOf(k.x, k.z));
  return out;
}

/** Was gerade gefällt oder geräumt ist. Zeichnung, Physik und Werkort lesen hier; ohne `wood` steht jeder Baum. */
export class WildSource {
  private wood: WildWood | null = null;
  private seen: readonly WildCut[] = [];
  private gone = new Set<string>();
  /** Unter Gebautem: nur ausgeblendet, nichts davon kommt in den Stand. */
  private cleared: ReadonlySet<string> = new Set();
  private changes = 0;
  private readonly sections = new Map<string, number>();

  /** Steigt bei jeder Änderung und fällt nie zurück. */
  get version(): number {
    return this.changes;
  }

  set(wood: WildWood | null): void {
    this.wood = wood;
    if (!wood) this.show([]);
  }

  /** Übernimmt den Stand; unveränderte Listen kosten nichts. */
  update(work: Pick<DigWork, 'wildCuts'>): void {
    const cuts = work.wildCuts;
    if (cuts !== this.seen) this.show(cuts);
  }

  private show(cuts: readonly WildCut[]): void {
    this.seen = cuts;
    const next = new Set(cuts.filter((c) => c[3] === 0).map(([x, z]) => `${x},${z}`));
    const changed = [...next].filter((k) => !this.gone.has(k)).concat([...this.gone].filter((k) => !next.has(k)));
    if (changed.length === 0) return;
    this.gone = next;
    this.touch(changed);
  }

  /** Bäume auf freien Flächen (`clearedTrees`) verschwinden, solange dort gebaut ist. */
  clear(cleared: ReadonlySet<string>): void {
    const changed = [...cleared].filter((k) => !this.cleared.has(k)).concat([...this.cleared].filter((k) => !cleared.has(k)));
    this.cleared = cleared;
    if (changed.length > 0) this.touch(changed);
  }

  private touch(changed: readonly string[]): void {
    this.changes += 1;
    for (const key of changed) {
      const [x, z] = key.split(',').map(Number) as [number, number];
      const section = `${Math.floor(x / 10 / ABSCHNITT)},${Math.floor(z / 10 / ABSCHNITT)}`;
      this.sections.set(section, (this.sections.get(section) ?? 0) + 1);
    }
  }

  /** Ist der Baum an dieser Stelle (Meter) gefällt? */
  has(x: number, z: number): boolean {
    return this.gone.size + this.cleared.size > 0 && this.missing(keyOf(x, z));
  }

  private missing(key: string): boolean {
    return this.gone.has(key) || this.cleared.has(key);
  }

  /** Für die Physik: steigt, sobald sich in diesem Abschnitt etwas ändert. */
  revision(ix: number, iz: number): number {
    return this.sections.get(`${ix},${iz}`) ?? 0;
  }

  species(x: number, z: number): WildSpecies | null {
    return this.wood?.at(x, z)?.species ?? null;
  }

  at(x: number, z: number): WildStand | null {
    return this.wood?.at(x, z) ?? null;
  }

  /** Stehende Bäume um die Figur, die man fällen darf. */
  spots(feet: Spot, reach: number): (TreeSpot & { stand: WildStand })[] {
    return (this.wood?.around(feet.x, feet.z, reach) ?? [])
      .filter((s) => !this.missing(s.key))
      .map((s) => ({ ...nearestPoint(s.x, s.z), x: s.x, z: s.z, y: s.y, crown: s.crown, r: s.r, wild: toWild(s.x, s.z), stand: s }));
  }

  /** Stümpfe im Umkreis. */
  stumps(x: number, z: number, reach: number): WildStand[] {
    return this.seen.flatMap(([wx, wz, , left]) => (left === 0 && !this.cleared.has(`${wx},${wz}`) && Math.hypot(wx / 10 - x, wz / 10 - z) <= reach ? (this.wood?.at(wx, wz) ?? []) : []));
  }
}

/** Der Holzschlag der gespielten Welt. */
export const wildSource = new WildSource();
