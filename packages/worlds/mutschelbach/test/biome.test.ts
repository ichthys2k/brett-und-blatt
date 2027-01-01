import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { istWesenArt, tierInfo } from '@brett-und-blatt/weltbau';
import { describe, expect, it, vi } from 'vitest';
import { baueBiome, gesperrt } from '../src/biome';
import { BIOME, GLEIT_ZONE } from '../src/biome/index';
import { ACHALM } from '../src/geografie';
import { LANDSCHAFTEN, landschaftAn } from '../src/landschaften';
import { weltColliders } from '../src/physik';
import { WASSER_Y } from '../src/relief';
import { SITZ_REICHWEITE, sitzplaetze } from '../src/sitzen';
import { buildWelt } from '../src/welt';

// Geprüft wird die alte Stadt (in der neuen stehen zwei Pfosten der Streuobstwiese in der Ostmauer).
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const welt = buildWelt();
const alles = baueBiome(welt, BIOME);
const teile = [...alles.gross, ...alles.klein];

describe('Landschaften der Tier-Biome (#2256)', () => {
  it('haben Namen, Licht, Schilder und stehen in der Liste', () => {
    expect(BIOME.map((b) => b.landschaft.name)).toEqual(['Buchenwald', 'Sonnensteine', 'Streuobstwiese', 'Achalm']);
    for (const b of BIOME) {
      expect(LANDSCHAFTEN).toContain(b.landschaft);
      expect(alles.schilder.some((s) => s.text === b.landschaft.name)).toBe(true);
    }
    expect(alles.schilder).toHaveLength(BIOME.reduce((n, b) => n + b.schilder.length, 0));
    expect(landschaftAn(-260, -200)?.name).toBe('Buchenwald');
    expect(landschaftAn(0, 0)).toBeNull();
  });

  it('stellt alle Orte auf und nutzt nur vorhandene Modelle mit eindeutigen Kennungen', () => {
    for (const t of teile) expect(hasKenneyModel(t)).toBe(true);
    expect(new Set(teile.map((t) => t.id)).size).toBe(teile.length);
    for (const b of BIOME) {
      for (const ort of b.orte) expect(teile.filter((t) => t.id.startsWith(`biom-${b.landschaft.id}-${ort.id}-`)).length, ort.id).toBe(ort.teile.length);
    }
    expect(alles.gross.length).toBeGreaterThan(400);
    expect(teile.length).toBeLessThan(6000);
  });

  it('hält Stadt, Wege und Wasser frei', () => {
    for (const t of teile) {
      const [x, , z] = t.pos;
      if (/-\d+-(-?\d+)_(-?\d+)$/.test(t.id)) expect(gesperrt(x, z), t.id).toBe(false);
      expect(welt.relief.y(x, z), t.id).toBeGreaterThan(WASSER_Y);
    }
    for (const b of alles.blocker) expect(gesperrt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)).toBe(false);
  });

  it('ist deterministisch und ändert weder Welt noch Gelände', () => {
    const vorher = JSON.stringify([welt.teile, welt.blocker]);
    const hoehe = welt.relief.y(-232, -176);
    expect(baueBiome(welt, BIOME)).toEqual(alles);
    expect(JSON.stringify([welt.teile, welt.blocker])).toBe(vorher);
    expect(welt.relief.y(-232, -176)).toBe(hoehe);
  });

  it('weicht Gebautem, Geformtem und Gesetztem; die übrigen Kennungen bleiben', () => {
    const haus = { kit: 'fantasy-town-kit', model: 'planks', pos: [-232, 0, -176] as [number, number, number], scale: 6, from: 'bau' };
    const mit = baueBiome({ ...welt, teile: [...welt.teile, haus] }, BIOME);
    expect(mit.gross.some((t) => t.id.startsWith('biom-buchenwald-alte-buche-'))).toBe(false);
    const alle = new Map(teile.map((t) => [t.id, t]));
    for (const t of [...mit.gross, ...mit.klein]) expect(t).toEqual(alle.get(t.id));
    const leer = baueBiome({ ...welt, relief: { ...welt.relief, boden: () => 'weg' } }, BIOME);
    expect(leer).toEqual({ gross: [], klein: [], blocker: [], wirkungen: [], wesen: [], schilder: [] });
  });

  it('setzt wenige Tiere weit auseinander an Land; Zier-Tiere sind im Editor nicht setzbar', () => {
    expect(alles.wesen).toHaveLength(BIOME.reduce((n, b) => n + b.wesen.length, 0));
    for (const w of alles.wesen) {
      expect(welt.relief.y(w.p[0], w.p[2])).toBeGreaterThan(WASSER_Y);
      expect(tierInfo(w.a as 'reh')).toBeDefined();
      for (const o of alles.wesen) if (o !== w) expect(Math.hypot(w.p[0] - o.p[0], w.p[2] - o.p[2]), `${w.id} ${o.id}`).toBeGreaterThan(48);
    }
    for (const a of ['wildschwein', 'raupe', 'bergvogel']) expect(istWesenArt(a)).toBe(false);
  });

  it('hat Bänke zum Sitzen', () => {
    const baenke = sitzplaetze(alles.gross);
    for (const [x, z] of [[-227, -176], [-232, 132], [140, 76]]) expect(baenke.some((b) => Math.hypot(b.x - x!, b.z - z!) < SITZ_REICHWEITE)).toBe(true);
  });

  it('lässt vom Abflug an der Achalm ein Stück hinuntergleiten', async () => {
    const [x, z] = [ACHALM.x - 56, ACHALM.z - 13];
    const sim = await WorldPhysicsSimulation.create({ spawn: [x, welt.relief.y(x, z) + 0.3, z], colliders: weltColliders(welt), sensors: [GLEIT_ZONE] });
    let s = sim.getState();
    let gleitet = 0;
    for (let i = 0; i < 60 * 12; i += 1) {
      s = sim.step({ moveX: -1, moveZ: 0.1, jumpHeld: i > 40, jumpPressed: i === 40 }, 1 / 60).state;
      if (s.glide?.mode === 'glide') gleitet += 1;
    }
    expect(gleitet).toBeGreaterThan(120);
    sim.dispose();
  }, 60_000);
});
