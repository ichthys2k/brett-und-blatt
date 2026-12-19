import { describe, expect, it } from 'vitest';
import {
  BIOME_START_RADIUS,
  BLOCK_AIR,
  BLOCK_KISTE,
  BLOCK_LEITER,
  BLOCK_LEUCHTSTEIN,
  STREAMING_VOXEL_WORLD_BOUNDS,
  STRUKTUR_ARTEN,
  STRUKTUR_REGION,
  VORLAGE_MAX_BLOECKE,
  VOXEL_MAX_Y,
  VOXEL_WATER_LEVEL,
  VoxelWorldGrid,
  getVoxelBlockDef,
  hashVoxelSeed,
  hoehlenfundAt,
  strukturInRegion,
  strukturVorlagen,
  strukturenIn,
  terrainColumnHeightGen2,
  type StrukturPlan,
} from '../src/light/index.js';

/*
 * Strukturen der Generator-Version 2 (Welten-Ausbau 3.F, #1847): Ruine, Brunnen, Höhlenfund und Aussichtsturm,
 * fest je Region aus dem Seed, mit Geländeprüfung.
 */

const SEEDS = ['kloetzchenland-1', 'wiese', 'x9'];

function allPlans(seed: string): StrukturPlan[] {
  const sh = hashVoxelSeed(seed);
  const out: StrukturPlan[] = [];
  for (let rz = -8; rz < 8; rz += 1) for (let rx = -8; rx < 8; rx += 1) {
    const p = strukturInRegion(rx, rz, sh);
    if (p) out.push(p);
  }
  return out;
}

