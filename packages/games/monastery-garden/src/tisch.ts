/**
 * Tischbeschreibung (Tisch-Baukasten, #964): der eigene Garten als 5 × 5-Raster vor dem Platz, die Gärten der anderen kleiner
 * dahinter, der Saatgutmarkt als Bank. Legen = Plättchen vom Markt greifen und auf ein freies Feld setzen; Kreuzen = beide
 * Elternpflanzen und dann das freie Feld antippen.
 */
import type { TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { plantById, type PlantId } from '@brett-und-blatt/hof';
import { SEASONS, SIZE, plantName, type Cell, type GardenMove, type GardenState } from './rules';

const COLOR: Record<string, string> = {
  weizen: '#d9b84a',
  honig: '#b98bd6',
  salz: '#5fa89a',
  aepfel: '#c8503c',
  kuerbis: '#e08a2c',
};
const background = (plant: PlantId): string => COLOR[plant] ?? '#7aa356';

const zoneId = (seat: number) => `garten-${seat}`;

function gardenObjects(garden: readonly Cell[], seat: number): TableObject[] {
  return garden.flatMap((c, cell): TableObject[] => {
    if (c === null) return [];
    if (c === 'well') return [{ kind: 'tile', id: `brunnen-${seat}`, spot: { zone: zoneId(seat), at: cell }, label: '⛲', description: 'Brunnen', background: '#6f8fa8' }];
    const plant = plantById(c.plant);
    const state = c.grown ? 'angewachsen' : 'kümmerlich';
    return [{ kind: 'tile', id: `beet-${seat}-${cell}`, spot: { zone: zoneId(seat), at: cell }, label: plant?.emoji ?? '🌱', description: `${plantName(c.plant)}, ${state}${c.harvested ? ', geerntet' : ''}`, background: background(c.plant), ...(c.grown ? {} : { color: '#5a4a3a', ring: '#8a7a6a' }) }];
  });
}

export function table(view: GardenState, moves: readonly GardenMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  const objects: TableObject[] = [];
  const me = seat ?? 0;
  const others = Array.from({ length: view.seats }, (_, s) => s).filter((s) => s !== me);
  zones.push({ kind: 'grid', id: zoneId(me), cols: SIZE, rows: SIZE, cell: 0.06, plate: [0.32, 0.32], lines: true, color: '#7a5a3a', lineColor: '#4a3522', at: [0, 0.1] });
  objects.push(...gardenObjects(view.gardens[me]!, me));
  others.forEach((s, i) => {
    const x = others.length === 1 ? 0 : -0.24 + (0.48 / (others.length - 1)) * i;
    zones.push({ kind: 'grid', id: zoneId(s), cols: SIZE, rows: SIZE, cell: 0.032, plate: [0.17, 0.17], lines: true, color: '#7a5a3a', lineColor: '#4a3522', at: [x, -0.26] });
    objects.push(...gardenObjects(view.gardens[s]!, s));
  });
  const actions: TableAction[] = [];
  if (seat !== null) {
    zones.push({ kind: 'bench', id: 'markt', owner: seat, count: view.market.length });
    view.market.forEach((p, i) => objects.push({ kind: 'tile', id: `markt-${i}-${p}`, spot: { zone: 'markt', at: i }, label: plantById(p)?.emoji ?? '🌱', description: plantName(p), background: background(p) }));
    moves.forEach((m, i) => {
      if (m.type === 'place') actions.push({ kind: 'move', path: [{ zone: 'markt', at: view.market.indexOf(m.plant) }, { zone: zoneId(seat), at: m.cell }], move: i });
      else actions.push({ kind: 'tap', path: [{ zone: zoneId(seat), at: m.a }, { zone: zoneId(seat), at: m.b }, { zone: zoneId(seat), at: m.cell }], move: i });
    });
  }
  const hint = view.finished ? 'Das Gartenjahr ist vorbei.' : `${SEASONS[view.season]}: ${view.placed[view.turn] ?? 0} von ${view.perSeason} Plättchen gelegt`;
  return { zones, objects, actions, seating: { count: view.seats, me: seat }, hint };
}

