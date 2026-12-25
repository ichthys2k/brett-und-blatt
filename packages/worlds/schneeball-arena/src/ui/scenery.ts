import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';

import { budeOf, stoveOf, type SceneryAnchor } from '../arena';
import type { MapId, MapSpec } from '../maps';
import { MAPS } from '../maps';

/* Landschaft der Arena: übersetzt die Ankerpunkte der Regeln in verschneite Kenney-Teile, dazu etwas Zierde am Rand. */

const quarter = (rot: number): KenneyPlacement['rotY'] => ((((Math.round(rot / (Math.PI / 2)) % 4) + 4) % 4) * 90) as KenneyPlacement['rotY'];
/** Fester Zufall 0–1 aus einem Ort. */
const dice = (x: number, z: number, k: number): number => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

const put = (kit: string, model: string, x: number, z: number, rotY: KenneyPlacement['rotY'], scale: number, y = 0): KenneyPlacement => ({ kit, model, pos: [Math.round(x * 100) / 100, y, Math.round(z * 100) / 100], rotY, scale: Math.round(scale * 100) / 100 }) as KenneyPlacement;
const TREES = ['tree-snow-a', 'tree-snow-b', 'tree-snow-c'] as const;

function anchor(a: SceneryAnchor): KenneyPlacement[] {
  const { x, z, size } = a;
  const r = quarter(a.rot);
  const pick = dice(x, z, 1);
  switch (a.what) {
    case 'tanne':
    case 'kastanie': {
      // Im Wäldchen niedrig halten: Hohe Kronen verdecken sonst die Wege dahinter.
      const inner = Math.abs(x) < 19 && Math.abs(z) < 14.7;
      if (!inner && pick > 0.965) return [put('holiday-kit', 'tree-decorated-snow', x, z, r, 1.25 * size)];
      const far = Math.abs(z) > 27 || Math.abs(x) > 27;
      return [put('holiday-kit', TREES[Math.floor(pick * 3) % 3]!, x, z, r, (inner ? 1.05 : far ? 1.75 : 1.4) * size)];
    }
    case 'fels':
      return [put('holiday-kit', pick < 0.5 ? 'rocks-medium' : 'rocks-large', x, z, r, (pick < 0.5 ? 0.9 : 0.55) * size)];
    case 'schneehaufen':
      return [put('holiday-kit', 'snow-pile', x, z, r, 1.5 * size), ...(pick < 0.4 ? [put('holiday-kit', 'rocks-small', x + 0.3, z - 0.2, r, 0.9)] : [])];
    case 'laterne':
      return [put('holiday-kit', 'lantern', x, z, 0, 1.55)];
    case 'marktbude':
      return [
        put('fantasy-town-kit', x < 0 ? 'stall-green' : 'stall-red', x, z, r, 2.1),
        put('holiday-kit', 'present-a-cube', x + 1.5, z + 0.7, 0, 1.4),
        put('holiday-kit', 'present-b-round', x + 1.2, z + 1.3, 90, 1.3),
      ];
    case 'bank':
      return [put('holiday-kit', 'bench', x, z, r, 1.3)];
    case 'baumstamm':
      return [put('castle-kit', 'tree-log', x, z, r, 1.5)];
    case 'zaun':
      return [put('nature-kit', 'fence_simple', x, z, r, 1.2)];
    case 'ofen':
      return [];
  }
}

/** Niedrige Büsche auf den Versteck-Feldern: Man soll sehen, wo man sich verbergen kann, und die Figur darin erkennen. */
function brush(map: MapSpec): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const { size: n, brush: cells } = map.layout;
  for (let i = 0; i < cells.length; i += 1) {
    if (!cells[i]) continue;
    const x = (i % n) + 0.5 - n / 2;
    const z = Math.floor(i / n) + 0.5 - n / 2;
    const d = dice(x, z, 2);
    out.push(put('nature-kit', d < 0.5 ? 'plant_bushLarge' : 'plant_bush', x + (d - 0.5) * 0.3, z + (dice(x, z, 3) - 0.5) * 0.3, (Math.floor(d * 4) * 90) as 0, 2.1 + d * 0.7));
  }
  return out;
}

/** Geschenke, Zuckerstangen und Schlitten an den Häusern – nur auf belegten oder freien Randfeldern, ohne Wirkung. */
function festive(map: MapSpec): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  for (const t of [1, 2] as const) {
    const s = t === 1 ? -1 : 1;
    const [bx, bz] = budeOf(t);
    const [ox, oz] = stoveOf(t);
    out.push(put('holiday-kit', 'present-a-rectangle', bx + s * 1.9, bz + 0.6, 0, 1.6));
    out.push(put('holiday-kit', 'present-a-cube', bx + s * 1.7, bz - 0.7, 90, 1.3));
    out.push(put('holiday-kit', 'sled-long', s * 33.2, -s * 4.6, 90, 1.1));
    out.push(put('holiday-kit', 'bench', ox - s * 0.2, oz + 2.4, 0, 1.2));
    const [fx, fz] = map.flags[t - 1]!;
    for (const [dx, dz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]] as const) out.push(put('holiday-kit', 'candy-cane-red', fx + dx, fz + dz, 0, 2.4));
  }
  for (const [x, z] of map.camps) out.push(put('nature-kit', 'log_stack', x + 1.3, z - 0.9, 90, 1.4));
  return out;
}

export interface ArenaLook {
  scenery: readonly KenneyPlacement[];
  /** Warmes Licht um Laternen, Öfen, Buden und Lager. */
  glows: readonly { x: number; z: number; r: number; color: string; alpha?: number }[];
  /** Zahlen für die kleine Karte (siehe `MAP_COLORS`). */
  terrain: Uint8Array;
}

function build(map: MapSpec): ArenaLook {
  const { layout } = map;
  return {
    scenery: [...layout.scenery.flatMap(anchor), ...brush(map), ...festive(map)],
    glows: [
      ...layout.scenery.filter((a) => a.what === 'laterne').map((a) => ({ x: a.x, z: a.z + (a.z < 0 ? 0.8 : -0.8), r: 3.4, color: '#ffc46b', alpha: 0.5 })),
      ...([1, 2] as const).flatMap((t) => [
        { x: stoveOf(t)[0], z: stoveOf(t)[1], r: 6, color: '#ff9d4a', alpha: 0.5 },
        { x: budeOf(t)[0], z: budeOf(t)[1] + 1, r: 3.6, color: '#ffc46b', alpha: 0.45 },
      ]),
      ...map.camps.map(([x, z]) => ({ x, z, r: 2.2, color: '#ffb35c', alpha: 0.4 })),
    ],
    terrain: Uint8Array.from(layout.floor, (f, i) => (layout.water[i] ? 6 : layout.blocked[i] ? 4 : layout.brush[i] ? 5 : f)),
  };
}

const looks = new Map<MapId, ArenaLook>();
/** Landschaft einer Karte, einmal gebaut (die Bühne baut nur bei anderen Listen neu). */
export function lookOf(id: MapId): ArenaLook {
  let look = looks.get(id);
  if (!look) looks.set(id, (look = build(MAPS[id])));
  return look;
}

/** Farben der Karte: 0 Schnee, 1 Weg, 2 Platz, 3 Eis, 4 Wald, 5 Versteck, 6 Wasser. */
export const MAP_COLORS = ['#e6eef6', '#c9b8a0', '#d8c6ab', '#a9dcf0', '#4d7263', '#8fb39a', '#5aa6cc'] as const;
