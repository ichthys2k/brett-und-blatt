import {
  computeVoxelBounds,
  voxelFence,
  voxelFlower,
  voxelHouse,
  voxelTree,
  type Vec3,
  type VoxelBlueprint,
  type VoxelBox,
} from '@brett-und-blatt/welt3d/light';

/*
 * Gebäude- und Dekorationskatalog für „Brezelbach 3D“ (#1611, W7 #1619).
 * Kombiniert vorhandene `tisch3d`-GLB-Modelle (Arena & Wirtsstube) mit W5-Voxel-Modulen.
 * Strikt frei von `three`, `@react-three/*`, `@brett-und-blatt/tisch3d`, Rapier und DOM.
 */

export const ISLAND_GRID_SIZE = 16;
export const TILE_SIZE = 2.0;
export const ISLAND_HALF_SPAN = (ISLAND_GRID_SIZE * TILE_SIZE) * 0.5;
export const MAX_PLACED_ITEMS = 120;

/** Bebaubares Quadrat (in Feldern, mittig) je Stadtstufe von Brezelbach 0–4: 8, 10, 12, 14, 16. Ohne Angabe ist die ganze Insel offen. */
export const buildAreaForStage = (stage: number): number => Math.max(8, Math.min(ISLAND_GRID_SIZE, 8 + 2 * Math.floor(Math.max(0, stage))));

/** Liegt ein Bauplatz (Feld, Größe in Feldern) im mittleren Quadrat der Kantenlänge `area`? */
export function insideBuildArea(gx: number, gz: number, effW: number, effD: number, area: number): boolean {
  const min = Math.floor((ISLAND_GRID_SIZE - area) / 2);
  const max = min + area;
  return gx >= min && gz >= min && gx + effW <= max && gz + effD <= max;
}
export const MAX_WORLD_CHARS = 12_000;

export type VillageCategory = 'haus' | 'markt' | 'natur' | 'deko' | 'weg';
export type VillageRot = 0 | 1 | 2 | 3;

export const CATEGORY_LABELS: Readonly<Record<VillageCategory | 'alle', string>> = {
  alle: 'Alle',
  haus: 'Häuser',
  markt: 'Markt',
  natur: 'Natur',
  deko: 'Deko',
  weg: 'Wege',
};

export interface BuildingCatalogSpec {
  id: string;
  name: string;
  category: VillageCategory;
  /** Belegte Zellen `[breite, tiefe]` bei `rot = 0`. */
  gridSize: readonly [number, number];
  /** Kosten im Modus `baukasse` (in Sternen; im Kreativmodus kostenlos). */
  cost: number;
  /** Begehbare Bodenbeläge / flache Beete ohne festen Block-Collider. */
  walkable: boolean;
  /** Kollisionshöhe über dem Boden (m). */
  heightMeters: number;
  /** Optionaler Katalogschlüssel aus `@brett-und-blatt/tisch3d/catalog`. */
  modelKey?: string;
  /** Zielhöhe des GLB-Modells auf dem Dorfplatz (m). */
  modelHeight?: number;
  /** Optionale Leseverknüpfung zu einer Gebäude-ID aus `packages/brezelbach`. */
  brezelbachUnlock?: string;
  /** Sofort sichtbare Voxel-Geometrie (bei reinen Voxel-Modulen Primärdarstellung, sonst Fallback). */
  blueprint: VoxelBlueprint;
}

function makeBlueprint(id: string, boxes: VoxelBox[]): VoxelBlueprint {
  return {
    id,
    bounds: computeVoxelBounds(boxes),
    boxes,
  };
}

function shiftBlueprintY(bp: VoxelBlueprint, offsetY: number, baseBoxes: VoxelBox[] = []): VoxelBlueprint {
  const shifted: VoxelBox[] = [
    ...baseBoxes,
    ...bp.boxes.map((b) => ({
      ...b,
      at: [b.at[0], b.at[1] + offsetY, b.at[2]] as Vec3,
    })),
  ];
  return makeBlueprint(bp.id, shifted);
}

