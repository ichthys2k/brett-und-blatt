import { FIXED_STEP } from '@brett-und-blatt/physik3d/character';
import {
  BLOCK_AIR,
  BLOCK_STONE,
  CHUNK_SIZE,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  PLACEABLE_VOXEL_BLOCKS,
  VOXEL_MAX_Y,
  VoxelWorldGrid,
  WORLD_CAMERA_MODES,
  chunkKey,
  createFigureAnimState,
  createVoxelCharacterState,
  emptyWorldInput,
  enumerateChunkCoords,
  generateVoxelChunk,
  raycastVoxel,
  stepFigureAnim,
  stepVoxelMotion,
  terrainForSeed,
  worldToChunkCoord,
  wouldBlockOverlapPlayer,
  type ChunkCoord,
  type ChunkData,
  type FigureAnimState,
  type Vec3,
  type VoxelCharacterState,
  type VoxelDeltaTuple,
  type WorldCameraMode,
  type WorldContext,
  type WorldContextObject,
  type WorldInput,
  type WorldModule,
} from '@brett-und-blatt/welt3d/light';
import { meta } from './meta';
import { applyKloetzchenEvent, type KloetzchenNetEvent } from './net';
import {
  DEFAULT_KLOETZCHEN_SEED,
  createStarterKloetzchenDoc,
  type KloetzchenDocument,
} from './storage';

/*
 * Reines `WorldModule` für „Klötzchenland“ (#1611, W8 #1620):
 * deterministische Voxel-Simulation für `worldContractChecks` & `window.__worldContext`.
 * Strikt frei von `three`, Rapier, React und DOM.
 */

export interface KloetzchenPlayerState {
  id: string;
  seat: number;
  character: VoxelCharacterState;
  yaw: number;
  pitch: number;
  selectedSlot: number;
  anim: FigureAnimState;
}

export interface KloetzchenState {
  tick: number;
  elapsedMs: number;
  camera: WorldCameraMode;
  doc: KloetzchenDocument;
  players: KloetzchenPlayerState[];
}

export type KloetzchenSnapshot = KloetzchenState;

const baseChunksCache = new Map<string, Map<string, ChunkData>>();

function getCachedBaseChunks(seed: string): Map<string, ChunkData> {
  const existing = baseChunksCache.get(seed);
  if (existing) return existing;
  if (baseChunksCache.size >= 8) {
    const firstKey = baseChunksCache.keys().next().value;
    if (firstKey !== undefined) baseChunksCache.delete(firstKey);
  }
  const map = new Map<string, ChunkData>();
  for (const coord of enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS)) {
    map.set(chunkKey(coord), generateVoxelChunk(coord, seed));
  }
  baseChunksCache.set(seed, map);
  return map;
}

function buildDeltaOverlay(deltas: readonly VoxelDeltaTuple[]): Map<string, number> {
  const overlay = new Map<string, number>();
  for (const d of deltas) {
    overlay.set(`${d[0]},${d[1]},${d[2]}:${d[3]}`, d[4]);
  }
  return overlay;
}

function makeBlockLookup(
  baseChunks: Map<string, ChunkData>,
  overlay: Map<string, number>,
  seed?: string,
): (wx: number, wy: number, wz: number) => number {
  // Feste Karte (Dorf Brezelbach): Grundblock kommt aus der Landschaft, nicht aus den Standard-Chunks
  const fixed = terrainForSeed(seed);
  if (fixed) {
    return (wx: number, wy: number, wz: number) => {
      const { coord, idx } = worldToChunkCoord(wx, wy, wz);
      const over = overlay.get(`${chunkKey(coord)}:${idx}`);
      return over !== undefined ? over : fixed.blockAt(wx, wy, wz);
    };
  }
  return (wx: number, wy: number, wz: number) => {
    const { coord, idx } = worldToChunkCoord(wx, wy, wz);
    const key = chunkKey(coord);
    const base = baseChunks.get(key);
    if (!base) {
      return wy < DEFAULT_VOXEL_WORLD_BOUNDS.minCy * CHUNK_SIZE ||
        wx < DEFAULT_VOXEL_WORLD_BOUNDS.minCx * CHUNK_SIZE ||
        wx >= (DEFAULT_VOXEL_WORLD_BOUNDS.maxCx + 1) * CHUNK_SIZE ||
        wz < DEFAULT_VOXEL_WORLD_BOUNDS.minCz * CHUNK_SIZE ||
        wz >= (DEFAULT_VOXEL_WORLD_BOUNDS.maxCz + 1) * CHUNK_SIZE
        ? BLOCK_STONE
        : BLOCK_AIR;
    }
    const over = overlay.get(`${key}:${idx}`);
    return over !== undefined ? over : base.blocks[idx]!;
  };
}

