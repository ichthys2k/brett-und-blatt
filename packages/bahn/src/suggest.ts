/**
 * Streckenvorschlag für die Eisenbahn: ein Entwurf zwischen zwei Punkten, den man danach ändert wie selbst gesetzte Punkte.
 * Gebaut wird dadurch nichts. Zurück kommt nur, was `surveyTrack` ohne eine einzige Meldung annimmt, sonst `null`.
 *
 * Ablauf: A* über ein grobes Raster mit 16 Richtungen und mitgeführter Gleishöhe, dann Knicke weglassen, solange es nicht teurer
 * wird, dann das Höhenprofil glätten und je Abschnitt Damm, Mauer oder Brücke wählen. Nur Grundrechenarten und Wurzel, kein
 * Zufall: Dieselbe Eingabe ergibt überall denselben Vorschlag.
 */
import { CELL_M, HEIGHT_MAX, HEIGHT_MIN, heightAt, materialOf, type Cm } from '@brett-und-blatt/gelaende';
import { MIN_LEG_CM, alignment, type Sample } from './geometry';
import type { Spot } from './route';
import { FILL_MATERIAL, HALF_WIDTH, MAX_EARTH, ROCK_STEP, TRACK_RULES } from './rules';
import { surveyTrack, type Blocked, type Site } from './survey';
import { MAX_POINTS, TRACK_FORMAT, validTrack, type LegBuild, type Track, type TrackPoint } from './track';

export interface SuggestOptions {
  /** Größte Steigung in Promille; lockerer als die Regel der Eisenbahn wird sie nie. */
  maxGrade?: number;
  /** Bogenhalbmesser in Zentimetern; enger als die Regel der Eisenbahn wird er nie. */
  radius?: number;
  /** So viele Punkte darf der Vorschlag höchstens haben. */
  maxPoints?: number;
}

/** Ohne Angabe so viele Punkte, wie eine Strecke der gemeinsamen Stadt haben darf (`MAX_SHARED_POINTS` in `fabrik-gelaende`). */
export const SUGGEST_POINTS = 40;

const RULES = TRACK_RULES.rail;
const CELL_CM = CELL_M * 100;
const FILL_STEP = materialOf(FILL_MATERIAL).looseStep;
/** Ab dieser Dammhöhe ist eine Brücke günstiger. */
const DECK_FROM = 800;
/** So nah am Gleis darf nichts Geschütztes liegen: Planum und halber Abstand zweier Stützpunkte. */
const KEEP_OFF = HALF_WIDTH + 20;
/** So nah am Wasser liegt das Gleis auf einer Brücke. */
const WET = HALF_WIDTH + 210;
/** Abstand zusätzlicher Punkte zum nächsten Punkt und zum Ende eines Bogens. */
const GAP = MIN_LEG_CM + 100;
const ARC_GAP = 100;
/** Zwei Brücken oder Mauern, die näher beieinander liegen, werden eine. */
const MERGE = 3_000;
/** Ein Knick weniger ist so viel Umweg wert. */
const CORNER_PRICE = 500;
/** So oft wird je Vorschlag höchstens vermessen, damit ein aussichtsloser Fall nicht ewig rechnet. */
const MAX_SURVEYS = 24;
/** Höhenstufe, in der zwei Wege zur selben Stelle als gleich gelten. */
const LEVEL = 300;
const LEVELS = Math.ceil((HEIGHT_MAX - HEIGHT_MIN) / LEVEL) + 1;

interface Effort {
  /** Zusätzlicher Abstand zu Geschütztem. */
  spare: number;
  /** So schwer wiegen Erdbau und Brücken. */
  care: number;
  /** So viel schwerer als der bisherige Preis wiegt der Rest bis zum Ziel: Mehr findet schneller etwas, aber Teureres. */
  pull: number;
  /** So viele Zustände sieht sich die Suche höchstens an. */
  visits: number;
}
/** Erst gründlich mit Abstand zu Häusern, dann zielstrebiger, zuletzt so knapp und mit so viel Erdbau wie erlaubt. */
const EFFORTS: readonly Effort[] = [
  { spare: 200, care: 1, pull: 1.4, visits: 15_000 },
  { spare: 200, care: 1, pull: 2.5, visits: 40_000 },
  { spare: 0, care: 0.3, pull: 2.5, visits: 40_000 },
];

