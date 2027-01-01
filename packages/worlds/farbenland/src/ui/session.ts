import {
  ActorBook,
  FLAG_REMEMBERED,
  FLAG_UNBUILT,
  FLAG_WET,
  FOG_VISIBLE,
  PING_KINDS,
  PING_SECONDS,
  unpackActors,
  unpackGrid,
  type ActorView,
  type Formation,
  type PingKind,
} from '@brett-und-blatt/strategie/light';
import type { GroundLayer, GroundMark, StageApi, StageLive } from '@brett-und-blatt/strategie/stage';
import { LAND_GROUPS } from '../hud';
import { freshRows, readLandFx } from '../rules';
import { DUTIES, GROUND_PARTS, MAP_SIZE, UNIT_KINDS, type BuildingKind, type Duty, type LandAbility, type LandFrame, type UnitKind } from '../types';
import { Hinter, pushArea, type TeamStand } from './hints';
import { LEAD_ORDER, buildingOf, unitOf } from './kinds';

/*
 * Veränderlicher Stand der Ansicht: letzter Rahmen, Figurenbuch, Boden, Auswahl und Gruppen. Die Bühne liest ihn je Bild,
 * React bekommt höchstens achtmal je Sekunde Bescheid (`subscribe`), bei Eingaben sofort.
 */

export interface UnitNote {
  duty: Duty;
  load: number;
  loadKind: 0 | 1;
  /** Abklingzeit der Fähigkeit in Sekunden. */
  cooldown: number;
}

/** Was der nächste Klick bedeutet. */
export type Targeting =
  | { mode: 'go' | 'advance' | 'patrol' | 'rally' }
  | { mode: 'ability'; ability: LandAbility }
  | { mode: 'build'; building: BuildingKind }
  | { mode: 'ping'; ping: PingKind };

export interface PingView {
  id: string;
  kind: PingKind;
  x: number;
  z: number;
  bornMs: number;
}

const FREE: UnitNote = { duty: 'frei', load: 0, loadKind: 0, cooldown: 0 };
const PUBLISH_MS = 125;
const FOG_HALF = MAP_SIZE / 2;
/** Wege höchstens so vieler Figuren zeichnen, sonst liegt ein Knäuel am Boden. */
const WAY_UNITS = 6;

export class LandSession {
  readonly book = new ActorBook();
  readonly ground: GroundLayer = { paint: new Uint8Array(MAP_SIZE * MAP_SIZE), fog: new Uint8Array(MAP_SIZE * MAP_SIZE), version: 0 };
  readonly live: StageLive = { selected: new Set(), hovered: null, own: null, aims: [], marks: [] };
  api: { current: StageApi | null } = { current: null };
  frame: LandFrame | null = null;
  /** Runde, deren Rahmen gelten (−1 = keine). */
  round = -1;
  notes = new Map<number, UnitNote>();
  groups: number[][] = Array.from({ length: LAND_GROUPS }, () => []);
  /** Gewählte Unterart einer gemischten Auswahl. */
  sub: UnitKind | null = null;
  targeting: Targeting | null = null;
  /** Letzte Zeigerstelle über der Bühne (px relativ zur Bühne). */
  pointer: { x: number; y: number; touch: boolean } | null = null;
  /** Geisterbild am Finger: bleibt liegen, bis es bestätigt wird. */
  ghost: { x: number; z: number } | null = null;
  formation: Formation = 'haufen';
  buildPage = false;
  pings: PingView[] = [];
  /** Flächenanteil des eigenen Teams über die Runde (Prozent). */
  area = { t: 0, values: [] as number[] };
  hinter = new Hinter();
  /** Eigene Beiträge der Runde (nur für den Text am Ende, kein Vergleich). */
  deeds = { orders: 0, builds: 0, trains: 0 };

  /** Nimmt neue Zeilen für Meldungen und Sätze entgegen (jede genau einmal). */
  onNews: (row: readonly number[]) => void = () => undefined;
  onPhrase: (row: readonly number[]) => void = () => undefined;
  onPing: (ping: PingView, row: readonly number[]) => void = () => undefined;
  onFx: (code: number, x: number, z: number) => void = () => undefined;

