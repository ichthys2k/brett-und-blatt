import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import {
  voxelPlatform,
  voxelRock,
  voxelTree,
  type Vec3,
  type VoxelBlueprint,
  type VoxelBox,
} from '@brett-und-blatt/welt3d/light';
import {
  BREZEL3D_CATALOG,
  ISLAND_GRID_SIZE,
  ISLAND_HALF_SPAN,
  MAX_PLACED_ITEMS,
  insideBuildArea,
  MAX_WORLD_CHARS,
  STARTER_VILLAGE_ITEMS,
  TILE_SIZE,
  buildingSpecById,
  cellsOfPlacement,
  effectiveFootprint,
  gridToWorldCenter,
  normalizeRot,
  type BuildingCatalogSpec,
  type VillageRot,
} from './catalog';
import { isOnErlebnisStrip } from './erlebnis';

/*
 * Reines Dorf-, Bau-, Speicher- und Collider-Modell für „Brezelbach 3D“ (#1619).
 * Frei von `three`, React, Rapier, `tisch3d` und Browser-APIs.
 */

export type BuildMode = 'kreativ' | 'baukasse';
export type BuildTool = 'build' | 'rotate' | 'move' | 'remove';

export interface PlacedBuilding {
  id: string;
  typeId: string;
  gx: number;
  gz: number;
  rot: VillageRot;
  by?: string;
}

export interface VillageDocument {
  v: 1;
  name: string;
  mode: BuildMode;
  stars: number;
  allowGuestsBuild: boolean;
  items: PlacedBuilding[];
  rev: number;
}

export const VILLAGE_STORAGE_KEY = 'brett-und-blatt:welt:brezelbach-3d:v1';
export const DEFAULT_VILLAGE_SPAWN: Vec3 = [1, 0.2, 7.2];

export function createStarterVillage(mode: BuildMode = 'kreativ', stars = 24): VillageDocument {
  return {
    v: 1,
    name: 'Mein Mutschelland',
    mode,
    stars: Math.max(0, Math.trunc(stars)),
    allowGuestsBuild: false,
    items: STARTER_VILLAGE_ITEMS.map((item) => ({ ...item })),
    rev: 1,
  };
}

export function cloneVillage(doc: VillageDocument): VillageDocument {
  return {
    v: 1,
    name: doc.name,
    mode: doc.mode,
    stars: doc.stars,
    allowGuestsBuild: doc.allowGuestsBuild,
    items: doc.items.map((item) => ({ ...item })),
    rev: doc.rev,
  };
}

/** Ermittelt rein lesend die durch 2D-Brezelbach freigeschalteten 3D-Bauwerke. */
export function computeBrezelbachUnlocks(brezelbachBuildings?: Readonly<Record<string, number>>): Set<string> {
  const unlocked = new Set<string>();
  if (!brezelbachBuildings) return unlocked;
  for (const spec of BREZEL3D_CATALOG) {
    if (!spec.brezelbachUnlock) continue;
    const count = brezelbachBuildings[spec.brezelbachUnlock] ?? 0;
    if (typeof count === 'number' && count > 0) unlocked.add(spec.id);
  }
  return unlocked;
}

/**
 * Klassen-Dorf (#1749): In einem Klassen-Raum schalten die Werte der Klassenkarte die großen Bauwerke frei. Der Wert ist
 * Stempel plus fünf je Bewohner, zusammengezählt über alle Mitglieder; es zählen nur Summen, nie Werte je Kind.
 */
export const CLASS_UNLOCK_SCORE: Readonly<Record<string, number>> = {
  'pretzel-shop': 20,
  mill: 60,
  tavern: 120,
  'market-stall': 200,
  'castle-kitchen': 300,
  'royal-bakery': 500,
};

/** Wert der Klasse aus der Summe ihrer Stempel und Bewohner. */
export const classVillageScore = (stamps: number, residents: number): number => Math.max(0, Math.floor(stamps)) + 5 * Math.max(0, Math.floor(residents));