/** Die 16 Richtungen der Reihe nach; benachbarte liegen höchstens 27° auseinander. */
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1],
  [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1],
];
/** cos und tan(θ/2) des größten Knicks der Suche (etwas über 26,6°). */
const TURN_COS = 0.89;
const TURN_TAN = 0.2413;

interface P { x: number; z: number }
const dist = (a: P, b: P): number => Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.z - a.z) * (b.z - a.z));

const UNKNOWN = -2_147_483_648;
const TABUS: readonly (Blocked | null)[] = [null, 'water', 'protected'];
/** So viele Rasterpunkte neben dem Rechteck braucht noch die Böschung. */
const RIM = 20;

/** Gelände und Sperren, jede Stelle nur einmal gefragt. */
class Ground {
  readonly lo: P;
  readonly hi: P;
  private readonly i0: number;
  private readonly j0: number;
  private readonly wide: number;
  private readonly deep: number;
  private readonly heights: Int32Array;
  /** 0 = noch nicht gefragt, sonst 1 + Nummer in `TABUS`. */
  private readonly tabus: Uint8Array;
  private readonly field = { cm: (i: number, j: number): Cm => this.cm(i, j) };

  /** Gesucht wird nur im Rechteck um beide Enden, mit Platz für Umwege. */
  constructor(private readonly site: Site, start: P, end: P) {
    const margin = Math.min(60_000, Math.max(20_000, dist(start, end) / 2));
    this.lo = { x: Math.min(start.x, end.x) - margin, z: Math.min(start.z, end.z) - margin };
    this.hi = { x: Math.max(start.x, end.x) + margin, z: Math.max(start.z, end.z) + margin };
    this.i0 = Math.floor(this.lo.x / CELL_CM) - RIM;
    this.j0 = Math.floor(this.lo.z / CELL_CM) - RIM;
    this.wide = Math.ceil(this.hi.x / CELL_CM) + RIM - this.i0 + 1;
    this.deep = Math.ceil(this.hi.z / CELL_CM) + RIM - this.j0 + 1;
    this.heights = new Int32Array(this.wide * this.deep).fill(UNKNOWN);
    this.tabus = new Uint8Array(site.blocked ? this.wide * this.deep : 0);
  }

  private index(i: number, j: number): number {
    const [a, b] = [i - this.i0, j - this.j0];
    return a >= 0 && b >= 0 && a < this.wide && b < this.deep ? b * this.wide + a : -1;
  }

  private cm(i: number, j: number): Cm {
    const at = this.index(i, j);
    if (at < 0) return this.site.field.cm(i, j);
    if (this.heights[at] === UNKNOWN) this.heights[at] = this.site.field.cm(i, j);
    return this.heights[at]!;
  }

  at(x: number, z: number): Cm {
    return Math.round(heightAt(this.field, x / 100, z / 100) * 100);
  }

  tabu(i: number, j: number): Blocked | null {
    if (!this.site.blocked) return null;
    const at = this.index(i, j);
    if (at < 0) return this.site.blocked(i + 0, j + 0);
    if (!this.tabus[at]) this.tabus[at] = 1 + TABUS.indexOf(this.site.blocked(i + 0, j + 0));
    return TABUS[this.tabus[at]! - 1]!;
  }

  /** Liegt so nah an der Stelle etwas von dieser Art? */
  near(x: number, z: number, reach: number, kind?: Blocked): boolean {
    if (!this.site.blocked) return false;
    for (let j = Math.ceil((z - reach) / CELL_CM); j <= Math.floor((z + reach) / CELL_CM); j++) {
      for (let i = Math.ceil((x - reach) / CELL_CM); i <= Math.floor((x + reach) / CELL_CM); i++) {
        if ((i * CELL_CM - x) * (i * CELL_CM - x) + (j * CELL_CM - z) * (j * CELL_CM - z) > reach * reach) continue;
        const t = this.tabu(i, j);
        if (t && (!kind || t === kind)) return true;
      }
    }
    return false;
  }

