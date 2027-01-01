/*
 * Die Fabrik im Protokoll einer gemeinsamen Stadt (#2577): Schlüssel und Werte für Häuser, Bahnen, Linien und Lasttiere, dazu die Züge, mit
 * denen die Leitung zurücknimmt. Nur der Server nutzt das. Rein, ohne React und three.
 *
 * Ein Großprojekt steht mit seiner Art darin, vor dem Abbauen ganz: So kommt zurück, was schon verbaut war.
 *
 * Mit Anlieferung steht ein Haus erst als Baustelle und später von selbst da. Damit die Person verantwortlich bleibt, die gesetzt hat, ohne
 * dass der Stand sie nennt, heißt der Schlüssel dort nach der Stelle (`stelle:`), und sein Wert ist für Baustelle und fertiges Haus derselbe;
 * hinter `#` folgt nur beim fertigen die Nummer, unter der es zurückkommt.
 *
 * Ein geplantes Gleis und das, was daraus wird, stehen ebenso unter einem Schlüssel (`gleis:`): Der Wert ist die Strecke, hinter `#` folgen beim
 * Bauen die Ware des Zugs und beim fertigen, was geliefert wurde. Gleise ohne geliefertes Material stehen bei den Linien.
 *
 * Nicht im Protokoll: gegründete Bauplätze (sie bleiben für immer), Ebnen, Halden, was zu einer Baustelle gebracht wird, „Zuerst bauen“ und das Umräumen von Hand. Ein zurückgeholtes Lager kommt leer zurück.
 */
import type { Track } from '@brett-und-blatt/bahn';
import { WARES, type Edit, type Plot, type PlacedBuilding } from '@brett-und-blatt/fabrik';
import { plotAfter } from '@brett-und-blatt/fabrik/plan';
import { plotOf, type Change, type Journal, type Value } from '@brett-und-blatt/werkort';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { lasttiereAn, type Baustelle } from '../baustellen';
import type { StufeNr, Waren } from '../fuhren';
import type { Area, Hill } from '../hill';
import type { Project } from '../projects';
import { MAX_RAILS, railTravel, type Rail } from '../rails';
import { MAX_CITY_PLANS, railRef, refOf, trackHash } from '../railPlans';
import { wayTicks, type Line, type LineVehicle, type Works } from '../works';
import type { SharedFactory } from './factory';
import { isRailPlanMove, type FactoryMove, type RestoredHouse } from './moves';
import { planAt, refOfMove } from './plannedRails';

type Built = Pick<PlacedBuilding, 'type' | 'at' | 'recipe' | 'filter'>;
type House = Built & Pick<PlacedBuilding, 'id'>;
const houseKey = (site: number, id: number): string => `haus:${site}:${id}`;
const spotKey = (site: number, at: number): string => `stelle:${site}:${at}`;
const projectKey = (site: number): string => `projekt:${site}`;
/** Wert ist die Stufe. */
const animalKey = (id: number): string => `lasttier:${id}`;
const laneKey = (site: number, lane: number): string => `bahn:${site}:${lane}`;
const houseText = ({ type, at, recipe, filter }: Built): string => [type, at, recipe, filter].join(' ');
const siteText = (hill: Hill, b: Baustelle): string => houseText({ type: b.type, at: b.at, recipe: hill.recipeFor(b), filter: b.ware });
/** Schlüssel und Wert eines fertigen Hauses. */
const noted = ({ fuhrwerk }: Works, site: number, b: House): [key: string, text: string] =>
  (fuhrwerk ? [spotKey(site, b.at), `${houseText(b)}#${b.id}`] : [houseKey(site, b.id), houseText(b)]);

