import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { REGENWALD } from '../src/biome/regenwald';
import { WUESTE } from '../src/biome/wueste';
import { standHoehe, wasserSensoren } from '../src/bruecke';
import { begrenze, inFerne } from '../src/ferne';
import { FernKacheln, fernOrte } from '../src/fernKacheln';
import { landschaftAn, landschaftenFuer } from '../src/landschaften';
import { dauerColliders, weltAbschnitte } from '../src/physik';
import { REGEN_GEBIET } from '../src/regenwald';
import { WASSER_Y, buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { WUESTENPLAN, blattFuer } from '../src/schnellreise';
import { schrittKlangAt } from '../src/untergrund';
import { buildWelt } from '../src/welt';
import { FELSBOEGEN, KARAWANSEREI, OASEN, SANDBODEN, TAFELFELS, WUESTENWEGE, WUESTE_GEBIET, wuestenWegDistance } from '../src/wueste';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);

/** Nur hier durfte sich im Regenwald etwas ändern: der Einschnitt der Sandschlucht am Ostrand. */
const einschnitt = (x: number, z: number) => x > 1080 && z >= 2340 && z <= 2500;

/**
 * Prüfsummen des Regenwalds von vor der Wüste (#2402), am unveränderten Gelände gerechnet: Höhen (Millimeter, alle 10 m,
 * x 340 bis 1180 ohne den Einschnitt) je Streifen von 320 m und alle Pflanzen und Orte samt Höhe (ohne den Einschnitt, die
 * 4 m am neuen Weg und alles hinter der Wand bei x = 1180). Nie anpassen.
 */
const REGEN_VORHER: readonly (readonly [number, number])[] = [
  [1900, 2191484375],
  [2220, 2963454431],
  [2540, 669501410],
];

describe('Bestandsschutz: Der Regenwald bleibt (#2402)', () => {
  it('hat dieselben Höhen, Pflanzen und Orte wie vorher', () => {
    for (const [z0, summe] of REGEN_VORHER) {
      const t: string[] = [];
      for (let x = 340; x <= 1180; x += 10) for (let z = z0; z < z0 + 320; z += 10) if (!einschnitt(x, z)) t.push(relief.y(x, z).toFixed(3));
      expect(seedNumber(t.join(';')), `ab z = ${z0}`).toBe(summe);
    }
    const g = baueBiome(welt, [REGENWALD]);
    const t = [...g.gross, ...g.klein]
      .filter((p) => p.pos[0]! < 1180 && !einschnitt(p.pos[0]!, p.pos[2]!) && wuestenWegDistance(p.pos[0]!, p.pos[2]!) >= 4)
      .map((p) => `${p.id}:${p.pos.map((v) => v.toFixed(2))}:${p.model}`);
    expect([t.length, seedNumber(t.join(';'))]).toEqual([14329, 985881900]);
  });

  it('wird im Einschnitt nur abgetragen', () => {
    expect(relief.y(1180, 2420)).toBeLessThan(20);
    expect(relief.y(1180, 2250)).toBeGreaterThan(60);
  });
});

describe('Gebiet der Wüste', () => {
  it('schließt östlich an und bleibt in der Reichweite des Raums', () => {
    expect(WUESTE_GEBIET.x0).toBe(REGEN_GEBIET.x1);
    for (const v of Object.values(WUESTE_GEBIET)) expect(Math.abs(v)).toBeLessThan(WORLD_NET_RADIUS);
    expect(inFerne(1600, 2400)).toBe(true);
    expect(begrenze(2300, 2400)).toEqual([WUESTE_GEBIET.x1, 2400]);
    expect(begrenze(1600, 1800)).toEqual([1600, WUESTE_GEBIET.z0]);
  });

  it('hat Namen, Karte, Schnellreise, Sandschritte und am Handy dichteren Dunst', () => {
    expect(landschaftAn(1600, 2400)?.name).toBe('Wüste');
    expect(blattFuer(1600, 2400)).toBe(WUESTENPLAN);
    const g = WUESTENPLAN.grenzen;
    for (const a of WUESTENPLAN.gebiete) expect(a.x0 >= g.minX && a.x1 <= g.maxX && a.z0 >= g.minZ && a.z1 <= g.maxZ, a.name).toBe(true);
    expect(MUTSCHELBACH_TRAVEL_TARGETS).toContainEqual([1448, SANDBODEN, 2498]);
    expect(relief.y(1448, 2498)).toBeCloseTo(SANDBODEN, 0);
    expect(schrittKlangAt(relief, 1700, 2450)).toBe('schritt-sand');
    const sicht = (handy: boolean) => landschaftenFuer('', handy).find((l) => l.id === 'wueste')!.sicht!;
    expect(sicht(true)).toBeLessThan(sicht(false));
  });

  it('hat bekannte Modelle, wenige Tiere, keine Kamele und alle Orte und Schilder', () => {
    const kacheln = new FernKacheln(welt);
    const teile = [...orte.gross];
    for (let ix = 9; ix <= 16; ix += 1) for (let iz = 14; iz <= 22; iz += 1) teile.push(...(kacheln.at(ix, iz)?.gross ?? []), ...(kacheln.at(ix, iz)?.klein ?? []));
    for (const t of teile) expect(hasKenneyModel(t), t.model).toBe(true);
    const tiere = orte.wesen.filter((w) => w.id.startsWith('wueste'));
    expect(tiere).toHaveLength(WUESTE.wesen.length);
    expect(tiere.reduce((n, w) => n + w.n, 0)).toBeLessThanOrEqual(10);
    expect(new Set(tiere.map((w) => w.a))).toEqual(new Set(['fuchs', 'hase', 'bergvogel']));
    for (const o of WUESTE.orte) expect(teile.filter((t) => t.id.startsWith(`biom-wueste-${o.id}-`)).length, o.id).toBe(o.teile.length);
    expect(orte.schilder.filter((s) => WUESTE.schilder.includes(s))).toHaveLength(WUESTE.schilder.length);
  });

  it('hat Wasser in beiden Oasen', () => {
    for (const o of OASEN) expect(relief.y(o.x, o.z)).toBeLessThan(WASSER_Y - 1);
    expect(wasserSensoren().filter((s) => s.id.startsWith('oase'))).toHaveLength(OASEN.length);
    expect(relief.y(KARAWANSEREI.x, KARAWANSEREI.z)).toBeCloseTo(SANDBODEN, 1);
  });
});

