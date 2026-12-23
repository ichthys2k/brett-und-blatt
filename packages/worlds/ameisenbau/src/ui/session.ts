import { ActorBook, FLAG_UNBUILT, FLAG_WET, FOG_VISIBLE, unpackActors, unpackGrid, type ActorView } from '@brett-und-blatt/strategie/light';
import type { GroundLayer, GroundMark, StageApi, StageLive } from '@brett-und-blatt/strategie/stage';
import { CELLS, DUTIES, ID, freshRows, kindOf, readFx, roomOf, unitOf, type AntFrame, type Duty, type UnitKind } from '../rules';

/*
 * Veränderlicher Stand der Ansicht: letzter Rahmen, Figurenbuch und Auswahl. Die Bühne liest ihn je Bild, React bekommt
 * höchstens achtmal je Sekunde Bescheid, bei Eingaben sofort.
 */

export type Targeting = { mode: 'go' | 'adv' };
export interface AntNote {
  duty: Duty;
  load: number;
  /** Ziel des laufenden Auftrags. */
  to: [number, number] | null;
}
const FREE: AntNote = { duty: 'frei', load: 0, to: null };
const PUBLISH_MS = 125;
const WAY_UNITS = 6;

export class AntSession {
  readonly book = new ActorBook();
  readonly ground: GroundLayer = { paint: null, fog: new Uint8Array(CELLS * CELLS), version: 0 };
  readonly live: StageLive = { selected: new Set(), hovered: null, own: null, aims: [], marks: [] };
  api: { current: StageApi | null } = { current: null };
  frame: AntFrame | null = null;
  round = -1;
  notes = new Map<number, AntNote>();
  targeting: Targeting | null = null;
  pointer: { x: number; y: number; touch: boolean } | null = null;

  onNews: (row: readonly number[]) => void = () => undefined;
  onFx: (code: number, x: number, z: number) => void = () => undefined;

  private seen = { fx: { last: 0 }, news: { last: 0 } };
  private started = false;
  private listeners = new Set<() => void>();
  private lastPublish = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  version = 0;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  snapshot = (): number => this.version;
  publish(now = false): void {
    const fire = () => {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.lastPublish = performance.now();
      this.version += 1;
      for (const fn of this.listeners) fn();
    };
    const wait = PUBLISH_MS - (performance.now() - this.lastPublish);
    if (now || wait <= 0) fire();
    else if (!this.timer) this.timer = setTimeout(fire, wait);
  }

  begin(round: number): void {
    this.round = round;
    this.book.clear();
    this.ground.fog!.fill(0);
    this.ground.version += 1;
    this.live.selected.clear();
    this.live.hovered = null;
    this.live.aims = [];
    this.live.marks = [];
    this.frame = null;
    this.notes.clear();
    this.targeting = null;
    this.seen = { fx: { last: 0 }, news: { last: 0 } };
    this.started = false;
    this.publish(true);
  }

  apply(f: AntFrame, now: number): void {
    const rows = unpackActors(f.a);
    if (!rows) return;
    const first = !this.started;
    this.started = true;
    this.frame = f;
    this.book.apply(rows, now);
    const fog = this.ground.fog!;
    unpackGrid(f.f, fog);
    if (f.over) fog.fill(FOG_VISIBLE);
    this.ground.version += 1;
    this.notes.clear();
    for (const [id = 0, duty = 0, load = 0, x, z] of f.u) this.notes.set(id, { duty: DUTIES[duty] ?? 'frei', load, to: x === undefined || z === undefined ? null : [x / 10, z / 10] });
    const fx = freshRows(f.fx, this.seen.fx);
    const news = freshRows(f.m, this.seen.news);
    // Beim Einstieg mitten in die Runde keine alten Ereignisse nachspielen.
    if (!first || f.t < 3) {
      for (const row of fx) {
        for (const e of readFx(row, f.team)) this.api.current?.fx(e);
        this.onFx(row[1] ?? -1, (row[2] ?? 0) / 10, (row[3] ?? 0) / 10);
      }
      for (const row of news) this.onNews(row);
    }
    this.prune();
    this.marks();
    this.publish();
  }

  get team(): 1 | 2 {
    return this.frame?.team ?? 1;
  }
  isOwnUnit = (id: number): boolean => {
    const v = this.book.byId.get(id);
    return !!v && v.team === this.team && unitOf(v.kind) !== null && !(v.flags & FLAG_WET);
  };
  /** Königin und eigene Kammern, auch im Bau. */
  isOwnBuilding = (id: number): boolean => {
    const v = this.book.byId.get(id);
    return !!v && v.team === this.team && (roomOf(v.kind) !== null || kindOf(v.kind) === 'koenigin');
  };
  note(id: number): AntNote {
    return this.notes.get(id) ?? FREE;
  }
  ownUnits(kind?: UnitKind): ActorView[] {
    return this.book.list.filter((v) => this.isOwnUnit(v.id) && (!kind || unitOf(v.kind) === kind));
  }
  idleWorkers(): ActorView[] {
    return this.ownUnits('arbeiterin').filter((v) => this.note(v.id).duty === 'frei');
  }
  selectedUnits(): ActorView[] {
    return [...this.live.selected].filter(this.isOwnUnit).map((id) => this.book.byId.get(id)!);
  }
  unitIds(kind?: UnitKind): number[] {
    return this.selectedUnits().filter((v) => !kind || unitOf(v.kind) === kind).map((v) => v.id);
  }
  /** Das eine gewählte Ding, das keine eigene Ameise ist. */
  picked(): ActorView | null {
    if (this.selectedUnits().length > 0) return null;
    const [id] = this.live.selected;
    return id === undefined ? null : (this.book.byId.get(id) ?? null);
  }
  hasRoom(kind: string): boolean {
    return this.book.list.some((v) => v.team === this.team && kindOf(v.kind) === kind && !(v.flags & FLAG_UNBUILT));
  }

  select(ids: readonly number[], add = false): void {
    const sel = this.live.selected;
    const units = ids.filter(this.isOwnUnit);
    if (!add || units.length === 0) sel.clear();
    if (add && units.length === 1 && sel.has(units[0]!) && sel.size > 1) sel.delete(units[0]!);
    else {
      for (const id of [...sel]) if (units.length > 0 && !this.isOwnUnit(id)) sel.delete(id);
      for (const id of units.length > 0 ? units : ids.slice(0, 1)) sel.add(id);
    }
    this.marks();
    this.publish(true);
  }

  private prune(): void {
    const sel = this.live.selected;
    for (const id of [...sel]) {
      const v = this.book.byId.get(id);
      if (v && !(v.team === this.team && unitOf(v.kind) && v.flags & FLAG_WET)) continue;
      sel.delete(id);
      // Der gewählte Erdblock ist weg: Der neue Raum bleibt gewählt, damit gleich eine Kammer folgen kann.
      const room = id - ID.block + ID.room;
      if (id >= ID.block && id < ID.room && sel.size === 0 && this.book.byId.has(room)) sel.add(room);
    }
    if (this.live.hovered !== null && !this.book.byId.has(this.live.hovered)) this.live.hovered = null;
  }

  /** Ziele der gewählten Ameisen. */
  private marks(): void {
    const out: GroundMark[] = [];
    for (const v of this.selectedUnits().slice(0, WAY_UNITS)) {
      const to = this.note(v.id).to;
      if (to) out.push({ id: `weg-${v.id}`, kind: 'way', x: to[0], z: to[1], fromX: v.x, fromZ: v.z });
    }
    this.live.marks = out;
  }
  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