/** Welche 3D-Bauwerke die Klasse mit diesem Wert freischaltet (rein lesend). */
export function computeClassUnlocks(score: number): Set<string> {
  const unlocked = new Set<string>();
  for (const spec of BREZEL3D_CATALOG) {
    const need = spec.brezelbachUnlock ? CLASS_UNLOCK_SCORE[spec.brezelbachUnlock] : undefined;
    if (need !== undefined && score >= need) unlocked.add(spec.id);
  }
  return unlocked;
}

export function effectiveBuildCost(
  spec: Pick<BuildingCatalogSpec, 'id' | 'cost'>,
  mode: BuildMode,
  unlockedIds: ReadonlySet<string> = new Set(),
): number {
  if (mode === 'kreativ') return 0;
  if (unlockedIds.has(spec.id)) return 0;
  return Math.max(0, spec.cost);
}

export function hasBuildPermission(
  doc: Pick<VillageDocument, 'allowGuestsBuild'>,
  actorId: string,
  hostId: string | null,
): boolean {
  if (!hostId || actorId === hostId) return true;
  return doc.allowGuestsBuild;
}

export function canPlaceBuilding(
  items: readonly PlacedBuilding[],
  typeId: string,
  gx: number,
  gz: number,
  rot: VillageRot,
  ignoreId?: string,
  area?: number,
): { ok: true; spec: BuildingCatalogSpec } | { ok: false; reason: string } {
  const spec = buildingSpecById(typeId);
  if (!spec) return { ok: false, reason: 'unbekanntes Bauwerk' };
  if (!Number.isInteger(gx) || !Number.isInteger(gz)) return { ok: false, reason: 'ungueltiges Feld' };
  const [effW, effD] = effectiveFootprint(spec, rot);
  if (gx < 0 || gz < 0 || gx + effW > ISLAND_GRID_SIZE || gz + effD > ISLAND_GRID_SIZE) {
    return { ok: false, reason: 'ausserhalb der Insel' };
  }
  if (area !== undefined && !insideBuildArea(gx, gz, effW, effD, area)) {
    return { ok: false, reason: 'Dieses Land ist noch nicht bebaubar – es wächst mit dem Stadtrecht.' };
  }
  if (!ignoreId && items.length >= MAX_PLACED_ITEMS) {
    return { ok: false, reason: 'Baulimit erreicht' };
  }

  const occupied = new Set<string>();
  for (const existing of items) {
    if (existing.id === ignoreId) continue;
    const existingSpec = buildingSpecById(existing.typeId);
    if (!existingSpec) continue;
    for (const [cx, cz] of cellsOfPlacement(existing.gx, existing.gz, existingSpec, existing.rot)) {
      occupied.add(`${cx},${cz}`);
    }
  }

  for (const [cx, cz] of cellsOfPlacement(gx, gz, spec, rot)) {
    if (occupied.has(`${cx},${cz}`)) return { ok: false, reason: 'Feld ist bereits belegt' };
  }

  return { ok: true, spec };
}

export function generatePlacedId(doc: VillageDocument, actorId = 'lokal'): string {
  const used = new Set(doc.items.map((i) => i.id));
  const cleanActor = actorId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'b';
  let seq = doc.rev + doc.items.length + 1;
  while (used.has(`${cleanActor}-${seq}`)) seq += 1;
  return `${cleanActor}-${seq}`;
}

export interface PlaceBuildingParams {
  id?: string;
  typeId: string;
  gx: number;
  gz: number;
  rot?: VillageRot;
  actorId?: string;
  hostId?: string | null;
  unlockedIds?: ReadonlySet<string>;
  bypassCost?: boolean;
  /** Kantenlänge des bebaubaren Quadrats (`buildAreaForStage`); ohne Angabe die ganze Insel. */
  area?: number;
}

