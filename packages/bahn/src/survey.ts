/**
 * Vermessung einer abgesteckten Strecke im Gelände: Meldungen, neue Höhen der Rasterpunkte, Erdmengen, Förderweg und Preis.
 * Gelesen wird nur über `HeightField`; geändert wird hier nichts.
 *
 * Erdbau: Unter dem Gleis liegt ein ebenes Planum, daneben fällt der Damm bzw. steigt der Einschnitt in der Böschung des Stoffs,
 * bis er auf das Gelände trifft. Die neue Höhe eines Punkts ist die alte, eingeklemmt zwischen Dammfläche und Einschnittfläche;
 * geändert wird nur, was lückenlos mit dem Planum zusammenhängt. Wo der nächste Teil der Strecke eine Stützmauer hat, gibt es
 * keine Böschung; unter einer Brücke kein Planum, wohl aber die Böschung eines anschließenden Damms oder Einschnitts.
 */
import { CELL_M, HEIGHT_MAX, HEIGHT_MIN, UNITS_PER_WARE, heightAt, materialOf, type Cm, type HeightField } from '@brett-und-blatt/gelaende';
import { alignment, type Alignment, type GeometryIssue, type Leg, type Sample } from './geometry';
import { FILL_MATERIAL, HALF_WIDTH, MAX_BRIDGE, MAX_EARTH, ROCK_STEP, TRACK_RULES, type Price } from './rules';
import type { Track } from './track';

/** Warum ein Punkt tabu ist. */
export type Blocked = 'water' | 'protected';

export interface Site {
  field: Pick<HeightField, 'cm' | 'surface'>;
  /** Wasser, Wahrzeichen, Bauten anderer, Rand des eigenen Gebiets. */
  blocked?: (i: number, j: number) => Blocked | null;
}

export type TrackIssue =
  | GeometryIssue
  | { kind: 'grade'; leg: number; grade: number; max: number }
  /** Damm höher bzw. Einschnitt tiefer als erlaubt. */
  | { kind: 'too-high' | 'too-deep'; leg: number; cm: Cm }
  /** Die Böschung trifft nicht auf das Gelände; hier hilft eine Stützmauer oder eine andere Linie. */
  | { kind: 'endless-slope'; leg: number }
  /** Ein Gleis unter Gelände oder höher als die höchste Brücke. */
  | { kind: 'bridge-low' | 'bridge-high'; leg: number; cm: Cm }
  | { kind: 'water' | 'protected'; leg: number }
  /** Die Strecke kommt sich selbst zu nahe. */
  | { kind: 'crossing'; leg: number };

/** Neue Höhe eines Rasterpunkts, der sich ändert. */
export interface Target {
  i: number;
  j: number;
  cm: Cm;
}

export interface Earth {
  /** Einheiten (1 cm einer Säule, 25 = 1 Ware). */
  cut: number;
  fill: number;
  /** Was übrig bleibt (positiv) oder von anderswo geholt werden muss (negativ). */
  balance: number;
  /** Förderweg längs der Strecke in Waren × Metern, wenn der Aushub den Damm füllt: je kleiner, desto klüger die Linie. */
  haul: number;
}

export interface Cost {
  ware: string;
  count: number;
}

export interface Survey {
  /** Leer = so kann gebaut werden. */
  issues: TrackIssue[];
  /** `null`, wenn die Punkte keinen Verlauf ergeben; dann sind auch Erde und Preis leer. */
  line: Alignment | null;
  /** Gelände unter jedem Stützpunkt, für das Höhenprofil. */
  ground: Cm[];
  targets: Target[];
  earth: Earth;
  bridgeLength: number;
  /** Mauerfläche in m². */
  wallArea: number;
  cost: Cost[];
}

const CELL_CM = CELL_M * 100;
/** Der Erdbau reicht höchstens so weit neben das Gleis; bei der flachsten Böschung und dem höchsten Damm genügt das. */
const REACH = 3_200;
/** Ab diesem Abstand entlang der Strecke sind zwei nahe Stellen eine Kreuzung und kein Stück desselben Gleises. */
const SELF_GAP = 3_000;

interface Point {
  i: number;
  j: number;
  /** Quadrat des Abstands zum nächsten Stützpunkt, in cm². */
  d2: number;
  near: number;
  fill: number;
  cut: number;
}

const key = (i: number, j: number): number => (i + 1_000_000) * 2_000_001 + (j + 1_000_000);

