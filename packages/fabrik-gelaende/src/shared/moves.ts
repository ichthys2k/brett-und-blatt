/*
 * Züge an der gemeinsamen Fabrik im Gelände (#2577): Was eine Person tut, als kleines JSON. Der Server ordnet die Züge nur, jedes
 * Gerät wendet sie mit `applyMove` (`factory.ts`) in derselben Reihenfolge an und kommt so zum selben Stand.
 *
 * Darum steht in einem Zug nur, was alle gleich lesen: ganze Zahlen und feste Wörter. Was ein Gerät mit Wurzeln oder Winkeln
 * ausrechnet (Fahrzeit einer Linie), rechnet einmal, wer den Zug schickt; die anderen prüfen nur die Grenzen. Die Fahrzeit auf einem
 * eigenen Gleis rechnen alle selbst aus der Strecke.
 *
 * Ein Zug nennt genau das, was die Person gesehen hat. Passt es beim Anwenden nicht mehr, weil jemand schneller war, lehnen
 * ihn alle Geräte mit demselben Grund ab.
 */
import { LASTTIERE, type StufeNr, type Waren } from '../fuhren';
import { FAR_WARES } from '../trade';
import { PROJECTS, STEPS, type Place, type ProjectId } from '../projects';
import type { Track } from '@brett-und-blatt/bahn';
import { MAX_SHARED_POINTS, isRailTrack } from '../rails';
import { isPlanRef } from '../railPlans';
import { BUILDING, RECIPES, WARE, WARES } from '@brett-und-blatt/fabrik';
import { HANG, HEAP_SIZES, TAL } from '../hill';
import { MAX_PLOTS, isFoundMove, type FoundMove } from '../plots';
import { STROKES } from '../echazwerk/zug';
import { HOUSES, LINE_VEHICLES, MOST_VEHICLES, TRAVEL_MAX, type LineVehicle } from '../works';

/** Platz: 0 = Hang, 1 = Talplatz, danach die selbst angelegten (Reihenfolge wie `Works.hills`). */
export type AreaIndex = number;
/** Ein Lager oder eine Linie: Platz und Nummer darin. Nummern werden nie neu vergeben. */
export type Ref = readonly [area: AreaIndex, id: number];

