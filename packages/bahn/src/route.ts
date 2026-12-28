/**
 * Straßennetz: der schnellste Weg nach Reisezeit. Lieferanten dürfen überall gehen, nur auf der Wiese langsam; Wagen und Bahnen
 * brauchen ihre Wege. Das Netz wird einmal aus den vermessenen Strecken gebaut, jede Route nur einmal gerechnet und gemerkt. Wer
 * eine Strecke ändert, baut ein neues Netz.
 *
 * Über die Wiese geht es geradeaus; was im Weg ist, sagt `open`. Um ein Hindernis herum wird nicht gesucht.
 */
import type { Cm } from '@brett-und-blatt/gelaende';
import type { Alignment } from './geometry';
import type { TrackKind } from './track';
import { TICKS_PER_SECOND, VEHICLES, type Vehicle, type VehicleKind } from './travel';

/** Eine fertige Strecke: `line` ist `Survey.line`. */
export interface Road {
  kind: TrackKind;
  line: Alignment;
}

export interface Spot {
  x: number;
  z: number;
  /** Geländehöhe in Zentimetern. */
  y: Cm;
}

export interface RoutePoint extends Spot {
  /** Worauf man hierher kommt; `null` = über die Wiese (am Start ohne Bedeutung). */
  on: TrackKind | null;
}

export interface Route {
  ticks: number;
  points: RoutePoint[];
}

/** Alle so viele Zentimeter kann man eine Strecke betreten oder verlassen. */
export const STOP_CM = 1_000;
/** So nah (waagerecht) und so wenig Höhenunterschied, dann sind zwei Strecken verbunden. */
export const JOIN_CM = 300;
const JOIN_RISE = 150;
/** So weit reicht ein Wagen abseits des Wegs zum Laden. */
export const ACCESS_CM = 800;

interface Node extends Spot {
  road: number;
  /** Darf man hier seitlich auf die Wiese? Nicht mitten von einer Brücke. */
  open: boolean;
}

/** Stück einer Strecke oder Übergang zwischen zweien. */
interface Edge {
  to: number;
  kind: TrackKind;
  run: number;
  up: number;
  down: number;
}

const flat = (a: Spot, b: Spot): number => Math.hypot(b.x - a.x, b.z - a.z);

/** Höhe zählt als zusätzlicher Weg, wie in `travelTicks`. */
const ticksFor = (run: number, up: number, down: number, climb: number, speed: number): number =>
  Math.ceil(((run + Math.floor((up * 1_000) / climb) + Math.floor((down * 500) / climb)) * TICKS_PER_SECOND) / speed);

export class RoadNet {
  private readonly nodes: Node[] = [];
  private readonly edges: Edge[][] = [];
  private readonly known = new Map<string, Route | null>();

  constructor(private readonly roads: readonly Road[], private readonly open: (a: Spot, b: Spot) => boolean = () => true) {
    const joins = findJoins(roads);
    const at = new Map<string, number>();
    roads.forEach((road, r) => {
      const { samples, legs } = road.line;
      let last = -1;
      let since = 0;
      let up = 0;
      let down = 0;
      samples.forEach((s, k) => {
        if (k > 0) {
          const rise = s.y - samples[k - 1]!.y;
          since += s.s - samples[k - 1]!.s;
          if (rise > 0) up += rise;
          else down -= rise;
        }
        if (k > 0 && k < samples.length - 1 && since < STOP_CM && !joins.has(`${r}:${k}`)) return;
        const node = this.nodes.push({ x: s.x, y: s.y, z: s.z, road: r, open: k === 0 || k === samples.length - 1 || legs[s.leg]!.build !== 'bridge' }) - 1;
        this.edges.push([]);
        at.set(`${r}:${k}`, node);
        if (last >= 0) {
          this.edges[last]!.push({ to: node, kind: road.kind, run: since, up, down });
          this.edges[node]!.push({ to: last, kind: road.kind, run: since, up: down, down: up });
        }
        last = node;
        since = 0;
        up = 0;
        down = 0;
      });
    });
    for (const [key, others] of joins) {
      const a = at.get(key)!;
      for (const other of others) {
        const b = at.get(other)!;
        const rise = this.nodes[b]!.y - this.nodes[a]!.y;
        // Am Übergang gilt der Belag, auf den man wechselt.
        this.edges[a]!.push({ to: b, kind: this.roads[this.nodes[b]!.road]!.kind, run: flat(this.nodes[a]!, this.nodes[b]!), up: Math.max(0, rise), down: Math.max(0, -rise) });
      }
    }
  }

  /** Haltepunkte im Netz; für Messungen. */
  get size(): number {
    return this.nodes.length;
  }

  /** Schnellster Weg in dieser Richtung, `null` = dieses Fahrzeug kommt nicht hin. */
  route(from: Spot, to: Spot, vehicle: VehicleKind): Route | null {
    const key = `${vehicle} ${from.x} ${from.y} ${from.z} ${to.x} ${to.y} ${to.z}`;
    let route = this.known.get(key);
    if (route === undefined) {
      route = this.search(from, to, VEHICLES[vehicle]);
      this.known.set(key, route);
    }
    return route;
  }

