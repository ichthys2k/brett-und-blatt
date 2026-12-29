/*
 * Spielstand der Fabrik im Gelände (#2577, Etappe D4): aus den laufenden Plätzen die Einträge eines Werkorts und zurück.
 * Die Fabrik steht als `albtrauf` unter `plants`, jeder Platz als Gebiet unter `pits`. Dazugelegt und erneuert werden nur
 * diese eigenen Einträge; alles andere am Werkort bleibt, wie es ist. „Zurück“ wird nicht gesichert.
 * Rein; Ablegen und Laden macht `persist.ts` mit `useFactorySave.ts`.
 */
import { TERRAIN_PLANT, catchUp, loadFactory, saveFactory, type SavedFactory, type Site } from '@brett-und-blatt/fabrik';
import { checkRegion, newStamp, stampState, type FrozenGround, type WorldVersions } from '@brett-und-blatt/gelaende';
import type { Pit, Plant, Worksite } from '@brett-und-blatt/werkort';
import { takteZwischen } from '../echazwerk/abwesenheit';
import { HANG, Hill, PIT_ID, TAL, type Area, type Ground } from './hill';
import { Works } from './works';

const AREAS: readonly Area[] = [HANG, TAL];
/** Rechenbudget fürs Nachholen (gerechnete Takte mal Größe), wie beim Werkort: gleiche Eingaben, gleiches Ergebnis. */
const WORK_LIMIT = 10_000_000;

/**
 * `newer`: von einer neueren App gespeichert. `broken`: unvollständig oder beschädigt. Beides bleibt unberührt liegen.
 */
export type SaveTrouble = 'newer' | 'broken';
/** `overlap`: Dort liegt schon ein anderes Gebiet. `conflict`: Die Kennungen sind belegt oder es ist ein anderer Stand. */
export type StoreResult = { ok: true; worksite: Worksite } | { ok: false; reason: SaveTrouble | 'overlap' | 'conflict' };
/** `none`: Am Werkort steht diese Fabrik nicht. `emptied`: Plätze, deren Bahnen leer neu beginnen (siehe `loadFactory`). */
export type RestoreResult =
  | { ok: true; works: Works; computedUntil: number | null; emptied: number[] }
  | { ok: false; reason: SaveTrouble | 'none' };

/** Steht oder liegt etwas auf dem Feld einer Quelle? */
function intakeTaken(sites: readonly Site[]): boolean {
  return sites.some((site) => (site.spec.streams ?? []).some(({ cells }) => cells.some((cell) =>
    site.owner[cell] || site.lanes[cell * 2] || site.lanes[cell * 2 + 1] || [...site.deposits.values()].some((d) => d.cells.includes(cell)))));
}

function readPlant(saved: SavedFactory): Extract<ReturnType<typeof loadFactory>, { ok: true }> | SaveTrouble {
  let read = loadFactory(AREAS.map((area) => area.spec), saved);
  // Die Quelle kam erst später dazu: Steht in einem älteren Stand etwas auf ihrem Feld, lädt er wie bisher ohne sie.
  if ((!read.ok && read.reason !== 'newer') || (read.ok && intakeTaken(read.factory.sites))) {
    read = loadFactory(AREAS.map((area) => ({ ...area.spec, streams: [] })), saved);
  }
  if (!read.ok) return read.reason === 'newer' ? 'newer' : 'broken';
  return read.factory.sites.map((s) => s.id).join() === AREAS.map((area) => area.spec.id).join() ? read : 'broken';
}

/** Die eigenen Gebiete in der Reihenfolge der Plätze. */
function readPits(worksite: Worksite, world: WorldVersions): Pit[] | SaveTrouble {
  const pits: Pit[] = [];
  for (const area of AREAS) {
    const pit = worksite.pits.find((p) => p.region.id === area.region.id);
    if (!pit) return 'broken';
    const state = stampState(pit.stamp, world);
    if (state === 'newer') return 'newer';
    const { layer, owner, tx, tz, tw, th } = pit.region;
    const { region } = area;
    if (state === 'invalid' || layer !== 'group' || owner !== worksite.id || tx !== region.tx || tz !== region.tz || tw !== region.tw || th !== region.th) return 'broken';
    pits.push(pit);
  }
  return pits;
}

const sameGround = (a: FrozenGround, b: FrozenGround): boolean => a.cm.length === b.cm.length && a.cm.every((cm, n) => cm === b.cm[n]);