export function surveyTrack(track: Track, site: Site): Survey {
  const empty: Survey = { issues: [], line: null, ground: [], targets: [], earth: { cut: 0, fill: 0, balance: 0, haul: 0 }, bridgeLength: 0, wallArea: 0, cost: [] };
  const made = alignment(track);
  if (!made.ok) return { ...empty, issues: made.issues };
  const line = made.value;
  const { samples, legs } = line;
  const rules = TRACK_RULES[track.kind];
  const issues = new Issues();
  legs.forEach((leg, n) => {
    const max = leg.rack ? rules.rackGrade! : rules.grade;
    if (Math.abs(leg.rise) * 1000 > max * leg.length) issues.add({ kind: 'grade', leg: n, grade: Math.ceil((Math.abs(leg.rise) * 1000) / leg.length), max });
  });
  crossings(samples, issues);

  const groundAt = (s: Sample): Cm => Math.round(heightAt(site.field, s.x / 100, s.z / 100) * 100);
  const ground = samples.map(groundAt);
  const points = stamp(samples, legs, site);

  /** Höhe, die der Punkt bekäme; `core` = Planum unter dem Gleis. */
  const plan = (p: Point): { to: Cm; g: Cm; core: boolean; near: Sample } => {
    const near = samples[p.near]!;
    const build = legs[near.leg]!.build;
    const g = site.field.cm(p.i, p.j);
    const core = build !== 'bridge' && p.d2 <= HALF_WIDTH * HALF_WIDTH;
    let to = g;
    if (core) to = near.y;
    else if (build !== 'wall' && p.fill > -Infinity) to = Math.max(Math.min(p.fill, p.cut), Math.min(g, Math.max(p.fill, p.cut)));
    return { to: Math.min(HEIGHT_MAX, Math.max(HEIGHT_MIN, to)), g, core, near };
  };

  if (site.blocked) {
    // Unter der Brücke bleibt der Boden, aber über Wahrzeichen und fremde Bauten führt trotzdem keine.
    for (const p of points.values()) {
      const near = samples[p.near]!;
      if (legs[near.leg]!.build === 'bridge' && p.d2 <= HALF_WIDTH * HALF_WIDTH && site.blocked(p.i, p.j) === 'protected') {
        issues.add({ kind: 'protected', leg: near.leg });
      }
    }
  }

  const targets: Target[] = [];
  const cutAt = new Array<number>(samples.length).fill(0);
  let cut = 0;
  let fill = 0;
  // Vom Planum aus nach außen, nur über Punkte, die sich ändern: Ein Graben abseits wird nicht mit aufgefüllt.
  const queue: Point[] = [];
  const reached = new Set<number>();
  for (const [at, p] of points) {
    if (plan(p).core) { queue.push(p); reached.add(at); }
  }
  for (let n = 0; n < queue.length; n++) {
    const p = queue[n]!;
    const { to, g, core, near } = plan(p);
    const tabu = site.blocked?.(p.i, p.j) ?? null;
    if (tabu && (core || to !== g)) issues.add({ kind: tabu, leg: near.leg });
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const at = key(p.i + di, p.j + dj);
        const next = points.get(at);
        if (!next || reached.has(at)) continue;
        const q = plan(next);
        if (q.to === q.g) continue;
        reached.add(at);
        queue.push(next);
      }
    }
    if (to === g) continue;
    if (to - g > MAX_EARTH) issues.worst('too-high', near.leg, to - g);
    if (g - to > MAX_EARTH) issues.worst('too-deep', near.leg, g - to);
    if (!core && p.d2 > (REACH - CELL_CM) * (REACH - CELL_CM)) issues.add({ kind: 'endless-slope', leg: near.leg });
    targets.push({ i: p.i, j: p.j, cm: to });
    if (to > g) fill += to - g;
    else cut += g - to;
    cutAt[p.near]! += g - to;
  }
  targets.sort((a, b) => a.j - b.j || a.i - b.i);

  // Brücken und Mauern entlang des Gleises.
  let bridgeLength = 0;
  let pierArea = 0; // cm²
  let wallArea = 0; // cm²
  let rackLength = 0;
  for (let k = 1; k < samples.length; k++) {
    const a = samples[k - 1]!;
    const b = samples[k]!;
    const leg = legs[b.leg]!;
    const step = b.s - a.s;
    if (leg.rack) rackLength += step;
    if (leg.build === 'bridge') {
      const over = b.y - ground[k]!;
      bridgeLength += step;
      pierArea += step * Math.max(0, over);
      if (over < -20) issues.worst('bridge-low', b.leg, -over);
      if (over > MAX_BRIDGE) issues.worst('bridge-high', b.leg, over);
    } else if (leg.build === 'wall' && step > 0) {
      // Beide Seiten des Planums: so hoch, wie dort das Gelände vom Gleis abweicht.
      const dx = ((b.x - a.x) * HALF_WIDTH) / step;
      const dz = ((b.z - a.z) * HALF_WIDTH) / step;
      for (const side of [1, -1]) {
        const edge = Math.round(heightAt(site.field, (b.x - side * dz) / 100, (b.z + side * dx) / 100) * 100);
        wallArea += step * Math.abs(b.y - edge);
      }
    }
  }

  let carried = 0;
  let haul = 0; // Einheiten × cm
  for (let k = 1; k < samples.length; k++) {
    carried += cutAt[k - 1]!;
    haul += Math.abs(carried) * (samples[k]!.s - samples[k - 1]!.s);
  }

  const cost = new Map<string, number>();
  const charge = (price: Price, amount: number, per: number): void => {
    if (amount <= 0) return;
    for (const [ware, n] of Object.entries(price)) cost.set(ware, (cost.get(ware) ?? 0) + (n * amount) / per);
  };
  charge(rules.way, line.length, 1_000);
  charge(rules.rack, rackLength, 1_000);
  charge(rules.deck, bridgeLength, 1_000);
  charge(rules.pier, pierArea, 100_000);
  charge(rules.wall, wallArea, 100_000);

  return {
    issues: issues.list,
    line,
    ground,
    targets,
    earth: { cut, fill, balance: cut - fill, haul: Math.round(haul / 100 / UNITS_PER_WARE) },
    bridgeLength,
    wallArea: Math.round(wallArea / 10_000),
    cost: [...cost].map(([ware, n]) => ({ ware, count: Math.ceil(n) })),
  };
}

