/**
 * Vermessung einer abgesteckten Strecke im Gelände: Meldungen, neue Höhen der Rasterpunkte, Erdmengen, Förderweg und Preis.
 * Gelesen wird nur über `HeightField`; geändert wird hier nichts.
 *
 * Erdbau: Unter dem Gleis liegt ein ebenes Planum, daneben fällt der Damm bzw. steigt der Einschnitt in der Böschung des Stoffs,
 * bis er auf das Gelände trifft. Die neue Höhe eines Punkts ist die alte, eingeklemmt zwischen Dammfläche und Einschnittfläche;
 * geändert wird nur, was lückenlos mit dem Planum zusammenhängt. Wo der nächste Teil der Strecke eine Stützmauer hat, gibt es
 * keine Böschung; unter einer Brücke kein Planum, wohl aber die Böschung eines anschließenden Damms oder Einschnitts.
 * Ein Abschnitt auf dem Gelände (`ground`) gräbt nichts; seine Höhen und seine Steigung werden am fertigen Gelände gemessen.
 */
import { CELL_M, HEIGHT_MAX, HEIGHT_MIN, MATERIALS, UNITS_PER_WARE, diagonalStep, heightAt, materialOf, type Cm, type HeightField } from '@brett-und-blatt/gelaende';
import { SAMPLE_CM, alignment, type Alignment, type GeometryIssue, type Leg, type Sample } from './geometry';
import { FILL_MATERIAL, GRADE_SPAN, HALF_WIDTH, MAX_EARTH, MAX_STEP, ROCK_STEP, TRACK_RULES, type Price } from './rules';
import type { Track } from './track';

/** Warum ein Punkt tabu ist. */
export type Blocked = 'water' | 'protected';

export interface Site {
  field: Pick<HeightField, 'cm' | 'surface'>;
  /** Wasser, Wahrzeichen, Bauten anderer, Rand des eigenen Gebiets. */
  blocked?: (i: number, j: number) => Blocked | null;
  /**
   * Steilste Böschung je 2 m (schräg `diagonalStep`), auch wo der Stoff mehr hielte. Für Strecken, deren Erdbau als Geländeauftrag
   * ausgeführt wird (`ORDER_STEP`); ohne Angabe gilt nur der Stoff.
   */
  maxStep?: Cm;
}

export type TrackIssue =
  | GeometryIssue
  | { kind: 'grade'; leg: number; grade: number; max: number }
  /** Damm höher bzw. Einschnitt tiefer als erlaubt. */
  | { kind: 'too-high' | 'too-deep'; leg: number; cm: Cm }
  /** Die Böschung trifft nicht auf das Gelände; hier hilft eine Stützmauer oder eine andere Linie. */
  | { kind: 'endless-slope'; leg: number }
  /** Hier bliebe eine Wand stehen, die nicht hält: zwei Gleise zu nah in verschiedener Höhe oder ein Stoffwechsel. */
  | { kind: 'slide'; leg: number }
  /** Ein Gleis unter Gelände oder höher als die höchste Brücke. */
  | { kind: 'bridge-low' | 'bridge-high'; leg: number; cm: Cm }
  | { kind: 'water' | 'protected'; leg: number }
  /** Diese Wegart braucht hier einen Bau; dem Gelände folgt nur der Trampelpfad. */
  | { kind: 'build'; leg: number }
  /** Am Punkt `point` bliebe eine Stufe zwischen dem Weg auf dem Gelände und dem Gebauten. */
  | { kind: 'step'; point: number; cm: Cm }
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
  /** Punkte, die eine Stützmauer hält; dort darf später nichts nachrutschen. */
  walled: { i: number; j: number }[];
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
const SLACK = 2;
/**
 * Ein Weg auf dem Gelände berührt jeden Rasterpunkt in diesem Abstand. Etwas mehr als die halbe Diagonale eines Felds (141 cm),
 * damit er auch zwischen zwei schräg liegenden Punkten nicht durchschlüpft.
 */
const GROUND_REACH = 145;
const GROUND_STEP = 25;
/** So nah dürfen sich zwei Stücke eines Wegs auf dem Gelände kommen; er hat kein Planum. */
const GROUND_GAP = 200;
/** Flachster Anschnitt, den ein Stoff haben kann (Flusssand). */
const MIN_CUT_STEP = Math.min(...MATERIALS.map((m) => m.looseStep)) - SLACK;