/**
 * Legt die laufende Fabrik in den Werkort: beim ersten Mal dazu, danach an dieselbe Stelle. `now` ist die Uhrzeit, bis zu der
 * gerechnet ist. Der übergebene Werkort bleibt unverändert.
 */
export function storeWorks(worksite: Worksite, works: Works, world: WorldVersions, now: number): StoreResult {
  const plant = worksite.plants.find((p) => p.id === TERRAIN_PLANT);
  let old: Pit[] | null = null;
  if (plant) {
    const read = readPlant(plant.saved);
    if (typeof read === 'string') return { ok: false, reason: read };
    const pits = readPits(worksite, world);
    if (typeof pits === 'string') return { ok: false, reason: pits };
    old = pits;
  } else if (worksite.pits.some((p) => AREAS.some((area) => area.region.id === p.region.id))) {
    return { ok: false, reason: 'conflict' };
  }

  const pits: Pit[] = [];
  for (const [n, hill] of works.hills.entries()) {
    // `pitState` gräbt zuerst ab; das muss vor `saveFactory` geschehen, denn dabei ändern sich die Höhen im Kern.
    const { ground, columns } = hill.pitState();
    const before = old?.[n];
    if (before && !sameGround(before.ground, ground)) return { ok: false, reason: 'conflict' };
    const region = { ...hill.area.region, owner: worksite.id };
    if (!before && checkRegion([...worksite.pits, ...pits].map((p) => p.region), region) !== null) return { ok: false, reason: 'overlap' };
    const changed = before !== undefined && JSON.stringify(before.columns) !== JSON.stringify(columns);
    const stamp = before ? { ...before.stamp, revision: before.stamp.revision + (changed ? 1 : 0) } : newStamp(world);
    // Die Fabrik lässt nichts rutschen; darum bleibt auch nichts zum Prüfen.
    pits.push({ region, stamp, ground: before?.ground ?? ground, columns, sliding: [] });
  }

  const entry: Plant = {
    id: TERRAIN_PLANT,
    saved: saveFactory(works.factory),
    computedUntil: now,
    anchors: works.hills.map((hill) => ({ site: hill.area.spec.id, ...hill.area.origin })),
    origin: null,
  };
  return {
    ok: true,
    worksite: {
      ...worksite,
      pits: old ? worksite.pits.map((p) => pits.find((mine) => mine.region.id === p.region.id) ?? p) : [...worksite.pits, ...pits],
      plants: plant ? worksite.plants.map((p) => (p === plant ? entry : p)) : [...worksite.plants, entry],
    },
  };
}

/**
 * Stellt beide Plätze aus dem Werkort wieder her. Der Werkort wird nur gelesen. Mit `now` arbeitet die Fabrik zuerst die Zeit
 * seit dem Sichern nach (höchstens 30 Tage), und die Grube folgt dem, was dabei gefördert wurde.
 */
export function restoreWorks(worksite: Worksite, ground: Ground, world: WorldVersions, now?: number): RestoreResult {
  const plant = worksite.plants.find((p) => p.id === TERRAIN_PLANT);
  if (!plant) return { ok: false, reason: 'none' };
  const read = readPlant(plant.saved);
  if (typeof read === 'string') return { ok: false, reason: read };
  const pits = readPits(worksite, world);
  if (typeof pits === 'string') return { ok: false, reason: pits };
  const anchored = AREAS.every(({ spec, origin }) => plant.anchors.some((a) => a.site === spec.id && a.i === origin.i && a.j === origin.j));
  if (!anchored) return { ok: false, reason: 'broken' };
  // Vor dem Nachholen merken: So viel ist im gesicherten Boden schon abgegraben.
  const mined = AREAS.map(({ spec }) => read.factory.sites.find((s) => s.id === spec.id)!.deposits.get(PIT_ID)?.mined ?? 0);
  const ticks = now === undefined || plant.computedUntil === null ? 0 : takteZwischen(plant.computedUntil, now);
  const factory = ticks > 0 ? catchUp(read.factory, ticks, { spent: (work) => work / WORK_LIMIT }).factory : read.factory;
  const [hang, tal] = AREAS.map((area, n) => new Hill(ground, area, factory, { ...pits[n]!, mined: mined[n] }));
  for (const hill of [hang!, tal!]) hill.pitState();
  return { ok: true, works: new Works(hang!, tal!), computedUntil: plant.computedUntil, emptied: read.emptied };
}
