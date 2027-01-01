/*
 * Die Hand in der neuen Stadt (`stadt=neu`, #2577): Neues Setzen lehnt schon das Gerät ab, allein wie in der Gruppe. Regeln
 * und Gründe in `fabrik-gelaende/src/stadtSperre.ts`; ohne den Schalter bleibt alles, wie es ist.
 */
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { CITY_CLOSED, cityCovers, cityDitch, cityHeap, cityLevel, cityPlot, cityPoint, cityTrouble } from '@brett-und-blatt/fabrik-gelaende/stadtSperre';
import { STADT_NEU } from '@brett-und-blatt/world-mutschelbach/stadt-neu';
import { refOf } from '@brett-und-blatt/fabrik-gelaende/railPlans';
import { GAP, beyond, type Crossing } from '@brett-und-blatt/fabrik-gelaende/uebergabe';
import { cityRail } from '../bahn/railModel';
import type { GroupRunner } from '../gruppen/groupRunner';
import type { Runner } from './runner';

/** Wie `hill.foresee`, für Geisterbild und Meldung: in der neuen Stadt gleich mit dem Grund. */
export function foreseeHere(hill: Hill, type: number, cell: number, ware = -1): ReturnType<Hill['foresee']> {
  return (STADT_NEU ? cityTrouble(hill, { art: 'haus', type, feld: cell, ware }) : null) ?? hill.foresee(type, cell, ware);
}

/** Reicht ein neuer Bauplatz auf dieser Kachel in die neue Stadt? */
export const plotClosed = (tx: number, tz: number): string | null => (STADT_NEU && cityPlot(tx, tz) ? CITY_CLOSED : null);

/** Ein Band über den Rand: Weder der Weg bis dorthin noch der Streifen dahinter darf in der Stadt liegen. Drüben zählt die Ankunft. */
function crossTrouble({ area }: Hill, { from, way }: Crossing): string | null {
  const cells = [from];
  for (const step of way) cells.push(cells.at(-1)! + [1, area.side, -1, -area.side][Number(step)]!);
  const [edge, there] = [cells.at(-1)!, beyond(area, cells.at(-1)!)];
  const at = { x: area.corner.x + (edge % area.side), z: area.corner.z + Math.floor(edge / area.side) };
  const strip = there ? Array.from({ length: GAP + 2 }, (_, n) => cityPoint(at.x + 0.5 + ((there.x - at.x) * n) / (GAP + 1), at.z + 0.5 + ((there.z - at.z) * n) / (GAP + 1))) : [];
  return strip.some(Boolean) || cells.some((cell) => cityCovers({ area }, cell)) ? CITY_CLOSED : null;
}

/** Legt die Sperre vor alles, womit die Hand Neues setzt; `refuse` sagt den Grund wie jede andere Ablehnung. */
export function closeCity(runner: Runner, refuse: (reason: string) => false, on = STADT_NEU): void {
  if (!on) return;
  const hill = (area: number): Hill => runner.works.hills[area]!;
  const cross = runner.cross.bind(runner);
  const [build, found, level, dig, markHeap] = [runner.build.bind(runner), runner.found.bind(runner), runner.level.bind(runner), runner.dig.bind(runner), runner.markHeap.bind(runner)];
  const check = (reason: string | null, act: () => boolean): boolean => (reason === null ? act() : refuse(reason));
  runner.build = (area, zug, done) => check(cityTrouble(hill(area), zug), () => build(area, zug, done));
  runner.found = (move, done) => check(cityPlot(move.tx, move.tz) ? CITY_CLOSED : null, () => found(move, done));
  runner.level = (area, cell, done) => check(cityLevel(hill(area), cell), () => level(area, cell, done));
  runner.dig = (area, cell, done) => check(cityDitch(hill(area), cell), () => dig(area, cell, done));
  runner.markHeap = (area, cell, points, done) => check(cityHeap(hill(area), cell, points), () => markHeap(area, cell, points, done));
  runner.cross = (area, crossing, done) => check(crossTrouble(hill(area), crossing), () => cross(area, crossing, done));
  if ('planRail' in runner) closeCityRails(runner as GroupRunner, check);
}

/** Die Gleisplanung der gemeinsamen Stadt: Neues planen und Geplantes bauen. Fertige Gleise und laufende Arbeiten bleiben. */
function closeCityRails(runner: GroupRunner, check: (reason: string | null, act: () => boolean) => boolean): void {
  const [planRail, buildPlan] = [runner.planRail.bind(runner), runner.buildPlan.bind(runner)];
  runner.planRail = (rail, instead, done) => check(cityRail(runner.works, rail.track), () => planRail(rail, instead, done));
  runner.buildPlan = (ref, ware) => {
    const plan = runner.works.plans.find((p) => refOf(p) === ref);
    return check(plan ? cityRail(runner.works, plan.track) : null, () => buildPlan(ref, ware));
  };
}
