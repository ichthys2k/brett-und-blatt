/*
 * Eingeebnete Erde wächst wieder zu (#2577): Nur das Aussehen erholt sich, die Form bleibt. Je Geländepunkt zählt, seit wann er so
 * daliegt, gemessen in Takten der Fabrik (auf allen Geräten gleich). Davon merkt sich nur das Gerät etwas; weder Regeln noch
 * Spielstand ändern sich. Was beim Öffnen ohne Merker schon so dalag, ist zugewachsen. Unter Gebautem, auf Halden und in der
 * Grube bleibt es Erde. Rein, ohne three und React.
 */
import { TILE_CELLS, type DigSite, type Region } from '@brett-und-blatt/gelaende';

/** Nach so vielen Takten ist auch der letzte Fleck wieder grün (15 Minuten). Daran hängen alle anderen Zeiten. */
export const GROW_TICKS = 15 * 60 * 20;
/** So oft ändert sich das Bild höchstens (bei 15 Minuten jede Minute); öfter wird der Boden nicht neu gezeichnet. */
const STEP_TICKS = GROW_TICKS / 15;
/** So oft wird nach neu Gegrabenem gesehen. */
const CHECK_TICKS = 100;
/** Stufen zwischen Erde (0) und dem, was vorher da war (1). */
const TUFTS = 0.35;
const MOSTLY = 0.7;

const hash = (i: number, j: number): number => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32;
};

/**
 * Wie weit ein Punkt nach `age` Takten zugewachsen ist. Fleckig: Jeder hat seinen eigenen Beginn (etwa 1,5 bis 6 Minuten) und
 * sein eigenes Ende (7 bis 15 Minuten), Nachbarn wachsen in Büscheln ähnlich.
 */
export function growthOf(age: number, i: number, j: number): number {
  const own = 0.7 * hash(i >> 2, j >> 2) + 0.3 * hash(i, j);
  const share = age / GROW_TICKS;
  const start = 0.1 + 0.3 * own;
  const end = 0.45 + 0.55 * own;
  if (share >= end) return 1;
  if (share < start) return 0;
  return share < (start + end) / 2 ? TUFTS : MOSTLY;
}

interface Spot {
  /** Höhe und Stoff; ändert sich eines, beginnt das Wachsen von vorn. */
  sig: number;
  since: number;
  grown: number;
}

/** Ablage des Merkers, je Gebiet. `null`: Dann vergisst ihn das Neuladen. */
export interface GrowStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
/** Das Paket kennt keinen Browser: Die Web-App meldet hier die Ablage des Geräts an (`apps/web/src/lib/growStore.ts`). */
let deviceStore: () => GrowStore | null = () => null;
export function setDeviceGrowStore(store: () => GrowStore | null): void {
  deviceStore = store;
}
const keyOf = (region: Region): string => `brett-und-blatt:fabrik:gruen:${region.id}`;

interface Saved {
  tick: number;
  spots: [index: number, sig: number, since: number][];
}

export class Regrowth {
  private readonly spots = new Map<number, Spot>();
  private readonly revisions = new Map<string, number>();
  private checked: number;
  private step: number;

  /** `active`: Dieser Punkt wird gerade benutzt (bebaut, Halde, Grube). `now`: Takt beim Öffnen. */
  constructor(
    private readonly dig: DigSite,
    private readonly region: Region,
    private readonly active: (i: number, j: number) => boolean,
    now: number,
    private readonly store: GrowStore | null = deviceStore(),
  ) {
    const saved = this.read(now);
    const known = new Map(saved?.spots.map(([index, sig, since]) => [index, { sig, since }]));
    this.checked = now;
    this.step = Math.floor(now / STEP_TICKS);
    for (const [index] of dig.state().columns) {
      const { i, j } = this.point(index);
      const sig = this.signature(i, j);
      const before = known.get(index);
      // Anders als gemerkt: Das geschah nach dem letzten Blick. Ohne Merker liegt es schon länger so.
      const since = active(i, j) ? now : before?.sig === sig ? before.since : saved ? saved.tick : now - GROW_TICKS;
      this.spots.set(index, { sig, since, grown: active(i, j) ? 0 : growthOf(this.step * STEP_TICKS - since, i, j) });
    }
  }