export function placeBuilding(
  doc: VillageDocument,
  params: PlaceBuildingParams,
): { ok: true; doc: VillageDocument; item: PlacedBuilding } | { ok: false; reason: string } {
  const actorId = params.actorId ?? 'lokal';
  const hostId = params.hostId ?? null;
  if (!hasBuildPermission(doc, actorId, hostId)) {
    return { ok: false, reason: 'Nur die Tischleitung darf bauen.' };
  }
  const rot = normalizeRot(params.rot ?? 0);
  const fit = canPlaceBuilding(doc.items, params.typeId, params.gx, params.gz, rot, undefined, params.area);
  if (!fit.ok) return fit;

  const cost = params.bypassCost ? 0 : effectiveBuildCost(fit.spec, doc.mode, params.unlockedIds);
  if (doc.stars < cost) {
    return { ok: false, reason: `Es fehlen Sterne (${cost} benötigt).` };
  }

  const nextId = params.id && !doc.items.some((i) => i.id === params.id) ? params.id : generatePlacedId(doc, actorId);
  const item: PlacedBuilding = {
    id: nextId,
    typeId: fit.spec.id,
    gx: params.gx,
    gz: params.gz,
    rot,
    ...(actorId !== 'lokal' ? { by: actorId } : {}),
  };

  return {
    ok: true,
    item,
    doc: {
      ...doc,
      stars: doc.stars - cost,
      items: [...doc.items, item],
      rev: doc.rev + 1,
    },
  };
}

export function rotateBuilding(
  doc: VillageDocument,
  id: string,
  nextRot?: VillageRot,
  actorId = 'lokal',
  hostId: string | null = null,
): { ok: true; doc: VillageDocument; item: PlacedBuilding } | { ok: false; reason: string } {
  if (!hasBuildPermission(doc, actorId, hostId)) {
    return { ok: false, reason: 'Nur die Tischleitung darf drehen.' };
  }
  const idx = doc.items.findIndex((i) => i.id === id);
  if (idx < 0) return { ok: false, reason: 'Objekt nicht gefunden.' };
  const target = doc.items[idx]!;
  const rot = normalizeRot(nextRot ?? target.rot + 1);
  if (rot === target.rot) return { ok: false, reason: 'Drehung unverändert.' };
  const fit = canPlaceBuilding(doc.items, target.typeId, target.gx, target.gz, rot, target.id);
  if (!fit.ok) return fit;

  const updated: PlacedBuilding = { ...target, rot };
  const items = doc.items.slice();
  items[idx] = updated;
  return {
    ok: true,
    item: updated,
    doc: { ...doc, items, rev: doc.rev + 1 },
  };
}

export function moveBuilding(
  doc: VillageDocument,
  id: string,
  gx: number,
  gz: number,
  rot?: VillageRot,
  actorId = 'lokal',
  hostId: string | null = null,
  area?: number,
): { ok: true; doc: VillageDocument; item: PlacedBuilding } | { ok: false; reason: string } {
  if (!hasBuildPermission(doc, actorId, hostId)) {
    return { ok: false, reason: 'Nur die Tischleitung darf versetzen.' };
  }
  const idx = doc.items.findIndex((i) => i.id === id);
  if (idx < 0) return { ok: false, reason: 'Objekt nicht gefunden.' };
  const target = doc.items[idx]!;
  const targetRot = normalizeRot(rot ?? target.rot);
  if (target.gx === gx && target.gz === gz && target.rot === targetRot) {
    return { ok: false, reason: 'Position unverändert.' };
  }
  const fit = canPlaceBuilding(doc.items, target.typeId, gx, gz, targetRot, target.id, area);
  if (!fit.ok) return fit;

  const updated: PlacedBuilding = { ...target, gx, gz, rot: targetRot };
  const items = doc.items.slice();
  items[idx] = updated;
  return {
    ok: true,
    item: updated,
    doc: { ...doc, items, rev: doc.rev + 1 },
  };
}