  /** Dijkstra über die Haltepunkte; von jedem führt außerdem die Wiese zu jedem anderen und zum Ziel. */
  private search(from: Spot, to: Spot, vehicle: Vehicle): Route | null {
    const count = this.nodes.length;
    const start = count;
    const goal = count + 1;
    const spot = (n: number): Spot => (n === start ? from : n === goal ? to : this.nodes[n]!);
    const time = new Float64Array(count + 2).fill(Infinity);
    const prev = new Int32Array(count + 2).fill(-1);
    const via: (TrackKind | null)[] = new Array(count + 2).fill(null);
    const done = new Uint8Array(count + 2);
    time[start] = 0;
    /** Befahrbare Haltepunkte: Nur sie und das Ziel lohnen den Weg über die Wiese. */
    const usable = this.nodes.map((n) => vehicle.speed[this.roads[n.road]!.kind] !== undefined);
    const reach = (n: number, next: number, ticks: number, kind: TrackKind | null) => {
      time[next] = ticks;
      prev[next] = n;
      via[next] = kind;
    };
    for (;;) {
      let n = -1;
      for (let k = 0; k < count + 2; k++) if (!done[k] && time[k]! < Infinity && (n < 0 || time[k]! < time[n]!)) n = k;
      if (n < 0) return null;
      if (n === goal) break;
      done[n] = 1;
      for (const e of this.edges[n] ?? []) {
        const speed = vehicle.speed[e.kind];
        if (!speed || done[e.to]) continue;
        const ticks = time[n]! + ticksFor(e.run, e.up, e.down, vehicle.climb, speed);
        if (ticks < time[e.to]!) reach(n, e.to, ticks, e.kind);
      }
      if (n < count && !this.nodes[n]!.open && vehicle.meadow) continue;
      const a = spot(n);
      for (let next = 0; next < count + 2; next++) {
        if (done[next] || next === n || (next < count && !usable[next])) continue;
        const b = spot(next);
        let speed = vehicle.meadow;
        let kind: TrackKind | null = null;
        if (!speed) {
          // Ohne Wiese: nur das kurze Stück zum Weg hin oder vom Weg weg.
          const road = n < count ? n : next < count ? next : -1;
          if (road < 0 || (n < count && next < count) || flat(a, b) > ACCESS_CM) continue;
          kind = this.roads[this.nodes[road]!.road]!.kind;
          speed = vehicle.speed[kind];
          if (!speed) continue;
        } else if (next < count && !this.nodes[next]!.open) continue;
        const rise = b.y - a.y;
        const ticks = time[n]! + ticksFor(flat(a, b), Math.max(0, rise), Math.max(0, -rise), vehicle.climb, speed);
        // `open` erst fragen, wenn der Weg wirklich besser wäre.
        if (ticks < time[next]! && this.open(a, b)) reach(n, next, ticks, kind);
      }
    }
    const points: RoutePoint[] = [];
    for (let n = goal; n >= 0; n = prev[n]!) {
      const { x, y, z } = spot(n);
      points.push({ x, y, z, on: via[n]! });
    }
    return { ticks: time[goal]!, points: points.reverse() };
  }
}

/** Stützpunkte verschiedener Strecken, die aneinanderstoßen oder sich kreuzen: `"strecke:punkt"` → die Gegenstücke. */
function findJoins(roads: readonly Road[]): Map<string, string[]> {
  const grid = new Map<string, { r: number; k: number; x: number; y: number; z: number }[]>();
  const joins = new Map<string, string[]>();
  const link = (a: string, b: string) => joins.set(a, [...(joins.get(a) ?? []), b]);
  roads.forEach((road, r) => {
    const found: { key: string; other: string; road: number; gap: number; s: number }[] = [];
    road.line.samples.forEach((p, k) => {
      const i = Math.floor(p.x / JOIN_CM);
      const j = Math.floor(p.z / JOIN_CM);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          for (const q of grid.get(`${i + di},${j + dj}`) ?? []) {
            const gap = Math.hypot(p.x - q.x, p.z - q.z);
            if (gap <= JOIN_CM && Math.abs(p.y - q.y) <= JOIN_RISE) found.push({ key: `${r}:${k}`, other: `${q.r}:${q.k}`, road: q.r, gap, s: p.s });
          }
        }
      }
    });
    // Je Begegnung zweier Strecken nur ein Übergang, der engste; nebeneinander laufende bekommen alle 10 m einen.
    const taken: { road: number; s: number }[] = [];
    for (const c of found.sort((a, b) => a.gap - b.gap || a.s - b.s)) {
      if (taken.some((t) => t.road === c.road && Math.abs(t.s - c.s) < STOP_CM)) continue;
      taken.push(c);
      link(c.key, c.other);
      link(c.other, c.key);
    }
    road.line.samples.forEach((p, k) => {
      const cell = `${Math.floor(p.x / JOIN_CM)},${Math.floor(p.z / JOIN_CM)}`;
      const list = grid.get(cell);
      const entry = { r, k, x: p.x, y: p.y, z: p.z };
      if (list) list.push(entry);
      else grid.set(cell, [entry]);
    });
  });
  return joins;
}