  private seen = { fx: { last: 0 }, news: { last: 0 }, pings: { last: 0 }, phrases: { last: 0 } };
  private started = false;
  private fogHalf = new Uint8Array(FOG_HALF * FOG_HALF);
  private listeners = new Set<() => void>();
  private lastPublish = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  version = 0;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  snapshot = (): number => this.version;

  /** React wecken: `now` sofort (Eingabe), sonst gebremst. */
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

  /** Alles von vorn für eine neue Runde. */
  begin(round: number): void {
    this.round = round;
    this.book.clear();
    this.ground.paint!.fill(0);
    this.ground.fog!.fill(0);
    this.ground.version += 1;
    this.live.selected.clear();
    this.live.hovered = null;
    this.live.aims = [];
    this.live.marks = [];
    this.frame = null;
    this.notes.clear();
    this.groups = this.groups.map(() => []);
    this.sub = null;
    this.targeting = null;
    this.ghost = null;
    this.buildPage = false;
    this.pings = [];
    this.area = { t: 0, values: [] };
    this.hinter = new Hinter();
    this.deeds = { orders: 0, builds: 0, trains: 0 };
    this.seen = { fx: { last: 0 }, news: { last: 0 }, pings: { last: 0 }, phrases: { last: 0 } };
    this.started = false;
    this.publish(true);
  }

  apply(f: LandFrame, now: number): void {
    const rows = unpackActors(f.a);
    if (!rows) return;
    const first = !this.started;
    this.started = true;
    this.frame = f;
    this.book.apply(rows, now);
    pushArea(this.area, f.t, (f.s[f.team - 1] ?? 0) / 10);
    const cells = this.ground.paint!;
    const part = cells.length / GROUND_PARTS;
    unpackGrid(f.g.d, cells.subarray(f.g.i * part, (f.g.i + 1) * part));
    if (f.f && unpackGrid(f.f, this.fogHalf)) {
      const fog = this.ground.fog!;
      for (let z = 0; z < MAP_SIZE; z += 1) for (let x = 0; x < MAP_SIZE; x += 1) fog[z * MAP_SIZE + x] = this.fogHalf[(z >> 1) * FOG_HALF + (x >> 1)]!;
    }
    // Am Ende liegt die ganze Karte offen.
    if (f.over) this.ground.fog!.fill(FOG_VISIBLE);
    this.ground.version += 1;
    this.notes.clear();
    for (const [id = 0, duty = 0, load = 0, kind = 0, cd = 0] of f.u) this.notes.set(id, { duty: DUTIES[duty] ?? 'frei', load, loadKind: kind === 1 ? 1 : 0, cooldown: cd });

    // Beim Einstieg mitten in die Runde keine alten Ereignisse nachspielen.
    const fx = freshRows(f.fx, this.seen.fx);
    const news = freshRows(f.m, this.seen.news);
    const pings = freshRows(f.p, this.seen.pings);
    const phrases = freshRows(f.h, this.seen.phrases);
    if (!first || f.t < 3) {
      const api = this.api.current;
      for (const row of fx) {
        for (const e of readLandFx(row)) api?.fx(e);
        this.onFx(row[1] ?? -1, (row[2] ?? 0) / 10, (row[3] ?? 0) / 10);
      }
      for (const row of news) this.onNews(row);
      for (const row of phrases) this.onPhrase(row);
      for (const row of pings) {
        const p: PingView = { id: `ping-${row[0]}`, kind: PING_KINDS[row[1] ?? 0] ?? 'hierhin', x: (row[2] ?? 0) / 10, z: (row[3] ?? 0) / 10, bornMs: now };
        this.pings.push(p);
        this.onPing(p, row);
      }
    }
    this.pings = this.pings.filter((p) => now - p.bornMs < PING_SECONDS * 1000);
    this.prune();
    this.marks();
    this.publish();
  }

  get team(): 1 | 2 {
    return this.frame?.team ?? 1;
  }