function findSpawnFromLookup(getBlock: (wx: number, wy: number, wz: number) => number, cx = 8, cz = 8): Vec3 {
  for (let radius = 0; radius <= 10; radius += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const x = cx + dx;
        const z = cz + dz;
        if (
          x < DEFAULT_VOXEL_WORLD_BOUNDS.minCx * CHUNK_SIZE ||
          x >= (DEFAULT_VOXEL_WORLD_BOUNDS.maxCx + 1) * CHUNK_SIZE ||
          z < DEFAULT_VOXEL_WORLD_BOUNDS.minCz * CHUNK_SIZE ||
          z >= (DEFAULT_VOXEL_WORLD_BOUNDS.maxCz + 1) * CHUNK_SIZE
        ) {
          continue;
        }
        for (let y = VOXEL_MAX_Y - 3; y >= 1; y -= 1) {
          const id = getBlock(x, y, z);
          if (id !== BLOCK_AIR && id !== 8) {
            if (getBlock(x, y + 1, z) === BLOCK_AIR && getBlock(x, y + 2, z) === BLOCK_AIR) {
              return [x + 0.5, y + 1, z + 0.5];
            }
          }
        }
      }
    }
  }
  return [8.5, 11, 8.5];
}

function parseCamera(raw: unknown): WorldCameraMode {
  return typeof raw === 'string' && (WORLD_CAMERA_MODES as readonly string[]).includes(raw)
    ? (raw as WorldCameraMode)
    : 'first';
}

function clonePlayer(p: KloetzchenPlayerState): KloetzchenPlayerState {
  return {
    id: p.id,
    seat: p.seat,
    character: {
      pos: [p.character.pos[0], p.character.pos[1], p.character.pos[2]],
      vel: [p.character.vel[0], p.character.vel[1], p.character.vel[2]],
      grounded: p.character.grounded,
      inWater: p.character.inWater,
      coyoteTimer: p.character.coyoteTimer,
      jumpBufferTimer: p.character.jumpBufferTimer,
      // Bewegungszustand (Hecht, Wand, Kante, Leiter, Stolpern) ist reines JSON; tiefe Kopie
      ...(p.character.motion ? { motion: JSON.parse(JSON.stringify(p.character.motion)) } : {}),
    },
    yaw: p.yaw,
    pitch: p.pitch,
    selectedSlot: p.selectedSlot,
    anim: { ...p.anim },
  };
}

export function lookDirectionFromYawPitch(yaw: number, pitch: number): Vec3 {
  const cosP = Math.cos(pitch);
  return [-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP];
}

export function computeTargetBlockForPlayer(
  pos: Vec3,
  yaw: number,
  pitch: number,
  getBlock: (wx: number, wy: number, wz: number) => number,
  maxDistance = 6,
) {
  const origin: Vec3 = [pos[0], pos[1] + 1.5, pos[2]];
  const dir = lookDirectionFromYawPitch(yaw, pitch);
  return raycastVoxel(origin, dir, maxDistance, getBlock, false);
}