function buildCompactHouseBlueprint(
  id: string,
  w: number,
  wallH: number,
  d: number,
  wallColor: string,
  roofColor: string,
  accentColor: string,
): VoxelBlueprint {
  const plinthH = 0.25;
  const roofH = 0.7;
  return makeBlueprint(id, [
    { at: [0, plinthH * 0.5, 0], size: [w, plinthH, d], color: '#7a746c' },
    { at: [0, plinthH + wallH * 0.5, 0], size: [w * 0.92, wallH, d * 0.92], color: wallColor },
    { at: [0, plinthH + wallH + roofH * 0.5, 0], size: [w * 1.02, roofH, d * 1.02], color: roofColor },
    { at: [0, plinthH + wallH + roofH + 0.28, 0], size: [w * 0.65, 0.56, d * 0.65], color: accentColor },
  ]);
}

export const BREZEL3D_CATALOG: readonly BuildingCatalogSpec[] = [
  // --- Wege ---
  {
    id: 'weg-pflaster',
    name: 'Pflasterweg',
    category: 'weg',
    gridSize: [1, 1],
    cost: 1,
    walkable: true,
    heightMeters: 0.08,
    blueprint: makeBlueprint('b3d-weg-pflaster', [
      { at: [0, 0.025, 0], size: [1.94, 0.05, 1.94], color: '#8f8572' },
      { at: [-0.46, 0.065, -0.46], size: [0.8, 0.03, 0.8], color: '#b4ab98' },
      { at: [0.46, 0.065, -0.46], size: [0.8, 0.03, 0.8], color: '#a89f8d' },
      { at: [-0.46, 0.065, 0.46], size: [0.8, 0.03, 0.8], color: '#a89f8d' },
      { at: [0.46, 0.065, 0.46], size: [0.8, 0.03, 0.8], color: '#b4ab98' },
    ]),
  },
  {
    id: 'weg-holz',
    name: 'Holzsteg',
    category: 'weg',
    gridSize: [1, 1],
    cost: 1,
    walkable: true,
    heightMeters: 0.09,
    blueprint: makeBlueprint('b3d-weg-holz', [
      { at: [0, 0.03, 0], size: [1.92, 0.06, 1.92], color: '#6b4728' },
      { at: [0, 0.075, -0.68], size: [1.88, 0.03, 0.34], color: '#9c6c3f' },
      { at: [0, 0.075, -0.23], size: [1.88, 0.03, 0.34], color: '#a87646' },
      { at: [0, 0.075, 0.23], size: [1.88, 0.03, 0.34], color: '#9c6c3f' },
      { at: [0, 0.075, 0.68], size: [1.88, 0.03, 0.34], color: '#a87646' },
    ]),
  },

  // --- Häuser ---
  {
    id: 'haus-giebel',
    name: 'Giebelhaus',
    category: 'haus',
    gridSize: [2, 2],
    cost: 5,
    walkable: false,
    heightMeters: 4.5,
    modelKey: 'arena.haus-giebel',
    modelHeight: 4.8,
    blueprint: buildCompactHouseBlueprint('b3d-haus-giebel', 3.1, 2.2, 3.0, '#efe4cc', '#b84c35', '#9e3e29'),
  },
  {
    id: 'haus-laden',
    name: 'Bäckerladen',
    category: 'haus',
    gridSize: [2, 2],
    cost: 5,
    walkable: false,
    heightMeters: 3.9,
    modelKey: 'arena.haus-laden',
    modelHeight: 4.1,
    brezelbachUnlock: 'pretzel-shop',
    blueprint: buildCompactHouseBlueprint('b3d-haus-laden', 3.1, 1.9, 3.0, '#f3e7ce', '#c96f32', '#e0a943'),
  },
  {
    id: 'haus-taverne',
    name: 'Taverne',
    category: 'haus',
    gridSize: [2, 2],
    cost: 6,
    walkable: false,
    heightMeters: 4.4,
    modelKey: 'arena.haus-taverne',
    modelHeight: 4.6,
    brezelbachUnlock: 'tavern',
    blueprint: buildCompactHouseBlueprint('b3d-haus-taverne', 3.2, 2.2, 3.1, '#eadbc0', '#8d432f', '#d99a3c'),
  },
  {
    id: 'haus-turm',
    name: 'Wachturm',
    category: 'haus',
    gridSize: [2, 2],
    cost: 7,
    walkable: false,
    heightMeters: 5.2,
    modelKey: 'arena.haus-turm',
    modelHeight: 5.4,
    brezelbachUnlock: 'castle-kitchen',
    blueprint: buildCompactHouseBlueprint('b3d-haus-turm', 2.6, 3.2, 2.6, '#969087', '#4e6c8e', '#756f68'),
  },
  {
    id: 'haus-fachwerk',
    name: 'Fachwerkhaus',
    category: 'haus',
    gridSize: [2, 2],
    cost: 5,
    walkable: false,
    heightMeters: 4.2,
    blueprint: voxelHouse({ width: 3.1, depth: 2.8, floors: 2, seed: 'b3d-fachwerk', id: 'b3d-haus-fachwerk' }),
  },

  // --- Markt ---
  {
    id: 'marktstand',
    name: 'Marktstand',
    category: 'markt',
    gridSize: [2, 1],
    cost: 3,
    walkable: false,
    heightMeters: 2.4,
    modelKey: 'arena.marktstand',
    modelHeight: 2.5,
    brezelbachUnlock: 'market-stall',
    blueprint: makeBlueprint('b3d-marktstand', [
      { at: [0, 0.45, 0], size: [3.1, 0.9, 1.4], color: '#9c6a3e' },
      { at: [-1.35, 1.5, 0], size: [0.18, 1.2, 0.18], color: '#6b4728' },
      { at: [1.35, 1.5, 0], size: [0.18, 1.2, 0.18], color: '#6b4728' },
      { at: [0, 2.22, 0], size: [3.3, 0.24, 1.65], color: '#d4523b' },
    ]),
  },
  {
    id: 'brunnen',
    name: 'Dorfbrunnen',
    category: 'markt',
    gridSize: [1, 1],
    cost: 4,
    walkable: false,
    heightMeters: 1.9,
    modelKey: 'arena.brunnen',
    modelHeight: 1.9,
    brezelbachUnlock: 'mill',
    blueprint: makeBlueprint('b3d-brunnen', [
      { at: [0, 0.35, 0], size: [1.55, 0.7, 1.55], color: '#8f887d' },
      { at: [0, 0.78, 0], size: [1.1, 0.16, 1.1], color: '#569ec4' },
      { at: [-0.62, 1.28, 0], size: [0.16, 0.84, 0.16], color: '#6b4728' },
      { at: [0.62, 1.28, 0], size: [0.16, 0.84, 0.16], color: '#6b4728' },
      { at: [0, 1.82, 0], size: [1.65, 0.24, 1.1], color: '#b84c35' },
    ]),
  },
  {
    id: 'kisten',
    name: 'Vorratskisten',
    category: 'markt',
    gridSize: [1, 1],
    cost: 2,
    walkable: false,
    heightMeters: 1.15,
    modelKey: 'arena.kisten',
    modelHeight: 1.15,
    blueprint: makeBlueprint('b3d-kisten', [
      { at: [-0.32, 0.36, 0.1], size: [0.72, 0.72, 0.72], color: '#a67442' },
      { at: [0.38, 0.28, -0.18], size: [0.56, 0.56, 0.56], color: '#8c5d32' },
      { at: [-0.26, 0.92, 0.08], size: [0.4, 0.4, 0.4], color: '#b98650' },
    ]),
  },

  // --- Natur ---
  {
    id: 'baum-eiche',
    name: 'Dorfeiche',
    category: 'natur',
    gridSize: [1, 1],
    cost: 2,
    walkable: false,
    heightMeters: 3.4,
    modelKey: 'arena.baum',
    modelHeight: 3.6,
    blueprint: voxelTree({ style: 'laube', height: 3.4, seed: 'b3d-eiche', id: 'b3d-baum-eiche' }),
  },
  {
    id: 'baum-tanne',
    name: 'Tannenbaum',
    category: 'natur',
    gridSize: [1, 1],
    cost: 2,
    walkable: false,
    heightMeters: 3.6,
    blueprint: voxelTree({ style: 'tanne', height: 3.6, seed: 'b3d-tanne', id: 'b3d-baum-tanne' }),
  },
  {
    id: 'busch',
    name: 'Beerenbusch',
    category: 'natur',
    gridSize: [1, 1],
    cost: 1,
    walkable: false,
    heightMeters: 1.05,
    modelKey: 'arena.busch',
    modelHeight: 1.1,
    blueprint: makeBlueprint('b3d-busch', [
      { at: [0, 0.36, 0], size: [1.15, 0.72, 1.15], color: '#4c803b' },
      { at: [0.1, 0.88, -0.06], size: [0.68, 0.32, 0.68], color: '#5d9448' },
    ]),
  },
  {
    id: 'blumenbeet',
    name: 'Blumenbeet',
    category: 'natur',
    gridSize: [1, 1],
    cost: 1,
    walkable: true,
    heightMeters: 0.45,
    blueprint: shiftBlueprintY(
      voxelFlower({ seed: 'b3d-beet', cluster: 4, height: 0.44, id: 'b3d-blumenbeet' }),
      0.08,
      [{ at: [0, 0.04, 0], size: [1.55, 0.08, 1.55], color: '#6b4728' }],
    ),
  },

  // --- Deko ---
  {
    id: 'laterne',
    name: 'Dorflaterne',
    category: 'deko',
    gridSize: [1, 1],
    cost: 2,
    walkable: false,
    heightMeters: 2.7,
    modelKey: 'arena.laterne',
    modelHeight: 2.8,
    blueprint: makeBlueprint('b3d-laterne', [
      { at: [0, 0.14, 0], size: [0.56, 0.28, 0.56], color: '#585550' },
      { at: [0, 1.34, 0], size: [0.18, 2.12, 0.18], color: '#403e3a' },
      { at: [0, 2.58, 0], size: [0.42, 0.36, 0.42], color: '#ffd466' },
      { at: [0, 2.84, 0], size: [0.52, 0.16, 0.52], color: '#403e3a' },
    ]),
  },
  {
    id: 'bank',
    name: 'Holzbank',
    category: 'deko',
    gridSize: [1, 1],
    cost: 2,
    walkable: false,
    heightMeters: 0.95,
    modelKey: 'wirtsstube.bank',
    modelHeight: 0.95,
    blueprint: makeBlueprint('b3d-bank', [
      { at: [0, 0.24, 0], size: [1.45, 0.48, 0.62], color: '#9c6838' },
      { at: [0, 0.7, -0.23], size: [1.45, 0.44, 0.14], color: '#7a4f28' },
    ]),
  },
  {
    id: 'fass',
    name: 'Eichenfass',
    category: 'deko',
    gridSize: [1, 1],
    cost: 1,
    walkable: false,
    heightMeters: 1.05,
    modelKey: 'arena.fass',
    modelHeight: 1.05,
    blueprint: makeBlueprint('b3d-fass', [
      { at: [0, 0.5, 0], size: [0.84, 1.0, 0.84], color: '#936034' },
      { at: [0, 0.5, 0], size: [0.9, 0.16, 0.9], color: '#4c4b49' },
    ]),
  },
  {
    id: 'zaun',
    name: 'Holzzaun',
    category: 'deko',
    gridSize: [1, 1],
    cost: 1,
    walkable: false,
    heightMeters: 0.95,
    blueprint: voxelFence({ style: 'holz', segments: 1, segmentLength: 1.85, height: 0.95, seed: 'b3d-zaun', id: 'b3d-zaun' }),
  },
  {
    id: 'brezel-denkmal',
    name: 'Goldene Mutschel',
    category: 'deko',
    gridSize: [1, 1],
    cost: 4,
    walkable: false,
    heightMeters: 1.5,
    modelKey: 'wirtsstube.brezel',
    modelHeight: 1.5,
    brezelbachUnlock: 'royal-bakery',
    blueprint: makeBlueprint('b3d-brezel-denkmal', [
      { at: [0, 0.35, 0], size: [1.2, 0.7, 1.2], color: '#999287' },
      { at: [0, 1.1, 0], size: [0.9, 0.8, 0.36], color: '#e6b143' },
    ]),
  },
];