  /** Schritt des Anschnitts im Stoff an dieser Stelle. */
  cutStep(x: number, z: number): Cm {
    const top = this.site.field.surface(Math.round(x / CELL_CM) + 0, Math.round(z / CELL_CM) + 0);
    const m = materialOf(top?.material ?? FILL_MATERIAL);
    return top && !top.loose ? m.firmStep ?? ROCK_STEP : m.looseStep;
  }
}

/** Preis je Zentimeter Strecke, wenn das Gleis `over` cm über dem Boden liegt; 1 = ebenes Gleis ohne Erdbau. */
function price(over: Cm, wet: boolean): number {
  if (wet || over > DECK_FROM) return over > RULES.bridgeHeight ? Infinity : 4 + Math.max(0, over) / 300;
  if (over < -MAX_EARTH) return Infinity;
  const h = Math.abs(over) / 100;
  return 1 + (6 * h + 1.33 * h * h) / 20;
}

/** Eine Linie mit ihrem geglätteten Höhenprofil je Stützpunkt. */
interface Draft {
  points: readonly P[];
  samples: readonly Sample[];
  ground: Cm[];
  wet: boolean[];
  /** Höhe, die das Gleis über Wasser mindestens hat: das Ufer. */
  aim: number[];
  y: number[];
  price: number;
}

export function suggestTrack(site: Site, start: Spot, end: Spot, options: SuggestOptions = {}): Track | null {
  const grade = Math.min(RULES.grade, options.maxGrade ?? RULES.grade);
  const radius = Math.max(RULES.radius, options.radius ?? RULES.radius);
  const maxPoints = Math.min(MAX_POINTS, options.maxPoints ?? SUGGEST_POINTS);
  const direct = trackOf([start, end], start.y, end.y, radius);
  if (!(grade >= 0) || !(maxPoints >= 2) || !validTrack(direct) || !alignment(direct).ok) return null;

  const job: Job = { site, ground: new Ground(site, start, end), start, end, grade, radius, maxPoints, surveys: MAX_SURVEYS };
  let straight = draft(job, [start, end]);
  // Kostet die Gerade kaum mehr als ebenes Gleis, gibt es nichts zu suchen.
  if (straight && straight.price < 1.05 * dist(start, end)) {
    const track = finish(job, straight);
    if (track) return track;
    straight = null;
  }
  for (const effort of EFFORTS) {
    const found = search(job, effort);
    const raw = found && draft(job, found);
    const thin = raw && thinOut(job, raw);
    const drafts = [straight, thin, raw].filter((d): d is Draft => !!d).sort((a, b) => a.price - b.price);
    for (const d of drafts) {
      const track = finish(job, d);
      if (track) return track;
      if (d === straight) straight = null;
    }
  }
  return null;
}

interface Job {
  site: Site;
  ground: Ground;
  start: Spot;
  end: Spot;
  grade: number;
  radius: number;
  maxPoints: number;
  /** So oft darf noch vermessen werden; das dauert am längsten. */
  surveys: number;
}

function trackOf(points: readonly P[], from: Cm, to: Cm, radius: number): Track {
  const last = points.length - 1;
  return {
    format: TRACK_FORMAT,
    kind: 'rail',
    points: points.map((p, i) => ({ x: p.x, z: p.z, y: i === last ? to : from, ...(i > 0 && i < last ? { radius } : {}) })),
  };
}

// ---------------------------------------------------------------- Suche

interface Label {
  cx: number;
  cz: number;
  dir: number;
  y: number;
  cost: number;
  prev: Label | null;
}

/** Stück von einem Rasterpunkt zum nächsten in einer Richtung; `null` = gesperrt. */
type Piece = { ground: Cm; wet: boolean }[] | null;

