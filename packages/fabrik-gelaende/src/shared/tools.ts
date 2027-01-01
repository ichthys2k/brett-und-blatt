/*
 * Von der Bedienung zum Zug (#2577): Was `HillBuild.tsx` heute an `Runner` gibt, wird hier zu einem Zug für die gemeinsame Reihe.
 * Läuft nur auf dem Gerät, das baut, und ändert nichts; darum darf hier auch die Fahrzeit einer Linie gerechnet werden.
 */
import { BUILDING, neighbour } from '@brett-und-blatt/fabrik';
import { beltEdit, planBelt, plotAfter, type BeltParts } from '@brett-und-blatt/fabrik/plan';
import { GRUENDE, STROKES, type Zug } from '../echazwerk/zug';
import { areaAt } from '../area';
import { wirdBaustelle } from '../baustellen';
import { Hill } from '../hill';
import { areaOf, foundMove, recordOf, unpackGround, unpackRuns, type FoundMove } from '../plots';
import { crossingParts, type Crossing } from '../uebergabe';
import type { Draft, Works } from '../works';
import { around, lacking, type Purse } from './cost';
import { isFactoryMove, type AreaIndex, type FactoryMove, type Ref } from './moves';

const TOO_BIG = 'Das ist zu viel auf einmal. Mach es in zwei Teilen.';
const fits = (move: FactoryMove): FactoryMove | string => (isFactoryMove(move) ? move : TOO_BIG);

/** Der Zug zu einem Umbau der Hand (`Bauer`), oder warum er nicht geht. */
export function moveFor(works: Works, area: AreaIndex, zug: Zug): FactoryMove | string {
  const hill = works.hills[area]!;
  switch (zug.art) {
    case 'haus': {
      const place = hill.foresee(zug.type, zug.feld, zug.ware);
      return typeof place === 'string' ? place
        : fits({ k: 'house', area, type: zug.type, at: place.at, ware: zug.ware, ...(zug.recipe === undefined ? {} : { recipe: zug.recipe }) });
    }
    case 'bahn': return beltMove(hill, area, zug.teile);
    case 'wellen': {
      const type = zug.type ?? BUILDING.shaft;
      if (!STROKES.includes(type)) return GRUENDE.unknown;
      return fits({ k: 'shafts', area, cells: zug.felder, ...(type === BUILDING.shaft ? {} : { type }) });
    }
    case 'abreissen': return fits({ k: 'demolish', area, cells: zug.felder });
    case 'drehen': {
      const was = hill.site.lanes[zug.feld * 2 + 1] || hill.site.lanes[zug.feld * 2];
      return was ? fits({ k: 'turn', area, cell: zug.feld, was }) : 'Hier liegt keine Bahn zum Drehen.';
    }
    default: return GRUENDE.unknown;
  }
}

/** Die Hand meldet nur die fertigen Teile. Gesucht wird der Weg, aus dem genau sie wieder entstehen. */
function beltMove(hill: Hill, area: AreaIndex, parts: BeltParts): FactoryMove | string {
  const plot = hill.plot(false);
  const step = (cell: number, dir: number): number => neighbour(cell, dir, plot.width, plot.height);
  const cells = parts.cells.map(({ at }) => at);
  const [first, last] = [parts.cells[0], parts.cells.at(-1)];
  if (!first || !last) return GRUENDE.unknown;
  const around = [0, 1, 2, 3].map((dir) => step(first.at, dir)).filter((cell) => cell >= 0 && !cells.includes(cell));
  const after = step(last.at, last.dir);
  const wanted = JSON.stringify(parts);
  for (const start of [[], ...around.map((cell) => [cell])]) for (const end of after < 0 ? [[]] : [[after], []]) {
    const path = [...start, ...cells, ...end];
    if (path.length < 2 || new Set(path).size < path.length) continue;
    const plan = planBelt(plot, {
      allowed: () => true,
      build: (belt) => {
        const next = plotAfter(plot, beltEdit(plot, belt));
        return typeof next === 'string' ? null : next;
      },
    }, path);
    if (plan.reason || JSON.stringify(plan.belt) !== wanted) continue;
    const way = path.slice(1).map((cell, i) => [0, 1, 2, 3].find((dir) => step(path[i]!, dir) === cell)).join('');
    return fits({ k: 'belt', area, from: path[0]!, way });
  }
  return GRUENDE.unknown;
}

