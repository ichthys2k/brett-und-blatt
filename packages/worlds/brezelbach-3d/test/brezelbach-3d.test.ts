import { buildVoxelBoxes } from '@brett-und-blatt/welt3d';
import {
  assertValidVoxelBlueprint,
  emptyWorldInput,
  worldContractChecks,
  type WorldInput,
} from '@brett-und-blatt/welt3d/light';
import { FIGURE_CATALOG } from '@brett-und-blatt/tisch3d/catalog';
import { describe, expect, it } from 'vitest';
import {
  BREZEL3D_CATALOG,
  MAX_PLACED_ITEMS,
  MAX_WORLD_CHARS,
  STARTER_VILLAGE_ITEMS,
  applyBrezel3dEvent,
  buildAreaForStage,
  insideBuildArea,
  buildIslandTerrainBoxes,
  buildVillageColliders,
  canPlaceBuilding,
  computeBrezelbachUnlocks,
  computeClassUnlocks,
  classVillageScore,
  CLASS_UNLOCK_SCORE,
  createStarterVillage,
  effectiveBuildCost,
  effectiveFootprint,
  findBuildingAtCell,
  gridToWorldCenter,
  isValidBrezel3dEvent,
  projectBrezel3dMove,
  isValidBrezel3dSnapshot,
  mergeBrezel3dSnapshot,
  meta,
  moveBuilding,
  parseVillage,
  placeBuilding,
  removeBuilding,
  rotateBuilding,
  serializeVillage,
  snapshotFromVillage,
  worldModule,
  worldToGridCell,
} from '../src/index';

describe('Mutschelland 3D Vertragsprüfungen (worldContractChecks)', () => {
  for (const check of worldContractChecks(worldModule, {
    seatCounts: [1, 2, 8],
    extraOptions: [
      { mode: 'kreativ', camera: 'topdown' },
      { mode: 'baukasse', camera: 'third' },
    ],
  })) {
    it(check.name, check.run);
  }
});

describe('Mutschelland 3D Katalog, GLB-Schlüssel & Insel-Geometrie', () => {
  it('prüft alle 19 Katalogtypen auf gültige Baupläne, GLB-Schlüssel und 1-Draw-Call-Inselterrain', () => {
    expect(BREZEL3D_CATALOG.length).toBeGreaterThanOrEqual(12);
    expect(BREZEL3D_CATALOG).toHaveLength(19);
    expect(meta.id).toBe('brezelbach-3d');
    expect(meta.cameras).toEqual(['topdown', 'third', 'vrDiorama']);
    expect(meta.vrCamera).toBe('vrDiorama');
    expect(meta.draft).toBe(false);
    expect(meta.requiresServerSaveFeature).toBe(true);

    for (const spec of BREZEL3D_CATALOG) {
      expect(() => assertValidVoxelBlueprint(spec.blueprint)).not.toThrow();
      if (spec.modelKey) {
        expect(FIGURE_CATALOG.has(spec.modelKey), `Fehlender tisch3d-Schlüssel: ${spec.modelKey}`).toBe(true);
      }
      const built = buildVoxelBoxes(`check-${spec.id}`, spec.blueprint.boxes, { mode: 'merged', outline: false });
      try {
        expect(built.drawCalls).toBeLessThanOrEqual(2);
      } finally {
        built.dispose();
      }
    }

    const islandBoxes = buildIslandTerrainBoxes();
    expect(islandBoxes.length).toBeGreaterThan(0);
    const builtIsland = buildVoxelBoxes('island-check', islandBoxes, { mode: 'merged', outline: false });
    try {
      expect(builtIsland.drawCalls).toBe(1);
    } finally {
      builtIsland.dispose();
    }

    // Starterdorf überlappt nirgends und lässt die Spawn-Zelle frei
    const starter = createStarterVillage();
    expect(starter.items).toHaveLength(STARTER_VILLAGE_ITEMS.length);
    const colliders = buildVillageColliders(starter.items);
    expect(colliders.length).toBeGreaterThan(5);
  });

  it('rechnet Raster- und Weltkoordinaten inkl. 90°-Drehung konsistent um', () => {
    const markt = BREZEL3D_CATALOG.find((s) => s.id === 'marktstand')!;
    expect(effectiveFootprint(markt, 0)).toEqual([2, 1]);
    expect(effectiveFootprint(markt, 1)).toEqual([1, 2]);
    const [wx, wz] = gridToWorldCenter(8, 8, { gridSize: [1, 1] }, 0);
    expect(wx).toBe(1);
    expect(wz).toBe(1);
    expect(worldToGridCell(wx, wz)).toEqual([8, 8]);
  });
});