interface Point {
  i: number;
  j: number;
  /** Quadrat des Abstands zum nächsten Stützpunkt, in cm². */
  d2: number;
  near: number;
  /** Gleishöhe über dem Lotpunkt, für das Planum. */
  y: Cm;
  fill: number;
  cut: number;
}

const key = (i: number, j: number): number => (i + 1_000_000) * 2_000_001 + (j + 1_000_000);

export function surveyTrack(track: Track, site: Site): Survey {
  const empty: Survey = { issues: [], line: null, ground: [], targets: [], walled: [], earth: { cut: 0, fill: 0, balance: 0, haul: 0 }, bridgeLength: 0, wallArea: 0, cost: [] };
  const made = alignment(track);
  if (!made.ok) return { ...empty, issues: made.issues };
  const line = made.value;
  const { samples, legs } = line;
  const rules = TRACK_RULES[track.kind];
  const issues = new Issues();
  legs.forEach((leg, n) => {
    if (leg.build === 'ground') {
      if (!rules.ground) issues.add({ kind: 'build', leg: n });
      return;
    }
    const max = leg.rack ? rules.rackGrade! : rules.grade;
    if (Math.abs(leg.rise) * 1000 > max * leg.length) issues.add({ kind: 'grade', leg: n, grade: Math.ceil((Math.abs(leg.rise) * 1000) / leg.length), max });
  });
  crossings(samples, legs, issues);

  const groundAt = (s: Sample): Cm => Math.round(heightAt(site.field, s.x / 100, s.z / 100) * 100) + 0;
  const ground = samples.map(groundAt);
  const slopeAt = cutSteps(site);
  /** Abschnitt, der an einem Stützpunkt gilt: Am Ende einer Brücke schon der folgende, sonst fehlte dort der Boden. */
  const legAt = effectiveLegs(samples, legs);
  const fillStep = Math.min(materialOf(FILL_MATERIAL).looseStep, site.maxStep ?? Infinity);
  const points = stamp(samples, legs, legAt, slopeAt, fillStep - SLACK);
  levelCuts(points, slopeAt);

  /** Höhe, die der Punkt bekäme; `core` = Planum unter dem Gleis. */
  const plan = (p: Point): { to: Cm; g: Cm; core: boolean; near: Sample } => {
    const near = { ...samples[p.near]!, leg: legAt[p.near]! };
    const build = legs[near.leg]!.build;
    const g = site.field.cm(p.i, p.j);
    const core = build !== 'bridge' && build !== 'ground' && p.d2 <= HALF_WIDTH * HALF_WIDTH;
    let to = g;
    if (core) to = p.y;
    else if (build !== 'wall' && p.fill > -Infinity) to = Math.max(Math.min(p.fill, p.cut), Math.min(g, Math.max(p.fill, p.cut)));
    return { to: Math.min(HEIGHT_MAX, Math.max(HEIGHT_MIN, to)), g, core, near };
  };

  if (site.blocked) {
    // Unter der Brücke bleibt der Boden, aber über Wahrzeichen und fremde Bauten führt trotzdem keine.
    for (const p of points.values()) {
      const leg = legAt[p.near]!;
      const build = legs[leg]!.build;
      if (build === 'bridge' && p.d2 <= HALF_WIDTH * HALF_WIDTH && site.blocked(p.i, p.j) === 'protected') issues.add({ kind: 'protected', leg });
    }
    groundTabu(line, site.blocked, issues);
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

  // Fertiges Gelände: Wo bleiben Wände stehen, und was liegt jetzt unter den Brücken?
  const changed = new Map(targets.map((t) => [key(t.i, t.j), t.cm]));
  const after = (i: number, j: number): Cm => changed.get(key(i, j)) ?? site.field.cm(i, j);
  const held = (i: number, j: number): boolean => {
    const p = points.get(key(i, j));
    return !!p && legs[legAt[p.near]!]!.build === 'wall';
  };
  const walled: { i: number; j: number }[] = [];
  /** Stirnflächen dort, wo eine Mauer an Böschung oder Brücke stößt (Flügelmauern), in cm². */
  let wingArea = 0;
  for (const t of targets) {
    const g = site.field.cm(t.i, t.j);
    const wall = held(t.i, t.j);
    if (wall) walled.push({ i: t.i, j: t.j });
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = t.i + di;
        const j = t.j + dj;
        const other = after(i, j);
        const limit = (step: Cm): Cm => (di && dj ? diagonalStep(step) : step);
        // Geschüttetes darf nicht über dem Nachbarn stehen, ein Anschnitt nicht unter einem, den derselbe Bau verändert.
        const over = t.cm > g ? t.cm - other > limit(fillStep) : false;
        const under = t.cm < g && (changed.has(key(i, j)) || held(i, j) !== wall) && other - t.cm > limit(slopeAt(i, j) + SLACK);
        if (!over && !under) continue;
        if (wall !== held(i, j)) {
          // Eine Kante zählt einmal: aus Sicht der Mauer, oder von außen, wenn die Mauerseite unverändert blieb.
          if (!(di && dj) && (wall || !changed.has(key(i, j)))) wingArea += CELL_CM * Math.abs(t.cm - other);
        } else if (!wall) issues.add({ kind: 'slide', leg: legAt[points.get(key(t.i, t.j))!.near]! });
      }
    }
  }
  const built = { cm: after };
  followGround(track, line, site.field, built, issues);

  // Brücken und Mauern entlang des Gleises.
  let bridgeLength = 0;
  let pierArea = 0; // cm²
  let wallArea = wingArea; // cm²
  let rackLength = 0;
  samples.forEach((s, k) => {
    if (legs[legAt[k]!]!.build !== 'bridge') return;
    // Gemessen am fertigen Gelände: Ein Damm nebenan darf die Brücke nicht zuschütten.
    const over = s.y - Math.round(heightAt(built, s.x / 100, s.z / 100) * 100);
    // An den Enden liegt das Planum noch eben, während das Gleis auf der Brücke schon steigt oder fällt.
    const leg = legs[legAt[k]!]!;
    const platform = (n: number): boolean => legs[n]?.build === 'earth' || legs[n]?.build === 'wall';
    const atEnd = (s.s - leg.from <= 2 * SAMPLE_CM && platform(legAt[k]! - 1)) || (leg.to - s.s <= 2 * SAMPLE_CM && platform(legAt[k]! + 1));
    const slack = 20 + (atEnd && leg.length > 0 ? Math.ceil((Math.abs(leg.rise) * HALF_WIDTH) / leg.length) : 0);
    if (over < -slack) issues.worst('bridge-low', s.leg, -over);
  });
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
      if (over > rules.bridgeHeight) issues.worst('bridge-high', b.leg, over);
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

  const carried: number[] = [];
  const ways: number[] = [];
  for (let k = 1, sum = 0; k < samples.length; k++) {
    sum += cutAt[k - 1]!;
    carried.push(sum);
    ways.push(samples[k]!.s - samples[k - 1]!.s);
  }
  const haul = haulWork(carried, ways, cut - fill); // Einheiten × cm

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
    walled,
    earth: { cut, fill, balance: cut - fill, haul: Math.round(haul / 100 / UNITS_PER_WARE) },
    bridgeLength,
    wallArea: Math.round(wallArea / 10_000),
    cost: [...cost].map(([ware, n]) => ({ ware, count: Math.ceil(n) })),
  };
}