/** Der Zug zu einem Band auf den Platz gegenüber (`crossingTo`), oder warum es nicht geht. */
export function crossMove(works: Works, area: AreaIndex, { from, way, on }: Crossing): FactoryMove | string {
  const parts = crossingParts(works.hills, area, { from, way, on });
  return typeof parts === 'string' ? parts : fits({ k: 'cross', area, from, way, on });
}

const ref = ({ area, id }: { area: number; id: number }): Ref => [area as AreaIndex, id];

/** Der Zug, der auf dieser Kachel einen Bauplatz anlegt, oder warum es nicht geht. Rechnet, was der Ort hergibt. */
export function foundingMove(works: Works, tx: number, tz: number, group = false): FoundMove | string {
  const no = works.foreseeFound(tx, tz, group);
  if (no) return no;
  const area = areaAt(tx, tz);
  if (!area.buildable) return area.reason;
  if (area.existing !== null) return 'Hier ist schon ein Bauplatz.';
  const move = foundMove(area, works.hills[0]!.ground.base);
  return isFactoryMove(move) ? move : 'Dieser Platz ist zu zerklüftet. Such ein paar Schritte weiter.';
}

/** Ein Platz, wie er entstünde: der Zug dazu und der Boden mit seinen Vorkommen. */
export interface PlotPreview {
  move: FoundMove;
  hill: Hill;
}

/** Baut den Platz dieser Kachel in eine eigene Fabrik; der Stand bleibt, wie er ist. */
export function previewPlot(works: Works, tx: number, tz: number, group = false): PlotPreview | string {
  const move = foundingMove(works, tx, tz, group);
  if (typeof move === 'string') return move;
  const area = areaOf(recordOf(move, works.hills.length - 2, '', works.hills.map((hill) => hill.area.name)));
  const cells = area.side * area.side;
  const deposits = move.deposits.map(([ware, amount, limit, grow, rest, runs], n) => ({ id: n + 1, ware, amount, limit, grow, rest, cells: unpackRuns(runs, cells)! }));
  const fresh = { ground: unpackGround(move.ground)!, deposits };
  // Ohne `factory` bekommt der Platz eine eigene.
  const hill = new Hill(works.hills[0]!.ground, area, undefined, undefined, fresh);
  hill.samples = () => works.samples;
  return { move, hill };
}

export interface NewHouse {
  type: number;
  feld: number;
  ware: number;
  recipe?: number;
}

/**
 * Ein Haus auf einer freien Kachel: der Zug `found` und danach der Bauzug, oder warum es nicht geht. Geprüft wird vorher,
 * damit kein leerer Platz entsteht. `level`: Höhe, auf der das Haus stünde, in Zentimetern.
 */
export function foundingBuild(
  works: Works, preview: PlotPreview | string, house: NewHouse, purse: Purse | null = null,
): { found: FoundMove; zug: Zug; level: number } | string {
  if (typeof preview === 'string') return preview;
  const { move, hill } = preview;
  if (hill.area.spec.gesperrt?.includes(house.type)) return 'Das gibt es an diesem Ort nicht.';
  const place = hill.foresee(house.type, house.feld, house.ware);
  if (typeof place === 'string') return place;
  // Eine Baustelle darf warten, bis Material da ist.
  const short = purse && !wirdBaustelle(works, house.type) && lacking(hill.site, purse, { houses: [[house.type, 1]], belts: 0 }, around(works, hill.area));
  return short || { found: move, zug: { art: 'haus', ...house, feld: place.at }, level: place.level };
}

/** Der Zug zum Linienfenster (`LineEditor`), samt der hier gerechneten Fahrzeit. */
export function lineMove(works: Works, draft: Draft, old?: { area: number; id: number }): FactoryMove | string {
  const spec = works.spec(draft);
  if (typeof spec === 'string') return spec;
  const { from, to, ware, vehicle, count, partial } = draft;
  const { there, back } = works.travel(from, to, vehicle)!;
  return fits({ k: 'line', from: ref(from), to: ref(to), ware, vehicle, count, partial, travel: [there, back], ...(old ? { old: ref(old) } : {}) });
}