  isOwn(v: ActorView | undefined): v is ActorView {
    return !!v && v.team === this.team;
  }
  isOwnUnit = (id: number): boolean => {
    const v = this.book.byId.get(id);
    return this.isOwn(v) && unitOf(v.kind) !== null && !(v.flags & FLAG_WET);
  };
  isOwnBuilding = (id: number): boolean => {
    const v = this.book.byId.get(id);
    return this.isOwn(v) && buildingOf(v.kind) !== null;
  };
  note(id: number): UnitNote {
    return this.notes.get(id) ?? FREE;
  }

  /** Eigene, gerade lenkbare Figuren. */
  ownUnits(kind?: UnitKind): ActorView[] {
    const out: ActorView[] = [];
    for (const v of this.book.list) {
      if (v.team !== this.team || v.flags & FLAG_WET) continue;
      const u = unitOf(v.kind);
      if (u && (!kind || u === kind)) out.push(v);
    }
    return out;
  }
  ownBuildings(kind?: BuildingKind, finished = false): ActorView[] {
    return this.book.list.filter((v) => v.team === this.team && buildingOf(v.kind) !== null && (!kind || buildingOf(v.kind) === kind) && !(finished && v.flags & FLAG_UNBUILT));
  }
  idleWorkers(): ActorView[] {
    return this.ownUnits('bauer').filter((v) => this.note(v.id).duty === 'frei');
  }

  selectedUnits(): ActorView[] {
    return [...this.live.selected].filter(this.isOwnUnit).map((id) => this.book.byId.get(id)!);
  }
  selectedBuildings(): ActorView[] {
    return [...this.live.selected].filter(this.isOwnBuilding).map((id) => this.book.byId.get(id)!);
  }
  /** Arten der Auswahl in Befehlsreihenfolge. */
  selectedKinds(): UnitKind[] {
    const have = new Set(this.selectedUnits().map((v) => unitOf(v.kind)!));
    return LEAD_ORDER.filter((k) => have.has(k));
  }
  /** Art, deren Befehle die Leiste zeigt. */
  leadKind(): UnitKind | null {
    const kinds = this.selectedKinds();
    return this.sub && kinds.includes(this.sub) ? this.sub : (kinds[0] ?? null);
  }
  /** Nummern der Auswahl; mit `kind` nur diese Art. */
  unitIds(kind?: UnitKind): number[] {
    return this.selectedUnits().filter((v) => !kind || unitOf(v.kind) === kind).map((v) => v.id).slice(0, 80);
  }

  select(ids: readonly number[], add = false): void {
    const sel = this.live.selected;
    if (!add) {
      sel.clear();
      this.sub = null;
      this.buildPage = false;
    } else if (ids.length === 1 && sel.has(ids[0]!) && sel.size > 1) {
      sel.delete(ids[0]!);
      this.publish(true);
      return;
    }
    // Figuren und Gebäude nie gemischt: Beim Dazunehmen bestimmt die bestehende Auswahl.
    const units = ids.filter(this.isOwnUnit);
    if (add && units.length > 0) for (const id of [...sel]) if (!this.isOwnUnit(id)) sel.delete(id);
    for (const id of units.length > 0 ? units : ids) sel.add(id);
    this.marks();
    this.publish(true);
  }

  cycleSub(): void {
    const kinds = this.selectedKinds();
    if (kinds.length < 2) return;
    const lead = this.leadKind()!;
    this.sub = kinds[(kinds.indexOf(lead) + 1) % kinds.length]!;
    this.buildPage = false;
    this.publish(true);
  }

  storeGroup(i: number): void {
    this.groups[i] = [...this.live.selected].filter((id) => this.isOwnUnit(id) || this.isOwnBuilding(id));
    this.publish(true);
  }
  /** Ruft eine Gruppe; `false`, wenn gerade niemand daraus bereit ist. */
  recallGroup(i: number): boolean {
    const ids = (this.groups[i] ?? []).filter((id) => this.isOwnUnit(id) || this.isOwnBuilding(id));
    if (ids.length === 0) return false;
    this.select(ids);
    return true;
  }