  /** Wie weit der Punkt zugewachsen ist. Gerade Geändertes ist sofort wieder Erde. */
  grown(i: number, j: number): number {
    const spot = this.spots.get(this.index(i, j));
    return spot && spot.sig === this.signature(i, j) ? spot.grown : 0;
  }

  /** Zählt mit jeder sichtbaren Änderung der Kachel. */
  revision(tx: number, tz: number): number {
    return this.revisions.get(`${tx},${tz}`) ?? 0;
  }

  /** Rechnet bis zum Takt `now`; billig, wenn noch nichts fällig ist. */
  check(now: number): void {
    if (now < this.checked + CHECK_TICKS) return;
    this.checked = now;
    const step = Math.floor(now / STEP_TICKS);
    const due = step !== this.step;
    this.step = step;
    let dirty = due;
    for (const [index] of this.dig.state().columns) {
      const { i, j } = this.point(index);
      const sig = this.signature(i, j);
      const active = this.active(i, j);
      let spot = this.spots.get(index);
      if (!spot || spot.sig !== sig) {
        // Das Neuzeichnen hat hier schon das Graben selbst angestoßen.
        this.spots.set(index, (spot = { sig, since: now, grown: 0 }));
        dirty = true;
      }
      if (active) spot.since = now;
      const grown = active ? 0 : growthOf(step * STEP_TICKS - spot.since, i, j);
      if (grown === spot.grown) continue;
      spot.grown = grown;
      this.touch(i, j);
    }
    if (dirty) this.write();
  }

  private signature(i: number, j: number): number {
    return this.dig.cm(i, j) * 16 + (this.dig.surface(i, j)?.material ?? 0);
  }

  /** Alle Kacheln, die den Punkt zeichnen, wie beim Graben (`DigSite`). */
  private touch(i: number, j: number): void {
    for (let tz = Math.ceil((j - TILE_CELLS - 1) / TILE_CELLS); tz <= Math.floor((j + 1) / TILE_CELLS); tz++) {
      for (let tx = Math.ceil((i - TILE_CELLS - 1) / TILE_CELLS); tx <= Math.floor((i + 1) / TILE_CELLS); tx++) {
        this.revisions.set(`${tx},${tz}`, this.revision(tx, tz) + 1);
      }
    }
  }

  private index(i: number, j: number): number {
    return (j - this.region.tz * TILE_CELLS) * this.region.tw * TILE_CELLS + i - this.region.tx * TILE_CELLS;
  }

  private point(index: number): { i: number; j: number } {
    const width = this.region.tw * TILE_CELLS;
    return { i: this.region.tx * TILE_CELLS + (index % width), j: this.region.tz * TILE_CELLS + Math.floor(index / width) };
  }

  /** `null`: nichts Brauchbares, auch wenn der Merker aus einer späteren Zeit stammt (andere oder neu begonnene Fabrik). */
  private read(now: number): Saved | null {
    try {
      const saved = JSON.parse(this.store?.getItem(keyOf(this.region)) ?? 'null') as Saved | null;
      return saved && Number.isFinite(saved.tick) && saved.tick <= now && Array.isArray(saved.spots) ? saved : null;
    } catch {
      return null;
    }
  }

  private write(): void {
    try {
      const spots = [...this.spots].map(([index, { sig, since }]) => [index, sig, since] as const);
      this.store?.setItem(keyOf(this.region), JSON.stringify({ tick: this.checked, spots }));
    } catch {
      // Kein Platz oder gesperrt: Dann wächst nach dem Neuladen alles Alte als zugewachsen nach.
    }
  }
}