/**
 * Trägt um jeden Stützpunkt die Kegel der Böschungen ein. Alle Kegel haben dieselbe Neigung wie der Stoff, ihre Hüllfläche ist
 * deshalb nirgends steiler; es rutscht also nichts nach, auch wenn das Gleis selbst steigt.
 */
function stamp(samples: readonly Sample[], legs: readonly Leg[], site: Site): Map<number, Point> {
  const points = new Map<number, Point>();
  const slopes = new Map<number, { cut: number; fill: number }>();
  // 2 cm unter der Grenze des Stoffs, damit Runden nie etwas ins Rutschen bringt.
  const fillStep = materialOf(FILL_MATERIAL).looseStep - 2;
  const cutStep = (i: number, j: number): number => {
    const top = site.field.surface(i, j);
    const m = materialOf(top?.material ?? FILL_MATERIAL);
    return (top && !top.loose ? m.firmStep ?? ROCK_STEP : m.looseStep) - 2;
  };
  samples.forEach((s, k) => {
    const earth = legs[s.leg]!.build === 'earth';
    // Auch Mauer und Brücke zählen weit: Sie entscheiden, welcher Teil der Strecke einem Punkt am nächsten liegt.
    for (let j = Math.ceil((s.z - REACH) / CELL_CM); j <= Math.floor((s.z + REACH) / CELL_CM); j++) {
      for (let i = Math.ceil((s.x - REACH) / CELL_CM); i <= Math.floor((s.x + REACH) / CELL_CM); i++) {
        const d2 = (i * CELL_CM - s.x) ** 2 + (j * CELL_CM - s.z) ** 2;
        if (d2 > REACH * REACH) continue;
        const at = key(i, j);
        let p = points.get(at);
        if (!p) points.set(at, (p = { i: i + 0, j: j + 0, d2, near: k, fill: -Infinity, cut: Infinity }));
        else if (d2 < p.d2) { p.d2 = d2; p.near = k; }
        if (!earth) continue;
        let slope = slopes.get(at);
        if (!slope) slopes.set(at, (slope = { cut: cutStep(i, j), fill: fillStep }));
        const off = Math.max(0, Math.round(Math.sqrt(d2)) - HALF_WIDTH);
        p.fill = Math.max(p.fill, s.y - Math.floor((off * slope.fill) / CELL_CM));
        p.cut = Math.min(p.cut, s.y + Math.floor((off * slope.cut) / CELL_CM));
      }
    }
  });
  return points;
}

function crossings(samples: readonly Sample[], issues: Issues): void {
  const size = 2 * HALF_WIDTH;
  const cells = new Map<number, Sample[]>();
  for (const s of samples) {
    const ci = Math.floor(s.x / size);
    const cj = Math.floor(s.z / size);
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (let i = ci - 1; i <= ci + 1; i++) {
        for (const o of cells.get(key(i, j)) ?? []) {
          if (s.s - o.s > SELF_GAP && (s.x - o.x) ** 2 + (s.z - o.z) ** 2 < size * size) issues.add({ kind: 'crossing', leg: s.leg });
        }
      }
    }
    const at = key(ci, cj);
    const list = cells.get(at);
    if (list) list.push(s);
    else cells.set(at, [s]);
  }
}

/** Jede Meldung einmal je Art und Abschnitt, bei Höhen mit dem schlimmsten Wert. */
class Issues {
  readonly list: TrackIssue[] = [];
  private readonly seen = new Map<string, TrackIssue>();

  add(issue: TrackIssue): TrackIssue {
    const id = `${issue.kind}:${'leg' in issue ? issue.leg : ''}`;
    const old = this.seen.get(id);
    if (old) return old;
    this.seen.set(id, issue);
    this.list.push(issue);
    return issue;
  }

  worst(kind: 'too-high' | 'too-deep' | 'bridge-low' | 'bridge-high', leg: number, cm: Cm): void {
    const issue = this.add({ kind, leg, cm }) as { cm: Cm };
    issue.cm = Math.max(issue.cm, cm);
  }
}