const railOf = (works: Works, { area, id }: Line): Rail | undefined => works.rails.find((r) => r.line.area === area && r.line.id === id);
const planKey = (ref: string): string => `gleis:${ref}`;
/** `delivered` fehlt, solange das Gleis nicht liegt, `ware`, solange nichts bestellt ist. */
interface Laid {
  track: Track;
  ware?: number;
  delivered?: Waren;
}
function laidText({ track, ware, delivered = {} }: Laid): string {
  const notes = [...WARES.flatMap(({ key }) => (delivered[key] ? [`${key}:${delivered[key]}`] : [])), ...(ware === undefined ? [] : [`ware:${ware}`])];
  return `${JSON.stringify(track)}${notes.length > 0 ? `#${notes.join(' ')}` : ''}`;
}
function readLaid(text: string): Laid {
  // Die Strecke endet mit der letzten Klammer; dahinter kommt keine mehr vor.
  const end = text.lastIndexOf('}') + 1;
  const notes = new Map(text.slice(end + 1).split(' ').filter(Boolean).map((part) => part.split(':') as [string, string]).map(([key, n]) => [key, Number(n)]));
  const ware = notes.get('ware');
  notes.delete('ware');
  return { track: JSON.parse(text.slice(0, end)) as Track, ...(ware === undefined ? {} : { ware }), ...(notes.size > 0 ? { delivered: Object.fromEntries(notes) as Waren } : {}) };
}
/** Jetziger Wert unter `gleis:`: das bezahlte Gleis, sonst die Planung. */
function laidValue(works: Works, ref: string): Value {
  const rail = works.rails.find((r) => r.delivered && railRef(works, r) === ref);
  if (rail) return laidText({ track: rail.track, delivered: rail.delivered!, ware: works.hills[rail.line.area]!.site.routes.get(rail.line.id)!.ware });
  const plan = planAt(works, ref);
  return plan ? laidText({ track: plan.track, ...(plan.work ? { ware: plan.work.ware } : {}) }) : null;
}
/** Linien bekommen nach dem Entfernen eine neue Nummer; darum zählt, was sie wohin bringt, bei einer eigenen Bahn auch auf welchem Gleis. */
const lineKey = (works: Works, line: Line): string => {
  const { area, draft } = line;
  const rail = railOf(works, line);
  if (rail?.delivered) return planKey(railRef(works, rail));
  return ['linie', works.hills[area]!.site.id, draft.from.id, works.hills[draft.to.area]?.site.id ?? 0, draft.to.id, draft.ware, draft.vehicle, ...(rail ? [trackHash(rail.track)] : [])].join(':');
};
/** Vier Zahlen, bei einer eigenen Bahn dahinter die Strecke; ein bezahltes Gleis wie in `laidValue`. */
const lineText = (works: Works, line: Line): string => {
  const { route, draft } = line;
  const rail = railOf(works, line);
  if (rail?.delivered) return laidValue(works, railRef(works, rail))!;
  return [draft.count, draft.partial ? 1 : 0, route.travelTicks, route.backTicks ?? route.travelTicks, ...(rail ? [JSON.stringify(rail.track)] : [])].join(' ');
};

const isFactoryKey = (key: string): boolean => /^(haus|stelle|bahn|linie|gleis|projekt|lasttier):/.test(key);

/** Jetziger Wert eines Schlüssels; `undefined`, wenn er nicht zur Fabrik gehört. */
export function factoryValue(works: Works, key: string): Value | undefined {
  if (!isFactoryKey(key)) return undefined;
  if (key.startsWith('gleis:')) return laidValue(works, key.slice('gleis:'.length));
  if (key.startsWith('linie:')) {
    const line = works.lines().filter((l) => lineKey(works, l) === key).at(-1);
    return line ? lineText(works, line) : null;
  }
  const [kind, site, id] = key.split(':');
  if (kind === 'lasttier') {
    const animal = works.fuhrwerk?.arbeiter.find((a) => a.id === Number(site));
    return animal ? String(animal.stufe) : null;
  }
  const at = works.factory.sites.find((s) => s.id === Number(site));
  if (!at) return null;
  if (kind === 'projekt') return works.hills.find((h) => h.site.id === at.id)?.project?.kind ?? null;
  if (kind === 'bahn') return at.lanes[Number(id)] ? String(at.lanes[Number(id)]) : null;
  const b = kind === 'stelle' ? at.buildings.get(at.owner[Number(id)] ?? 0) : at.buildings.get(Number(id));
  if (kind === 'stelle') {
    const hill = works.hills.find((h) => h.site.id === at.id)!;
    const open = hill.baustelleAt(Number(id));
    if (open) return open.at === Number(id) ? siteText(hill, open) : null;
    if (b?.at !== Number(id)) return null;
  }
  const text = b ? houseText({ type: b.type.id, at: b.at, recipe: b.recipe?.id ?? -1, filter: b.filter }) : null;
  return b && kind === 'stelle' ? `${text}#${b.id}` : text;
}