/** Böschungsschritt im Anschnitt je Punkt, `SLACK` unter der Grenze des Stoffs, damit Runden nie etwas ins Rutschen bringt. */
function cutSteps(site: Site): (i: number, j: number) => Cm {
  const known = new Map<number, Cm>();
  return (i, j) => {
    const at = key(i, j);
    let step = known.get(at);
    if (step === undefined) {
      const top = site.field.surface(i, j);
      const m = materialOf(top?.material ?? FILL_MATERIAL);
      known.set(at, (step = Math.min(top && !top.loose ? m.firmStep ?? ROCK_STEP : m.looseStep, site.maxStep ?? Infinity) - SLACK));
    }
    return step;
  };
}

/** Trägt um jeden Stützpunkt die Kegel der Böschungen ein und merkt je Rasterpunkt den nächsten Teil der Strecke. */
function stamp(samples: readonly Sample[], legs: readonly Leg[], legAt: readonly number[], cutStep: (i: number, j: number) => Cm, fillStep: Cm): Map<number, Point> {
  const points = new Map<number, Point>();
  samples.forEach((s, k) => {
    const earth = legs[legAt[k]!]!.build === 'earth';
    // Auch Mauer und Brücke zählen weit: Sie entscheiden, welcher Teil der Strecke einem Punkt am nächsten liegt.
    for (let j = Math.ceil((s.z - REACH) / CELL_CM); j <= Math.floor((s.z + REACH) / CELL_CM); j++) {
      for (let i = Math.ceil((s.x - REACH) / CELL_CM); i <= Math.floor((s.x + REACH) / CELL_CM); i++) {
        const d2 = (i * CELL_CM - s.x) ** 2 + (j * CELL_CM - s.z) ** 2;
        if (d2 > REACH * REACH) continue;
        const at = key(i, j);
        let p = points.get(at);
        if (!p) points.set(at, (p = { i: i + 0, j: j + 0, d2, near: k, y: s.y, fill: -Infinity, cut: Infinity }));
        else if (d2 < p.d2) { p.d2 = d2; p.near = k; }
        if (!earth) continue;
        const off = Math.max(0, Math.round(Math.sqrt(d2)) - HALF_WIDTH);
        p.fill = Math.max(p.fill, s.y - Math.floor((off * fillStep) / CELL_CM));
        // Ohne Stoff nachzuschlagen, solange dieser Kegel den Anschnitt auch bei steilster Wand nicht senken kann.
        if (s.y + Math.floor((off * MIN_CUT_STEP) / CELL_CM) < p.cut) p.cut = Math.min(p.cut, s.y + Math.floor((off * cutStep(i, j)) / CELL_CM));
      }
    }
  });
  // Planum auf der Höhe des Lotpunkts statt des nächsten Stützpunkts, sonst stünde das Gleis in Steigung über oder unter Grund.
  for (const p of points.values()) {
    if (p.d2 > HALF_WIDTH * HALF_WIDTH) continue;
    const a = samples[p.near]!;
    p.y = a.y;
    for (const k of [p.near - 1, p.near + 1]) {
      const b = samples[k];
      // Zur Brücke hin bleibt das Planum eben: Dort beginnt das Widerlager. Ebenso zum Weg auf dem Gelände.
      if (!b || legs[legAt[k]!]!.build === 'bridge' || legs[legAt[k]!]!.build === 'ground') continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? ((p.i * CELL_CM - a.x) * dx + (p.j * CELL_CM - a.z) * dz) / l2 : 0;
      if (t > 0) p.y = a.y + Math.round((b.y - a.y) * Math.min(1, t));
    }
  }
  return points;
}