/** Knickpunkte des günstigsten Wegs im groben Raster, samt Anfang und Ende. */
function search(job: Job, { spare, care, pull, visits }: Effort): P[] | null {
  const { ground, start, end, radius } = job;
  const away = dist(start, end);
  const cell = Math.min(1_600, Math.max(800, Math.ceil((0.22 * radius) / 100) * 100, Math.ceil(away / 8_000) * 100));
  // Der Bogen kürzt den Weg etwas ab; ohne diese Reserve wäre er am Ende zu steil.
  const grade = (job.grade * 0.97) / 1_000;
  const { lo, hi } = ground;
  const keep = KEEP_OFF + Math.ceil(0.03 * radius) + spare;
  const lengths = DIRS.map(([dx, dz]) => Math.sqrt(dx * dx + dz * dz) * cell);
  /** So viele Stücke geht es nach einem Knick mindestens geradeaus, damit zwei Bogen dazwischen passen. */
  const runs = lengths.map((l) => Math.max(1, Math.ceil((2 * TURN_TAN * radius + 10) / l)));
  const cost = (over: Cm, wet: boolean): number => 1 + (price(over, wet) - 1) * care;

  const pieceOf = (a: P, b: P): Piece => {
    const n = Math.max(1, Math.ceil(dist(a, b) / 400));
    const out: { ground: Cm; wet: boolean }[] = [];
    for (let k = 1; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n;
      const z = a.z + ((b.z - a.z) * k) / n;
      if (ground.near(x, z, keep, 'protected')) return null;
      out.push({ ground: ground.at(x, z), wet: ground.near(x, z, WET, 'water') });
    }
    return out;
  };
  const pieces = new Map<number, Piece>();
  const west = Math.ceil((lo.x - start.x) / cell);
  const north = Math.ceil((lo.z - start.z) / cell);
  const rows = Math.floor((hi.z - start.z) / cell) - north + 1;
  const spot = (cx: number, cz: number): P => ({ x: start.x + cx * cell, z: start.z + cz * cell });
  const idOf = (cx: number, cz: number, dir: number): number => ((cx - west) * rows + cz - north) * 16 + dir;
  const stateOf = (cx: number, cz: number, dir: number, y: number): number => idOf(cx, cz, dir) * LEVELS + Math.round((y - HEIGHT_MIN) / LEVEL);
  const pieceAt = (cx: number, cz: number, dir: number): Piece => {
    const id = idOf(cx, cz, dir);
    let piece = pieces.get(id);
    if (piece === undefined) pieces.set(id, (piece = pieceOf(spot(cx, cz), spot(cx + DIRS[dir]![0], cz + DIRS[dir]![1]))));
    return piece;
  };

  const rest = (p: P, y: number): number => Math.max(dist(p, end), grade > 0 ? Math.abs(end.y - y) / grade : 0);
  const heap = new Heap();
  const best = new Map<number, number>();
  const offer = (cx: number, cz: number, dir: number, y: number, total: number, prev: Label | null): void => {
    const id = stateOf(cx, cz, dir, y);
    const old = best.get(id);
    if (old !== undefined && old <= total) return;
    best.set(id, total);
    heap.push({ cx, cz, dir, y, cost: total, prev }, total + pull * rest(spot(cx, cz), y));
  };
  const done = new Set<number>();
  for (let dir = 0; dir < 16; dir++) offer(0, 0, dir, start.y, 0, null);

  for (let left = visits; left > 0;) {
    const at = heap.pop();
    if (!at) return null;
    // `dir` −1 steht für das Ziel.
    if (at.dir < 0) return corners(at.prev!, spot, end);
    const id = stateOf(at.cx, at.cz, at.dir, at.y);
    if (done.has(id)) continue;
    done.add(id);
    left--;
    const here = spot(at.cx, at.cz);

    const last = dist(here, end);
    if (at.prev && last <= 5 * cell && last >= Math.max(MIN_LEG_CM + 1, TURN_TAN * radius + 10) && Math.abs(end.y - at.y) <= grade * last) {
      const [dx, dz] = DIRS[at.dir]!;
      const cos = ((end.x - here.x) * dx + (end.z - here.z) * dz) * cell / (last * lengths[at.dir]!);
      const piece = cos >= TURN_COS ? pieceOf(here, end) : null;
      if (piece) {
        let total = at.cost;
        piece.forEach((s, k) => { total += (last / piece.length) * cost(at.y + ((end.y - at.y) * (k + 1)) / piece.length - s.ground, s.wet); });
        if (total < Infinity) heap.push({ cx: 0, cz: 0, dir: -1, y: end.y, cost: total, prev: at }, total);
      }
    }

    for (const turn of [0, 1, -1]) {
      // Am Anfang steht schon jede Richtung zur Wahl.
      if (turn && !at.prev) continue;
      const dir = (at.dir + turn + 16) % 16;
      const [dx, dz] = DIRS[dir]!;
      const count = turn || !at.prev ? runs[dir]! : 1;
      const to = spot(at.cx + dx * count, at.cz + dz * count);
      if (to.x < lo.x || to.z < lo.z || to.x > hi.x || to.z > hi.z) continue;
      const way: NonNullable<Piece>[] = [];
      for (let n = 0; n < count; n++) {
        const piece = pieceAt(at.cx + dx * n, at.cz + dz * n, dir);
        if (!piece) break;
        way.push(piece);
      }
      if (way.length < count) continue;
      const length = lengths[dir]! * count;
      const most = grade * length;
      const each = way[0]!.length;
      const goal = way[count - 1]![each - 1]!;
      const follow = goal.wet ? at.y : Math.max(at.y - most, Math.min(at.y + most, goal.ground));
      // Dem Gelände nach oder schon auf die Höhe des Ziels zu; das endgültige Profil rechnet später `profile`.
      const ahead = Math.max(at.y - most, Math.min(at.y + most, end.y));
      for (const y of ahead === follow ? [follow] : [follow, ahead]) {
        let total = at.cost + (turn ? CORNER_PRICE : 0);
        const parts = count * each;
        for (let k = 0; k < parts; k++) {
          const s = way[Math.floor(k / each)]![k % each]!;
          total += (length / parts) * cost(at.y + ((y - at.y) * (k + 1)) / parts - s.ground, s.wet);
        }
        if (total < Infinity) offer(at.cx + dx * count, at.cz + dz * count, dir, y, total, at);
      }
    }
  }
  return null;
}

