import { assertFiniteValue, WORLD_CAMERA_MODES } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  PLAYGROUND_BUDGET,
  PLAYGROUND_CAMERA_MODES,
  PLAYGROUND_NPC,
  PLAYGROUND_PLATFORMS,
  PLAYGROUND_RAMP,
  PLAYGROUND_SENSORS,
  PLAYGROUND_STARS,
  PLAYGROUND_STATIC_BLOCKS,
  PLAYGROUND_VOXEL_PROPS,
  PLAYGROUND_WORLD_ID,
  buildPlaygroundContext,
  buildPlaygroundStaticColliders,
  buildRampTrimesh,
  playgroundBudgetWarnings,
  projectMoveToWorld,
} from '../src/console/spielwiese/playgroundCourse';

describe('Spielwiese Parcours & Kontext (#1615, W3)', () => {
  it('enthält vollständige Blöcke, Rampe, bewegte Plattform, Sensoren und Voxel-Requisiten', () => {
    expect(PLAYGROUND_CAMERA_MODES).toEqual([...WORLD_CAMERA_MODES]);
    expect(PLAYGROUND_STATIC_BLOCKS.length).toBeGreaterThanOrEqual(8);
    expect(PLAYGROUND_PLATFORMS.length).toBeGreaterThanOrEqual(1);
    expect(PLAYGROUND_STARS).toHaveLength(5);
    expect(PLAYGROUND_VOXEL_PROPS.length).toBeGreaterThanOrEqual(4);

    const kinds = new Set(PLAYGROUND_SENSORS.map((s) => s.kind));
    expect(kinds).toEqual(new Set(['collectible', 'spring', 'checkpoint', 'goal', 'hazard']));

    const colliders = buildPlaygroundStaticColliders();
    expect(colliders.some((c) => c.kind === 'trimesh' && c.id === PLAYGROUND_RAMP.id)).toBe(true);
    const ramp = buildRampTrimesh();
    expect(ramp.vertices.length).toBe(24);
    expect(ramp.indices.length).toBe(36);
    const slopeAngleDeg = (Math.atan2(PLAYGROUND_RAMP.y0 - PLAYGROUND_RAMP.y1, PLAYGROUND_RAMP.x1 - PLAYGROUND_RAMP.x0) * 180) / Math.PI;
    expect(slopeAngleDeg).toBeGreaterThan(10);
    expect(slopeAngleDeg).toBeLessThan(35);
  });

  it('projiziert Bewegungen korrekt für alle fünf Kameramodi', () => {
    // Verfolger/Ich bei yaw = 0: vorwärts ist -Z, rechts ist +X.
    expect(projectMoveToWorld([0, 1], 'third', 0)).toEqual({ x: 0, z: -1 });
    expect(projectMoveToWorld([1, 0], 'first', 0)).toEqual({ x: 1, z: 0 });

    // Bei 90° Linksdrehung (yaw = +PI/2): vorwärts zeigt nach -X.
    const turned = projectMoveToWorld([0, 1], 'third', Math.PI / 2);
    expect(turned.x).toBeCloseTo(-1, 6);
    expect(turned.z).toBeCloseTo(0, 6);

    // 2,5D und Vogel/VR-Diorama nutzen feste Achsen.
    expect(projectMoveToWorld([1, 1], 'side25d', 1.2)).toEqual({ x: 1, z: -0.5 });
    expect(projectMoveToWorld([-1, 1], 'topdown', 1.2)).toEqual({ x: -1, z: -1 });
    expect(projectMoveToWorld([0.5, -1], 'vrDiorama', 2.0)).toEqual({ x: 0.5, z: 1 });
  });

  it('baut einen reinen JSON-WorldContext mit nach Entfernung sortierten Objekten', () => {
    const collected = new Set(['star-1']);
    const ctx = buildPlaygroundContext({
      camera: 'third',
      tick: 42,
      playerPos: [2.5, 0, 2.3],
      playerVel: [0.5, 0, -0.2],
      grounded: true,
      clip: 'gehen',
      score: collected.size,
      collectedIds: collected,
      metrics: { fps: 60, drawCalls: 24, triangles: 8400, lights: 3 },
    });

    assertFiniteValue(ctx);
    expect(JSON.parse(JSON.stringify(ctx))).toEqual(ctx);
    expect(ctx.worldId).toBe(PLAYGROUND_WORLD_ID);
    expect(ctx.tick).toBe(42);
    expect(ctx.player).toEqual({
      pos: [2.5, 0, 2.3],
      vel: [0.5, 0, -0.2],
      grounded: true,
      clip: 'gehen',
      score: 1,
    });
    // Bereits eingesammelter Stern fehlt.
    expect(ctx.nearbyObjects.some((o) => o.id === 'star-1')).toBe(false);
    // Wirt Bruno steht direkt bei [2.6, 0, 2.4] und ist somit am nächsten.
    expect(ctx.nearbyObjects[0]?.id).toBe(PLAYGROUND_NPC.id);
    for (let i = 1; i < ctx.nearbyObjects.length; i += 1) {
      expect(ctx.nearbyObjects[i]!.dist).toBeGreaterThanOrEqual(ctx.nearbyObjects[i - 1]!.dist);
    }
  });

  it('prüft Leistungs-Richtwerte gegen PLAYGROUND_BUDGET', () => {
    expect(playgroundBudgetWarnings({ fps: 60, drawCalls: 28, triangles: 12_000, lights: 3 })).toEqual([]);
    const bad = playgroundBudgetWarnings({
      fps: 30,
      drawCalls: PLAYGROUND_BUDGET.calls + 5,
      triangles: PLAYGROUND_BUDGET.triangles + 100,
      lights: PLAYGROUND_BUDGET.lights + 1,
    });
    expect(bad).toHaveLength(3);
  });

  it('baut remotePlayers in __worldContext ein und validiert/mergt WorldNet-Ereignisse & Routen (#1616)', async () => {
    const { parseRoute, paths } = await import('../src/lib/router');
    const { ROOM_EMOJIS } = await import('@brett-und-blatt/online');
    const {
      applyPlaygroundEvent,
      isValidPlaygroundEvent,
      isValidPlaygroundSnapshot,
      mergePlaygroundSnapshot,
      parsePlaygroundRoomInput,
    } = await import('../src/console/spielwiese/playgroundNet');

    const code = `${ROOM_EMOJIS[0]}${ROOM_EMOJIS[1]}${ROOM_EMOJIS[2]}${ROOM_EMOJIS[3]}`;
    expect(parseRoute('#/spielwiese')).toEqual({ name: 'playground' });
    expect(parseRoute(paths.playgroundRoom(code))).toEqual({ name: 'playground', code });
    expect(parseRoute(paths.playgroundRoom(code, { fallback: true }))).toEqual({
      name: 'playground',
      code,
      fallback: true,
    });
    expect(parsePlaygroundRoomInput(code)).toBe(code);
    expect(parsePlaygroundRoomInput(`https://spiele.example/${paths.playgroundRoom(code)}`)).toBe(code);
    expect(parsePlaygroundRoomInput('ungueltig')).toBeNull();

    const progress = { collected: new Set<string>(), goalBy: null as string | null };
    expect(isValidPlaygroundEvent({ type: 'star', starId: 'star-1', by: 'm1' })).toBe(true);
    expect(isValidPlaygroundEvent({ type: 'star', starId: 'unbekannt', by: 'm1' })).toBe(false);
    expect(applyPlaygroundEvent(progress, { type: 'star', starId: 'star-1', by: 'm1' })).toBe(true);
    expect(applyPlaygroundEvent(progress, { type: 'star', starId: 'star-1', by: 'm2' })).toBe(false);
    expect(applyPlaygroundEvent(progress, { type: 'goal', by: 'm1' })).toBe(true);
    expect(isValidPlaygroundSnapshot({ collected: ['star-1', 'star-2'], goalBy: 'm1', rev: 2 })).toBe(true);
    expect(mergePlaygroundSnapshot(progress, { collected: ['star-1', 'star-2'], goalBy: 'm1', rev: 2 })).toBe(true);
    expect([...progress.collected].sort()).toEqual(['star-1', 'star-2']);

    const ctx = buildPlaygroundContext({
      camera: 'third',
      tick: 10,
      playerPos: [0, 0, 0],
      playerVel: [0, 0, 0],
      grounded: true,
      clip: 'stehen',
      score: 2,
      collectedIds: progress.collected,
      remotePlayers: [{ id: 'm2', pos: [1.5, 0, 0] }],
    });
    expect(ctx.nearbyObjects.some((o) => o.kind === 'player' && o.id === 'player:m2')).toBe(true);
  });

  it('erzeugt Blöcke ohne koplanare XZ-Überlappungen auf Oberseiten (kein Z-Fighting)', async () => {
    const { buildPlaygroundTerrainBoxes } = await import('../src/console/spielwiese/playgroundCourse');
    const boxes = buildPlaygroundTerrainBoxes();

    // Jeder statische Block besitzt genau eine Deckplatte auf Collider-Höhe topY.
    for (const block of PLAYGROUND_STATIC_BLOCKS) {
      const topY = block.position[1] + block.size[1] / 2;
      const cap = boxes.find(
        (b) =>
          Math.abs(b.at[0] - block.position[0]) < 1e-6 &&
          Math.abs(b.at[2] - block.position[2]) < 1e-6 &&
          Math.abs(b.at[1] + b.size[1] / 2 - topY) < 1e-6,
      );
      expect(cap).toBeDefined();
      expect(cap!.size[0]).toBeCloseTo(block.size[0], 6);
      expect(cap!.size[2]).toBeCloseTo(block.size[2], 6);
    }

    // Kein Paar aus Terrain-Boxen überlappt in XZ bei koplanaren Oberseiten.
    for (let i = 0; i < boxes.length; i += 1) {
      const a = boxes[i]!;
      const topA = a.at[1] + a.size[1] / 2;
      for (let j = i + 1; j < boxes.length; j += 1) {
        const b = boxes[j]!;
        const topB = b.at[1] + b.size[1] / 2;
        if (Math.abs(topA - topB) >= 0.01) continue;
        const overlapX = Math.min(a.at[0] + a.size[0] / 2, b.at[0] + b.size[0] / 2) - Math.max(a.at[0] - a.size[0] / 2, b.at[0] - b.size[0] / 2);
        const overlapZ = Math.min(a.at[2] + a.size[2] / 2, b.at[2] + b.size[2] / 2) - Math.max(a.at[2] - a.size[2] / 2, b.at[2] - b.size[2] / 2);
        expect(overlapX > 1e-4 && overlapZ > 1e-4).toBe(false);
      }
    }
  });
});