const spotOf = ({ corner, side }: Area, cell: number): string => plotOf(Math.round((corner.x + (cell % side)) * 100), Math.round((corner.z + Math.floor(cell / side)) * 100));

/** Führt einen Zug aus und schreibt mit, was sich dabei geändert hat. */
export function chronicled(shared: SharedFactory, journal: Journal, who: string, move: FactoryMove, run: () => boolean): void {
  const { works } = shared;
  if (isRailPlanMove(move)) {
    const refs = move.k === 'railPlan' ? [move.instead, refOfMove(works, move)].filter((ref) => ref != null) : [move.ref];
    // An der Stelle, an der die Strecke beginnt: Nach dem Verwerfen steht sie nirgends mehr.
    const before = refs.map((ref) => [ref, laidValue(works, ref), planAt(works, ref)?.track] as const);
    if (!run()) return;
    for (const [ref, was, track] of before) {
      const at = (track ?? (move as { track: Track }).track).points[0]!;
      journal.note(who, shared.ms, plotOf(at.x, at.z), [[planKey(ref), was, laidValue(works, ref)]]);
    }
    return;
  }
  // Linien und Einstellungen kennt die Gegenänderung nicht: vorher und nachher ansehen.
  const project = move.k === 'project' || move.k === 'unproject' ? works.hills[move.area]?.project ?? null : null;
  const projectWas = project && JSON.stringify(project);
  const lines = move.k === 'line' || move.k === 'rail' || move.k === 'unline' ? new Map(works.lines().map((l) => [lineKey(works, l), l])) : null;
  const setAt = move.k === 'set' ? works.hills[move.area]?.site.buildings.get(move.id) : undefined;
  const setKey = setAt && move.k === 'set' ? (works.fuhrwerk ? spotKey(works.hills[move.area]!.site.id, setAt.at) : houseKey(works.hills[move.area]!.site.id, move.id)) : null;
  const was = (setKey && factoryValue(works, setKey)) ?? null;
  const animal = move.k === 'upgrade' ? works.fuhrwerk?.arbeiter.find((a) => a.id === move.id) : undefined;
  const wasStage = animal?.stufe;
  const wasLines = lines && new Map([...lines].map(([key, l]) => [key, lineText(works, l)]));
  const place = 'area' in move ? works.hills[move.area] : undefined;
  const sites = place?.baustellen ?? [];
  // Ein Band über den Rand ändert auch den Platz gegenüber.
  const last = new Map(works.hills.map((h) => [h, h.ort.gegen]));
  if (!run()) return;

  const note = (spot: string, changes: Change[]): void => journal.note(who, shared.ms, spot, changes);
  if (move.k === 'found' || move.k === 'level' || move.k === 'heap' || move.k === 'unheap' || move.k === 'unload' || move.k === 'sample' || move.k === 'bring' || move.k === 'placed' || move.k === 'stow' || move.k === 'fetch' || move.k === 'rush') return;
  if (move.k === 'upgrade') {
    if (animal) note(plotOf(animal.heim.i * CELL_M * 100, animal.heim.j * CELL_M * 100), [[animalKey(animal.id), String(wasStage), String(animal.stufe)]]);
    return;
  }
  if (move.k === 'project' || move.k === 'unproject') {
    const { area, site, project: now } = works.hills[move.area]!;
    // Nur eine andere Stelle ist kein neues Projekt.
    if (project && now) return;
    const at = (now ?? project)?.place;
    note(spotOf(area, at ? at.y * area.side + at.x : 0), [[projectKey(site.id), projectWas, now?.kind ?? null]]);
    return;
  }
  if (lines && wasLines) {
    for (const l of works.lines()) lines.set(lineKey(works, l), l);
    for (const [key, l] of lines) {
      const change: Change = [key, wasLines.get(key) ?? null, factoryValue(works, key) ?? null];
      const from = l.from ?? null;
      note(spotOf(works.hills[l.area]!.area, from ? from.at : 0), [change]);
    }
    return;
  }
  if (move.k === 'line' || move.k === 'rail' || move.k === 'unline') return;
  const hill = works.hills[move.area]!;
  const { area, site } = hill;
  if (move.k === 'set') {
    if (setKey && setAt) note(spotOf(area, setAt.at), [[setKey, was, factoryValue(works, setKey) ?? null]]);
    return;
  }
  const spots = new Map<string, Change[]>();
  const add = (at: Area, cell: number, change: Change): void => {
    const spot = spotOf(at, cell);
    const list = spots.get(spot);
    if (list) list.push(change);
    else spots.set(spot, [change]);
  };
  for (const b of sites) if (!hill.baustellen.includes(b)) add(area, b.at, [spotKey(site.id, b.at), siteText(hill, b), null]);
  // Wer nur Baustellen setzt oder abbricht, ändert nichts am Rechenkern; dort steht dann noch ein früherer Umbau.
  const changed = [hill, ...works.hills.filter((h) => h !== hill)].filter((h) => h.ort.gegen !== last.get(h));
  for (const { area: where, site: at, ort: { gegen } } of changed) {
    const back: Edit = gegen!;
    for (const b of back.addBuildings ?? []) add(where, b.at, [...noted(works, at.id, b), null]);
    for (const id of back.removeBuildings ?? []) {
      const b = at.buildings.get(id)!;
      const [key, text] = noted(works, at.id, { id, type: b.type.id, at: b.at, recipe: b.recipe?.id ?? -1, filter: b.filter });
      add(where, b.at, [key, null, text]);
    }
  }
  for (const b of hill.baustellen) if (!sites.includes(b)) add(area, b.at, [spotKey(site.id, b.at), null, siteText(hill, b)]);
  for (const { area: where, site: at, ort: { gegen } } of changed) {
    for (const [lane, before] of gegen!.lanes ?? []) add(where, lane >> 1, [laneKey(at.id, lane), before ? String(before) : null, at.lanes[lane] ? String(at.lanes[lane]) : null]);
  }
  for (const [spot, changes] of spots) note(spot, changes);
}