const CATALOG_BY_ID = new Map<string, BuildingCatalogSpec>(BREZEL3D_CATALOG.map((spec) => [spec.id, spec]));

export function buildingSpecById(id: string): BuildingCatalogSpec | undefined {
  return CATALOG_BY_ID.get(id);
}

export function isBuildingTypeId(id: string): boolean {
  return CATALOG_BY_ID.has(id);
}

export function normalizeRot(rot: number): VillageRot {
  const r = ((Math.trunc(rot) % 4) + 4) % 4;
  return r as VillageRot;
}

export function effectiveFootprint(spec: Pick<BuildingCatalogSpec, 'gridSize'>, rot: VillageRot): [number, number] {
  return rot % 2 === 1 ? [spec.gridSize[1], spec.gridSize[0]] : [spec.gridSize[0], spec.gridSize[1]];
}

export function gridToWorldCenter(
  gx: number,
  gz: number,
  spec: Pick<BuildingCatalogSpec, 'gridSize'>,
  rot: VillageRot,
): [number, number] {
  const [effW, effD] = effectiveFootprint(spec, rot);
  return [
    (gx + effW * 0.5 - ISLAND_GRID_SIZE * 0.5) * TILE_SIZE,
    (gz + effD * 0.5 - ISLAND_GRID_SIZE * 0.5) * TILE_SIZE,
  ];
}