export function removeBuilding(
  doc: VillageDocument,
  id: string,
  actorId = 'lokal',
  hostId: string | null = null,
  unlockedIds: ReadonlySet<string> = new Set(),
  bypassRefund = false,
): { ok: true; doc: VillageDocument; removed: PlacedBuilding } | { ok: false; reason: string } {
  if (!hasBuildPermission(doc, actorId, hostId)) {
    return { ok: false, reason: 'Nur die Tischleitung darf abreißen.' };
  }
  const idx = doc.items.findIndex((i) => i.id === id);
  if (idx < 0) return { ok: false, reason: 'Objekt nicht gefunden.' };
  const removed = doc.items[idx]!;
  const spec = buildingSpecById(removed.typeId);
  const refund =
    bypassRefund || !spec ? 0 : effectiveBuildCost(spec, doc.mode, unlockedIds);

  const items = doc.items.filter((i) => i.id !== id);
  return {
    ok: true,
    removed,
    doc: {
      ...doc,
      stars: doc.stars + refund,
      items,
      rev: doc.rev + 1,
    },
  };
}

export function grantVillageStars(doc: VillageDocument, amount: number): VillageDocument {
  const delta = Math.max(0, Math.trunc(amount));
  if (delta <= 0) return doc;
  return {
    ...doc,
    stars: Math.min(999, doc.stars + delta),
    rev: doc.rev + 1,
  };
}

function appendBpAt(out: VoxelBox[], bp: VoxelBlueprint, offset: Vec3): void {
  for (const box of bp.boxes) {
    out.push({
      ...box,
      at: [offset[0] + box.at[0], offset[1] + box.at[1], offset[2] + box.at[2]],
    });
  }
}

/**
 * Baut die z-fighting-freie 32×32 m-Inselplatte inkl. Strand-Felsen und Randbäumen (1 Draw Call). Mit `kenney` bleibt die
 * Platte als Erdkörper (Höhe, Kollision und Rand wie zuvor), die Wiese, Randbäume und Strandsteine kommen dann als
 * Kenney-Modelle darüber (`kenneyGelaende`).
 */
export function buildIslandTerrainBoxes(kenney = false): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  if (kenney) {
    // Erdkörper, Oberkante knapp unter y = 0 (die Kenney-Wiese liegt bei y = 0).
    boxes.push({ at: [0, -0.62, 0], size: [34, 1.2, 34], color: '#8a6a45', outline: false });
  } else {
    const main = voxelPlatform({
      id: 'b3d-island-main',
      width: 34,
      height: 1.2,
      depth: 34,
      theme: 'wiese',
      origin: 'center',
    });
    // Oberkante exakt auf y = 0 (Zentrum bei -0.6).
    appendBpAt(boxes, main, [0, -0.6, 0]);
  }

  // Sandbank-Sockel tiefer darunter (Oberkante y = -0.35), schließt nahtlos ohne koplanare XZ-Überlappung an.
  boxes.push({ at: [0, -1.0, 0], size: [37.6, 1.3, 37.6], color: '#d7c192' });
  // Weites Wasserbett (Oberkante y = -1.25).
  boxes.push({ at: [0, -1.5, 0], size: [64, 0.5, 64], color: '#4d98bd', outline: false });

  if (kenney) return boxes;
  // Vier Rand-Bäume/Felsen auf den Ecken des Uferrands (y = -0.35), außerhalb des 16×16 Baurasters.
  appendBpAt(boxes, voxelTree({ style: 'tanne', height: 3.4, seed: 'b3d-eck-nw' }), [-17.8, -0.35, -17.8]);
  appendBpAt(boxes, voxelTree({ style: 'laube', height: 3.2, seed: 'b3d-eck-no' }), [17.8, -0.35, -17.8]);
  appendBpAt(boxes, voxelRock({ style: 'stapel', size: 1.4, seed: 'b3d-rock-sw' }), [-17.8, -0.35, 17.8]);
  appendBpAt(boxes, voxelRock({ style: 'rund', size: 1.3, seed: 'b3d-rock-so' }), [17.8, -0.35, 17.8]);
  return boxes;
}