/** `cell` und `at` sind immer Baufelder (Zeile × Breite + Spalte) des Platzes `area`. */
export type FactoryMove =
  /** Haus bauen. `at` ist seine Ecke oben links; der Boden wird dabei geebnet. `ware`: Sortierung, -1 = keine. `recipe`: anderes Rezept als die Vorgabe. */
  | { k: 'house'; area: AreaIndex; type: number; at: number; ware: number; recipe?: number }
  /**
   * Bahn ziehen: Start und dann je Feld eine Ziffer (0 Osten, 1 Süden, 2 Westen, 3 Norden), samt Anfang und Ende auf Haus oder
   * Bahn. Weichen, Zusammenführungen und Brücken plant jedes Gerät beim Anwenden selbst.
   */
  | { k: 'belt'; area: AreaIndex; from: number; way: string }
  /**
   * Band auf den Platz gegenüber (`uebergabe.ts`): `from` und `way` wie bei `belt`, das letzte Feld liegt am Rand und wird der
   * Abgang. `on`: wie es drüben von der Ankunft aus weitergeht, leer = gar nicht. Ware und Gegenüber findet jedes Gerät selbst.
   */
  | { k: 'cross'; area: AreaIndex; from: number; way: string; on: string }
  /** Wellen, Zäune oder Ackerstücke (`type`, ohne: Wellen) auf diese Felder; belegte werden übersprungen. */
  | { k: 'shafts'; area: AreaIndex; cells: readonly number[]; type?: number }
  /** Wassergraben bis hierher, von der Quelle oder dem nächsten nassen Graben. */
  | { k: 'ditch'; area: AreaIndex; cell: number }
  /** Alles auf diesen Feldern abreißen, Häuser ganz. */
  | { k: 'demolish'; area: AreaIndex; cells: readonly number[] }
  /** Bahnfeld eine Vierteldrehung weiter. `was`: Wert der gesehenen (oberen) Bahn, damit zwei gleichzeitige Drehungen nicht beide gelten. */
  | { k: 'turn'; area: AreaIndex; cell: number; was: number }
  /** Haus einstellen: Sortierung (-1 = alles) oder Rezept. Bei zwei gleichzeitigen gilt die spätere. */
  | { k: 'set'; area: AreaIndex; id: number; ware?: number; recipe?: number }
  /** 4 × 4 Felder um dieses ebnen. */
  | { k: 'level'; area: AreaIndex; cell: number }
  /** Halde markieren, `points` Geländeschritte je Seite (`HEAP_SIZES`). */
  | { k: 'heap'; area: AreaIndex; cell: number; points: number }
  /** Die leere Halde auf diesem Feld entfernen. */
  | { k: 'unheap'; area: AreaIndex; cell: number }
  /** Linie anlegen oder `old` umstellen. `travel`: reine Fahrzeit hin und zurück in Takten, aus `Works.travel`. */
  | { k: 'line'; from: Ref; to: Ref; ware: number; vehicle: LineVehicle; count: number; partial: boolean; travel: readonly [there: number, back: number]; old?: Ref }
  | { k: 'unline'; area: AreaIndex; id: number }
  /** Eigene Bahn (D7): Linie mit Zug und das abgesteckte Gleis. Zum Abbauen reicht `unline`. `delivered` (`Rail.delivered`) gilt nur bei der Rücknahme der Leitung. */
  | { k: 'rail'; from: Ref; to: Ref; ware: number; track: Track; delivered?: Waren }
  | RailPlanMove
  /** Probe aus einem Fernland mitgebracht (D8). Ob man dort stand, prüft nur das Gerät. */
  | { k: 'sample'; ware: number }
  /** Baumaterial aus dem eigenen Beutel ins Baulager des Platzes legen. */
  | { k: 'unload'; area: AreaIndex }
  /** `n` Waren aus dem Beutel in ein Lagerhaus legen, `id` 0 = Baulager. Ob die Figur dabeisteht, prüft nur das Gerät. */
  | { k: 'stow'; area: AreaIndex; id: number; ware: number; n: number }
  /** `n` Waren aus einem Lagerhaus in den Beutel nehmen. */
  | { k: 'fetch'; area: AreaIndex; id: number; ware: number; n: number }
  /**
   * Großprojekt beginnen; wartet dieselbe Baustelle auf Platz, stellt der Zug sie dorthin. Die Stelle sucht das Gerät (`findPlace`).
   * `since` nur bei der Rücknahme der Leitung: So steht wieder, was schon verbaut war.
   */
  | { k: 'project'; area: AreaIndex; kind: ProjectId; place: Place; since?: Readonly<Record<number, number>>; toBuild?: true }
  /** Den Abschnitt, der selbst gebaut werden muss, als gebaut melden. */
  | { k: 'placed'; area: AreaIndex }
  /** Aus dem Vorrat des Platzes bringen, was der laufende Abschnitt braucht. */
  | { k: 'bring'; area: AreaIndex }
  /** Das Großprojekt abbauen. */
  | { k: 'unproject'; area: AreaIndex }
  /** „Zuerst bauen“: Die Träger nehmen diese Baustelle (`id` aus `Hill.baustellen`) vor den anderen. */
  | { k: 'rush'; area: AreaIndex; id: number }
  /** Das Lasttier `id` auf die nächste Stufe (`stufe`) aufwerten, bezahlt auf diesem Platz. */
  | { k: 'upgrade'; area: AreaIndex; id: number; stufe: StufeNr }
  /** Einen neuen Bauplatz anlegen (`plots.ts`). */
  | FoundMove
  | UndoMove;

/** Geplante Gleise einer gemeinsamen Stadt (`plannedRails.ts`). `ref`: `refOf` in `railPlans.ts`. */
export type RailPlanMove =
  /** `instead`: die eigene Planung, die diese ersetzt. */
  | { k: 'railPlan'; from: Ref; to: Ref; track: Track; instead?: string }
  | { k: 'railDrop'; ref: string }
  /** `cost` setzt allein der Server ein; was ein Gerät hier einträgt, überschreibt er. Leer: So lässt sich nicht bauen. */
  | { k: 'railBuild'; ref: string; ware: number; cost?: readonly (readonly [ware: number, n: number])[] };
export const isRailPlanMove = (move: FactoryMove): move is RailPlanMove => move.k === 'railPlan' || move.k === 'railDrop' || move.k === 'railBuild';

/**
 * Den eigenen letzten Umbau zurücknehmen. Der Zug steht fertig in der Antwort von `applyMove`; das Gerät der Person hebt ihn auf
 * und schickt ihn bei „Zurück“. So muss der Stand sich nichts merken, und Sichern, Laden und spätes Dazukommen stören nicht.
 * Hat dort inzwischen jemand etwas geändert, wird er abgelehnt.
 */