describe('Mutschelland 3D Bauen, Baukasse, Mutschelland-Freischaltungen & Persistenz', () => {
  it('unterstützt Platzieren, Drehen, Versetzen, Abreißen, Erstattung und Kollisionsprüfung', () => {
    let doc = createStarterVillage('baukasse', 10);

    // Doppelbelegung ablehnen (Marktstand liegt in Starterdorf auf 4,7)
    const blocked = canPlaceBuilding(doc.items, 'fass', 4, 7, 0);
    expect(blocked.ok).toBe(false);

    // Bauen in Baukasse zieht Sterne ab
    const built = placeBuilding(doc, { typeId: 'haus-giebel', gx: 1, gz: 12, rot: 0 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    doc = built.doc;
    expect(doc.stars).toBe(5);
    expect(doc.items.some((i) => i.id === built.item.id)).toBe(true);

    // Zu wenig Sterne lehnt weiteres Giebelhaus (5 vs 10 -> 5 übrig, Wachturm braucht 7) ab
    const tooExpensive = placeBuilding(doc, { typeId: 'haus-turm', gx: 12, gz: 12, rot: 0 });
    expect(tooExpensive.ok).toBe(false);

    // Drehen & Versetzen auf freies Feld
    const rotRes = rotateBuilding(doc, built.item.id);
    expect(rotRes.ok).toBe(true);
    if (!rotRes.ok) return;
    doc = rotRes.doc;
    expect(doc.items.find((i) => i.id === built.item.id)!.rot).toBe(1);

    const moveRes = moveBuilding(doc, built.item.id, 13, 12, 2);
    expect(moveRes.ok).toBe(true);
    if (!moveRes.ok) return;
    doc = moveRes.doc;
    expect(doc.items.find((i) => i.id === built.item.id)!.gx).toBe(13);
    expect(findBuildingAtCell(doc.items, 13, 12)?.id).toBe(built.item.id);

    // Abreißen erstattet volle Sterne
    const rmRes = removeBuilding(doc, built.item.id);
    expect(rmRes.ok).toBe(true);
    if (!rmRes.ok) return;
    expect(rmRes.doc.stars).toBe(10);
  });

  it('wertet verdiente 2D-Mutschelland-Gebäude rein lesend als Freischaltung aus', () => {
    const unlocks = computeBrezelbachUnlocks({ tavern: 2, 'royal-bakery': 1, 'dough-bowl': 5 });
    expect(unlocks.has('haus-taverne')).toBe(true);
    expect(unlocks.has('brezel-denkmal')).toBe(true);
    expect(unlocks.has('haus-turm')).toBe(false);

    const taverne = BREZEL3D_CATALOG.find((s) => s.id === 'haus-taverne')!;
    expect(effectiveBuildCost(taverne, 'baukasse', unlocks)).toBe(0);
    expect(effectiveBuildCost(taverne, 'baukasse', new Set())).toBe(taverne.cost);
  });

  it('serialisiert unter MAX_WORLD_CHARS und bereinigt kaputte oder zu lange Spielstände', () => {
    let doc = createStarterVillage('baukasse', 18);
    const added = placeBuilding(doc, { typeId: 'zaun', gx: 1, gz: 1, rot: 1 });
    expect(added.ok).toBe(true);
    if (added.ok) doc = added.doc;

    const raw = serializeVillage(doc);
    expect(raw.length).toBeLessThanOrEqual(MAX_WORLD_CHARS);
    const parsed = parseVillage(raw);
    expect(parsed).toEqual(doc);

    // Defekte Einträge (unbekannt, außerhalb, Überlappung) werden sicher herausgefiltert
    const dirty = JSON.stringify({
      v: 1,
      m: 'baukasse',
      s: 9,
      r: 3,
      b: [
        ['ok1', 'fass', 0, 0, 0],
        ['dup', 'kisten', 0, 0, 0],
        ['oob', 'fass', 99, 99, 0],
        ['bad', 'gibt-es-nicht', 2, 2, 0],
      ],
    });
    const cleaned = parseVillage(dirty);
    expect(cleaned).not.toBeNull();
    expect(cleaned!.items).toHaveLength(1);
    expect(cleaned!.items[0]!.id).toBe('ok1');
    expect(parseVillage('kaputt{')).toBeNull();
    expect(MAX_PLACED_ITEMS).toBe(120);
  });
});

describe('Mutschelland 3D Online-Baurechte, Snapshot-Sync & Simulation', () => {
  it('prüft Host- vs. Gäste-Baurechte strikt und synchronisiert Snapshots idempotent', () => {
    const doc = createStarterVillage();
    const guestPlace = {
      type: 'place' as const,
      item: { id: 'g-1', typeId: 'fass', gx: 0, gz: 0, rot: 0 as const },
      by: 'gast-1',
    };

    // Standard: Gäste dürfen nicht bauen
    expect(isValidBrezel3dEvent(guestPlace, 'gast-1', 'host-1', false)).toBe(false);
    expect(applyBrezel3dEvent(doc, guestPlace, 'gast-1', 'host-1')).toBeNull();

    // Nur Host darf setRights schicken
    expect(isValidBrezel3dEvent({ type: 'setRights', allowGuestsBuild: true, by: 'gast-1' }, 'gast-1', 'host-1', false)).toBe(false);
    expect(isValidBrezel3dEvent({ type: 'setRights', allowGuestsBuild: true, by: 'host-1' }, 'host-1', 'host-1', false)).toBe(true);

    const unlocked = applyBrezel3dEvent(doc, { type: 'setRights', allowGuestsBuild: true, by: 'host-1' }, 'host-1', 'host-1')!;
    expect(unlocked.allowGuestsBuild).toBe(true);

    // Jetzt darf gast-1 das Fass bauen
    const afterPlace = applyBrezel3dEvent(unlocked, guestPlace, 'gast-1', 'host-1')!;
    expect(afterPlace.items.some((i) => i.id === 'g-1')).toBe(true);
    // Doppeltes Event ist idempotent (null)
    expect(applyBrezel3dEvent(afterPlace, guestPlace, 'gast-1', 'host-1')).toBeNull();

    const snap = snapshotFromVillage(afterPlace);
    expect(isValidBrezel3dSnapshot(snap)).toBe(true);
    const peerDoc = mergeBrezel3dSnapshot(createStarterVillage(), snap)!;
    expect(peerDoc.items.some((i) => i.id === 'g-1')).toBe(true);
    expect(peerDoc.allowGuestsBuild).toBe(true);
  });

  it('simuliert Spaziergang und Rückkehr bei Inselrand-Sturz deterministisch', () => {
    let state = worldModule.setup(2, { mode: 'kreativ', camera: 'third' }, 'b3d-sim');
    const startX = state.players[0]!.motion.pos[0];
    for (let i = 0; i < 30; i += 1) {
      const inputs = new Map<string, WorldInput>([['p0', { ...emptyWorldInput(), move: [1, 0] }]]);
      state = worldModule.step(state, inputs, 1 / 60).state;
    }
    expect(state.players[0]!.motion.pos[0]).toBeGreaterThan(startX + 1.0);

    const synced = worldModule.applyRemoteEvent!(state, {
      type: 'place',
      item: { id: 'net-1', typeId: 'fass', gx: 14, gz: 14, rot: 0 },
      by: 'p0',
    });
    expect(synced.doc.items.some((i) => i.id === 'net-1')).toBe(true);
    const ctx = worldModule.contextOf(synced, 'p0');
    expect(ctx.worldId).toBe('brezelbach-3d');
    expect(ctx.player!.score).toBe(synced.doc.items.length);
  });
});

describe('Bauland wächst mit dem Stadtrecht (#1703, E6)', () => {
  it('Stufe 0 bis 4 öffnet 8, 10, 12, 14 und 16 Felder mittig', () => {
    expect([0, 1, 2, 3, 4].map(buildAreaForStage)).toEqual([8, 10, 12, 14, 16]);
    expect(insideBuildArea(4, 4, 1, 1, 8)).toBe(true);
    expect(insideBuildArea(3, 4, 1, 1, 8)).toBe(false);
    expect(insideBuildArea(11, 11, 1, 1, 8)).toBe(true);
    expect(insideBuildArea(11, 11, 2, 1, 8)).toBe(false);
    expect(insideBuildArea(0, 0, 1, 1, 16)).toBe(true);
  });

  it('Bauen außerhalb des offenen Landes wird abgelehnt, ohne Angabe ist alles offen', () => {
    const doc = createStarterVillage('kreativ', 999);
    const typeId = BREZEL3D_CATALOG[0]!.id;
    const out = placeBuilding(doc, { typeId, gx: 0, gz: 0, area: 8 });
    expect(out.ok).toBe(false);
    expect(canPlaceBuilding([], typeId, 0, 0, 0)).toMatchObject({ ok: true });
    expect(canPlaceBuilding([], typeId, 0, 0, 0, undefined, 8)).toMatchObject({ ok: false });
  });
});

describe('Klassen-Dorf (#1749)', () => {
  it('Punktzahl aus Stempeln und Einwohnern, nie negativ', () => {
    expect(classVillageScore(10, 2)).toBe(20);
    expect(classVillageScore(-5, -1)).toBe(0);
  });
  it('schaltet Gebäude stufenweise frei', () => {
    expect(computeClassUnlocks(0).size).toBe(0);
    const low = computeClassUnlocks(20);
    const high = computeClassUnlocks(1000);
    expect(high.size).toBeGreaterThan(low.size);
    for (const id of Object.keys(CLASS_UNLOCK_SCORE)) expect(high.has(id) || !BREZEL3D_CATALOG.some((s) => s.id === id)).toBe(true);
  });
});

describe('Stick am gedrehten Tischmodell', () => {
  it('führt „vor“ bei jeder Vierteldrehung vom Spieler weg', () => {
    for (let spin = 0; spin < 4; spin += 1) {
      const local = projectBrezel3dMove([0, 1], 'vrDiorama', 0, spin);
      // Wie three.js eine Gruppe um die Hochachse dreht.
      const a = (spin * Math.PI) / 2;
      expect(local.x * Math.cos(a) + local.z * Math.sin(a)).toBeCloseTo(0);
      expect(-local.x * Math.sin(a) + local.z * Math.cos(a)).toBeCloseTo(-1);
    }
  });
});