function corners(last: Label, spot: (cx: number, cz: number) => P, end: P): P[] {
  const out: P[] = [{ x: end.x, z: end.z }, spot(last.cx, last.cz)];
  let dir = last.dir;
  for (let l = last.prev; l; l = l.prev) {
    // Der Knick liegt dort, wo die Richtung wechselt; am Anfang gibt es keinen.
    if (l.dir !== dir || !l.prev) out.push(spot(l.cx, l.cz));
    dir = l.dir;
  }
  return out.reverse();
}

/** Kleinster Wert zuerst, bei Gleichstand der ältere Eintrag. */
class Heap {
  private readonly items: { label: Label; key: number; age: number }[] = [];
  private age = 0;

  push(label: Label, key: number): void {
    const { items } = this;
    const item = { label, key, age: this.age++ };
    let n = items.length;
    items.push(item);
    while (n > 0) {
      const up = (n - 1) >> 1;
      if (!before(item, items[up]!)) break;
      items[n] = items[up]!;
      n = up;
    }
    items[n] = item;
  }

  pop(): Label | null {
    const { items } = this;
    const top = items[0];
    if (!top) return null;
    const item = items.pop()!;
    if (items.length) {
      let n = 0;
      for (;;) {
        let down = 2 * n + 1;
        if (down >= items.length) break;
        if (down + 1 < items.length && before(items[down + 1]!, items[down]!)) down++;
        if (!before(items[down]!, item)) break;
        items[n] = items[down]!;
        n = down;
      }
      items[n] = item;
    }
    return top.label;
  }
}
const before = (a: { key: number; age: number }, b: { key: number; age: number }): boolean => a.key < b.key || (a.key === b.key && a.age < b.age);

// ---------------------------------------------------------------- Linie und Höhen

