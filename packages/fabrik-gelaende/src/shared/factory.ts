/*
 * Die gemeinsame Fabrik im Gelände (#2577): laden, weiterrechnen, Züge anwenden, zurück in den Werkort. Gleiche Eingaben in
 * gleicher Reihenfolge ergeben auf jedem Gerät denselben Stand, egal in wie großen Schritten dazwischen gerechnet wird und ob
 * jemand unterwegs aus einem Stand neu geladen hat. Darum hier: keine Uhr, kein Zufall, nichts, was Browser verschieden
 * runden. Rein, ohne React, three und DOM.
 *
 * Der Boden folgt der Förderung zu festen Zeitpunkten: jede volle Sekunde des Kerns, vor jedem Zug und beim Sichern. Ebenfalls jede
 * volle Sekunde gehen die Träger weiter, falls es Anlieferung gibt (`baustellen.ts`).
 */
import { DOWNSTREAM } from '../river';
import { needsSample, tradeWare } from '../trade';
import { BUILDING, advanceFactory, checkEdit, isHandover, applyFactoryCommand, factoryFingerprint, neighbour, type Edit, type Site } from '@brett-und-blatt/fabrik';
import { beltEdit, planBelt, plotAfter } from '@brett-und-blatt/fabrik/plan';
import { VEHICLES } from '@brett-und-blatt/bahn';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { createWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { GRUENDE } from '../echazwerk/zug';
import { abriss, brichBaustelleAb, eile, gibInStadtZurueck, hindernis, laufe, setzeBaustelle, werteAuf, wirdBaustelle, type Baustelle, type Vorhaben } from '../baustellen';
import { HEAP_KEEP, Hill, SITE_KEEP, type Ground } from '../hill';
import { railTravel } from '../rails';
import { restoreWorks, storeWorks, type SaveTrouble, type StoreResult } from '../save';
import { bringStock, placeSection, counted } from '../projectWork';
import { applyParts, crossingParts, otherEnds, weave, type Part } from '../uebergabe';
import { isClear, newProject } from '../projects';
import { GRIFFIN_SPEED, TRAVEL_MAX, Works, exampleWorks, type StoreRef } from '../works';
import { NO_PURSE, around, charge, fetchGoods, stow, lacking, refund, unload, type Bill, type Purse } from './cost';
import { applyPlanMove } from './plannedRails';
import { plansText } from '../railPlans';
import { MOVE_CELLS, MOVE_CHARS, isFactoryMove, isRailPlanMove, type AreaIndex, type FactoryMove, type PlannedHouse, type RailPlanMove, type Ref, type RestoredHouse, type UndoMove, type UndoPart } from './moves';

/** Ein Takt des Kerns, zugleich einer der gemeinsamen Reihe (`LIVE_TICK_MS`). */
const TICK_MS = 50;

/** Die laufende Fabrik. `advanceTo` und `applyMove` ändern sie an Ort und Stelle. */
export interface SharedFactory {
  works: Works;
  /** Uhrzeit der gemeinsamen Reihe in Millisekunden, bis zu der gerechnet ist. */
  ms: number;
}

export type OpenResult =
  /** `fresh`: Der Werkort hatte noch keine Fabrik. `emptied`: Plätze, deren Bahnen leer neu beginnen. */
  | { ok: true; factory: SharedFactory; fresh: boolean; emptied: readonly number[] }
  | { ok: false; reason: SaveTrouble };

export type { Bill } from './cost';

export type MoveResult =
  /** `undo`: fertiger Zug für „Zurück“, `null`, wenn dieser Zug sich nicht zurücknehmen lässt oder zu groß dafür ist. */
  | { ok: true; undo: UndoMove | null; built: Bill; removed: Bill }
  | { ok: false; reason: string };

const NO_BILL: Bill = { houses: [], belts: 0 };
/** Nur Baustellen gesetzt oder abgebrochen: Am Rechenkern ändert sich nichts. */
const planned = (area: AreaIndex): Extract<MoveResult, { ok: true }> => ({ ok: true, undo: { k: 'undo', area, lanes: [], gone: [], back: [] }, built: NO_BILL, removed: NO_BILL });
const entryOf = ({ type, at, ware, recipe }: Vorhaben): PlannedHouse => [type, at, ware, recipe ?? -1];
const houseOf = ([type, at, ware, recipe]: PlannedHouse): Vorhaben => ({ type, at, ware, ...(recipe < 0 ? {} : { recipe }) });
const CHANGED = 'Das geht nicht zurück: Dort hat inzwischen jemand etwas geändert.';
const GONE = 'Das steht hier nicht mehr.';

function settle({ works }: SharedFactory): void {
  for (const hill of works.hills) hill.settle();
}

/** Alle Plätze auf denselben Takt bringen; ein neuer Talplatz beginnt sonst hinterher. */
function begin(works: Works, ms: number): SharedFactory {
  const { factory } = works;
  advanceFactory(factory, Math.max(...factory.sites.map((site) => site.tick)));
  const shared = { works, ms };
  settle(shared);
  return shared;
}

/**
 * Lädt die Fabrik aus dem Werkort und holt die Zeit bis `now` nach; der Werkort bleibt unverändert. `ground` ist das Gelände ohne
 * Abbau (wie in `useFactorySave.ts`). Wer zu einer laufenden gemeinsamen Reihe dazukommt, gibt als `now` die Uhrzeit des Stands
 * (`computedUntil` der Anlage) und rechnet danach mit `advanceTo` weiter, sonst rechnet er anders als die anderen.
 *
 * Fehlt die Fabrik, entsteht eine neue (`start`). Ihre Höhen kommen dann aus der Landschaft, die Browser in der letzten Stelle
 * verschieden runden können: Das darf nur **ein** Gerät tun und muss den Stand mit `putFactory` ablegen, bevor die gemeinsame
 * Reihe beginnt. Alle anderen laden dessen Abschrift.
 */
export function openFactory(worksite: Worksite, ground: Ground, world: WorldVersions, now: number, start: 'example' | 'empty' = 'example'): OpenResult {
  const read = restoreWorks(worksite, ground, world, now);
  if (read.ok) return { ok: true, factory: begin(read.works, Math.max(now, read.computedUntil ?? now)), fresh: false, emptied: read.emptied };
  if (read.reason !== 'none') return { ok: false, reason: read.reason };
  const works = start === 'example' ? exampleWorks(ground) : new Works(new Hill(ground), ground);
  return { ok: true, factory: begin(works, now), fresh: true, emptied: [] };
}

/** Rechnet bis zur Uhrzeit `ms`, Takt für Takt genau. Angebrochene Takte bleiben für den nächsten Aufruf. */
export function advanceTo(shared: SharedFactory, ms: number): void {
  const ticks = Math.floor((ms - shared.ms) / TICK_MS);
  if (ticks <= 0) return;
  laufe(shared.works, shared.works.hills[0]!.site.tick + ticks);
  shared.ms += ticks * TICK_MS;
}

/**
 * Holt eine lange Pause nach (`away` der gemeinsamen Reihe), schnell und höchstens 30 Tage wie beim Laden. Zurück kommt eine neue
 * Fabrik. Bei knappem Rechenbudget wird geschätzt, deshalb müssen alle Geräte dieselbe Pause so nachholen, nicht manche mit `advanceTo`.
 */
export function skipTo(shared: SharedFactory, ground: Ground, world: WorldVersions, ms: number): OpenResult {
  const stored = putFactory(createWorksite('pause'), shared, world);
  return stored.ok ? openFactory(stored.worksite, ground, world, ms) : { ok: false, reason: 'broken' };
}

/**
 * Legt die Fabrik in den Werkort, sonst bleibt darin alles gleich. Rechnet nichts weiter und stört die laufende Fabrik nicht.
 * `worksite` darf je Gerät ein anderer Stand mit dieser Fabrik sein, etwa der beim Dazukommen geladene. Darum ist die Fassung der
 * Gebiete hier der Takt, bis zu dem gerechnet ist: Er ist auf allen Geräten gleich, steigt immer und liegt weit über der Zählung
 * des Alleinspiels (höchstens eins je Sichern).
 */
export function putFactory(worksite: Worksite, shared: SharedFactory, world: WorldVersions): StoreResult {
  settle(shared);
  const stored = storeWorks(worksite, shared.works, world, shared.ms);
  if (!stored.ok) return stored;
  const { hills } = shared.works;
  const pits = stored.worksite.pits.map((pit) => {
    const hill = hills.find((h) => h.area.region.id === pit.region.id);
    return hill ? { ...pit, stamp: { ...pit.stamp, revision: hill.site.tick } } : pit;
  });
  return { ok: true, worksite: { ...stored.worksite, pits } };
}

/** Prüfsumme über Fabrik und Boden aller Plätze, mit Anlieferung auch über Baustellen und Fuhren: gleich, wenn zwei Geräte gleich gerechnet haben. */
export function factoryChecksum(shared: SharedFactory): string {
  settle(shared);
  const { hills, fuhrwerk, plans } = shared.works;
  const text = JSON.stringify(hills.map((hill) => hill.pitState().columns)) + (fuhrwerk ? JSON.stringify([fuhrwerk, hills.map((hill) => hill.baustellen)]) : '') + (plansText(plans) ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `${factoryFingerprint(shared.works.factory)}-${(hash >>> 0).toString(16)}`;
}

// ---------------------------------------------------------------- Züge

/**
 * Wendet einen Zug an oder lehnt ihn mit einem Grund ab. Vorher muss bis zu seinem Takt gerechnet sein (`advanceTo`).
 * `purse` ist der Beutel von `who`: Reicht das Material vor der ersten Änderung nicht, geschieht nichts; danach wird Gebautes
 * abgebucht und Weggenommenes gutgeschrieben (`cost.ts`). Ohne `purse` ist Bauen frei. `who` merkt sich `works.builders` als
 * Erbauer; im Alleinspiel bleibt es leer.
 */
export function applyMove(shared: SharedFactory, move: unknown, purse?: Purse, who = ''): MoveResult {
  if (!isFactoryMove(move)) return { ok: false, reason: GRUENDE.unknown };
  settle(shared);
  // Die neue Stelle einer verdrängten Baustelle sucht das Gerät, das dort gebaut hat (`GroupRunner`): Das Suchen rundet.
  return counted(shared.works.hills, () => applied(shared, move, purse, who), () => null);
}

function applied(shared: SharedFactory, move: FactoryMove, purse: Purse | undefined, who: string): MoveResult {
  const { works } = shared;
  if (isRailPlanMove(move)) {
    const reason = applyPlanMove(works, move, purse ?? NO_PURSE, who);
    settle(shared);
    return reason === null ? { ok: true, undo: null, built: NO_BILL, removed: NO_BILL } : { ok: false, reason };
  }
  if (move.k === 'house' && purse && wirdBaustelle(works, move.type)) {
    const hill = works.hills[move.area];
    const no = hill ? setzeBaustelle(works, hill, move, purse, who) : NO_AREA;
    return no === null ? withSites(planned(move.area), { cancel: [move] }) : { ok: false, reason: no };
  }
  if (move.k === 'demolish' && works.hills[move.area]?.baustellen.length) {
    const hill = works.hills[move.area]!;
    const { offen, felder, steht } = abriss(hill, move.cells);
    // Erst, was schon steht: Lässt es sich nicht abreißen, bleiben auch die Baustellen.
    const result = steht ? built(shared, { ...move, cells: felder }, purse, who) : planned(move.area);
    if (!result.ok) return result;
    for (const b of offen) brichBaustelleAb(works, hill, b);
    return withSites(result, { plan: offen });
  }
  if (move.k === 'undo' && (move.cancel || move.plan)) return undoSites(shared, move, purse, who);
  return built(shared, move, purse, who);
}

/** Ergänzt den Zug für „Zurück“ um Baustellen, die dabei wegkommen (`cancel`) oder wieder hinkommen (`plan`). */
function withSites(result: Extract<MoveResult, { ok: true }>, { cancel = [], plan = [] }: { cancel?: readonly Vorhaben[]; plan?: readonly Vorhaben[] }): MoveResult {
  if (!result.undo) return result;
  const undo: UndoMove = { ...result.undo, ...(cancel.length > 0 ? { cancel: cancel.map(entryOf) } : {}), ...(plan.length > 0 ? { plan: plan.map(entryOf) } : {}) };
  return { ...result, undo: isFactoryMove(undo) ? undo : null };
}

/** „Zurück“ mit Baustellen, wie allein in `verlauf.ts`: Offene werden abgebrochen, schon Fertiges abgerissen, Abgebrochenes neu gesetzt. */
function undoSites(shared: SharedFactory, { cancel = [], plan = [], ...rest }: UndoMove, purse: Purse | undefined, who: string): MoveResult {
  const { works } = shared;
  const hill = works.hills[rest.area];
  if (!hill) return { ok: false, reason: NO_AREA };
  if (!works.fuhrwerk) return { ok: false, reason: CHANGED };
  const open = new Set<Baustelle>();
  const gone = new Set(rest.gone);
  for (const [type, at] of cancel) {
    const b = hill.baustelleAt(at);
    const house = hill.site.buildings.get(hill.site.owner[at]!);
    if (b?.type === type && b.at === at) open.add(b);
    else if (house?.type.id === type && house.at === at) gone.add(house.id);
    else return { ok: false, reason: CHANGED };
  }
  const again = plan.map(houseOf);
  for (const house of again) {
    const no = hindernis(hill, house);
    if (no) return { ok: false, reason: no };
  }
  const kernel = rest.lanes.length + gone.size + rest.back.length + (rest.over?.length ?? 0) > 0;
  const result = kernel ? built(shared, { ...rest, gone: [...gone] }, purse, who) : planned(rest.area);
  if (!result.ok) return result;
  for (const b of open) brichBaustelleAb(works, hill, b);
  // Was der zurückgeholte Nachbar nun doch verhindert, bleibt weg; sein Material liegt schon im Baulager.
  const set = again.filter((house) => setzeBaustelle(works, hill, house, purse ?? NO_PURSE, who) === null);
  return withSites(result, { cancel: set, plan: [...open] });
}

/** Ein Zug am Rechenkern, der sofort gilt. */
function built(shared: SharedFactory, move: Exclude<FactoryMove, RailPlanMove>, purse: Purse | undefined, who: string): MoveResult {
  const { works } = shared;
  /** Andere Plätze, auf denen dieser Zug auch etwas ändert. Dort stehen nur Übergaben und Bahnen; beides kostet nichts. */
  const others = new Set<AreaIndex>();
  const reason = act(works, move, who, (site, bill) => (purse ? lacking(site, purse, bill, around(works, works.hills.find((h) => h.site === site)!.area)) : null), purse, others);
  if (reason === null && isBuild(move)) weave(works);
  // Nach jedem Zug, auch einem abgelehnten, stehen alle da wie frisch geladen.
  settle(shared);
  if (reason !== null) return { ok: false, reason };
  if (!isBuild(move)) return { ok: true, undo: null, built: NO_BILL, removed: NO_BILL };
  const hill = works.hills[move.area]!;
  for (const { site, ort } of [hill, ...[...others].map((area) => works.hills[area]!)]) {
    // Zurückgeholte Häuser haben alte Nummern. In dieser Ordnung stünden sie nach dem Laden, und danach sucht der Graben seinen Weg.
    if (move.k === 'undo') site.buildings = new Map([...site.buildings].sort(([a], [b]) => a - b));
    works.builders.note(site, ort.gegen!, who, move.k === 'undo');
  }
  const back = hill.ort.gegen!;
  const bills = billsOf(hill.site, back);
  if (purse) {
    refund(hill.site, bills.removed);
    charge(hill.site, purse, bills.built, around(works, hill.area));
  }
  return { ok: true, undo: undoMove(works, move.area, [...others]), ...bills };
}

type BuildMove = Extract<FactoryMove, { k: 'house' | 'belt' | 'cross' | 'shafts' | 'ditch' | 'demolish' | 'turn' | 'undo' }>;
const BUILDS: readonly FactoryMove['k'][] = ['house', 'belt', 'cross', 'shafts', 'ditch', 'demolish', 'turn', 'undo'];
const isBuild = (move: Exclude<FactoryMove, RailPlanMove>): move is BuildMove => BUILDS.includes(move.k);

type Pays = (site: Site, bill: Bill) => string | null;

/** Unter dieser Nummer steht bei den Erbauern, wer das Großprojekt begonnen hat; Häuser zählen ab 1. */
export const PROJECT_ID = 0;

const NO_AREA = 'Diesen Bauplatz gibt es nicht.';

function act(works: Works, move: Exclude<FactoryMove, RailPlanMove>, who: string, asks: Pays, given: Purse | undefined, others: Set<AreaIndex>): string | null {
  const purse = given ?? NO_PURSE;
  if (move.k === 'found') return works.found(move, who);
  if (move.k === 'line') return [move.from, move.to, ...(move.old ? [move.old] : [])].every(([area]) => works.hills[area]) ? line(works, move) : NO_AREA;
  if (move.k === 'rail') {
    if (!works.hills[move.from[0]] || !works.hills[move.to[0]]) return NO_AREA;
    const [from, to] = [move.from, move.to].map(([area, id]) => ({ area, id }));
    const travel = railTravel(move.track);
    if (!travel || Math.max(travel.there, travel.back) > TRAVEL_MAX) return 'Auf dieser Strecke kann kein Zug fahren.';
    return works.addRail(from!, to!, move.ware, travel, move.track);
  }
  if (move.k === 'sample') return works.takeSample(move.ware);
  const { area } = move;
  const hill = works.hills[area];
  if (!hill) return NO_AREA;
  const { site } = hill;
  const pays = (bill: Bill) => asks(site, bill);
  switch (move.k) {
    case 'house': {
      return hindernis(hill, move) ?? pays({ houses: [[move.type, 1]], belts: 0 })
        ?? hill.build({ art: 'haus', type: move.type, feld: move.at, ware: move.ware, ...(move.recipe === undefined ? {} : { recipe: move.recipe }) });
    }
    case 'belt': return belt(hill, move, pays);
    case 'cross': {
      const parts = crossingParts(works.hills, area, move);
      if (typeof parts === 'string') return parts;
      const reason = pays(billOfEdit(parts[0]!.edit)) ?? applyParts(works.hills, parts);
      if (reason === null) for (const part of parts.slice(1)) others.add(part.area);
      return reason;
    }
    case 'shafts': {
      const type = move.type ?? BUILDING.shaft;
      const cells = [...new Set(move.cells)];
      if (cells.some((cell) => hill.heapAt(cell))) return HEAP_KEEP;
      if (cells.some((cell) => hill.baustelleAt(cell))) return SITE_KEEP;
      const free = cells.filter((cell) => !site.owner[cell] && !site.lanes[cell * 2] && !site.lanes[cell * 2 + 1]);
      return (free.length > 0 ? pays({ houses: [[type, free.length]], belts: 0 }) : null) ?? hill.build({ art: 'wellen', felder: cells, type });
    }
    case 'ditch': {
      const plan = hill.ditch(move.cell);
      if (typeof plan === 'string') return plan;
      return pays({ houses: [[BUILDING.channel, plan.cells.length]], belts: 0 }) ?? hill.digDitch(move.cell);
    }
    case 'demolish': {
      const felder = [...new Set(move.cells)];
      const ends = otherEnds(works.hills, area, felder);
      const reason = hill.build({ art: 'abreissen', felder });
      if (reason === null) for (const [other, cells] of ends) if (works.hills[other]!.build({ art: 'abreissen', felder: cells }) === null) others.add(other);
      return reason;
    }
    case 'turn': {
      const now = site.lanes[move.cell * 2 + 1] || site.lanes[move.cell * 2];
      return now === move.was ? hill.build({ art: 'drehen', feld: move.cell }) : 'Diese Bahn hat inzwischen jemand geändert.';
    }
    case 'undo': {
      const reason = pays(costOfUndo(move)) ?? undo(works, move);
      if (reason === null) for (const part of move.over ?? []) others.add(part.area);
      return reason;
    }
    case 'set': {
      const b = site.buildings.get(move.id);
      if (!b) return GONE;
      // Die Ware eines Bands über den Rand steht an beiden Enden fest.
      if (isHandover(b.type)) return GRUENDE.unknown;
      const wanted = move.recipe === undefined ? null : tradeWare(move.recipe);
      if (wanted !== null && !works.samples.includes(wanted)) return needsSample(wanted);
      if (b.type.kind === 'sorter' && move.ware === -1) return 'Eine Sortierweiche braucht eine Ware, die geradeaus fährt.';
      const setting = move.ware === undefined ? { recipe: move.recipe! } : { filter: move.ware < 0 ? null : move.ware };
      const r = applyFactoryCommand(works.factory, { site: site.id, command: { kind: 'configure', id: move.id, ...setting } });
      if (!r.ok && r.reason !== 'nothing') return GRUENDE.unknown;
      hill.farms();
      return null;
    }
    case 'level': return hill.level(move.cell);
    case 'heap': return hill.markHeap(move.cell, move.points);
    case 'unheap': return hill.removeHeap(hill.heapAt(move.cell)?.id ?? 0);
    case 'unload': return unload(site, purse);
    case 'stow': return stow(site, purse, move);
    case 'fetch': return fetchGoods(site, purse, move);
    case 'rush': return eile(works, hill, move.id);
    case 'upgrade': return werteAuf(works, hill, move.id, move.stufe, given);
    case 'project': {
      const { kind, since } = move;
      const place = { x: move.place.x, y: move.place.y, turn: move.place.turn };
      const clear = isClear(hill, kind, place);
      const old = hill.project;
      if (old && (old.place || old.kind !== kind || since)) return 'Hier gibt es schon ein Großprojekt.';
      if (!clear && !since) return 'Dort ist inzwischen kein Platz mehr für die Baustelle. Versuch es noch einmal.';
      if (old) old.place = place;
      else {
        hill.project = newProject(kind, place, site.delivered);
        for (const ware of Object.keys(hill.project.since).map(Number)) hill.project.since[ware] = since?.[ware] ?? hill.project.since[ware]!;
        if (!clear) hill.project.place = null;
        // Die Rücknahme stellt auch wieder her, ob noch selbst gebaut werden muss.
        if (since && !move.toBuild) delete hill.project.toBuild;
        if (!since) works.builders.mark(site.id, PROJECT_ID, who || null);
      }
      return null;
    }
    case 'bring': return bringStock(hill, purse);
    case 'placed': return placeSection(hill);
    case 'unproject':
      if (!hill.project) return 'Hier gibt es kein Großprojekt mehr.';
      hill.project = null;
      return null;
    case 'unline': {
      if (!openLine(works, [area, move.id])) return 'Diese Linie gibt es nicht mehr.';
      const rail = works.rails.find(({ line: at }) => at.area === area && at.id === move.id);
      works.removeLine({ area, id: move.id });
      if (rail?.delivered) gibInStadtZurueck(works, rail.from, rail.delivered);
      return null;
    }
  }
}

/** Plant die Bahn auf dem Bau, wie er jetzt ist. Geht nicht der ganze Weg, entsteht nichts. */
function belt(hill: Hill, move: Extract<FactoryMove, { k: 'belt' }>, pays: (bill: Bill) => string | null): string | null {
  const plot = hill.plot(false);
  const path = [move.from];
  for (const step of move.way) {
    const next = neighbour(path.at(-1)!, Number(step), plot.width, plot.height);
    if (next < 0) return GRUENDE.ground;
    path.push(next);
  }
  if (new Set(path).size < path.length) return GRUENDE.unknown;
  if (path.some((cell) => hill.heapAt(cell))) return 'Hier liegt eine Halde. Führ die Bahn außen herum.';
  if (path.some((cell) => hill.baustelleAt(cell))) return SITE_KEEP;
  const plan = planBelt(plot, {
    allowed: () => true,
    build: (parts) => {
      const after = plotAfter(plot, beltEdit(plot, parts));
      return typeof after === 'string' ? null : after;
    },
  }, path);
  if (!plan.belt || plan.reason) return plan.reason ?? GRUENDE.unknown;
  const { cells, routers } = plan.belt;
  return pays({ houses: routers.map(({ part }) => [BUILDING[part], 1] as const), belts: cells.length }) ?? hill.build({ art: 'bahn', teile: plan.belt });
}

const refOf = ([area, id]: Ref): StoreRef => ({ area, id });
const openLine = (works: Works, [area, id]: Ref): boolean => works.hills[area]!.site.routes.get(id)?.closed === false;

function line(works: Works, move: Extract<FactoryMove, { k: 'line' }>): string | null {
  const { ware, vehicle, count, partial, old } = move;
  if (old && !openLine(works, old)) return 'Diese Linie gibt es nicht mehr.';
  const [from, to] = [refOf(move.from), refOf(move.to)];
  const [there, back] = move.travel;
  if (works.store(from) && works.store(to) && !plausible(works, from, to, vehicle, Math.min(there, back))) return 'Die Fahrzeit dieser Linie stimmt nicht.';
  return works.saveLine({ from, to, ware, vehicle, count, partial }, old && refOf(old), { there, back });
}

/** Schneller als geradeaus in der Ebene geht es nicht. Nur ganze Zahlen: Strecke in halben Metern, zum Quadrat verglichen. */
function plausible(works: Works, from: StoreRef, to: StoreRef, vehicle: keyof typeof VEHICLES | 'porter' | 'barge' | 'griffin', ticks: number): boolean {
  const [a, b] = [works.centre(from), works.centre(to)];
  const [dx, dz] = [(a.x - b.x) * 2, (a.z - b.z) * 2];
  // Fünffaches Tempo, damit es ganz bleibt: Der Träger braucht ein Viertel länger als der Esel. Zwei Takte Luft fürs Runden.
  const speed = vehicle === 'porter' ? VEHICLES.donkey.speed.path! * 4 : (vehicle === 'barge' ? DOWNSTREAM : vehicle === 'griffin' ? GRIFFIN_SPEED : VEHICLES[vehicle].speed.path!) * 5;
  const [way, run] = [(ticks + 2) * speed, 50 * 100];
  return way * way >= run * run * (dx * dx + dz * dz);
}

// ---------------------------------------------------------------- Zurücknehmen

/** Erst wird jeder Teil geprüft: Ein halb zurückgenommenes Band ließe drüben eine Übergabe ohne Gegenstück. */
function undo(works: Works, move: UndoMove): string | null {
  const parts: Part[] = [];
  for (const part of [move, ...(move.over ?? [])]) {
    const hill = works.hills[part.area];
    const edit = hill ? undoEdit(hill, part) : CHANGED;
    if (typeof edit === 'string') return edit;
    parts.push({ area: part.area, edit });
  }
  if (new Set(parts.map((part) => part.area)).size < parts.length) return CHANGED;
  if (parts.length > 1 && parts.some(({ area, edit }) => checkEdit(works.hills[area]!.plot(false), edit) !== null)) return CHANGED;
  for (const { area, edit } of parts) {
    const reason = works.hills[area]!.change(edit);
    if (reason !== null) return reason === GRUENDE.nothing ? reason : CHANGED;
  }
  return null;
}

function undoEdit({ site }: Hill, { lanes, gone, back }: UndoPart): Edit | string {
  const edit: Required<Pick<Edit, 'lanes' | 'removeBuildings' | 'addBuildings'>> = { lanes: [], removeBuildings: [...new Set(gone)], addBuildings: [] };
  for (const [now, then, ...group] of lanes) for (const lane of group) {
    if (site.lanes[lane] !== now) return CHANGED;
    edit.lanes.push([lane, then!]);
  }
  if (gone.some((id) => !site.buildings.has(id))) return CHANGED;
  for (const [id, type, at, recipe, filter, goods] of back) {
    // Nur Nummern, die es schon gab: Eine erfundene würde die Zählung verschieben.
    if (id >= site.nextBuilding || site.buildings.has(id)) return CHANGED;
    const state = { input: goods, output: [], remaining: -1, turnIn: 0, turnOut: 0, counters: [0, 0, 0, 0] as [number, number, number, number] };
    edit.addBuildings.push({ id, type, at, recipe, filter, ...(goods.length > 0 ? { state: { ...state, input: [...goods] } } : {}) });
  }
  return edit;
}

/** Der Zug, der den jüngsten Umbau auf diesen Plätzen zurücknimmt. */
function undoMove(works: Works, area: AreaIndex, others: readonly AreaIndex[]): UndoMove | null {
  const over = others.map((other) => undoPart(works, other));
  const move: UndoMove = { k: 'undo', ...undoPart(works, area), ...(over.length > 0 ? { over } : {}) };
  return JSON.stringify(move).length < MOVE_CHARS && [move, ...over].every(({ gone, back }) => Math.max(gone.length, back.length) <= MOVE_CELLS) && isFactoryMove(move) ? move : null;
}

function undoPart(works: Works, area: AreaIndex): UndoPart {
  const { site, ort } = works.hills[area]!;
  const back = ort.gegen!;
  const groups = new Map<string, number[]>();
  for (const [lane, then] of back.lanes ?? []) {
    const now = site.lanes[lane]!;
    const key = `${now},${then}`;
    const group = groups.get(key);
    if (group) group.push(lane);
    else groups.set(key, [now, then, lane]);
  }
  const houses = (back.addBuildings ?? []).map((b): RestoredHouse => [b.id, b.type, b.at, b.recipe, b.filter, b.recipe < 0 ? b.state?.input ?? [] : []]);
  return { area, lanes: [...groups.values()], gone: back.removeBuildings ?? [], back: houses };
}

function count(types: readonly number[]): Bill['houses'] {
  const n = new Map<number, number>();
  for (const type of types) n.set(type, (n.get(type) ?? 0) + 1);
  return [...n].sort(([a], [b]) => a - b);
}

/** Was eine fertige Änderung bauen würde; was sie zugleich wegnimmt, zählt erst hinterher. */
export const billOfEdit = (edit: Pick<Edit, 'addBuildings'>): Bill => ({ houses: count((edit.addBuildings ?? []).map((b) => b.type)), belts: 0 });
const costOfUndo = ({ back }: UndoMove): Bill => ({ houses: count(back.map(([, type]) => type)), belts: 0 });

/** Was der jüngste Umbau gebaut und weggenommen hat; `back` ist seine Gegenänderung. */
export function billsOf(site: Site, back: Edit): { built: Bill; removed: Bill } {
  const lanes = back.lanes ?? [];
  return {
    built: { houses: count((back.removeBuildings ?? []).map((id) => site.buildings.get(id)!.type.id)), belts: lanes.filter(([, then]) => then === 0).length },
    removed: { houses: count((back.addBuildings ?? []).map((b) => b.type)), belts: lanes.filter(([lane]) => site.lanes[lane] === 0).length },
  };
}