/**
 * Jeder Kegel rechnet mit dem Stoff des Zielpunkts; wechselt der Stoff, entstünden Stufen. Deshalb wird der Anschnitt von unten
 * nach oben nachgezogen, bis kein Punkt höher über seinem Nachbarn steht, als sein eigener Stoff hält.
 */
function levelCuts(points: ReadonlyMap<number, Point>, cutStep: (i: number, j: number) => Cm): void {
  const buckets = new Map<Cm, Point[]>();
  const heights: Cm[] = [];
  const push = (p: Point): void => {
    const list = buckets.get(p.cut);
    if (list) list.push(p);
    else { buckets.set(p.cut, [p]); heights.push(p.cut); }
  };
  for (const p of points.values()) if (p.cut < Infinity) push(p);
  heights.sort((a, b) => a - b);
  for (let n = 0; n < heights.length; n++) {
    const h = heights[n]!;
    for (const p of buckets.get(h)!) {
      if (p.cut !== h) continue;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const next = points.get(key(p.i + di, p.j + dj));
          if (!next || next.cut === Infinity || next.cut <= h) continue;
          const step = cutStep(next.i, next.j);
          const limit = h + (di && dj ? diagonalStep(step) : step);
          if (next.cut <= limit) continue;
          next.cut = limit;
          const list = buckets.get(limit);
          if (list) list.push(next);
          else {
            buckets.set(limit, [next]);
            // Neue Höhe in die noch offene Folge einsortieren.
            let at = n + 1;
            while (at < heights.length && heights[at]! < limit) at++;
            heights.splice(at, 0, limit);
          }
        }
      }
    }
  }
}