/** So viele Teile trägt ein Zug höchstens; so bleibt er unter `MOVE_CHARS`. */
const PARTS = { lanes: 300, gone: 300, back: 60 };
const chunks = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, k) => list.slice(k * size, (k + 1) * size));

type LaneChange = readonly [lane: number, now: number, then: number];

/**
 * Was für eine Stelle zu tun ist: offene Baustelle abbrechen, Haus wegnehmen, Haus zurückholen oder umstellen, Baustelle wieder setzen.
 * Ohne Nummer im Wert war dort nur eine Baustelle.
 */
function spotSteps(hill: Hill, at: number, then: Value): { cancel: Baustelle | null; houses: { id: number; then: Value }[]; plan: Built | null } {
  const open = hill.baustellen.find((b) => b.at === at) ?? null;
  const here = [...hill.site.buildings.values()].find((b) => b.at === at);
  const [text = null, id] = then?.split('#') ?? [];
  const houses: { id: number; then: Value }[] = [];
  if (here && here.id !== Number(id)) houses.push({ id: here.id, then: null });
  if (id !== undefined) houses.push({ id: Number(id), then: text });
  if (text === null || id !== undefined) return { cancel: open, houses, plan: null };
  const [type, , recipe, filter] = text.split(' ').map(Number) as [number, number, number, number];
  return { cancel: open, houses, plan: { type, at, recipe, filter } };
}