export interface UndoMove extends UndoPart {
  k: 'undo';
  /** Was derselbe Umbau auf anderen Plätzen geändert hat (Bänder über den Rand). Geht nur zusammen zurück. */
  over?: readonly UndoPart[];
  /** Mit Anlieferung: Diese Häuser kommen weg, als offene Baustelle oder schon fertig. Gesucht wird nach der Stelle. */
  cancel?: readonly PlannedHouse[];
  /** Mit Anlieferung: Diese Baustellen kommen wieder hin. */
  plan?: readonly PlannedHouse[];
}
/** Die Rücknahme auf einem Platz. */
export interface UndoPart {
  area: AreaIndex;
  /** Je Gruppe: Wert jetzt, Wert danach, dann die Spuren (Feld × 2, Brücke + 1). */
  lanes: readonly (readonly number[])[];
  /** Nummern der Häuser, die wieder verschwinden. */
  gone: readonly number[];
  /** Häuser, die unter ihrer alten Nummer zurückkommen; bei Lagern mit Inhalt, soweit er noch im Bestand liegt. */
  back: readonly RestoredHouse[];
}
/** `recipe` -1: wie vorgegeben. */
export type PlannedHouse = readonly [type: number, at: number, ware: number, recipe: number];
export type RestoredHouse = readonly [id: number, type: number, at: number, recipe: number, ware: number, goods: readonly (readonly [ware: number, n: number])[]];

/** Ein Zug ist als JSON-Text kürzer als das. */
export const MOVE_CHARS = 4000;
/** Längste Bahn und meiste Felder in einem Zug. */
export const MOVE_CELLS = 600;
export { TRAVEL_MAX };

const sideOf = (area: AreaIndex): number => (area === 0 ? HANG.side : TAL.side);
/** Beim Zurückholen dazu: was beim Bahnbau und Graben von selbst entsteht. */
const RESTORABLE = new Set<number>([...HOUSES, ...STROKES, BUILDING.channel, BUILDING.splitter, BUILDING.merger, BUILDING['handover-out'], BUILDING['handover-in']]);

type Raw = Record<string, unknown>;
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isId = (v: unknown): boolean => isInt(v, 1, 2 ** 31 - 1);
const isArea = (v: unknown): v is AreaIndex => isInt(v, 0, 1 + MAX_PLOTS);
const isRef = (v: unknown): v is Ref => Array.isArray(v) && v.length === 2 && isArea(v[0]) && isId(v[1]);
const isWare = (v: unknown, min = 0): boolean => isInt(v, min, WARES.length - 1);
const isRecipe = (v: unknown): boolean => isInt(v, 0, RECIPES.length - 1);
const cellsOf = (area: AreaIndex): number => sideOf(area) ** 2;
const isList = (v: unknown, ok: (entry: unknown) => boolean, max = MOVE_CELLS): v is unknown[] => Array.isArray(v) && v.length <= max && v.every(ok);

/** An so vielen anderen Plätzen ändert ein Zug höchstens etwas: Ein Platz hat vier Seiten, am Hang liegen je zwei Kacheln daneben. */
const MAX_PARTS = 8;

function isUndoPart(v: unknown): v is UndoPart {
  const m = (typeof v === 'object' && v !== null ? v : {}) as Raw;
  const { area } = m;
  if (!isArea(area)) return false;
  const isLane = (lane: unknown): boolean => isInt(lane, 0, cellsOf(area) * 2 - 1);
  const isGroup = (g: unknown): boolean => Array.isArray(g) && g.length > 2 && isInt(g[0], 0, 8) && isInt(g[1], 0, 8) && g.slice(2).every(isLane);
  const isGoods = (g: unknown): boolean => Array.isArray(g) && g.length === 2 && isWare(g[0]) && isInt(g[1], 1, 10_000);
  const isHouse = (h: unknown): boolean => Array.isArray(h) && h.length === 6 && isId(h[0]) && RESTORABLE.has(h[1] as number) && isInt(h[2], 0, cellsOf(area) - 1)
    && (h[3] === -1 || isRecipe(h[3])) && isWare(h[4], -1) && isList(h[5], isGoods, WARES.length);
  return isList(m.lanes, isGroup) && isList(m.gone, isId) && isList(m.back, isHouse);
}

/** Auf anderen Plätzen kommt nur zurück, was nichts kostet: Bezahlt wird allein auf dem ersten. */
const FREE = new Set<number>([BUILDING.splitter, BUILDING.merger, BUILDING['handover-out'], BUILDING['handover-in']]);
const isOtherPart = (v: unknown): v is UndoPart => isUndoPart(v) && v.back.every(([, type]) => FREE.has(type));

