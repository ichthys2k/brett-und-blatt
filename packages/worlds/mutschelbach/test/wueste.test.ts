import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { WUESTE } from '../src/biome/wueste';
import { wasserSensoren } from '../src/bruecke';
import { begrenze, inFerne } from '../src/ferne';
import { ostGrenze } from '../src/geo/sandsturm';
import { HEIM_R } from '../src/kranz';
import { LAGEN, rectWelt } from '../src/lage';
import { FernKacheln, fernOrte } from '../src/fernKacheln';
import { landschaftAn, landschaftenFuer } from '../src/landschaften';
import { dauerColliders, weltAbschnitte } from '../src/physik';
import { WASSER_Y, buildRelief } from '../src/relief';
import { WUESTENPLAN, blattFuer } from '../src/schnellreise';
import { schrittKlangAt } from '../src/untergrund';
import { buildWelt } from '../src/welt';
import { landSicht } from './land';
import { FELSBOEGEN, KARAWANSEREI, OASEN, SANDBODEN, TAFELFELS, WUESTENWEGE, WUESTE_GEBIET } from '../src/wueste';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);
const land = landSicht('wueste', relief);

describe('Gebiet der Wüste', () => {
  it('liegt im Osten und bleibt in der Reichweite des Raums', () => {
    const g = rectWelt(LAGEN.wueste, WUESTE_GEBIET);
    expect(g.x0).toBeGreaterThan(HEIM_R);
    for (const v of Object.values(g)) expect(Math.abs(v)).toBeLessThan(WORLD_NET_RADIUS);
    const mitte = land.welt(1600, 2400);
    expect(inFerne(...mitte)).toBe(true);
    expect(begrenze(...mitte)).toEqual(mitte);
    expect(begrenze(3300, mitte[1])).toEqual([ostGrenze(mitte[1]), mitte[1]]);
  });

  it('hat Namen, Karte, Schnellreise, Sandschritte und am Handy dichteren Dunst', () => {
    expect(landschaftAn(...land.welt(1600, 2400))?.name).toBe('Wüste');
    expect(blattFuer(...land.welt(1600, 2400))).toBe(WUESTENPLAN);
    const g = WUESTENPLAN.grenzen;
    for (const a of WUESTENPLAN.gebiete) expect(a.x0 >= g.minX && a.x1 <= g.maxX && a.z0 >= g.minZ && a.z1 <= g.maxZ, a.name).toBe(true);
    expect(MUTSCHELBACH_TRAVEL_TARGETS).toContainEqual([land.welt(1448, 2498)[0], SANDBODEN, land.welt(1448, 2498)[1]]);
    expect(land.y(1448, 2498)).toBeCloseTo(SANDBODEN, 0);
    expect(schrittKlangAt(relief, ...land.welt(1700, 2450))).toBe('schritt-sand');
    const sicht = (handy: boolean) => landschaftenFuer('', handy).find((l) => l.id === 'wueste')!.sicht!;
    expect(sicht(true)).toBeLessThan(sicht(false));
  });

  it('hat bekannte Modelle, wenige Tiere, keine Kamele und alle Orte und Schilder', () => {
    const kacheln = new FernKacheln(welt);
    const teile = [...orte.gross];
    for (let ix = 9; ix <= 16; ix += 1) for (let iz = 14; iz <= 22; iz += 1) {
      const k = kacheln.at(...land.kachel(ix, iz));
      teile.push(...(k?.gross ?? []), ...(k?.klein ?? []));
    }
    for (const t of teile) expect(hasKenneyModel(t), t.model).toBe(true);
    const tiere = orte.wesen.filter((w) => w.id.startsWith('wueste'));
    expect(tiere).toHaveLength(WUESTE.wesen.length);
    expect(tiere.reduce((n, w) => n + w.n, 0)).toBeLessThanOrEqual(10);
    expect(new Set(tiere.map((w) => w.a))).toEqual(new Set(['fuchs', 'hase', 'bergvogel']));
    for (const o of WUESTE.orte) expect(teile.filter((t) => t.id.startsWith(`biom-wueste-${o.id}-`)).length, o.id).toBe(o.teile.length);
    // Die Schilder stehen an der neuen Lage; verglichen wird über die Kennung.
    for (const s of WUESTE.schilder) expect(orte.schilder.filter((o) => o.id === s.id), s.id).toHaveLength(1);
  });

  it('hat Wasser in beiden Oasen', () => {
    for (const o of OASEN) expect(land.y(o.x, o.z)).toBeLessThan(WASSER_Y - 1);
    expect(wasserSensoren().filter((s) => s.id.startsWith('oase'))).toHaveLength(OASEN.length);
    expect(land.y(KARAWANSEREI.x, KARAWANSEREI.z)).toBeCloseTo(SANDBODEN, 1);
  });
});

async function figur(x: number, z: number, y = land.y(x, z)) {
  const kacheln = new FernKacheln(welt);
  const [wx, wz] = land.welt(x, z);
  const sim = await WorldPhysicsSimulation.create({
    spawn: [wx, y + 0.1, wz],
    colliders: dauerColliders(welt),
    sections: weltAbschnitte({ relief, blocker: [...welt.blocker, ...orte.blocker] }, undefined, (ix, iz) => kacheln.at(ix, iz)?.blocker ?? []),
    sensors: wasserSensoren(),
    character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
  });
  return land.sim(sim);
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
    if (i % 6 === 0) expect(pruefer.check(s.welt, 0, i * (1000 / 60)).ok, s.pos.join(' ')).toBe(true);
  }
  return { ziel, s };
}

describe('Zu Fuß in der Wüste', () => {
  for (const [nr, weg] of WUESTENWEGE.entries()) {
    it(`Weg ${nr + 1} ist ohne Hindernisse begehbar, hin und zurück`, async () => {
      for (const lauf of [weg, [...weg].reverse()]) {
        const sim = await figur(...lauf[0]!, land.stand(...lauf[0]!));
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
      expect(begrenze(s.welt[0], s.welt[2]).map(Math.round)).toEqual([Math.round(s.welt[0]), Math.round(s.welt[2])]);
      expect(s.pos[1]).toBeGreaterThan(land.y(s.pos[0], s.pos[2]) - 1);
      sim.dispose();
    }, 60_000);
  }
});