/** Die Züge der Leitung. `own`: öffentliche Stadt; eine abgebrochene Baustelle oder eine verworfene Planung kommt dort nicht wieder, weil niemand mehr weiß, wer sie beliefert. Ohne `plans` entsteht nirgends eine Planung. `stuck`: Stellen, an denen inzwischen etwas anderes steht oder der Boden nicht mehr passt. */
export function restoreMoves(works: Works, changes: readonly Change[], own = false, plans = false): { moves: FactoryMove[]; stuck: number } {
  const moves: FactoryMove[] = [];
  let stuck = 0;
  works.hills.forEach((hill, area) => {
    const { site } = hill;
    /** Zuletzt, damit die Häuser schon wieder stehen; ist die Stelle belegt, wartet die Baustelle auf Platz. */
    const restoreProject = (): void => {
      const change = changes.find(([key]) => key === projectKey(site.id));
      if (!change) return;
      const then = change[2]?.startsWith('{') ? (JSON.parse(change[2]) as Project) : null;
      if (hill.project) moves.push({ k: 'unproject', area });
      if (then) moves.push({ k: 'project', area, kind: then.kind, place: then.place ?? { x: 0, y: 0, turn: 0 }, since: then.since, ...(then.toBuild ? { toBuild: then.toBuild } : {}) });
    };
    const mine = changes.flatMap(([key, , then]) => {
      const [kind, at, id] = key.split(':');
      return (kind === 'haus' || kind === 'bahn') && Number(at) === site.id ? [{ kind, id: Number(id), then }] : [];
    });
    const steps = changes.flatMap(([key, , then]) => {
      const [kind, at, cell] = key.split(':');
      return kind === 'stelle' && Number(at) === site.id ? [spotSteps(hill, Number(cell), then)] : [];
    });
    if (mine.length + steps.length === 0) return restoreProject();
    const houses = [...mine.filter((m) => m.kind === 'haus'), ...steps.flatMap((s) => s.houses)];
    const cancel = steps.flatMap((s) => s.cancel ?? []);
    const lanes = mine.filter((m) => m.kind === 'bahn').map(({ id, then }): LaneChange => [id, site.lanes[id]!, Number(then ?? 0)]);
    for (const part of chunks(cancel, PARTS.gone)) moves.push({ k: 'demolish', area, cells: part.map((b) => b.at) });
    let plot: Plot = hill.plot(false, cancel);

    /** Prüft jeden Schritt am Bau, wie er dann dasteht; passt ein Bündel nicht, werden seine Teile einzeln versucht. */
    const place = <T>(list: readonly T[], size: number, edit: (part: readonly T[]) => Edit, move: (part: readonly T[]) => FactoryMove): void => {
      const attempt = (part: readonly T[]): void => {
        const next = plotAfter(plot, edit(part));
        if (typeof next !== 'string') {
          plot = next;
          moves.push(move(part));
        } else if (part.length > 1) {
          const half = part.length >> 1;
          attempt(part.slice(0, half));
          attempt(part.slice(half));
        } else stuck++;
      };
      for (const part of chunks(list, size)) attempt(part);
    };
    const undo = (parts: Partial<Pick<Extract<FactoryMove, { k: 'undo' }>, 'lanes' | 'gone' | 'back'>>): FactoryMove => ({ k: 'undo', area, lanes: [], gone: [], back: [], ...parts });
    const laneEdit = (part: readonly LaneChange[]): Edit => ({ lanes: part.map(([lane, , then]) => [lane, then]) });
    const laneMove = (part: readonly LaneChange[]): FactoryMove => {
      const groups = new Map<string, number[]>();
      for (const [lane, now, then] of part) {
        const group = groups.get(`${now},${then}`);
        if (group) group.push(lane);
        else groups.set(`${now},${then}`, [now, then, lane]);
      }
      return undo({ lanes: [...groups.values()] });
    };

    // Erst weg, was weg soll, damit Früheres wieder Platz hat.
    const gone = houses.filter(({ then }) => then === null).map(({ id }) => id);
    place(gone, PARTS.gone, (ids) => ({ removeBuildings: [...ids] }), (ids) => undo({ gone: ids }));
    place(lanes.filter(([, , then]) => then === 0), PARTS.lanes, laneEdit, laneMove);
    const back = houses.flatMap(({ id, then }): RestoredHouse[] => {
      if (then === null || site.buildings.has(id)) return [];
      const [type, at, recipe, filter] = then.split(' ').map(Number) as [number, number, number, number];
      return [[id, type, at, recipe, filter, []]];
    });
    place(back, PARTS.back, (part) => ({ addBuildings: part.map(([id, type, at, recipe, filter]) => ({ id, type, at, recipe, filter })) }), (part) => undo({ back: part }));
    // Eine Brücke braucht die Bahn darunter, also erst die unteren.
    const laid = lanes.filter(([, , then]) => then !== 0).sort(([a], [b]) => (a % 2) - (b % 2) || a - b);
    place(laid, PARTS.lanes, laneEdit, laneMove);
    for (const { id, then } of houses) {
      const b = site.buildings.get(id);
      if (then === null || !b) continue;
      const [, , recipe, filter] = then.split(' ').map(Number) as [number, number, number, number];
      if (recipe >= 0 && recipe !== b.recipe?.id) moves.push({ k: 'set', area, id, recipe });
      if (filter !== b.filter) moves.push({ k: 'set', area, id, ware: filter });
    }
    for (const { plan } of steps) {
      if (!plan) continue;
      const { type, at, recipe, filter } = plan;
      // Geebnet wird erst beim Bauen, darum ohne Höhen geprüft.
      if (own || typeof plotAfter({ ...plot, heights: null }, { addBuildings: [{ id: site.nextBuilding, ...plan }] }) === 'string') stuck++;
      else moves.push({ k: 'house', area, type, at, ware: filter, ...(recipe < 0 ? {} : { recipe }) });
    }
    restoreProject();
  });

  for (const [key, , then] of changes) {
    if (!key.startsWith('lasttier:')) continue;
    const id = Number(key.split(':')[1]);
    const area = works.hills.findIndex((hill) => lasttiereAn(works, hill).some((a) => a.id === id));
    if (area < 0 || then === null) stuck++;
    else moves.push({ k: 'upgrade', area, id, stufe: Number(then) as StufeNr });
  }

  let rails = works.rails.length;
  let planned = works.plans.length;
  const areaOfSite = (id: string): number => works.hills.findIndex((h) => h.site.id === Number(id));
  // Erst abbauen, damit unter der Höchstzahl der Gleise Platz wird.
  for (const [key, , then] of [...changes].sort(([, , a], [, , b]) => Number(a !== null) - Number(b !== null))) {
    if (!/^(linie|gleis):/.test(key)) continue;
    const [, from, store, to, stop, ware, vehicle] = key.split(':') as [string, string, string, string, string, string, string];
    const plan = key.startsWith('gleis:') ? works.plans.find((p) => planKey(refOf(p)) === key) : undefined;
    if (then === null && plan) {
      moves.push({ k: 'railDrop', ref: refOf(plan) });
      planned--;
      continue;
    }
    const now = works.lines().filter((l) => lineKey(works, l) === key).at(-1);
    if (then === null) {
      if (now) moves.push({ k: 'unline', area: now.area, id: now.id });
      if (now && railOf(works, now)) rails--;
      continue;
    }
    const brace = then.indexOf('{');
    const rail = brace < 0 ? null : readLaid(then.slice(brace));
    const [count, partial, there, backTicks] = then.split(' ', 4).map(Number) as [number, number, number, number];
    const [a, b] = [areaOfSite(from), areaOfSite(to)];
    // Die Lager kommen in derselben Rücknahme zurück oder bleiben stehen.
    const undos = moves.filter((m) => m.k === 'undo');
    const stands = (area: number, id: number): boolean => undos.some((m) => m.area === area && m.back.some(([house]) => house === id))
      || (works.hills[area]?.site.buildings.has(id) === true && !undos.some((m) => m.area === area && m.gone.includes(id)));
    if (!stands(a, Number(store)) || !stands(b, Number(stop))) stuck++;
    else if (key.startsWith('gleis:') && !rail?.delivered) {
      if (own || !plans || !rail || now || plan || planned >= MAX_CITY_PLANS) stuck++;
      else {
        planned++;
        moves.push({ k: 'railPlan', from: [a, Number(store)], to: [b, Number(stop)], track: rail.track });
      }
    } else if (rail) {
      if (now || rails >= MAX_RAILS || !railTravel(rail.track)) stuck++;
      else {
        rails++;
        moves.push({ k: 'rail', from: [a, Number(store)], to: [b, Number(stop)], track: rail.track, ware: rail.ware ?? Number(ware), ...(rail.delivered ? { delivered: rail.delivered } : {}) });
      }
    } else moves.push({ k: 'line', from: [a, Number(store)], to: [b, Number(stop)], ware: Number(ware), vehicle: vehicle as LineVehicle, count, partial: partial === 1, travel: [wayTicks(vehicle as LineVehicle, there), wayTicks(vehicle as LineVehicle, backTicks)], ...(now ? { old: [now.area, now.id] as const } : {}) });
  }
  return { moves, stuck };
}
