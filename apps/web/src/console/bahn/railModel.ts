/*
 * Eigene Bahn an der Fabrik (#2577, D7): Punkte abstecken, mit `packages/bahn` vermessen, das Gelände als Damm und Einschnitt
 * zeigen und den Zug über eine Linie des Kerns fahren lassen. Rein, ohne React, three und DOM.
 *
 * Die Fabrik und ihr Spielstand bleiben, wie sie sind: Die Bahn steht in einem eigenen Eintrag auf dem Gerät, das Gelände wird
 * nur darübergelegt, und der Zug ist eine gewöhnliche Linie (T1) mit dem Fahrzeug „Zug“.
 */
import { TRACK_RULES, surveyTrack, travelTicks, type Alignment, type Site, type Survey, type Track, type TrackIssue, type TrackPoint, type LegBuild } from '@brett-und-blatt/bahn';
import { VEHICLE_LOADS, WARES } from '@brett-und-blatt/fabrik';
import { CELL_M, heightAt, locate, tileKey, type LiveField } from '@brett-und-blatt/gelaende';
import type { RailPlan } from '@brett-und-blatt/fabrik-gelaende/rails';
import type { StoreRef, Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { snapshot, type SuggestJob } from './railSuggest';

export { MAX_PLANS, MAX_RAILS, readRailPlans, readRails, type Rail, type RailPlan } from '@brett-und-blatt/fabrik-gelaende/rails';

/** Ein abgesteckter Punkt in Metern; `up` hebt oder senkt das Gleis gegenüber dem Boden. */
export interface Peg {
  x: number;
  z: number;
  up: number;
  /** Bauweise des Abschnitts von hier zum nächsten Punkt. */
  build: LegBuild;
  /** Zahnstange auf diesem Abschnitt: bis 15 % statt 4 %. */
  rack?: boolean;
}

/** So nah (Meter) an der Mitte eines Lagers beginnt oder endet ein Gleis. */
export const DOCK = 14;
export const UP_STEP = 0.5;
export const UP_MOST = 10;
/** Bogenhalbmesser in Metern; der kleinste, den die Eisenbahn kann. */
export const RADIUS = 40;
export const RADII: readonly number[] = [RADIUS, 60, 90];
/** Größte Steigung ohne Zahnstange in Promille; wählbar ist nur strenger als die Regel der Eisenbahn. */
export const GRADE = TRACK_RULES.rail.grade;
export const GRADES: readonly number[] = [20, 30, GRADE];
/** So nah (Meter) am Ende einer gebauten Strecke rastet ein Pflock dort ein. */
export const END_SNAP = 8;

export const TRAIN = VEHICLE_LOADS.findIndex((v) => v.key === 'train') + 1;

export const BUILDS: readonly { id: LegBuild; name: string }[] = [
  { id: 'earth', name: 'Damm' },
  { id: 'wall', name: 'Mauer' },
  { id: 'bridge', name: 'Brücke' },
];

/** Das Lager, an dem dieser Punkt liegt. */
export function storeNear(works: Works, x: number, z: number): StoreRef | null {
  let best: StoreRef | null = null;
  let bestD = DOCK;
  for (const { ref } of works.stores()) {
    const c = works.centre(ref);
    const d = Math.hypot(c.x - x, c.z - z);
    if (d <= bestD) {
      best = ref;
      bestD = d;
    }
  }
  return best;
}

/** Das nächste Ende einer gebauten Strecke als Lage und Höhe eines Pflocks. */
export function endNear(works: Works, rails: readonly { track: Track }[], x: number, z: number, field: LiveField = works.field): { x: number; z: number; up: number } | null {
  let best: TrackPoint | null = null;
  let bestD = END_SNAP;
  for (const { track } of rails) {
    for (const p of [track.points[0], track.points.at(-1)]) {
      if (!p) continue;
      const d = Math.hypot(p.x / 100 - x, p.z / 100 - z);
      if (d <= bestD) {
        best = p;
        bestD = d;
      }
    }
  }
  if (!best) return null;
  const at = { x: best.x / 100, z: best.z / 100 };
  // `+ 0` macht aus -0 eine 0, sonst stünde „-0 m“ am Punkt.
  return { ...at, up: Math.round(best.y - heightAt(field, at.x, at.z) * 100) / 100 + 0 };
}

/** `field`: der Boden, zu dem die Höhen der Pflöcke zählen (`RailEarth.shown`); sonst der der Fabrik. */
export function trackOf(works: Works, pegs: readonly Peg[], radius = RADIUS, field: LiveField = works.field): Track {
  return {
    format: 1,
    kind: 'rail',
    points: pegs.map((p, i): TrackPoint => ({
      x: Math.round(p.x * 100),
      z: Math.round(p.z * 100),
      y: Math.round((heightAt(field, p.x, p.z) + p.up) * 100),
      build: p.build,
      ...(p.rack ? { rack: true } : {}),
      ...(i > 0 && i < pegs.length - 1 ? { radius: radius * 100 } : {}),
    })),
  };
}

/** Verteilt die Höhen der Zwischenpunkte so, dass das Gleis vom ersten zum letzten Punkt gleichmäßig steigt. */
export function evenOut(works: Works, pegs: readonly Peg[], field: LiveField = works.field): Peg[] {
  const run: number[] = [0];
  for (let i = 1; i < pegs.length; i++) run.push(run[i - 1]! + Math.hypot(pegs[i]!.x - pegs[i - 1]!.x, pegs[i]!.z - pegs[i - 1]!.z));
  const level = (p: Peg): number => heightAt(field, p.x, p.z) + p.up;
  const [a, b] = [level(pegs[0]!), level(pegs.at(-1)!)];
  return pegs.map((p, i) => (i === 0 || i === pegs.length - 1 ? p : { ...p, up: Math.round((a + ((b - a) * run[i]!) / (run.at(-1) || 1) - heightAt(field, p.x, p.z)) * 10) / 10 }));
}

/** Unter Häusern und Bändern wird nicht gebaut. Die Lager am Ende des Gleises zählen nicht. */
export function blockedBy(works: Works): (i: number, j: number) => 'protected' | null {
  return (i, j) => {
    const x = i * CELL_M;
    const z = j * CELL_M;
    for (const hill of works.hills) {
      const { corner, side } = hill.area;
      const cx = Math.floor(x - corner.x);
      const cz = Math.floor(z - corner.z);
      for (let dz = -1; dz <= 0; dz++) {
        for (let dx = -1; dx <= 0; dx++) {
          const [a, b] = [cx + dx, cz + dz];
          if (a < 0 || b < 0 || a >= side || b >= side) continue;
          const cell = b * side + a;
          const owner = hill.site.buildings.get(hill.site.owner[cell]!);
          if (owner && owner.type.kind !== 'store') return 'protected';
          if (hill.site.lanes[cell * 2]! || hill.site.lanes[cell * 2 + 1]!) return 'protected';
        }
      }
    }
    return null;
  };
}

export const survey = (works: Works, track: Track): Survey => surveyTrack(track, { field: works.field, blocked: blockedBy(works) });

const pct = (promille: number): string => `${(promille / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;
const m = (cm: number): string => `${(cm / 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} m`;

export function issueText(issue: TrackIssue): string {
  switch (issue.kind) {
    case 'too-few': return 'Setze mindestens zwei Punkte.';
    case 'too-long': return 'Die Strecke ist zu lang.';
    case 'too-close': return `Punkt ${issue.point + 1} und der nächste liegen zu nah beieinander.`;
    case 'radius': return `An Punkt ${issue.point + 1} ist der Bogen zu eng.`;
    case 'turn': return `An Punkt ${issue.point + 1} knickt das Gleis fast zurück.`;
    case 'fit': return `Bei Punkt ${issue.point + 1} passt kein Bogen: Setze die Punkte weiter auseinander oder knicke weniger.`;
    case 'grade': return `Abschnitt ${issue.leg + 1} ist zu steil (${pct(issue.grade)}, höchstens ${pct(issue.max)}). Hebe oder senke einen Punkt, fahre einen Umweg oder lege eine Zahnstange.`;
    case 'too-high': return `Abschnitt ${issue.leg + 1}: Der Damm wäre ${m(issue.cm)} hoch. Wähle eine Brücke oder senke das Gleis.`;
    case 'too-deep': return `Abschnitt ${issue.leg + 1}: Der Einschnitt wäre ${m(issue.cm)} tief. Hebe das Gleis.`;
    case 'endless-slope': return `Abschnitt ${issue.leg + 1}: Die Böschung findet kein Ende. Hier hilft eine Mauer.`;
    case 'slide': return `Abschnitt ${issue.leg + 1}: Hier bliebe eine Wand stehen, die nicht hält.`;
    case 'bridge-low': return `Abschnitt ${issue.leg + 1}: Die Brücke läge im Boden. Hebe das Gleis oder wähle „Damm“.`;
    case 'bridge-high': return `Abschnitt ${issue.leg + 1}: Die Brücke wäre zu hoch.`;
    case 'water': return `Abschnitt ${issue.leg + 1}: Hier ist Wasser, ein Weg oder etwas Gebautes. Darüber führt nur eine Brücke.`;
    case 'protected': return `Abschnitt ${issue.leg + 1} geht durch ein Haus oder Band. Führe das Gleis daran vorbei.`;
    case 'build': return `Abschnitt ${issue.leg + 1} braucht Damm, Mauer oder Brücke.`;
    case 'step': return `An Punkt ${issue.point + 1} bliebe eine Stufe.`;
    case 'crossing': return `Abschnitt ${issue.leg + 1}: Das Gleis kreuzt sich selbst.`;
  }
}

export interface Plan {
  track: Track;
  survey: Survey;
  from: StoreRef | null;
  to: StoreRef | null;
  /** Was noch fehlt, leer = man kann bauen. */
  problems: string[];
}

/** Prüft die Abschnitte ohne Zahnstange gegen die gewählte Steigung; die Strecke selbst merkt sich die Wahl nicht. */
function stricter(s: Survey, max: number): Survey {
  if (!s.line || max >= GRADE) return s;
  const steep = s.line.legs.flatMap((leg, n): TrackIssue[] =>
    !leg.rack && Math.abs(leg.rise) * 1000 > max * leg.length ? [{ kind: 'grade', leg: n, grade: Math.ceil((Math.abs(leg.rise) * 1000) / leg.length), max }] : []);
  if (steep.length === 0) return s;
  const replaced = new Set(steep.map((i) => (i as { leg: number }).leg));
  return { ...s, issues: [...steep, ...s.issues.filter((i) => i.kind !== 'grade' || !replaced.has(i.leg))] };
}

/** Führen Arbeiter den Erdbau aus, gelten ihr Boden, ihre Grenzen und die Regeln der Geländeaufträge (`railEarth.ts`). */
export interface EarthRules {
  site: Site & { field: LiveField };
  problems(s: Survey, instead?: Track): string[];
}

/** `instead`: die Planung, die gerade geändert wird; ihr eigener Auftrag steht ihr nicht im Weg. */
export function planRail(works: Works, pegs: readonly Peg[], { radius = RADIUS, grade = GRADE, earth, instead }: { radius?: number; grade?: number; earth?: EarthRules | null; instead?: Track | undefined } = {}): Plan {
  const site = earth?.site;
  const track = trackOf(works, pegs, radius, site?.field);
  const s = stricter(site ? surveyTrack(track, site) : survey(works, track), grade);
  const first = pegs[0];
  const last = pegs.at(-1);
  const from = first ? storeNear(works, first.x, first.z) : null;
  const to = last && pegs.length > 1 ? storeNear(works, last.x, last.z) : null;
  const problems = [...new Set(s.issues.map(issueText))];
  if (first && !from) problems.unshift('Der erste Punkt muss an einem Stapelplatz oder Lagerhaus liegen.');
  if (pegs.length > 1 && !to) problems.push('Der letzte Punkt muss an einem Lager auf dem anderen Platz liegen.');
  else if (from && to && from.area === to.area) problems.push('Das Gleis führt von einem Bauplatz zu einem anderen.');
  if (pegs.length < 2 && first && from) problems.push('Setze Punkte bis zu einem Lager auf dem anderen Platz.');
  if (earth && problems.length === 0) problems.push(...earth.problems(s, instead));
  return { track, survey: s, from, to, problems };
}

/** Auftrag für „Weg vorschlagen“ zwischen zwei Pflöcken. */
export function suggestJob(works: Works, from: Peg, to: Peg, { radius, grade }: { radius: number; grade: number }, site: Site & { field: LiveField } = { field: works.field, blocked: blockedBy(works) }): SuggestJob {
  const [start, end] = trackOf(works, [from, to], RADIUS, site.field).points;
  return snapshot(site, start!, end!, radius * 100, grade);
}

/** Ein Vorschlag oder eine gespeicherte Planung als Pflöcke, die man ändert wie selbst gesetzte. */
export function pegsOf(works: Works, track: Track, field: LiveField = works.field): Peg[] {
  return track.points.map((p) => {
    const at = { x: p.x / 100, z: p.z / 100 };
    return { ...at, up: Math.round(p.y - heightAt(field, at.x, at.z) * 100) / 100 + 0, build: p.build ?? 'earth', ...(p.rack ? { rack: true } : {}) };
  });
}

/** Der Halbmesser, mit dem die Strecke abgesteckt wurde; ohne Knick steht keiner in ihr. */
export const radiusOf = (track: Track): number => (track.points[1]?.radius ?? RADIUS * 100) / 100;

/** Die Strecke als Planung; `null`, solange sie nicht von einem Lager zu einem auf einem anderen Platz führt. */
export function asRailPlan(works: Works, { track, survey: s, from, to }: Plan): RailPlan | null {
  if (!s.line || !from || !to || from.area === to.area) return null;
  const end = ({ area, id }: StoreRef) => ({ site: works.hills[area]!.site.id, id });
  return { track, from: end(from), to: end(to) };
}

/** „Hang: Stapelplatz 1 → Talplatz: Stapelplatz 1“, auch wenn ein Platz inzwischen weg ist. */
export function railPlanName(works: Works, { from, to }: RailPlan): string {
  const name = ({ site, id }: RailPlan['from']): string => {
    const area = works.hills.findIndex((hill) => hill.site.id === site);
    return area < 0 ? '(Platz entfernt)' : works.storeName({ area, id });
  };
  return `${name(from)} → ${name(to)}`;
}

/** Fahrzeit des Zugs aus der vermessenen Strecke. */
export const trainTravel = (line: Alignment) => travelTicks(line, 'rail', 'train')!;

export const warename = (ware: number): string => WARES[ware]?.name ?? '?';

/** Stelle `s` (cm ab dem Anfang) auf dem Gleis, in Metern samt Blickrichtung und Steigung. */
export function placeAt(line: Alignment, s: number): { x: number; y: number; z: number; heading: number; pitch: number } {
  const { samples } = line;
  const at = Math.max(0, Math.min(line.length, s));
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.s <= at) lo = mid;
    else hi = mid;
  }
  const a = samples[lo]!;
  const b = samples[hi]!;
  const t = b.s > a.s ? (at - a.s) / (b.s - a.s) : 0;
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  return {
    x: (a.x + dx * t) / 100, y: (a.y + dy * t) / 100, z: (a.z + dz * t) / 100,
    heading: Math.atan2(-dz, dx), pitch: Math.atan2(dy, Math.hypot(dx, dz) || 1),
  };
}

/** Das Gelände mit allen Dämmen und Einschnitten darübergelegt. Ohne Strecken bleibt es `base`. */
export function earthwork(base: LiveField, surveys: readonly Survey[]): LiveField {
  const cm = new Map<string, number>();
  const tiles = new Set<string>();
  for (const s of surveys) {
    for (const t of s.targets) {
      cm.set(`${t.i},${t.j}`, t.cm);
      // Ein Punkt am Rand gehört auch zum Nachbarn.
      for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
        const { tx, tz } = locate(t.i + di, t.j + dj);
        tiles.add(tileKey(tx, tz));
      }
    }
  }
  if (cm.size === 0) return base;
  return {
    cm: (i, j) => cm.get(`${i},${j}`) ?? base.cm(i, j),
    surface: (i, j) => base.surface(i, j),
    revision: (tx, tz) => base.revision(tx, tz),
    covers: (tx, tz) => tiles.has(tileKey(tx, tz)) || base.covers(tx, tz),
  };
}

// ---------------------------------------------------------------- Ablage

export const storageKey = (scope: string): string => `brett-und-blatt:bahn:${scope}`;
/** Planungen liegen für sich, damit die gebauten Strecken bleiben, wie sie sind. */
export const planKey = (scope: string): string => `brett-und-blatt:bahnplan:${scope}`;