export function worldToGridCell(x: number, z: number): [number, number] {
  const rawX = Math.floor(x / TILE_SIZE + ISLAND_GRID_SIZE * 0.5);
  const rawZ = Math.floor(z / TILE_SIZE + ISLAND_GRID_SIZE * 0.5);
  return [
    Math.max(0, Math.min(ISLAND_GRID_SIZE - 1, rawX)),
    Math.max(0, Math.min(ISLAND_GRID_SIZE - 1, rawZ)),
  ];
}

export function cellsOfPlacement(
  gx: number,
  gz: number,
  spec: Pick<BuildingCatalogSpec, 'gridSize'>,
  rot: VillageRot,
): [number, number][] {
  const [effW, effD] = effectiveFootprint(spec, rot);
  const out: [number, number][] = [];
  for (let dx = 0; dx < effW; dx += 1) {
    for (let dz = 0; dz < effD; dz += 1) {
      out.push([gx + dx, gz + dz]);
    }
  }
  return out;
}

export interface StarterPlacementSeed {
  id: string;
  typeId: string;
  gx: number;
  gz: number;
  rot: VillageRot;
}

/** Einladendes Startdorf rund um den freien Dorfplatz (Spawn bei (0, 0.2, 6)). */
export const STARTER_VILLAGE_ITEMS: readonly StarterPlacementSeed[] = [
  { id: 's-taverne', typeId: 'haus-taverne', gx: 3, gz: 4, rot: 0 },
  { id: 's-laden', typeId: 'haus-laden', gx: 10, gz: 4, rot: 0 },
  { id: 's-fachwerk', typeId: 'haus-fachwerk', gx: 10, gz: 7, rot: 0 },
  { id: 's-markt', typeId: 'marktstand', gx: 4, gz: 7, rot: 0 },
  { id: 's-brunnen', typeId: 'brunnen', gx: 7, gz: 7, rot: 0 },
  { id: 's-eiche-nw', typeId: 'baum-eiche', gx: 2, gz: 4, rot: 0 },
  { id: 's-tanne-no', typeId: 'baum-tanne', gx: 13, gz: 4, rot: 0 },
  { id: 's-eiche-sw', typeId: 'baum-eiche', gx: 3, gz: 11, rot: 0 },
  { id: 's-blume-l', typeId: 'blumenbeet', gx: 6, gz: 6, rot: 0 },
  { id: 's-blume-r', typeId: 'blumenbeet', gx: 9, gz: 6, rot: 0 },
  { id: 's-laterne-l', typeId: 'laterne', gx: 6, gz: 8, rot: 0 },
  { id: 's-laterne-r', typeId: 'laterne', gx: 9, gz: 8, rot: 0 },
  { id: 's-weg-1', typeId: 'weg-pflaster', gx: 7, gz: 8, rot: 0 },
  { id: 's-weg-2', typeId: 'weg-pflaster', gx: 8, gz: 8, rot: 0 },
  { id: 's-weg-3', typeId: 'weg-pflaster', gx: 7, gz: 9, rot: 0 },
  { id: 's-weg-4', typeId: 'weg-pflaster', gx: 8, gz: 9, rot: 0 },
  { id: 's-weg-5', typeId: 'weg-pflaster', gx: 7, gz: 10, rot: 0 },
  { id: 's-weg-6', typeId: 'weg-pflaster', gx: 8, gz: 10, rot: 0 },
];
