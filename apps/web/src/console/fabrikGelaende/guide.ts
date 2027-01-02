/*
 * Starthilfe der Fabrik (#2577): Maulwurf Mats sagt zu jedem Handgriff einen Satz. Ein Schritt ist erledigt, wenn die eigene Person
 * ihn getan hat, nicht schon, weil in der Gruppe jemand schneller war; steht sein Ziel bereits, bietet die Karte „Weiter“ an.
 * Mit Anlieferung zählt ein Haus erst, wenn es steht, nicht schon als Baustelle.
 * Gemerkt werden je Gerät und Stand nur die erledigten Schritte und ob Mats weggeschickt wurde. Rein, ohne React und three.
 * Ein neuer Schritt (etwa „Material holen“) ist ein Eintrag in `STEPS` samt seinem Ziel in `goalMet` und der Stelle, die ihn meldet.
 * Die Sätze werden eingesprochen: Wer einen ändert, ändert auch die Liste in `docs/spiele/fabrik.md`.
 */
import { BUILDING, BUILDINGS, neighbour } from '@brett-und-blatt/fabrik';
import { warumWartet } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { around, lacking, type Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** Höchstens 90 Zeichen je Satz, ohne Tasten: Er gilt für Finger, Maus und Controller. */
export const STEPS = [
  { id: 'wood', line: 'Häuser kosten Material. Fäll Bäume, bis du 20 Holz hast, und komm zurück.' },
  { id: 'quarry', line: 'Wähle „Haus“, dann „Steinbruch“. Tippe an den Rand der hellen Fläche.' },
  { id: 'store', line: 'Der Stein braucht ein Ziel: Stell ein Stück daneben einen „Stapelplatz“ auf.' },
  { id: 'belt', line: 'Wähle „Bahn“. Tippe den Steinbruch an, dann zweimal den Stapelplatz.' },
  { id: 'mason', line: 'Jetzt rollt der Stein! Stell einen „Steinmetz“ direkt neben den Stapelplatz.' },
  { id: 'valley', line: 'Der Steinmetz macht Quader. Tippe auf „Talplatz“ und bau dort einen Stapelplatz.' },
  { id: 'line', line: 'Tippe auf „Linien“, „Neue Linie“ und „Linie starten“: Ein Esel trägt den Stein ins Tal.' },
] as const;
export type StepId = (typeof STEPS)[number]['id'];
/** Vor der Bauansicht. */
export const OPEN_LINE = 'Hallo, ich bin Mats! Tippe auf „Bauen“, dann zeige ich dir die Fabrik.';
export const DONE_LINE = 'Deine Fabrik läuft! Jetzt das Große: Tippe beim Bauen auf „Mehr“, dann „Großprojekt“.';
/** Statt des Satzes zum Schritt, solange zu dessen Haus Material unterwegs ist. */
export const CARRY_LINE = 'Die Träger bringen jetzt alles hin.';

export interface GuideState {
  done: readonly StepId[];
  hidden: boolean;
}

/** Der erste Schritt, den die Person noch nicht getan hat; `null`: alle. */
export const currentStep = ({ done }: GuideState): (typeof STEPS)[number] | null => STEPS.find((s) => !done.includes(s.id)) ?? null;

/** Wo Bauen nichts kostet (`purse === null`, die eigene Fabrik ohne Graben), entfällt der Satz vom Holz. */
export const stepFor = (state: GuideState, purse: Purse | null): (typeof STEPS)[number] | null => currentStep(purse ? state : complete(state, ['wood']));

export const complete = (state: GuideState, ids: readonly StepId[]): GuideState => (
  ids.every((id) => state.done.includes(id)) ? state : { ...state, done: [...new Set([...state.done, ...ids])] }
);

/** Die Schritte, die ein eigener, gelungener Zug erledigt. `works` ist der Stand danach. */
export function stepsOf(move: FactoryMove, works: Works): StepId[] {
  if (move.k === 'line') return ['line'];
  if (move.k !== 'house' && move.k !== 'belt') return [];
  // Mats führt durch Hang und Talplatz; auf eigenen Plätzen baut man frei.
  if (move.area > 1) return [];
  if (move.k === 'house' && works.hills[move.area]!.baustelleAt(move.at)) return [];
  const { site, area: { side } } = works.hills[move.area]!;
  const at = (cell: number) => site.buildings.get(site.owner[cell]!);
  if (move.k === 'belt') {
    // Sie zählt, wenn sie irgendwo ankommt: in einem Haus (nicht im Steinbruch selbst) oder auf einer liegenden Bahn.
    let end = move.from;
    for (const dir of move.way) end = neighbour(end, Number(dir), side, side);
    const target = at(end);
    return move.area === 0 && target && target.type.id !== BUILDING.quarry ? ['belt'] : [];
  }
  if (move.type === BUILDING.quarry) return ['wood', 'quarry'];
  if (BUILDINGS[move.type]!.kind === 'store') return [move.area === 0 ? 'store' : 'valley'];
  // Ein Steinmetz zählt erst, wenn ihn ein Stapelplatz bedient oder eine Bahn zu ihm führt.
  const mason = move.type === BUILDING.stonemason ? at(move.at) : undefined;
  return mason && (mason.near.length > 0 || beside(works, move.area, move.at)) ? ['mason'] : [];
}

/** Die Häuser, die in der Beispielfabrik schon stehen (Ecke je Haus), am Hang und am Talplatz. */
const EXAMPLE_HOUSES: readonly [readonly (readonly [number, number])[], readonly (readonly [number, number])[]] = [
  [[46, 40], [54, 40], [40, 32], [50, 64], [74, 54], [24, 44]],
  [[22, 14], [26, 14]],
];

type House = Extract<FactoryMove, { k: 'house' }>;

/** Ist das eine eigene Baustelle? Allein sind es alle. */
type Mine = (id: number) => boolean;

/** Die eigenen offenen Baustellen an Hang und Talplatz. */
export const openSites = (works: Works, mine: Mine = () => true): House[] =>
  ([0, 1] as const).flatMap((area) => works.hills[area]!.baustellen.filter((b) => mine(b.id)).map(({ type, at, ware }): House => ({ k: 'house', area, type, at, ware })));

/** Die Schritte, die von den früher offenen Baustellen `before` die inzwischen fertigen erledigen. */
export function stepsBuilt(before: readonly House[], works: Works): StepId[] {
  return before.flatMap((move) => {
    const { site } = works.hills[move.area]!;
    return site.buildings.get(site.owner[move.at]!)?.type.id === move.type ? stepsOf(move, works) : [];
  });
}

/** Kommt gerade Material für das Haus, um das es in diesem Schritt geht? Stockt es, bleibt Mats beim Satz zum Schritt. */
export function carrying(id: StepId, works: Works, mine: Mine = () => true): boolean {
  const wanted = (area: number, type: number): boolean => {
    const store = BUILDINGS[type]!.kind === 'store';
    switch (id) {
      case 'wood':
      case 'quarry': return area === 0 && type === BUILDING.quarry;
      case 'store': return area === 0 && store;
      case 'mason': return area === 0 && type === BUILDING.stonemason;
      case 'valley': return area === 1 && store;
      default: return false;
    }
  };
  return [0, 1].some((area) => works.hills[area]!.baustellen.some((b) => mine(b.id) && wanted(area, b.type) && warumWartet(works, b) === null));
}

/** Liegt neben dem Haus mit der Ecke `cell` eine Bahn? */
function beside(works: Works, area: number, cell: number): boolean {
  const { site, area: { side } } = works.hills[area]!;
  const id = site.owner[cell]!;
  return site.owner.some((owner, c) => owner === id && [0, 1, 2, 3].some((dir) => {
    const next = neighbour(c, dir, side, side);
    return next >= 0 && site.lanes[next * 2] !== 0;
  }));
}

/** Steht das Ziel des Schritts schon, etwa weil jemand aus der Gruppe es gebaut hat? */
export function goalMet(id: StepId, works: Works, purse: Purse | null = null): boolean {
  const [hang, valley] = [works.hills[0]!.site, works.hills[1]!.site];
  // Was schon die Beispielfabrik mitbringt, hat niemand gebaut: Dafür bietet Mats kein „Weiter“ an.
  const given = (site: typeof hang): Set<number> => {
    const area = site === hang ? 0 : 1;
    const ids = EXAMPLE_HOUSES[area].map(([x, y]) => site.owner[y * works.hills[area]!.area.side + x]!);
    // Nur wenn alle dastehen, ist es die Beispielfabrik; sonst hat jemand selbst an eine dieser Stellen gebaut.
    return new Set(ids.every((id) => site.buildings.has(id)) ? ids : []);
  };
  const own = (site: typeof hang, fits: (type: number) => boolean): number[] => {
    const skip = given(site);
    return [...site.buildings.keys()].filter((id) => !skip.has(id) && fits(site.buildings.get(id)!.type.id));
  };
  const has = (site: typeof hang, fits: (type: number) => boolean): boolean => own(site, fits).length > 0;
  const store = (type: number): boolean => BUILDINGS[type]!.kind === 'store';
  switch (id) {
    case 'wood': return purse === null || goalMet('quarry', works) || lacking(hang, purse, { houses: [[BUILDING.quarry, 1]], belts: 0 }, around(works, works.hills[0]!.area)) === null;
    case 'quarry': return has(hang, (t) => t === BUILDING.quarry);
    case 'store': return has(hang, store);
    case 'belt': return own(hang, (t) => t === BUILDING.quarry).some((id) => beside(works, 0, hang.owner.indexOf(id)));
    case 'mason': return has(hang, (t) => t === BUILDING.stonemason);
    case 'valley': return has(valley, store);
    case 'line': return works.lines().length > 0;
  }
}

const keyOf = (scope: string): string => `brett-und-blatt:starthilfe-fabrik:${scope}`;

export function loadGuide(scope: string): GuideState {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(scope)) ?? 'null') as Partial<GuideState> | null;
    const has = (id: StepId): boolean => Array.isArray(raw?.done) && raw.done.includes(id);
    // Wer schon vor den Baukosten einen Steinbruch hatte, braucht den ersten Satz nicht mehr.
    return { done: STEPS.map((s) => s.id).filter((id) => has(id) || (id === 'wood' && has('quarry'))), hidden: raw?.hidden === true };
  } catch {
    return { done: [], hidden: false };
  }
}
export function saveGuide(scope: string, state: GuideState): void {
  try {
    localStorage.setItem(keyOf(scope), JSON.stringify(state));
  } catch {
    // Ohne Speicher beginnt Mats beim nächsten Mal von vorn.
  }
}