/** Hat der Zug die richtige Form? Züge kommen von fremden Geräten. Ob er gerade geht, sagt erst `applyMove`. */
export function isFactoryMove(v: unknown): v is FactoryMove {
  if (typeof v !== 'object' || v === null || JSON.stringify(v).length >= MOVE_CHARS) return false;
  const m = v as Raw;
  if (m.k === 'line') {
    return isRef(m.from) && isRef(m.to) && isWare(m.ware) && LINE_VEHICLES.includes(m.vehicle as LineVehicle) && isInt(m.count, 1, MOST_VEHICLES)
      && typeof m.partial === 'boolean' && Array.isArray(m.travel) && m.travel.length === 2 && m.travel.every((t) => isInt(t, 1, TRAVEL_MAX))
      && (m.old === undefined || isRef(m.old));
  }
  if (m.k === 'found') return isFoundMove(m);
  if (m.k === 'sample') return FAR_WARES.includes(m.ware as number);
  if (m.k === 'rail') {
    return isRef(m.from) && isRef(m.to) && isWare(m.ware) && isRailTrack(m.track) && m.track.points.length <= MAX_SHARED_POINTS
      && (m.delivered === undefined || (typeof m.delivered === 'object' && m.delivered !== null
        && Object.entries(m.delivered).every(([key, n]) => Object.hasOwn(WARE, key) && isInt(n, 1, 2 ** 31 - 1))));
  }
  if (m.k === 'railPlan') {
    return isRef(m.from) && isRef(m.to) && isRailTrack(m.track) && m.track.points.length <= MAX_SHARED_POINTS && (m.instead === undefined || isPlanRef(m.instead));
  }
  if (m.k === 'railDrop') return isPlanRef(m.ref);
  if (m.k === 'railBuild') {
    return isPlanRef(m.ref) && isWare(m.ware)
      && (m.cost === undefined || isList(m.cost, (row) => Array.isArray(row) && row.length === 2 && isWare(row[0]) && isInt(row[1], 1, 1_000_000), WARES.length));
  }
  const { area } = m;
  if (!isArea(area)) return false;
  const isCell = (cell: unknown): boolean => isInt(cell, 0, cellsOf(area) - 1);
  switch (m.k) {
    case 'house': return HOUSES.includes(m.type as number) && isCell(m.at) && isWare(m.ware, -1) && (m.recipe === undefined || RECIPES[m.recipe as number]?.building === m.type);
    case 'belt': return isCell(m.from) && typeof m.way === 'string' && m.way.length <= MOVE_CELLS && /^[0-3]+$/.test(m.way);
    case 'cross': return isCell(m.from) && [m.way, m.on].every((way) => typeof way === 'string' && way.length <= MOVE_CELLS && /^[0-3]*$/.test(way));
    case 'shafts': return isList(m.cells, isCell) && m.cells.length > 0 && (m.type === undefined || STROKES.includes(m.type as number));
    case 'demolish': return isList(m.cells, isCell) && m.cells.length > 0;
    case 'ditch':
    case 'level':
    case 'unheap': return isCell(m.cell);
    case 'turn': return isCell(m.cell) && isInt(m.was, 1, 8);
    case 'set': return isId(m.id) && (m.ware === undefined) !== (m.recipe === undefined) && (m.ware === undefined ? isRecipe(m.recipe) : isWare(m.ware, -1));
    case 'heap': return isCell(m.cell) && HEAP_SIZES.some(({ points }) => points === m.points);
    case 'unline':
    case 'rush': return isId(m.id);
    case 'upgrade': return isId(m.id) && LASTTIERE.includes(m.stufe as StufeNr);
    case 'stow': return (m.id === 0 || isId(m.id)) && isWare(m.ware) && isInt(m.n, 1, 10_000);
    case 'fetch': return isId(m.id) && isWare(m.ware) && isInt(m.n, 1, 10_000);
    case 'unload':
    case 'bring':
    case 'unproject':
    case 'placed': return true;
    case 'project': {
      const place = m.place as Raw | null;
      const isSum = ([ware, n]: [string, unknown]): boolean => /^\d{1,3}$/.test(ware) && isWare(Number(ware)) && Number.isSafeInteger(n);
      return typeof m.kind === 'string' && Object.hasOwn(PROJECTS, m.kind) && typeof place === 'object' && place !== null
        && isInt(place.x, 0, sideOf(area)) && isInt(place.y, 0, sideOf(area)) && isInt(place.turn, 0, STEPS.length - 1)
        && (m.toBuild === undefined || m.toBuild === true)
        && (m.since === undefined || (typeof m.since === 'object' && m.since !== null && Object.entries(m.since).every(isSum)));
    }
    case 'undo': {
      const isPlanned = (h: unknown): boolean => Array.isArray(h) && h.length === 4 && HOUSES.includes(h[0] as number) && isCell(h[1]) && isWare(h[2], -1)
        && (h[3] === -1 || RECIPES[h[3] as number]?.building === h[0]);
      return isUndoPart(m) && (m.over === undefined || isList(m.over, isOtherPart, MAX_PARTS))
        && (m.cancel === undefined || isList(m.cancel, isPlanned)) && (m.plan === undefined || isList(m.plan, isPlanned));
    }
    default: return false;
  }
}