describe('Strukturen je Region (3.F, #1847)', () => {
  it('die Vorlagen haben das Stempel-Format und bleiben klein', () => {
    const vorlagen = strukturVorlagen();
    expect(vorlagen.map((v) => v.id)).toEqual(['fund-ruine', 'fund-brunnen', 'fund-hoehle', 'fund-turm']);
    for (const v of vorlagen) {
      expect(v.kategorie).toBe('Fundorte');
      expect(v.bloecke.length).toBeGreaterThan(10);
      expect(v.bloecke.length).toBeLessThanOrEqual(VORLAGE_MAX_BLOECKE);
      for (const [x, y, z, b] of v.bloecke) {
        expect(x).toBeLessThan(v.groesse[0]);
        expect(y).toBeLessThan(v.groesse[1]);
        expect(z).toBeLessThan(v.groesse[2]);
        expect(b).not.toBe(BLOCK_AIR);
        expect(getVoxelBlockDef(b).id).toBe(b);
      }
    }
  });

  it('gleiche Region, gleiche Struktur; ein anderer Seed verteilt anders', () => {
    for (const seed of SEEDS) {
      const a = allPlans(seed);
      const b = allPlans(seed).map((p) => ({ ...p }));
      expect(b.map((p) => [p.art, p.x, p.z, p.floorY, p.viertel])).toEqual(a.map((p) => [p.art, p.x, p.z, p.floorY, p.viertel]));
    }
    const one = allPlans('kloetzchenland-1').map((p) => `${p.art}@${p.x},${p.z}`);
    const two = allPlans('x9').map((p) => `${p.art}@${p.x},${p.z}`);
    expect(two).not.toEqual(one);
  });

  it('alle vier Arten kommen vor; nie im Startbereich, nie über den Rand der Region', () => {
    for (const seed of SEEDS) {
      const plans = allPlans(seed);
      expect(plans.length, seed).toBeGreaterThan(60);
      for (const art of STRUKTUR_ARTEN) expect(plans.some((p) => p.art === art), `${seed}: ${art}`).toBe(true);
      for (const p of plans) {
        const nearX = Math.max(p.x, Math.min(0, p.x + p.w - 1));
        const nearZ = Math.max(p.z, Math.min(0, p.z + p.d - 1));
        expect(Math.hypot(nearX, nearZ)).toBeGreaterThan(BIOME_START_RADIUS);
        const [rx, rz] = p.region;
        expect(p.x).toBeGreaterThanOrEqual(rx * STRUKTUR_REGION);
        expect(p.x + p.w).toBeLessThanOrEqual((rx + 1) * STRUKTUR_REGION);
        expect(p.z).toBeGreaterThanOrEqual(rz * STRUKTUR_REGION);
        expect(p.z + p.d).toBeLessThanOrEqual((rz + 1) * STRUKTUR_REGION);
        expect(p.minY).toBeGreaterThanOrEqual(2);
        expect(p.maxY).toBeLessThan(VOXEL_MAX_Y);
      }
    }
  });

  it('die Platzierung prüft das Gelände: trockener Grund, flach genug', () => {
    const sh = hashVoxelSeed('kloetzchenland-1');
    for (const p of allPlans('kloetzchenland-1')) {
      expect(p.floorY).toBeGreaterThan(VOXEL_WATER_LEVEL + 1);
      const h = terrainColumnHeightGen2(p.x + (p.w >> 1), p.z + (p.d >> 1), sh);
      expect(h).toBe(p.floorY);
    }
  });

  it('die Welt der Version 2 enthält die Bauwerke, die der Version 1 nicht', () => {
    const seed = 'kloetzchenland-1';
    const sh = hashVoxelSeed(seed);
    const plans = allPlans(seed);
    const two = new VoxelWorldGrid(seed, STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true, gen: 2 });
    const one = new VoxelWorldGrid(seed, STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    const funde = plans.filter((p) => p.kiste);
    expect(funde.length).toBeGreaterThan(5);
    for (const p of funde) {
      const [x, y, z] = p.kiste!;
      expect(two.getBlock(x, y, z)).toBe(BLOCK_KISTE);
      expect(one.getBlock(x, y, z)).not.toBe(BLOCK_KISTE);
      // Kein dunkler Ort: in der Kammer liegt ein Leuchtstein
      let light = false;
      for (let dz = -5; dz <= 5; dz += 1) for (let dx = -5; dx <= 5; dx += 1) if (two.getBlock(x + dx, y, z + dz) === BLOCK_LEUCHTSTEIN) light = true;
      expect(light).toBe(true);
      expect(hoehlenfundAt(x, y, z, sh)).toEqual({ biome: p.biome, region: p.region });
      expect(hoehlenfundAt(x, y + 1, z, sh)).toBeNull();
      // Ein Weg nach unten: die Leiter reicht vom Eingang bis zur Kammer
      let ladders = 0;
      for (let k = 0; k < p.cells.length; k += 4) if (p.cells[k + 3] === BLOCK_LEITER) ladders += 1;
      expect(ladders).toBe(6);
    }
    for (const p of plans.filter((q) => q.art === 'turm').slice(0, 5)) {
      // Leiter im Turm bis unter die Plattform
      let ladders = 0;
      for (let y = p.floorY + 1; y <= p.floorY + 10; y += 1) {
        for (let dz = 0; dz < p.d; dz += 1) for (let dx = 0; dx < p.w; dx += 1) if (two.getBlock(p.x + dx, y, p.z + dz) === BLOCK_LEITER) ladders += 1;
      }
      expect(ladders).toBe(10);
    }
  });

  it('strukturenIn findet genau die Bauwerke, die ein Rechteck berühren', () => {
    const sh = hashVoxelSeed('kloetzchenland-1');
    const p = allPlans('kloetzchenland-1')[0]!;
    expect(strukturenIn(p.x, p.z, p.x, p.z, sh)).toContainEqual(p);
    expect(strukturenIn(p.x - 3, p.z - 3, p.x - 3, p.z - 3, sh)).not.toContainEqual(p);
    expect(strukturenIn(p.x - 3, p.z - 3, p.x - 3, p.z - 3, sh, 3)).toContainEqual(p);
  });
});