  private prune(): void {
    const sel = this.live.selected;
    for (const id of [...sel]) {
      const v = this.book.byId.get(id);
      if (!v || (v.team === this.team && unitOf(v.kind) !== null && v.flags & FLAG_WET)) sel.delete(id);
    }
    // Gruppen behalten nasse Figuren: Sie kommen trocken zurück. Nur wer ganz weg ist, fällt heraus.
    this.groups = this.groups.map((g) => (g.every((id) => this.book.byId.has(id)) ? g : g.filter((id) => this.book.byId.has(id))));
    if (this.live.hovered !== null && !this.book.byId.has(this.live.hovered)) this.live.hovered = null;
    if (this.buildPage && !this.selectedKinds().includes('bauer')) this.buildPage = false;
  }

  /** Wegpunkte der Auswahl, Sammelpunkte gewählter Gebäude und Zeichen des Teams. */
  private marks(): void {
    const f = this.frame;
    const out: GroundMark[] = [];
    if (f) {
      let shown = 0;
      for (const [id = 0, ...pts] of f.w) {
        const v = this.book.byId.get(id);
        if (!v || !this.live.selected.has(id) || shown >= WAY_UNITS) continue;
        shown += 1;
        let fx = v.x;
        let fz = v.z;
        for (let i = 0; i + 1 < pts.length; i += 2) {
          const x = pts[i]! / 10;
          const z = pts[i + 1]! / 10;
          out.push({ id: `weg-${id}-${i}`, kind: 'way', x, z, fromX: fx, fromZ: fz });
          fx = x;
          fz = z;
        }
      }
      for (const [id = 0, x = 0, z = 0] of f.r) {
        const v = this.book.byId.get(id);
        if (v && this.live.selected.has(id)) out.push({ id: `sammel-${id}`, kind: 'rally', x: x / 10, z: z / 10, fromX: v.x, fromZ: v.z, team: this.team });
      }
    }
    for (const p of this.pings) out.push({ id: p.id, kind: 'ping', x: p.x, z: p.z, ping: p.kind, bornMs: p.bornMs });
    this.live.marks = out;
  }

  /** Reihe eines Gebäudes: Fortschritt 0 bis 1 und Aufträge. */
  queueOf(id: number): { progress: number; jobs: number[] } {
    const q = this.frame?.q.find((r) => r[0] === id);
    return q ? { progress: (q[1] ?? 0) / 100, jobs: q.slice(2) } : { progress: 0, jobs: [] };
  }
  stock(): { color: number; wood: number; used: number; supply: number; perMinute: number } {
    const [color, wood, used, supply, perMinute] = this.frame?.v ?? [0, 0, 0, 0, 0];
    return { color, wood, used, supply, perMinute };
  }
  /** Was das eigene Team gerade hat und braucht (für die Hinweise). */
  teamStand(): TeamStand {
    const workers = this.ownUnits('bauer').map((v) => this.note(v.id));
    const carrying = (kind: 0 | 1) => workers.filter((n) => n.load > 0 && n.loadKind === kind).length;
    const buildings = this.ownBuildings();
    const faded = buildings.find((b) => !(b.flags & FLAG_UNBUILT) && b.dry < 0.7);
    const { color, wood, used, supply } = this.stock();
    return {
      color,
      wood,
      used,
      supply,
      idle: workers.filter((n) => n.duty === 'frei').length,
      carryColor: carrying(0),
      carryWood: carrying(1),
      hutComing: buildings.some((b) => buildingOf(b.kind) === 'huette' && !!(b.flags & FLAG_UNBUILT)),
      faded: faded ? buildingOf(faded.kind) : null,
    };
  }
  isRemembered(v: ActorView): boolean {
    return (v.flags & FLAG_REMEMBERED) !== 0;
  }
  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

export const isFighter = (k: UnitKind | null): boolean => k !== null && k !== 'bauer';
export const UNIT_COUNT = UNIT_KINDS.length;
