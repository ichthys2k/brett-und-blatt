/*
 * Spielstand der Fabrik im Gelände (#2577, Etappe D4): aus den laufenden Plätzen die Einträge eines Werkorts und zurück.
 * Die Fabrik steht als `albtrauf` unter `plants`, jeder Platz als Gebiet unter `pits`. Dazugelegt und erneuert werden nur
 * diese eigenen Einträge; alles andere am Werkort bleibt, wie es ist. „Zurück“ wird nicht gesichert.
 * Rein; Ablegen und Laden macht `persist.ts` mit `useFactorySave.ts`.
 */
import { anlieferungEntries, fuhrwerkOf, kurzePause, laufe, readBaustellen, gleichePlanungenAb, vollende } from './baustellen';
import { railsWithout, readRails } from './rails';
import { plansText, readCityPlans } from './railPlans';
import { readSamples } from './trade';
import { projectsText, readProjects } from './projects';
import { TERRAIN_PLANT, catchUp, createFactory, saveFactory, type Factory, type SavedFactory, type TrainMessage } from '@brett-und-blatt/fabrik';
import { checkRegion, connectedLand, newStamp, stampState, touches, type FrozenGround, type WorldVersions } from '@brett-und-blatt/gelaende';
import type { Pit, Plant, Worksite } from '@brett-und-blatt/werkort';
import { takteZwischen } from './echazwerk/abwesenheit';
import { HANG, Hill, PIT_ID, TAL, type Area, type Ground } from './hill';
import { Builders, areaOf, plotKey, plotText, readPlant } from './plots';
import { Shares } from './shares';
import { Works } from './works';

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