/** Rechnet Verlauf, Höhenprofil und Preis einer Linie; `null` = so geht es nicht. */
function draft(job: Job, points: readonly P[], lift = 50): Draft | null {
  const made = alignment(trackOf(points, job.start.y, job.end.y, job.radius));
  if (!made.ok) return null;
  const { samples, length } = made.value;
  if (Math.abs(job.end.y - job.start.y) * 1_000 > job.grade * length) return null;
  const ground: Cm[] = [];
  const wet: boolean[] = [];
  for (const s of samples) {
    if (job.ground.near(s.x, s.z, KEEP_OFF, 'protected')) return null;
    ground.push(job.ground.at(s.x, s.z));
    wet.push(job.ground.near(s.x, s.z, WET, 'water'));
  }
  const { aim, y } = profile(job, samples, ground, wet, lift);
  let total = (points.length - 2) * CORNER_PRICE;
  for (let k = 1; k < samples.length; k++) total += (samples[k]!.s - samples[k - 1]!.s) * price(y[k]! - ground[k]!, wet[k]!);
  return total < Infinity ? { points, samples, ground, wet, aim, y, price: total } : null;
}

/**
 * Höhenprofil: die Mitte zwischen der höchsten Linie unter und der tiefsten Linie über dem Gelände, die beide nirgends steiler sind
 * als erlaubt. So gleichen sich Damm und Einschnitt etwa aus, und jede Sehne des Profils hält die Steigung ein.
 */
function profile(job: Job, samples: readonly Sample[], ground: readonly Cm[], wet: readonly boolean[], lift: number): { aim: number[]; y: number[] } {
  const n = samples.length;
  const slope = job.grade / 1_000;
  // Über Wasser zählt nicht der Grund, sondern die Linie von Ufer zu Ufer.
  const aim: number[] = [...ground];
  for (let a = 0; a < n; a++) {
    if (!wet[a]) continue;
    let b = a;
    while (b + 1 < n && wet[b + 1]) b++;
    const left = a > 0 ? ground[a - 1]! : job.start.y;
    const right = b + 1 < n ? ground[b + 1]! : job.end.y;
    for (let k = a; k <= b; k++) aim[k] = left + ((right - left) * (k - a + 1)) / (b - a + 2);
    a = b;
  }
  const low = [...aim];
  const high = [...aim];
  const shore = aim.map((h, k) => (wet[k] ? h + lift : -Infinity));
  const pass = (k: number, from: number): void => {
    const most = slope * Math.abs(samples[k]!.s - samples[from]!.s);
    low[k] = Math.min(low[k]!, low[from]! + most);
    high[k] = Math.max(high[k]!, high[from]! - most);
    shore[k] = Math.max(shore[k]!, shore[from]! - most);
  };
  for (let k = 1; k < n; k++) pass(k, k - 1);
  for (let k = n - 2; k >= 0; k--) pass(k, k + 1);
  const length = samples[n - 1]!.s;
  const y = samples.map(({ s }, k) => {
    const mid = Math.max((low[k]! + high[k]!) / 2, shore[k]!);
    const top = Math.min(job.start.y + slope * s, job.end.y + slope * (length - s));
    const bottom = Math.max(job.start.y - slope * s, job.end.y - slope * (length - s));
    return Math.max(bottom, Math.min(top, mid));
  });
  return { aim, y };
}

