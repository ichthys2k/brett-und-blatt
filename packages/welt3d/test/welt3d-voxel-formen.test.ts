import {
  BLOCK_AIR,
  BLOCK_FALLTUER_HOLZ,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_STONE,
  BLOCK_TREPPE_PLANKEN,
  BLOCK_TUER_HOLZ,
  BLOCK_ZAUNTOR_HOLZ,
  BLOCK_ZAUN_HOLZ,
  CHUNK_VOLUME,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  FENCE_COLLISION_HEIGHT,
  META_OPEN,
  META_TOP,
  VOXEL_BLOCK_DEFS,
  VoxelWorldGrid,
  buildChunkMeshData,
  chunkIndex,
  facingFromYaw,
  fenceLinks,
  isShapedBlock,
  isUsableBlock,
  lightEmission,
  lightPassCost,
  makeMeta,
  parseVoxelDeltas,
  placementMeta,
  raycastVoxel,
  shapeBoxes,
  shapeCollisionBoxes,
  voxelAabbCollides,
  type ChunkData,
  type VoxelBlockQuery,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

/** Leerer Chunk bei (0, 0, 0) mit Zellen aus `cells` (Kennung, Zustand). */
function chunkWith(cells: readonly (readonly [number, number, number, number, number?])[]): ChunkData {
  const blocks = new Uint8Array(CHUNK_VOLUME);
  const meta = new Uint8Array(CHUNK_VOLUME);
  for (const [x, y, z, id, m] of cells) {
    blocks[chunkIndex(x, y, z)] = id;
    meta[chunkIndex(x, y, z)] = m ?? 0;
  }
  return { coord: [0, 0, 0], blocks, meta, revision: 1 };
}

function query(blocks: Record<string, number>, metas: Record<string, number> = {}): VoxelBlockQuery {
  const q = ((x: number, y: number, z: number) => blocks[`${x},${y},${z}`] ?? BLOCK_AIR) as VoxelBlockQuery;
  q.meta = (x, y, z) => metas[`${x},${y},${z}`] ?? 0;
  return q;
}

const volume = (boxes: readonly { min: readonly number[]; max: readonly number[] }[]) =>
  boxes.reduce((v, b) => v + (b.max[0]! - b.min[0]!) * (b.max[1]! - b.min[1]!) * (b.max[2]! - b.min[2]!), 0);

describe('Blockformen (Welten-Ausbau 3.C, #1843)', () => {
  it('neue Kennungen hängen hinten an, alle Formblöcke lassen Licht durch und leuchten nicht', () => {
    VOXEL_BLOCK_DEFS.forEach((d, i) => expect(d.id).toBe(i));
    const shaped = VOXEL_BLOCK_DEFS.filter((d) => d.shape && d.shape !== 'cube');
    expect(shaped.map((d) => d.id)).toEqual([42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53]);
    for (const d of shaped) {
      expect(d.opaque).toBe(false);
      expect(d.solid).toBe(true);
      expect(isShapedBlock(d.id)).toBe(true);
      expect(lightPassCost(d.id)).toBeGreaterThan(0);
      expect(lightEmission(d.id)).toBe(0);
    }
    expect(VOXEL_BLOCK_DEFS.length).toBeLessThan(256);
    expect([BLOCK_TUER_HOLZ, BLOCK_ZAUNTOR_HOLZ, BLOCK_FALLTUER_HOLZ].every(isUsableBlock)).toBe(true);
    expect(isUsableBlock(BLOCK_ZAUN_HOLZ)).toBe(false);
  });

  it('Teilquader: Halbstufe halb, Treppe drei Viertel, gedreht nach Richtung, Tür dünn', () => {
    expect(volume(shapeBoxes('slab', 0))).toBeCloseTo(0.5);
    expect(shapeBoxes('slab', META_TOP)[0]!.min[1]).toBe(0.5);
    for (const f of [0, 1, 2, 3] as const) expect(volume(shapeBoxes('stairs', makeMeta(f)))).toBeCloseTo(0.75);
    // Treppe nach Osten: hoher Teil im Osten
    const east = shapeBoxes('stairs', makeMeta(1))[1]!;
    expect(east.min).toEqual([0.5, 0.5, 0]);
    expect(east.max).toEqual([1, 1, 1]);
    // kopfüber: oben die volle Hälfte
    expect(shapeBoxes('stairs', makeMeta(0, true))[0]!.min[1]).toBe(0.5);
    const door = shapeBoxes('door', makeMeta(0))[0]!;
    expect(door.max[2] - door.min[2]).toBeCloseTo(3 / 16);
    const doorOpen = shapeBoxes('door', makeMeta(0) | META_OPEN)[0]!;
    expect(doorOpen.max[0] - doorOpen.min[0]).toBeCloseTo(3 / 16);
    expect(shapeBoxes('trapdoor', makeMeta(2, true))[0]!.min[1]).toBeCloseTo(13 / 16);
  });

  it('Zaun verbindet sich mit Zäunen, Toren und festen Würfeln, nicht mit Luft, Glas oder Halbstufen', () => {
    const q = query({ '1,0,0': BLOCK_ZAUN_HOLZ, '-1,0,0': BLOCK_ZAUNTOR_HOLZ, '0,0,1': BLOCK_STONE, '0,0,-1': BLOCK_HALBSTUFE_PLANKEN });
    const links = fenceLinks((dx, dy, dz) => q(dx, dy, dz));
    // Nord (−Z), Ost (+X), Süd (+Z), West (−X)
    expect(links).toEqual([false, true, true, true]);
    const boxes = shapeBoxes('fence', 0, (dx, dy, dz) => q(dx, dy, dz));
    expect(boxes.length).toBe(4); // Pfosten und drei Latten
    expect(shapeBoxes('fence', 0).length).toBe(1);
    const hull = shapeCollisionBoxes('fence', 0, (dx, dy, dz) => q(dx, dy, dz));
    expect(Math.max(...hull.map((b) => b.max[1]))).toBe(FENCE_COLLISION_HEIGHT);
    expect(FENCE_COLLISION_HEIGHT).toBeGreaterThanOrEqual(1.5);
  });

  it('Hülle: offene Tür, offenes Tor und offene Falltür haben keine, geschlossene schon', () => {
    for (const shape of ['door', 'gate', 'trapdoor'] as const) {
      expect(shapeCollisionBoxes(shape, makeMeta(1)).length).toBeGreaterThan(0);
      expect(shapeCollisionBoxes(shape, makeMeta(1) | META_OPEN)).toEqual([]);
    }
    const blocks = { '2,1,0': BLOCK_TUER_HOLZ };
    const closed = query(blocks, { '2,1,0': makeMeta(1) });
    const open = query(blocks, { '2,1,0': makeMeta(1) | META_OPEN });
    // Körper in der Westhälfte der Türzelle (Türblatt bei x 2..2,19)
    const body = [1.9, 1, 0.2, 2.5, 2.65, 0.8] as const;
    expect(voxelAabbCollides(body, closed)).toBe(true);
    expect(voxelAabbCollides(body, open)).toBe(false);
    // Halbstufe unten: über ihr frei, in ihr nicht
    const slab = query({ '0,1,0': BLOCK_HALBSTUFE_PLANKEN });
    expect(voxelAabbCollides([0.2, 1.5, 0.2, 0.8, 3, 0.8], slab)).toBe(false);
    expect(voxelAabbCollides([0.2, 1.4, 0.2, 0.8, 3, 0.8], slab)).toBe(true);
    // Zaun ragt über seinen Block hinaus
    const fence = query({ '0,1,0': BLOCK_ZAUN_HOLZ });
    expect(voxelAabbCollides([0.2, 2.2, 0.2, 0.8, 3, 0.8], fence)).toBe(true);
  });

  it('Raycast trifft die Tür nur auf ihrem Blatt und meldet die Trefferstelle', () => {
    // Tür nach Osten gesetzt: Blatt am Westrand der Zelle x = 2
    const q = query({ '2,1,0': BLOCK_TUER_HOLZ }, { '2,1,0': makeMeta(1) });
    const hit = raycastVoxel([0.5, 1.5, 0.5], [1, 0, 0], 6, q);
    expect(hit?.blockId).toBe(BLOCK_TUER_HOLZ);
    expect(hit?.blockPos).toEqual([2, 1, 0]);
    expect(hit?.normal).toEqual([-1, 0, 0]);
    expect(hit?.distance).toBeCloseTo(1.5, 5);
    expect(hit?.point[0]).toBeCloseTo(2, 5);
    // Offen steht das Blatt an der Nordseite: von Westen auf Höhe z = 0,5 geht der Strahl vorbei
    const openQ = query({ '2,1,0': BLOCK_TUER_HOLZ, '5,1,0': BLOCK_STONE }, { '2,1,0': makeMeta(1) | META_OPEN });
    const through = raycastVoxel([0.5, 1.5, 0.5], [1, 0, 0], 6, openQ);
    expect(through?.blockPos).toEqual([5, 1, 0]);
    // Halbstufe: Oberseite innen bei y = 1,5, gesetzt wird darüber
    const slabQ = query({ '0,1,0': BLOCK_HALBSTUFE_PLANKEN });
    const top = raycastVoxel([0.5, 3, 0.5], [0, -1, 0], 6, slabQ);
    expect(top?.distance).toBeCloseTo(1.5, 5);
    expect(top?.placePos).toEqual([0, 2, 0]);
  });

  it('Setzen richtet nach Blick und Trefferhöhe aus', () => {
    expect(facingFromYaw(0)).toBe(0); // vorwärts −Z = Nord
    expect(facingFromYaw(-Math.PI / 2)).toBe(1); // Ost
    expect(facingFromYaw(Math.PI)).toBe(2);
    expect(facingFromYaw(Math.PI / 2)).toBe(3);
    expect(placementMeta('slab', 0, { normal: [0, 1, 0], point: [0, 2, 0] })).toBe(0);
    expect(placementMeta('slab', 0, { normal: [0, -1, 0], point: [0, 2, 0] })).toBe(META_TOP);
    expect(placementMeta('slab', 0, { normal: [1, 0, 0], point: [3, 5.7, 0] })).toBe(META_TOP);
    expect(placementMeta('slab', 0, { normal: [1, 0, 0], point: [3, 5.2, 0] })).toBe(0);
    expect(placementMeta('stairs', -Math.PI / 2, null)).toBe(makeMeta(1));
    expect(placementMeta('door', Math.PI, { normal: [0, -1, 0], point: [0, 2, 0] })).toBe(makeMeta(2));
    expect(placementMeta('cube', 1, null)).toBe(0);
  });

  it('Mesher: Formblöcke im opaken Puffer, Seiten gegen feste Nachbarn weg, Nachbarflächen sichtbar', () => {
    const lone = buildChunkMeshData(chunkWith([[4, 4, 4, BLOCK_HALBSTUFE_PLANKEN]]));
    expect(lone.opaque.quadCount).toBe(6);
    expect(lone.water.quadCount).toBe(0);
    // Halbstufe auf Stein: Unterseite der Halbstufe verdeckt, Oberseite des Steins bleibt sichtbar (Halbstufe ist nicht undurchsichtig)
    const onStone = buildChunkMeshData(chunkWith([[4, 4, 4, BLOCK_HALBSTUFE_PLANKEN], [4, 3, 4, BLOCK_STONE]]));
    const stoneOnly = buildChunkMeshData(chunkWith([[4, 3, 4, BLOCK_STONE]]));
    expect(onStone.opaque.quadCount).toBe(5 + stoneOnly.opaque.quadCount);
    // Treppe: zwei Quader, 12 Seiten, keine verdeckt
    expect(buildChunkMeshData(chunkWith([[4, 4, 4, BLOCK_TREPPE_PLANKEN, makeMeta(1)]])).opaque.quadCount).toBe(12);
    // Lichtfeld-loser Bau trägt volles Himmelslicht wie bisher
    expect([...lone.opaque.lights.subarray(0, 2)]).toEqual([1, 0]);
  });

  it('Mesher: Zaun höchstens 60 Dreiecke, Verbindung über die Chunkgrenze ohne Naht', () => {
    // Kreuzung aus fünf Zäunen: der mittlere hat vier Latten
    const cross = chunkWith([
      [8, 4, 8, BLOCK_ZAUN_HOLZ],
      [9, 4, 8, BLOCK_ZAUN_HOLZ],
      [7, 4, 8, BLOCK_ZAUN_HOLZ],
      [8, 4, 9, BLOCK_ZAUN_HOLZ],
      [8, 4, 7, BLOCK_ZAUN_HOLZ],
    ]);
    const all = buildChunkMeshData(cross).opaque.triangleCount;
    const lone = buildChunkMeshData(chunkWith([[8, 4, 8, BLOCK_ZAUN_HOLZ]])).opaque.triangleCount;
    expect(lone).toBe(12); // Pfosten allein
    // Jeder äußere Zaun: Pfosten 12 + eine Latte 8; der mittlere: Pfosten 12 + vier Latten zu 8 = 44 ≤ 60
    const centre = all - 4 * (12 + 8);
    expect(centre).toBe(44);
    expect(centre).toBeLessThanOrEqual(60);
    // Zaun bei x = 15, Nachbarzaun im Chunk +X bei x = 0: Latte nach Osten über die Grenze
    const edge = chunkWith([[15, 4, 8, BLOCK_ZAUN_HOLZ]]);
    const px = new Uint8Array(CHUNK_VOLUME);
    px[chunkIndex(0, 4, 8)] = BLOCK_ZAUN_HOLZ;
    expect(buildChunkMeshData(edge, { px }).opaque.triangleCount).toBe(12 + 8);
    expect(buildChunkMeshData(edge).opaque.triangleCount).toBe(12);
    // Halbstufe an der Grenze gegen Stein im Nachbarchunk: Seite verdeckt
    const slabEdge = chunkWith([[15, 4, 8, BLOCK_HALBSTUFE_PLANKEN]]);
    const stone = new Uint8Array(CHUNK_VOLUME);
    stone[chunkIndex(0, 4, 8)] = BLOCK_STONE;
    expect(buildChunkMeshData(slabEdge, { px: stone }).opaque.quadCount).toBe(5);
  });

  it('Leistung: ein Treppendach für ein Dorfhaus kostet höchstens 2 000 Dreiecke', () => {
    // Satteldach 7 Blöcke lang, je Seite drei Treppenreihen, oben eine Reihe Halbstufen
    const cells: [number, number, number, number, number][] = [];
    for (let x = 2; x < 9; x += 1) {
      for (let r = 0; r < 3; r += 1) {
        cells.push([x, 6 + r, 2 + r, BLOCK_TREPPE_PLANKEN, makeMeta(2)]);
        cells.push([x, 6 + r, 8 - r, BLOCK_TREPPE_PLANKEN, makeMeta(0)]);
      }
      cells.push([x, 9, 5, BLOCK_HALBSTUFE_PLANKEN, 0]);
    }
    const mesh = buildChunkMeshData(chunkWith(cells));
    expect(mesh.opaque.triangleCount).toBeLessThanOrEqual(2000);
  });

  it('Mesher: Türzustand ändert das Mesh (offen anders als zu), ohne zusätzlichen Puffer', () => {
    const shut = buildChunkMeshData(chunkWith([[4, 4, 4, BLOCK_TUER_HOLZ, makeMeta(0)]]));
    const open = buildChunkMeshData(chunkWith([[4, 4, 4, BLOCK_TUER_HOLZ, makeMeta(0) | META_OPEN]]));
    expect(shut.opaque.quadCount).toBe(6);
    expect(open.opaque.quadCount).toBe(6);
    expect([...shut.opaque.positions]).not.toEqual([...open.opaque.positions]);
  });

  it('Welt: Zustand im Delta (6. Element), nur bei Bedarf angelegt, Wiederaufbau aus Deltas, alte 5er-Deltas laden', () => {
    const grid = new VoxelWorldGrid('formen', DEFAULT_VOXEL_WORLD_BOUNDS);
    const chunk = grid.getChunk([0, 0, 0])!;
    expect(chunk.meta).toBeUndefined();
    const plain = grid.setBlock(3, 14, 3, BLOCK_STONE);
    expect(plain?.delta.length).toBe(5);
    expect(chunk.meta).toBeUndefined();
    const placed = grid.setBlock(4, 14, 4, BLOCK_TUER_HOLZ, makeMeta(2));
    expect(placed?.delta).toEqual([0, 0, 0, chunkIndex(4, 14, 4), BLOCK_TUER_HOLZ, makeMeta(2)]);
    expect(chunk.meta).toBeInstanceOf(Uint8Array);
    // Gleicher Block, anderer Zustand ist eine Änderung; gleicher Zustand nicht
    const opened = grid.setBlock(4, 14, 4, BLOCK_TUER_HOLZ, makeMeta(2) | META_OPEN);
    expect(opened?.delta[5]).toBe(makeMeta(2) | META_OPEN);
    expect(grid.setBlock(4, 14, 4, BLOCK_TUER_HOLZ, makeMeta(2) | META_OPEN)).toBeNull();
    expect(grid.getMeta(4, 14, 4)).toBe(makeMeta(2) | META_OPEN);
    expect(grid.blockQuery().meta(4, 14, 4)).toBe(makeMeta(2) | META_OPEN);
    // Abbauen setzt den Zustand zurück
    grid.setBlock(4, 14, 4, BLOCK_AIR);
    expect(grid.getMeta(4, 14, 4)).toBe(0);
    grid.setBlock(5, 14, 5, BLOCK_TREPPE_PLANKEN, makeMeta(3, true));

    const saved = JSON.parse(JSON.stringify(grid.getDeltas()));
    const parsed = parseVoxelDeltas(JSON.stringify(saved));
    const again = new VoxelWorldGrid('formen', DEFAULT_VOXEL_WORLD_BOUNDS, parsed);
    expect(again.getMeta(5, 14, 5)).toBe(makeMeta(3, true));
    expect(again.getBlock(4, 14, 4)).toBe(BLOCK_AIR);
    // Streaming: Chunk entsteht erst bei Bedarf und bekommt den Zustand aus dem Delta
    const streamed = new VoxelWorldGrid('formen', DEFAULT_VOXEL_WORLD_BOUNDS, parsed, { streaming: true });
    expect(streamed.getMeta(5, 14, 5)).toBe(makeMeta(3, true));
    // Alte Welt (nur 5er-Tupel) lädt unverändert, ohne Zustandsfeld
    const old = new VoxelWorldGrid('formen', DEFAULT_VOXEL_WORLD_BOUNDS, [[0, 0, 0, chunkIndex(6, 14, 6), BLOCK_STONE]]);
    expect(old.getBlock(6, 14, 6)).toBe(BLOCK_STONE);
    expect(old.getChunk([0, 0, 0])!.meta).toBeUndefined();
    // Ungültiger Zustand wird verworfen
    expect(grid.applyDelta([0, 0, 0, chunkIndex(7, 14, 7), BLOCK_STONE, 300])).toEqual([]);
  });
});