function effectiveLegs(samples: readonly Sample[], legs: readonly Leg[]): number[] {
  return samples.map((s, k) => {
    const next = samples[k + 1];
    if (!next || next.leg === s.leg) return s.leg;
    const build = legs[s.leg]!.build;
    // Am Übergang zählt der Bau, der dort Boden braucht.
    return build === 'bridge' || (build === 'ground' && legs[next.leg]!.build !== 'bridge') ? next.leg : s.leg;
  });
}

/** Setzt die Höhen der Abschnitte ohne Bau aufs fertige Gelände und prüft Steigung und Stufen. */
function followGround(track: Track, line: Alignment, natural: Pick<HeightField, 'cm'>, finished: Pick<HeightField, 'cm'>, issues: Issues): void {
  const { samples, legs } = line;
  const isGround = (leg: number): boolean => legs[leg]!.build === 'ground';
  if (!legs.some((_, n) => isGround(n))) return;
  const rules = TRACK_RULES[track.kind];
  const heightOf = (field: Pick<HeightField, 'cm'>, x: number, z: number): Cm => Math.round(heightAt(field, x / 100, z / 100) * 100) + 0;
  // Stufen an den Übergängen; bei einem Bogen liegt der Anschluss in der Bogenmitte. Gemessen auch am gewachsenen Gelände:
  // Unter einer Mauer ist das Planum schon angehoben, die Kante läge erst ein paar Meter weiter.
  for (let n = 1; n < legs.length; n++) {
    if (isGround(n - 1) === isGround(n)) continue;
    const at = samples.find((s) => s.s === legs[n]!.from)!;
    const y = track.points[n]!.y;
    const cm = Math.max(Math.abs(y - heightOf(natural, at.x, at.z)), Math.abs(y - heightOf(finished, at.x, at.z)));
    if (cm > MAX_STEP) issues.add({ kind: 'step', point: n, cm });
  }
  for (const s of samples) if (isGround(s.leg)) s.y = heightOf(finished, s.x, s.z);
  for (const leg of legs) {
    if (leg.build !== 'ground') continue;
    const own = samples.filter((s) => s.s >= leg.from && s.s <= leg.to);
    leg.rise = heightOf(finished, own[own.length - 1]!.x, own[own.length - 1]!.z) - heightOf(finished, own[0]!.x, own[0]!.z);
    leg.grade = 0;
  }
  // Gemessen wird über zusammenhängende Abschnitte: Kurze Stücke dürfen keine Kante verstecken.
  for (let n = 0; n < legs.length; n++) {
    if (!isGround(n)) continue;
    let last = n;
    while (last + 1 < legs.length && isGround(last + 1)) last++;
    const run = samples.filter((s) => s.s >= legs[n]!.from && s.s <= legs[last]!.to);
    const ys = run.map((s) => heightOf(finished, s.x, s.z));
    const span = Math.max(1, Math.min(GRADE_SPAN, run[run.length - 1]!.s - run[0]!.s));
    for (let k = 1, j = 0; k < run.length; k++) {
      const from = run[k]!.s - span;
      while (run[j]!.s < from) j++;
      let rise = 0;
      for (let m = j; m < k; m++) rise = Math.max(rise, Math.abs(ys[k]! - ys[m]!));
      // Dazu die Höhe genau `span` zurück, zwischen zwei Stützpunkten.
      const a = run[j - 1];
      if (a && from >= run[0]!.s) {
        const b = run[j]!;
        const t = (from - a.s) / (b.s - a.s);
        rise = Math.max(rise, Math.abs(ys[k]! - heightOf(finished, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)));
      }
      const grade = Math.ceil((rise * 1000) / span);
      const at = Math.max(n, Math.min(last, run[k]!.leg));
      legs[at]!.grade = Math.max(legs[at]!.grade, grade);
      if (grade <= rules.grade) continue;
      const issue = issues.add({ kind: 'grade', leg: at, grade, max: rules.grade }) as { grade: number };
      issue.grade = Math.max(issue.grade, grade);
    }
    n = last;
  }
}