/** Lässt Knicke weg, solange die Strecke dadurch nicht teurer wird. */
function thinOut(job: Job, from: Draft): Draft {
  let best = from;
  for (let changed = true; changed;) {
    changed = false;
    for (let i = best.points.length - 2; i > 0; i--) {
      const next = draft(job, best.points.filter((_, k) => k !== i));
      if (next && next.price <= best.price) {
        best = next;
        changed = true;
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- Bauweise und Punkte

/** Macht aus der Linie eine Strecke mit Höhen und Bauweisen und lässt sie vermessen. */
function finish(job: Job, from: Draft): Track | null {
  // Reichen die Punkte nicht, darf das Gleis weiter vom Profil abweichen.
  for (const slack of [50, 100, 200, 400]) {
    const line = slack === 50 ? from : draft(job, from.points, slack);
    const track = line && assemble(job, line, slack);
    if (track && track.points.length <= job.maxPoints) {
      const checked = settle(job, track);
      if (checked) return checked;
    }
  }
  return null;
}

function assemble(job: Job, line: Draft, slack: number): Track {
  const { points, samples, ground, wet } = line;
  const last = samples.length - 1;
  /** Nummer des Stützpunkts → Punkt der Linie; ein Knick liegt in der Bogenmitte. */
  const vertices = new Map<number, P>([[0, points[0]!], [last, points[points.length - 1]!]]);
  for (let k = 0; k < last; k++) if (samples[k + 1]!.leg !== samples[k]!.leg) vertices.set(k, points[samples[k + 1]!.leg]!);

  const reach = points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return 0;
    const [a, b] = [points[i - 1]!, points[i + 1]!];
    const [la, lb] = [dist(a, p), dist(p, b)];
    const cos = ((p.x - a.x) * (b.x - p.x) + (p.z - a.z) * (b.z - p.z)) / (la * lb);
    return job.radius * Math.sqrt(Math.max(0, 1 - cos) / (1 + cos)) + ARC_GAP;
  });
  /** Neue Punkte gehen nur auf den Geraden und nicht zu dicht an andere. */
  const fits = (k: number): boolean => {
    const { leg } = samples[k]!;
    if (dist(samples[k]!, points[leg]!) < reach[leg]! || dist(samples[k]!, points[leg + 1]!) < reach[leg + 1]!) return false;
    for (const p of vertices.values()) if (dist(samples[k]!, p) < GAP) return false;
    return true;
  };
  const sorted = (): number[] => [...vertices.keys()].sort((a, b) => a - b);
  const between = (a: number, b: number, k: number): number =>
    line.y[a]! + ((line.y[b]! - line.y[a]!) * (samples[k]!.s - samples[a]!.s)) / Math.max(1, samples[b]!.s - samples[a]!.s);

  const split = (a: number, b: number): void => {
    let worst = 0;
    let pick = -1;
    let most = 0;
    for (let k = a + 1; k < b; k++) {
      const off = Math.abs(line.y[k]! - between(a, b, k));
      worst = Math.max(worst, off);
      if (off > most && fits(k)) { most = off; pick = k; }
    }
    if (worst <= slack || pick < 0) return;
    vertices.set(pick, { x: samples[pick]!.x, z: samples[pick]!.z });
    split(a, pick);
    split(pick, b);
  };
  const first = sorted();
  for (let n = 1; n < first.length; n++) split(first[n - 1]!, first[n]!);

  const y: number[] = [line.y[0]!];
  const bends = sorted();
  for (let n = 1; n < bends.length; n++) for (let k = bends[n - 1]! + 1; k <= bends[n]!; k++) y[k] = between(bends[n - 1]!, bends[n]!, k);

  /** Bauweise des Stücks von `k` nach `k + 1`. */
  const builds = new Array<LegBuild>(last).fill('earth');
  const lay = (build: LegBuild, wanted: (k: number) => boolean): void => {
    const spans: [number, number][] = [];
    for (let k = 0; k <= last; k++) {
      if (!wanted(k)) continue;
      const open = spans[spans.length - 1];
      if (open && samples[k]!.s - samples[open[1]]!.s < MERGE) open[1] = k;
      else spans.push([k, k]);
    }
    for (const span of spans) {
      // Vom gewünschten Stück nach außen bis zur nächsten Stelle, an der ein Punkt liegen kann.
      let a = Math.max(0, span[0] - 1);
      while (!vertices.has(a) && !fits(a)) a--;
      if (!vertices.has(a)) vertices.set(a, { x: samples[a]!.x, z: samples[a]!.z });
      let b = Math.min(last, span[1] + 1);
      while (!vertices.has(b) && !fits(b)) b++;
      if (!vertices.has(b)) vertices.set(b, { x: samples[b]!.x, z: samples[b]!.z });
      for (let k = a; k < b; k++) if (builds[k] !== 'bridge') builds[k] = build;
    }
  };
  lay('bridge', (k) => wet[k]! || y[k]! - ground[k]! > DECK_FROM);
  const covered = (k: number): boolean => builds[Math.max(0, k - 1)] === 'bridge' && builds[Math.min(last - 1, k)] === 'bridge';
  // Am Wasser steht die Brücke auf Mauern, sonst liefe der Damm unter ihr ins Wasser.
  const quay = (k: number): boolean => wet.slice(Math.max(0, k - 4), k + 5).includes(true);
  lay('wall', (k) => !covered(k) && (quay(k) || needsWall(job, samples, k, y[k]!, ground[k]!)));

  const order = sorted();
  return {
    format: TRACK_FORMAT,
    kind: 'rail',
    points: order.map((k, n): TrackPoint => {
      const p = vertices.get(k)!;
      const inner = n > 0 && n < order.length - 1;
      const build = k < last ? builds[k]! : 'earth';
      return { x: p.x, z: p.z, y: Math.round(y[k]!), ...(inner ? { radius: job.radius } : {}), ...(build === 'earth' ? {} : { build }) };
    }),
  };
}

/** Träfe die Böschung hier auf Wasser, ein Haus oder gar nicht mehr auf das Gelände? */
function needsWall(job: Job, samples: readonly Sample[], k: number, y: number, ground: Cm): boolean {
  const s = samples[k]!;
  const h = Math.abs(y - ground);
  if (h > 20 && job.ground.near(s.x, s.z, HALF_WIDTH + (h * CELL_CM) / FILL_STEP + CELL_CM)) return true;
  const a = samples[Math.max(0, k - 1)]!;
  const b = samples[Math.min(samples.length - 1, k + 1)]!;
  const l = dist(a, b) || 1;
  for (const side of [1, -1]) {
    const nx = (-side * (b.z - a.z)) / l;
    const nz = (side * (b.x - a.x)) / l;
    const edge = y - job.ground.at(s.x + nx * HALF_WIDTH, s.z + nz * HALF_WIDTH);
    for (let off = HALF_WIDTH, level = y; ; off += CELL_CM) {
      const [x, z] = [s.x + nx * off, s.z + nz * off];
      const g = job.ground.at(x, z);
      if (edge > 0 ? level <= g : level >= g) break;
      if (off > 2_600 || job.ground.tabu(Math.round(x / CELL_CM), Math.round(z / CELL_CM))) return true;
      level += edge > 0 ? -FILL_STEP : job.ground.cutStep(x, z);
    }
  }
  return false;
}

/** Bringt die gerundeten Höhen unter die Steigung und bessert die Bauweise nach, bis die Vermessung nichts mehr meldet. */
function settle(job: Job, draftTrack: Track): Track | null {
  const made = alignment(draftTrack);
  if (!made.ok) return null;
  const most = made.value.legs.map((leg) => Math.floor((job.grade * leg.length) / 1_000));
  const points = draftTrack.points.map((p) => ({ ...p }));
  let left = most.reduce((sum, m) => sum + m, 0);
  for (let i = 1; i < points.length; i++) {
    const before = points[i - 1]!.y;
    left -= most[i - 1]!;
    const lo = Math.max(before - most[i - 1]!, job.end.y - left);
    const hi = Math.min(before + most[i - 1]!, job.end.y + left);
    if (lo > hi) return null;
    points[i]!.y = Math.max(lo, Math.min(hi, points[i]!.y));
  }
  const track: Track = { ...draftTrack, points };
  for (let round = 0; round < 5 && job.surveys > 0; round++) {
    job.surveys--;
    const { issues } = surveyTrack(track, job.site);
    if (!issues.length) return validTrack(track) ? track : null;
    let changed = false;
    const rebuild = (leg: number, from: LegBuild, to: LegBuild): boolean => {
      const p = points[leg];
      if (!p || leg === points.length - 1 || (p.build ?? 'earth') !== from) return false;
      p.build = to;
      return (changed = true);
    };
    for (const issue of issues) {
      if (!('leg' in issue)) return null;
      const { kind, leg } = issue;
      if (kind === 'too-high') rebuild(leg, 'earth', 'bridge') || rebuild(leg, 'wall', 'bridge');
      else if (kind === 'water' || kind === 'protected' || kind === 'endless-slope' || kind === 'slide' || kind === 'bridge-low') {
        if (rebuild(leg, 'earth', 'wall') || (kind === 'water' && rebuild(leg, 'wall', 'bridge'))) continue;
        // Unter einer Brücke stört die Böschung nebenan; sonst liegt die Brücke selbst zu tief.
        const beside = [leg - 1, leg + 1].filter((n) => rebuild(n, 'earth', 'wall'));
        if (!beside.length && kind === 'bridge-low') rebuild(leg, 'bridge', 'wall');
      } else return null;
    }
    if (!changed) return null;
  }
  return null;
}
