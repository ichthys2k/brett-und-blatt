/**
 * Tischbeschreibung (Tisch-Baukasten S3d, #966): Sechseck-Landschaft, der Markt als Bank vor dem eigenen Platz.
 * Legen = Plättchen vom Markt greifen und auf einen leuchtenden Platz setzen (oder nacheinander antippen).
 * Der Rand eines Plättchens trägt die Farbe seines Besitzers. Im 3D-Modus der Web-App zeigt `model` Teile des Kenney
 * Hexagon Kits (`modelle.ts`, #1851); 2D und VR nutzen Farbe und Emoji.
 */
import type { TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { tileModelParts } from './modelle';
import type { GrafschaftMove, GrafschaftState } from './rules';

const D = 0.036;
const OWNER = ['#3a6fb0', '#a32a1c', '#2f7d4a', '#d9a400', '#7b2fa8', '#0d8478'];
const LAND: Record<string, { color: string; sign: string }> = {
  wald: { color: '#2f6b35', sign: '🌲' },
  wiese: { color: '#8cbf4f', sign: '🌼' },
  feld: { color: '#d9b84a', sign: '🌾' },
  teich: { color: '#3a7fb8', sign: '🐟' },
  dorf: { color: '#b0603a', sign: '🏠' },
  berg: { color: '#8a8580', sign: '⛰️' },
};
const hexAt = (q: number, r: number): [number, number] => [D * Math.sqrt(3) * (q + r / 2), D * 1.5 * r];

export function table(view: GrafschaftState, moves: readonly GrafschaftMove[], seat: number | null): TableSpec {
  // Punkte: alle liegenden Plättchen und alle Plätze, auf die man legen darf (Stelle = Index in dieser Liste).
  const index = new Map<string, number>();
  const points: [number, number][] = [];
  const point = (q: number, r: number): number => {
    const key = `${q},${r}`;
    let i = index.get(key);
    if (i === undefined) {
      i = points.length;
      index.set(key, i);
      points.push(hexAt(q, r));
    }
    return i;
  };
  const objects: TableObject[] = [];
  for (const t of Object.values(view.board)) {
    const land = LAND[t.type] ?? { color: '#777', sign: '?' };
    objects.push({ kind: 'tile', id: `land-${t.q}-${t.r}`, spot: { zone: 'land', at: point(t.q, t.r) }, shape: 'hex', label: land.sign, background: land.color, model: tileModelParts(t, view.board), ...(t.owner >= 0 ? { ring: OWNER[t.owner % OWNER.length]! } : {}), ...(view.lastPlaced?.q === t.q && view.lastPlaced.r === t.r ? { mark: 'last' as const } : {}) });
  }
  const placeAt = moves.map((m) => point(m.q, m.r));
  const zones: Zone[] = [{ kind: 'points', id: 'land', points, lines: [], plate: [0, 0], cell: D * 1.8 }];
  if (seat !== null) {
    zones.push({ kind: 'bench', id: 'markt', owner: seat, count: view.market.length });
    view.market.forEach((t, i) => {
      const land = LAND[t.type] ?? { color: '#777', sign: '?' };
      // Marktplättchen haben noch keine Nachbarn: Fluss und Weg zeigen Quelle bzw. Wegbeginn.
      const model = tileModelParts({ ...t, q: 1000 + i, r: 1000, owner: -1 }, {});
      objects.push({ kind: 'tile', id: `markt-${i}-${t.type}`, spot: { zone: 'markt', at: i }, shape: 'hex', label: land.sign, background: land.color, model });
    });
  }
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => actions.push({ kind: 'move', path: [{ zone: 'markt', at: m.marketIndex }, { zone: 'land', at: placeAt[i]! }], move: i }));
  return { zones, objects, actions, seating: { count: view.seats, me: seat }, hint: 'Plättchen vom Markt auf einen leuchtenden Platz legen' };
}