/**
 * Förderarbeit: `carried` ist der Überschuss hinter jeder Stelle. Was am Ende übrig bleibt oder fehlt, wird dort abgelegt bzw.
 * geholt, wo es am wenigsten Weg kostet (`balance` monoton von 0 bis zum Rest, kleinste gewichtete Abweichung). So zählt nur,
 * was wirklich vom Einschnitt in den Damm fährt, unabhängig davon, von welchem Ende man abgesteckt hat.
 */
function haulWork(carried: readonly number[], ways: readonly number[], balance: number): number {
  const sign = balance < 0 ? -1 : 1;
  const total = balance * sign;
  interface Block { items: [value: number, weight: number][]; median: number; count: number }
  const median = (items: [number, number][]): number => {
    let half = items.reduce((n, [, w]) => n + w, 0) / 2;
    for (const [v, w] of items) if ((half -= w) <= 0) return v;
    return 0;
  };
  const blocks: Block[] = [];
  carried.forEach((c, k) => {
    let block: Block = { items: [[c * sign, ways[k]!]], median: c * sign, count: 1 };
    while (blocks.length && blocks[blocks.length - 1]!.median > block.median) {
      const below = blocks.pop()!;
      const items = [...below.items, ...block.items].sort((a, b) => a[0] - b[0]);
      block = { items, median: median(items), count: below.count + block.count };
    }
    blocks.push(block);
  });
  let work = 0;
  let k = 0;
  for (const block of blocks) {
    const level = Math.min(total, Math.max(0, block.median));
    for (let n = 0; n < block.count; n++, k++) work += Math.abs(carried[k]! * sign - level) * ways[k]!;
  }
  return work;
}

/** Wasser und Tabuorte unter einem Weg auf dem Gelände, unabhängig davon, welcher Teil der Strecke dort sonst am nächsten liegt. */
function groundTabu(line: Alignment, blocked: NonNullable<Site['blocked']>, issues: Issues): void {
  const { samples, legs } = line;
  for (let k = 1; k < samples.length; k++) {
    const a = samples[k - 1]!;
    const b = samples[k]!;
    if (legs[b.leg]!.build !== 'ground') continue;
    const n = Math.max(1, Math.ceil((b.s - a.s) / GROUND_STEP));
    for (let t = 0; t <= n; t++) {
      const x = a.x + ((b.x - a.x) * t) / n;
      const z = a.z + ((b.z - a.z) * t) / n;
      for (let j = Math.ceil((z - GROUND_REACH) / CELL_CM); j <= Math.floor((z + GROUND_REACH) / CELL_CM); j++) {
        for (let i = Math.ceil((x - GROUND_REACH) / CELL_CM); i <= Math.floor((x + GROUND_REACH) / CELL_CM); i++) {
          if ((i * CELL_CM - x) ** 2 + (j * CELL_CM - z) ** 2 > GROUND_REACH * GROUND_REACH) continue;
          const tabu = blocked(i + 0, j + 0);
          if (tabu) issues.add({ kind: tabu, leg: b.leg });
        }
      }
    }
  }
}

function crossings(samples: readonly Sample[], legs: readonly Leg[], issues: Issues): void {
  const size = 2 * HALF_WIDTH;
  const cells = new Map<number, Sample[]>();
  for (const s of samples) {
    const ci = Math.floor(s.x / size);
    const cj = Math.floor(s.z / size);
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (let i = ci - 1; i <= ci + 1; i++) {
        for (const o of cells.get(key(i, j)) ?? []) {
          const near = legs[s.leg]!.build === 'ground' && legs[o.leg]!.build === 'ground' ? GROUND_GAP : size;
          if (s.s - o.s > SELF_GAP && (s.x - o.x) ** 2 + (s.z - o.z) ** 2 < near * near) issues.add({ kind: 'crossing', leg: s.leg });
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
    const id = `${issue.kind}:${'leg' in issue ? issue.leg : 'point' in issue ? issue.point : ''}`;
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