export function tryInteractVoxelAtPlayer(
  grid: VoxelWorldGrid,
  pos: Vec3,
  yaw: number,
  pitch: number,
  mode: 'break' | 'place',
  blockId: number,
): { delta: VoxelDeltaTuple; dirty: ChunkCoord[] } | null {
  const hit = computeTargetBlockForPlayer(pos, yaw, pitch, (wx, wy, wz) => grid.getBlock(wx, wy, wz));
  if (mode === 'break') {
    if (!hit) return null;
    const [bx, by, bz] = hit.blockPos;
    return grid.setBlock(bx, by, bz, BLOCK_AIR);
  }

  let target: readonly [number, number, number] | null = hit ? hit.placePos : null;
  if (!target) {
    const fwdX = Math.floor(pos[0] - Math.sin(yaw) * 2.2);
    const fwdZ = Math.floor(pos[2] - Math.cos(yaw) * 2.2);
    const fwdY = Math.max(1, Math.min(VOXEL_MAX_Y - 2, Math.floor(pos[1])));
    if (grid.getBlock(fwdX, fwdY, fwdZ) === BLOCK_AIR) {
      target = [fwdX, fwdY, fwdZ];
    }
  }
  if (!target) return null;
  const [px, py, pz] = target;
  if (wouldBlockOverlapPlayer(px, py, pz, pos)) return null;
  if (grid.getBlock(px, py, pz) !== BLOCK_AIR) return null;
  return grid.setBlock(px, py, pz, blockId);
}