/** Erstellt die statischen Rapier-Collider für Insel und alle nicht-begehbaren Gebäude. */
export function buildVillageColliders(items: readonly PlacedBuilding[]): WorldStaticColliderSpec[] {
  const colliders: WorldStaticColliderSpec[] = [
    {
      id: 'b3d-island-floor',
      kind: 'cuboid',
      position: [0, -0.6, 0],
      half: [17, 0.6, 17],
    },
  ];

  for (const item of items) {
    const spec = buildingSpecById(item.typeId);
    if (!spec || spec.walkable) continue;
    const [effW, effD] = effectiveFootprint(spec, item.rot);
    const [cx, cz] = gridToWorldCenter(item.gx, item.gz, spec, item.rot);
    const hx = Math.max(0.32, effW * TILE_SIZE * 0.36);
    const hz = Math.max(0.32, effD * TILE_SIZE * 0.36);
    const hy = Math.max(0.35, spec.heightMeters * 0.5);
    colliders.push({
      id: `b3d-col-${item.id}`,
      kind: 'cuboid',
      position: [cx, hy, cz],
      half: [hx, hy, hz],
    });
  }

  return colliders;
}

/** Prüft, ob eine Weltposition (x, z) von einem festen Bauwerk überdeckt ist und findet ggf. ein freies Feld. */
export function findSafePlayerSpot(items: readonly PlacedBuilding[], currentPos: Vec3): Vec3 {
  // Der Erlebnisstreifen liegt außerhalb des Bauplatzes: dort steht nie ein Gebäude im Weg.
  if (isOnErlebnisStrip(currentPos[0], currentPos[2]) && currentPos[1] >= -0.2) {
    return [currentPos[0], Math.max(0.05, currentPos[1]), currentPos[2]];
  }
  const blocked = new Set<string>();
  for (const item of items) {
    const spec = buildingSpecById(item.typeId);
    if (!spec || spec.walkable) continue;
    for (const [cx, cz] of cellsOfPlacement(item.gx, item.gz, spec, item.rot)) {
      blocked.add(`${cx},${cz}`);
    }
  }
  const gx = Math.max(0, Math.min(ISLAND_GRID_SIZE - 1, Math.floor(currentPos[0] / TILE_SIZE + ISLAND_GRID_SIZE * 0.5)));
  const gz = Math.max(0, Math.min(ISLAND_GRID_SIZE - 1, Math.floor(currentPos[2] / TILE_SIZE + ISLAND_GRID_SIZE * 0.5)));
  const onIsland =
    Math.abs(currentPos[0]) <= ISLAND_HALF_SPAN - 0.5 &&
    Math.abs(currentPos[2]) <= ISLAND_HALF_SPAN - 0.5 &&
    currentPos[1] >= -0.2;
  if (onIsland && !blocked.has(`${gx},${gz}`)) {
    return [currentPos[0], Math.max(0.05, currentPos[1]), currentPos[2]];
  }
  // Nächstes freies Feld suchen.
  for (let radius = 1; radius <= ISLAND_GRID_SIZE; radius += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < 0 || nx >= ISLAND_GRID_SIZE || nz < 0 || nz >= ISLAND_GRID_SIZE) continue;
        if (blocked.has(`${nx},${nz}`)) continue;
        return [
          (nx + 0.5 - ISLAND_GRID_SIZE * 0.5) * TILE_SIZE,
          0.15,
          (nz + 0.5 - ISLAND_GRID_SIZE * 0.5) * TILE_SIZE,
        ];
      }
    }
  }
  return DEFAULT_VILLAGE_SPAWN;
}

/** Sucht das erste platzierte Gebäude auf dem Rasterfeld `(gx, gz)`. */
export function findBuildingAtCell(
  items: readonly PlacedBuilding[],
  gx: number,
  gz: number,
): PlacedBuilding | null {
  // Nicht-begehbare Gebäude vor Wegen bevorzugen, falls mehrere je nach Legacy existieren.
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i]!;
      const spec = buildingSpecById(item.typeId);
      if (!spec) continue;
      if (pass === 0 && spec.walkable) continue;
      for (const [cx, cz] of cellsOfPlacement(item.gx, item.gz, spec, item.rot)) {
        if (cx === gx && cz === gz) return item;
      }
    }
  }
  return null;
}