/** Die eigenen Gebiete in der Reihenfolge der Plätze; wer den Boden lässt, hat keines. */
function readPits(worksite: Worksite, world: WorldVersions, areas: readonly Area[]): Pit[] | SaveTrouble {
  const pits: Pit[] = [];
  for (const area of areas) {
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

type Plots = ReturnType<typeof plotsIn>;
/** Beim Bauen zu mehreren wird immer in denselben geladenen Stand gesichert; ihn jedes Mal ganz zu lesen, dauert länger als das Sichern. */
const plotsRead = new WeakMap<SavedFactory, Plots>();

function plotsIn(saved: SavedFactory) {
  const found = readPlant(saved);
  return typeof found === 'string' ? found : found.plots;
}

function plotsOnce(saved: SavedFactory): Plots {
  let plots = plotsRead.get(saved);
  if (!plots) plotsRead.set(saved, (plots = plotsIn(saved)));
  return plots;
}

/**
 * Legt die laufende Fabrik in den Werkort: beim ersten Mal dazu, danach an dieselbe Stelle. `now` ist die Uhrzeit, bis zu der
 * gerechnet ist. Der übergebene Werkort bleibt unverändert.
 */
export function storeWorks(worksite: Worksite, works: Works, world: WorldVersions, now: number): StoreResult {
  const plant = worksite.plants.find((p) => p.id === TERRAIN_PLANT);
  const old = new Map<string, Pit>();
  if (plant) {
    const plots = plotsOnce(plant.saved);
    if (typeof plots === 'string') return { ok: false, reason: plots };
    // Plätze kommen nur dazu. Fehlt hier einer oder liegt er anders, ist es ein anderer Stand.
    const mine = works.hills.flatMap(({ area }) => area.plot ?? []);
    if (plots.some(({ plot }, n) => mine[n]?.spec.id !== plot.spec.id)) return { ok: false, reason: 'conflict' };
    const pits = readPits(worksite, world, groundAreas([HANG, TAL, ...plots.map(({ plot }) => areaOf(plot))]));
    if (typeof pits === 'string') return { ok: false, reason: pits };
    for (const pit of pits) old.set(pit.region.id, pit);
  } else if (worksite.pits.some((p) => works.hills.some(({ area }) => !area.keep && area.region.id === p.region.id))) {
    return { ok: false, reason: 'conflict' };
  }

  const pits: Pit[] = [];
  const extra: SavedFactory = {};
  for (const { area, ...hill } of works.hills.map((h) => ({ area: h.area, state: h.pitState() }))) {
    // `pitState` gräbt zuerst ab; das muss vor `saveFactory` geschehen, denn dabei ändern sich die Höhen im Kern.
    const { ground, columns } = hill.state;
    if (area.plot) extra[plotKey(area.spec.id)] = plotText(area.plot, area.keep ? { ground, columns } : null);
    if (area.keep) continue;
    const before = old.get(area.region.id);
    if (before && !sameGround(before.ground, ground)) return { ok: false, reason: 'conflict' };
    const region = { ...area.region, owner: worksite.id };
    if (!before && checkRegion([...worksite.pits, ...pits.filter((p) => !old.has(p.region.id))].map((p) => p.region), region) !== null) return { ok: false, reason: 'overlap' };
    const changed = before !== undefined && JSON.stringify(before.columns) !== JSON.stringify(columns);
    const stamp = before ? { ...before.stamp, revision: before.stamp.revision + (changed ? 1 : 0) } : newStamp(world);
    // Die Fabrik lässt nichts rutschen; darum bleibt auch nichts zum Prüfen.
    pits.push({ region, stamp, ground: before?.ground ?? ground, columns, sliding: [] });
  }
  const builders = works.builders.text();
  if (builders) extra.erbauer = builders;
  const shares = works.shares.text();
  if (shares) extra.vorrat = shares;
  if (works.rails.length > 0) extra.gleise = JSON.stringify(works.rails);
  const plans = plansText(works.plans);
  if (plans) extra.gleisplaene = plans;
  if (works.samples.length > 0) extra.proben = JSON.stringify(works.samples);
  const projects = projectsText(works.hills);
  if (projects) extra.projekte = projects;
  Object.assign(extra, anlieferungEntries(works));

  const entry: Plant = {
    id: TERRAIN_PLANT,
    saved: saveFactory(works.factory, extra),
    computedUntil: now,
    anchors: works.hills.map((hill) => ({ site: hill.area.spec.id, ...hill.area.origin })),
    origin: null,
  };
  return {
    ok: true,
    worksite: {
      ...worksite,
      pits: [...worksite.pits.map((p) => pits.find((mine) => mine.region.id === p.region.id) ?? p), ...pits.filter((p) => !old.has(p.region.id))],
      plants: plant ? worksite.plants.map((p) => (p === plant ? entry : p)) : [...worksite.plants, entry],
    },
  };
}

/**
 * Stellt alle Plätze aus dem Werkort wieder her. Der Werkort wird nur gelesen. Mit `now` arbeitet die Fabrik zuerst die Zeit
 * seit dem Sichern nach (höchstens 30 Tage), und die Grube folgt dem, was dabei gefördert wurde. Mit Anlieferung laufen bis zu
 * einer Minute auch die Träger genau nach; war es länger, wird fertig, wofür alles da ist. `drop`: Kennung eines eigenen Platzes,
 * der wegfällt (`withoutPlot`).
 */
export function restoreWorks(worksite: Worksite, ground: Ground, world: WorldVersions, now?: number, drop?: number): RestoreResult {
  const plant = worksite.plants.find((p) => p.id === TERRAIN_PLANT);
  if (!plant) return { ok: false, reason: 'none' };
  const found = readPlant(plant.saved);
  if (typeof found === 'string') return { ok: false, reason: found };
  const { read, plots } = found;
  plotsRead.set(plant.saved, plots);
  const areas = [HANG, TAL, ...plots.map(({ plot }) => areaOf(plot))];
  const pits = readPits(worksite, world, groundAreas(areas));
  if (typeof pits === 'string') return { ok: false, reason: pits };
  const anchored = areas.every(({ spec, origin }) => plant.anchors.some((a) => a.site === spec.id && a.i === origin.i && a.j === origin.j));
  if (!anchored) return { ok: false, reason: 'broken' };
  // Vor dem Nachholen merken: So viel ist im gesicherten Boden schon abgegraben.
  const mined = dugOf(read.factory, plant.saved);
  const ticks = now === undefined || plant.computedUntil === null ? 0 : takteZwischen(plant.computedUntil, now);
  const from = Math.min(...read.factory.sites.map((site) => site.tick));
  const werk = fuhrwerkOf(plant.saved, from);
  // Gemessen am Fuhrwerk: Der Server holt nur die Fabrik nach (`absence.ts`).
  const exact = werk !== null && kurzePause(werk, from + ticks);
  const whole = ticks > 0 && !exact ? catchUp(read.factory, ticks, { spent: (work) => work / WORK_LIMIT }).factory : read.factory;
  const factory = drop === undefined ? whole : withoutSite(whole, drop);
  const hills = areas.flatMap((area, n) => {
    if (area.spec.id === drop) return [];
    const state = area.keep ? plots[n - 2]!.kept! : pits.find((p) => p.region.id === area.region.id)!;
    return new Hill(ground, area, factory, { ...state, mined });
  });
  for (const hill of hills) hill.pitState();
  const [hang, tal, ...own] = hills;
  const works = new Works(hang!, tal!, own, Builders.from(plant.saved.erbauer), Shares.from(plant.saved.vorrat));
  works.rails = readRails(plant.saved.gleise);
  works.plans = readCityPlans(plant.saved.gleisplaene);
  works.samples = readSamples(plant.saved.proben);
  const land = connectedLand(worksite.pits.map(({ region }) => region));
  const open = worksite.pits.filter(({ region }) => land.has(region.id));
  works.nearOpenLand = (tx, tz) => open.some(({ region }) => touches(region, { ...region, tx, tz, tw: 1, th: 1 }));
  readProjects(plant.saved.projekte, hills);
  if (drop !== undefined) forgetPlot(works, drop, areas.findIndex(({ spec }) => spec.id === drop));
  if (werk) {
    readBaustellen(works, werk, plant.saved.baustellen);
    // Ohne den Eintrag gehören Bestellungen für Gleise einem Gerät allein (`railGoods.ts` in der Web-App).
    if (plant.saved.gleisplaene !== undefined) gleichePlanungenAb(works);
    if (exact) laufe(works, from + ticks);
    else if (now !== undefined) vollende(works);
    for (const hill of hills) hill.settle();
  } else gleichePlanungenAb(works);
  return { ok: true, works, computedUntil: plant.computedUntil, emptied: read.emptied };
}

/** Die Fabrik ohne diesen Ort. Linien von und zu ihm enden sofort; was gerade unterwegs ist, geht mit verloren. */
function withoutSite(factory: Factory, id: number): Factory {
  const sites = factory.sites.filter((site) => site.id !== id);
  const ended = new Set(sites.flatMap((site) => [...site.routes.values()].filter(({ to }) => to === id).map((route) => `${site.id}:${route.id}`)));
  const runs = ({ owner, route }: TrainMessage): boolean => owner !== id && !ended.has(`${owner}:${route}`);
  for (const site of sites) {
    for (const route of [...site.routes.values()]) if (route.to === id) site.routes.delete(route.id);
    site.waiting = site.waiting.filter(runs);
    site.inbox = site.inbox.filter(runs);
  }
  return createFactory(sites);
}

/** `gone`: bisherige Nummer des Platzes; die späteren rücken auf. */
function forgetPlot(works: Works, id: number, gone: number): void {
  works.builders.drop(id);
  works.shares.drop(id);
  works.rails = railsWithout(works.rails, gone);
  works.hills.slice(2).forEach(({ area }, n) => { area.plot!.n = n; });
}

/**
 * Der gesicherte Werkort ohne diesen selbst angelegten Bauplatz (`siteId`), samt allem, was darauf steht, und mit dem Boden von
 * vorher. Bewusst kein Zug der gemeinsamen Reihe: Züge nennen einen Platz über seine Nummer, und die späteren rücken hier auf. Danach
 * müssen alle neu laden. `null`, wenn es den Platz nicht gibt oder der Stand nicht lesbar ist.
 */
export function withoutPlot(worksite: Worksite, siteId: number, ground: Ground, world: WorldVersions): Worksite | null {
  const plant = worksite.plants.find((p) => p.id === TERRAIN_PLANT);
  const found = plant ? readPlant(plant.saved) : 'broken';
  if (typeof found === 'string' || !found.plots.some(({ plot }) => plot.spec.id === siteId)) return null;
  const read = restoreWorks(worksite, ground, world, undefined, siteId);
  if (!read.ok) return null;
  const areas = groundAreas([HANG, TAL, ...found.plots.map(({ plot }) => areaOf(plot))]).map(({ region }) => region.id);
  const bare: Worksite = { ...worksite, plants: worksite.plants.filter((p) => p !== plant), pits: worksite.pits.filter((p) => !areas.includes(p.region.id)) };
  const stored = storeWorks(bare, read.works, world, plant!.computedUntil ?? 0);
  if (!stored.ok) return null;
  // Der Boden der übrigen Plätze behält seine Fassung.
  const stamp = (pit: Pit): Pit => ({ ...pit, stamp: worksite.pits.find((p) => p.region.id === pit.region.id)?.stamp ?? pit.stamp });
  return { ...stored.worksite, pits: stored.worksite.pits.map(stamp), plants: stored.worksite.plants.map((p) => (p.id === TERRAIN_PLANT ? { ...p, computedUntil: plant!.computedUntil } : p)) };
}

/** Selbst angelegte Bauplätze mit der Zahl ihrer Häuser; leer, wenn die Fabrik nicht lesbar ist. */
export function plotsOf(worksite: Worksite): { id: number; name: string; houses: number; x: number; z: number }[] {
  const plant = worksite.plants.find((p) => p.id === TERRAIN_PLANT);
  const found = plant ? readPlant(plant.saved) : 'broken';
  if (typeof found === 'string') return [];
  return found.plots.map(({ plot }) => {
    const { corner, side } = areaOf(plot);
    return { id: plot.spec.id, name: plot.name, houses: found.read.factory.sites.find((s) => s.id === plot.spec.id)!.buildings.size, x: corner.x + side / 2, z: corner.z + side / 2 };
  });
}

const groundAreas = (areas: readonly Area[]): Area[] => areas.filter((area) => !area.keep);

/** Was in der Grube schon abgegraben ist. Hat der Server zwischendurch nachgeholt, steht es unter `abgegraben` (`absence.ts`). */
function dugOf(factory: Factory, saved: SavedFactory): number {
  const now = factory.sites.find((s) => s.id === HANG.spec.id)!.deposits.get(PIT_ID)?.mined ?? 0;
  try {
    const rows = JSON.parse(saved.abgegraben ?? '[]') as [site: number, id: number, mined: number][];
    const row = rows.find(([site, id]) => site === HANG.spec.id && id === PIT_ID);
    return row && Number.isInteger(row[2]) ? Math.min(now, Math.max(0, row[2])) : now;
  } catch {
    return now;
  }
}