function tryInteractLookup(
  getBlock: (wx: number, wy: number, wz: number) => number,
  pos: Vec3,
  yaw: number,
  pitch: number,
  mode: 'break' | 'place',
  blockId: number,
): VoxelDeltaTuple | null {
  const hit = computeTargetBlockForPlayer(pos, yaw, pitch, getBlock);
  let target: readonly [number, number, number] | null = null;
  let nextBlock = BLOCK_AIR;

  if (mode === 'break') {
    if (!hit) return null;
    target = hit.blockPos;
    nextBlock = BLOCK_AIR;
  } else {
    target = hit ? hit.placePos : null;
    if (!target) {
      const fwdX = Math.floor(pos[0] - Math.sin(yaw) * 2.2);
      const fwdZ = Math.floor(pos[2] - Math.cos(yaw) * 2.2);
      const fwdY = Math.max(1, Math.min(VOXEL_MAX_Y - 2, Math.floor(pos[1])));
      if (getBlock(fwdX, fwdY, fwdZ) === BLOCK_AIR) {
        target = [fwdX, fwdY, fwdZ];
      }
    }
    if (!target) return null;
    if (wouldBlockOverlapPlayer(target[0], target[1], target[2], pos)) return null;
    if (getBlock(target[0], target[1], target[2]) !== BLOCK_AIR) return null;
    nextBlock = blockId;
  }

  const [tx, ty, tz] = target;
  if (
    ty <= 0 ||
    ty >= VOXEL_MAX_Y ||
    tx < DEFAULT_VOXEL_WORLD_BOUNDS.minCx * CHUNK_SIZE ||
    tx >= (DEFAULT_VOXEL_WORLD_BOUNDS.maxCx + 1) * CHUNK_SIZE ||
    tz < DEFAULT_VOXEL_WORLD_BOUNDS.minCz * CHUNK_SIZE ||
    tz >= (DEFAULT_VOXEL_WORLD_BOUNDS.maxCz + 1) * CHUNK_SIZE
  ) {
    return null;
  }
  const { coord, idx } = worldToChunkCoord(tx, ty, tz);
  return [coord[0], coord[1], coord[2], idx, nextBlock];
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export function buildKloetzchenContext(
  state: Pick<KloetzchenState, 'tick' | 'camera' | 'doc'>,
  player: { pos: Vec3; vel: Vec3; clip: string; grounded: boolean },
  metrics?: WorldContext['metrics'],
  worldId: string = meta.id,
): WorldContext {
  const px = player.pos[0];
  const py = player.pos[1];
  const pz = player.pos[2];

  const nearbyObjects: WorldContextObject[] = state.doc.deltas
    .map((d, idx) => {
      const bx = d[0] * CHUNK_SIZE + (d[3] & 15) + 0.5;
      const by = d[1] * CHUNK_SIZE + ((d[3] >> 8) & 15) + 0.5;
      const bz = d[2] * CHUNK_SIZE + ((d[3] >> 4) & 15) + 0.5;
      const dist = Math.hypot(bx - px, by - py, bz - pz);
      return {
        id: `delta-${idx}-${d[0]}_${d[1]}_${d[2]}_${d[3]}`,
        kind: 'building' as const,
        pos: [r3(bx), r3(by), r3(bz)] as Vec3,
        dist: r3(dist),
      };
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 14);

  return {
    worldId,
    camera: state.camera,
    tick: state.tick,
    player: {
      pos: [r3(player.pos[0]), r3(player.pos[1]), r3(player.pos[2])],
      vel: [r3(player.vel[0]), r3(player.vel[1]), r3(player.vel[2])],
      grounded: player.grounded,
      clip: player.clip,
      score: state.doc.deltas.length,
    },
    nearbyObjects,
    ...(metrics ? { metrics } : {}),
  };
}

export const worldModule: WorldModule<KloetzchenState, KloetzchenNetEvent, KloetzchenSnapshot> = {
  info: meta,

  setup(seats, options, seed) {
    const cleanSeed = typeof seed === 'string' && seed.trim().length > 0 ? seed.trim() : DEFAULT_KLOETZCHEN_SEED;
    const doc = createStarterKloetzchenDoc(cleanSeed);
    const baseChunks = terrainForSeed(doc.seed) ? new Map<string, ChunkData>() : getCachedBaseChunks(doc.seed);
    const getBlock = makeBlockLookup(baseChunks, new Map(), doc.seed);
    const spawnXZ = terrainForSeed(doc.seed)?.spawn ?? ([8, 8] as const);
    const spawn = findSpawnFromLookup(getBlock, spawnXZ[0], spawnXZ[1]);
    const camera = parseCamera(options.camera);
    const count = Math.max(meta.players.min, Math.min(meta.players.max, Math.trunc(seats)));

    const players: KloetzchenPlayerState[] = Array.from({ length: count }, (_, idx) => {
      const offsetX = idx === 0 ? 0 : Math.cos((idx / count) * Math.PI * 2) * 2.2;
      const offsetZ = idx === 0 ? 0 : Math.sin((idx / count) * Math.PI * 2) * 2.2;
      const startPos: Vec3 = [spawn[0] + offsetX, spawn[1], spawn[2] + offsetZ];
      return {
        id: `p${idx}`,
        seat: idx,
        character: createVoxelCharacterState(startPos),
        yaw: 0,
        pitch: -0.22,
        selectedSlot: 0,
        anim: createFigureAnimState('person', idx + 11),
      };
    });

    return {
      tick: 0,
      elapsedMs: 0,
      camera,
      doc,
      players,
    };
  },

  step(prev, inputs, dt) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    let doc = prev.doc;
    const baseChunks = terrainForSeed(doc.seed) ? new Map<string, ChunkData>() : getCachedBaseChunks(doc.seed);
    const overlay = buildDeltaOverlay(doc.deltas);
    const getBlock = makeBlockLookup(baseChunks, overlay, doc.seed);
    const events: KloetzchenNetEvent[] = [];
    const nextPlayers: KloetzchenPlayerState[] = [];

    for (let i = 0; i < prev.players.length; i += 1) {
      const prevP = prev.players[i]!;
      const rawIn: WorldInput = inputs.get(prevP.id) ?? emptyWorldInput();
      const yaw = prevP.yaw + rawIn.lookDelta[0];
      const pitch = Math.max(-1.35, Math.min(1.35, prevP.pitch + rawIn.lookDelta[1]));

      // Feste Teilschritte von höchstens 1/60 s (Welten M7): gleiche Bewegung wie in der Bühne, Flanken nur im ersten.
      const subSteps = Math.max(1, Math.ceil(safeDt / FIXED_STEP - 1e-6));
      let character = prevP.character;
      for (let k = 0; k < subSteps; k += 1) {
        const stepInput = k === 0 ? rawIn : { ...rawIn, jumpPressed: false, actionPressed: false };
        character = stepVoxelMotion(character, stepInput, yaw, safeDt / subSteps, getBlock).state;
      }

      let action: string | null = null;
      if (rawIn.primaryPressed) {
        action = 'werfen';
        const delta = tryInteractLookup(getBlock, character.pos, yaw, pitch, 'break', BLOCK_AIR);
        if (delta) {
          const ev: KloetzchenNetEvent = { type: 'delta', delta, by: prevP.id, requiresBuildRight: true };
          doc = applyKloetzchenEvent(doc, ev, prev.players[0]?.id ?? null);
          overlay.set(`${delta[0]},${delta[1]},${delta[2]}:${delta[3]}`, delta[4]);
          events.push(ev);
        }
      } else if (rawIn.secondaryPressed) {
        action = 'zeigen';
        const chosen = PLACEABLE_VOXEL_BLOCKS[prevP.selectedSlot % PLACEABLE_VOXEL_BLOCKS.length]!;
        const delta = tryInteractLookup(getBlock, character.pos, yaw, pitch, 'place', chosen.id);
        if (delta) {
          const ev: KloetzchenNetEvent = { type: 'delta', delta, by: prevP.id, requiresBuildRight: true };
          doc = applyKloetzchenEvent(doc, ev, prev.players[0]?.id ?? null);
          overlay.set(`${delta[0]},${delta[1]},${delta[2]}:${delta[3]}`, delta[4]);
          events.push(ev);
        }
      }

      const anim = stepFigureAnim(
        prevP.anim,
        {
          vel: character.vel,
          grounded: character.grounded || character.inWater,
          action,
          reducedMotion: false,
        },
        safeDt * 1000,
      );

      nextPlayers.push({
        id: prevP.id,
        seat: prevP.seat,
        character,
        yaw,
        pitch,
        selectedSlot: prevP.selectedSlot,
        anim,
      });
    }

    return {
      state: {
        tick: prev.tick + 1,
        elapsedMs: prev.elapsedMs + safeDt * 1000,
        camera: prev.camera,
        doc,
        players: nextPlayers,
      },
      events,
    };
  },

  applyRemoteEvent(prev, event) {
    const hostId = prev.players[0]?.id ?? null;
    return {
      ...prev,
      doc: applyKloetzchenEvent(prev.doc, event, hostId),
    };
  },

  snapshot(state) {
    return {
      tick: state.tick,
      elapsedMs: state.elapsedMs,
      camera: state.camera,
      doc: {
        v: 1,
        rev: state.doc.rev,
        seed: state.doc.seed,
        allowGuestsBuild: state.doc.allowGuestsBuild,
        deltas: state.doc.deltas.map((d) => [d[0], d[1], d[2], d[3], d[4]] as const),
      },
      players: state.players.map(clonePlayer),
    };
  },

  restore(snap) {
    return {
      tick: snap.tick,
      elapsedMs: snap.elapsedMs,
      camera: snap.camera,
      doc: {
        v: 1,
        rev: snap.doc.rev,
        seed: snap.doc.seed,
        allowGuestsBuild: snap.doc.allowGuestsBuild,
        deltas: snap.doc.deltas.map((d) => [d[0], d[1], d[2], d[3], d[4]] as const),
      },
      players: snap.players.map(clonePlayer),
    };
  },

  contextOf(state, localPlayerId) {
    const active = state.players.find((p) => p.id === localPlayerId) ?? state.players[0]!;
    return buildKloetzchenContext(state, {
      pos: active.character.pos,
      vel: active.character.vel,
      clip: active.anim.clip,
      grounded: active.character.grounded,
    });
  },
};