async function figur(x: number, z: number, y = relief.y(x, z)) {
  const kacheln = new FernKacheln(welt);
  return WorldPhysicsSimulation.create({
    spawn: [x, y + 0.1, z],
    colliders: dauerColliders(welt),
    sections: weltAbschnitte({ relief, blocker: [...welt.blocker, ...orte.blocker] }, undefined, (ix, iz) => kacheln.at(ix, iz)?.blocker ?? []),
    sensors: wasserSensoren(),
    character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
  });
}

/** Läuft die Punkte der Reihe nach ab. */
function laufe(sim: Awaited<ReturnType<typeof figur>>, punkte: readonly (readonly [number, number])[], sekunden: number) {
  const pruefer = new WorldMotionTracker();
  let s = sim.getState();
  let ziel = 0;
  for (let i = 0; i < 60 * sekunden && ziel < punkte.length; i += 1) {
    const [dx, dz] = [punkte[ziel]![0] - s.pos[0], punkte[ziel]![1] - s.pos[2]];
    const d = Math.hypot(dx, dz);
    if (d < 2) {
      ziel += 1;
      continue;
    }
    s = sim.step({ moveX: dx / d, moveZ: dz / d, jumpHeld: false, jumpPressed: false, sprintHeld: true }, 1 / 60).state;
    if (i % 6 === 0) expect(pruefer.check(s.pos, 0, i * (1000 / 60)).ok, s.pos.join(' ')).toBe(true);
  }
  return { ziel, s };
}

describe('Zu Fuß in der Wüste', () => {
  for (const [nr, weg] of WUESTENWEGE.entries()) {
    it(`Weg ${nr + 1} ist ohne Hindernisse begehbar, hin und zurück`, async () => {
      for (const lauf of [weg, [...weg].reverse()]) {
        const sim = await figur(...lauf[0]!, standHoehe(relief, ...lauf[0]!));
        const { ziel, s } = laufe(sim, lauf, 300);
        expect(ziel, s.pos.map(Math.round).join(' ')).toBe(lauf.length);
        sim.dispose();
      }
    }, 240_000);
  }

  it('steht oben auf dem Tafelfels, und ohne die Rampe kommt man nicht hinauf', async () => {
    const t = TAFELFELS;
    const oben = await figur(t.rampeVon - 6, t.z);
    const { ziel, s } = laufe(oben, [[t.x - 4, t.z]], 60);
    expect(ziel).toBe(1);
    expect(s.pos[1]).toBeCloseTo(SANDBODEN + t.hoehe, 0);
    oben.dispose();
    const wand = await figur(t.x, t.z + 50);
    const r = laufe(wand, [[t.x, t.z]], 15);
    expect(r.s.pos[1]).toBeLessThan(SANDBODEN + 6);
    wand.dispose();
  }, 120_000);

  it('geht unter beiden Felsbögen hindurch', async () => {
    for (const b of FELSBOEGEN) {
      const [dx, dz] = b.laengs === 'x' ? [0, 14] : [14, 0];
      const sim = await figur(b.x - dx, b.z - dz);
      const { ziel, s } = laufe(sim, [[b.x + dx, b.z + dz]], 20);
      expect(ziel, s.pos.map(Math.round).join(' ')).toBe(1);
      sim.dispose();
    }
  }, 60_000);

  it('wer in der Oase schwimmt, kommt wieder ans Ufer', async () => {
    for (const o of OASEN) {
      const sim = await figur(o.x, o.z, WASSER_Y - 0.5);
      const { ziel } = laufe(sim, [[o.x - o.r - 20, o.z - o.r - 20]], 60);
      expect(ziel).toBe(1);
      sim.dispose();
    }
  }, 60_000);

  for (const [name, x, z, dx, dz] of [
    ['Osten', 2050, 2300, 1, 0],
    ['Norden', 1700, 1960, 0, -1],
    ['Süden', 1700, 2800, 0, 1],
    ['Südostecke', 2050, 2800, 1, 1],
    ['Südwestecke', 1220, 2800, -1, 1],
  ] as const) {
    it(`kommt nach ${name} niemand aus dem Land`, async () => {
      const sim = await figur(x, z);
      let s = sim.getState();
      for (let i = 0; i < 60 * 30; i += 1) s = sim.step({ moveX: dx, moveZ: dz, sprintHeld: true, jumpHeld: i % 60 < 20, jumpPressed: i % 60 === 0 }, 1 / 60).state;
      expect(begrenze(s.pos[0], s.pos[2]).map(Math.round)).toEqual([Math.round(s.pos[0]), Math.round(s.pos[2])]);
      expect(s.pos[1]).toBeGreaterThan(relief.y(s.pos[0], s.pos[2]) - 1);
      sim.dispose();
    }, 60_000);
  }
});