/** Kompaktes Speicherformat für `localStorage` & Pass (`<= MAX_WORLD_CHARS`). */
interface CompactVillageWire {
  v: 1;
  n?: string;
  m: BuildMode;
  s: number;
  g?: 1;
  r: number;
  b: [string, string, number, number, VillageRot][];
}

export function serializeVillage(doc: VillageDocument): string {
  const wire: CompactVillageWire = {
    v: 1,
    ...(doc.name && doc.name !== 'Mein Mutschelland' ? { n: doc.name.slice(0, 40) } : {}),
    m: doc.mode,
    s: Math.max(0, Math.trunc(doc.stars)),
    ...(doc.allowGuestsBuild ? { g: 1 } : {}),
    r: Math.max(1, Math.trunc(doc.rev)),
    b: doc.items.slice(0, MAX_PLACED_ITEMS).map((it) => [it.id, it.typeId, it.gx, it.gz, it.rot]),
  };
  let encoded = JSON.stringify(wire);
  if (encoded.length > MAX_WORLD_CHARS) {
    while (wire.b.length > 0 && encoded.length > MAX_WORLD_CHARS) {
      wire.b.pop();
      encoded = JSON.stringify(wire);
    }
  }
  return encoded;
}

export function parseVillage(raw: string | null | undefined): VillageDocument | null {
  if (!raw || typeof raw !== 'string' || raw.length > MAX_WORLD_CHARS * 2) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;

  // Unterstützt kompaktes Drahtformat (`b`) sowie ausgeschriebene `VillageDocument`-Objekte (`items`).
  if (obj.v !== 1) return null;

  const mode: BuildMode = obj.m === 'baukasse' || obj.mode === 'baukasse' ? 'baukasse' : 'kreativ';
  const rawStars = typeof obj.s === 'number' ? obj.s : typeof obj.stars === 'number' ? obj.stars : 24;
  const stars = Number.isFinite(rawStars) && rawStars >= 0 ? Math.min(999, Math.trunc(rawStars)) : 24;
  const allowGuestsBuild = obj.g === 1 || obj.allowGuestsBuild === true;
  const rawRev = typeof obj.r === 'number' ? obj.r : typeof obj.rev === 'number' ? obj.rev : 1;
  const rev = Number.isFinite(rawRev) && rawRev >= 1 ? Math.trunc(rawRev) : 1;
  const nameRaw = typeof obj.n === 'string' ? obj.n : typeof obj.name === 'string' ? obj.name : 'Mein Mutschelland';
  const name = nameRaw.trim().slice(0, 40) || 'Mein Mutschelland';

  const sanitized: PlacedBuilding[] = [];
  const usedIds = new Set<string>();
  const sourceList = Array.isArray(obj.b) ? obj.b : Array.isArray(obj.items) ? obj.items : null;
  if (!sourceList) return null;

  for (let i = 0; i < sourceList.length && sanitized.length < MAX_PLACED_ITEMS; i += 1) {
    const entry = sourceList[i];
    let id: string;
    let typeId: string;
    let gx: number;
    let gz: number;
    let rot: VillageRot;
    if (Array.isArray(entry) && entry.length >= 5) {
      id = String(entry[0] ?? '').slice(0, 32);
      typeId = String(entry[1] ?? '');
      gx = Number(entry[2]);
      gz = Number(entry[3]);
      rot = normalizeRot(Number(entry[4]));
    } else if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      id = typeof rec.id === 'string' ? rec.id.slice(0, 32) : `m-${i}`;
      typeId = typeof rec.typeId === 'string' ? rec.typeId : '';
      gx = Number(rec.gx);
      gz = Number(rec.gz);
      rot = normalizeRot(Number(rec.rot ?? 0));
    } else {
      continue;
    }

    if (!id || usedIds.has(id)) id = `m-${i + 1}`;
    const fit = canPlaceBuilding(sanitized, typeId, gx, gz, rot);
    if (!fit.ok) continue;
    usedIds.add(id);
    sanitized.push({ id, typeId, gx, gz, rot });
  }

  return { v: 1, name, mode, stars, allowGuestsBuild, items: sanitized, rev };
}
