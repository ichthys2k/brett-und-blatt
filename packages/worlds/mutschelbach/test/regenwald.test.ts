import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { BAMBUSBERGE } from '../src/biome/bambusberge';
import { REGENWALD } from '../src/biome/regenwald';
import { standHoehe, wasserSensoren } from '../src/bruecke';
import { FERN_GEBIET, begrenze, inFerne } from '../src/ferne';
import { FernKacheln, fernOrte } from '../src/fernKacheln';
import { landschaftAn, landschaftenFuer } from '../src/landschaften';
import { dauerColliders, weltAbschnitte } from '../src/physik';
import { FARNSCHLUCHT, FLUSS, PLATTFORMEN_REGEN, REGENBRUECKEN, REGEN_GEBIET, STUFE, TREPPEN_REGEN, URWALDWEGE, schauerAktiv, stufen, urwaldDeck, urwaldTeile } from '../src/regenwald';
import { WASSER_Y, buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { REGENWALDPLAN, blattFuer } from '../src/schnellreise';
import { duennerBambus } from '../src/sicht';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);

/**
 * Prüfsummen der Bambusberge von vor dem Regenwald (#2392): Höhen (Millimeter, alle 10 m) je Streifen von 320 m und alle
 * Pflanzen und Orte samt Höhe. Nie anpassen. Albpass und Savanne hält `bambus.test.ts` fest.
 */
const BAMBUS_VORHER: readonly (readonly [number, number])[] = [
  [1900, 440143843],
  [2220, 620246081],
  [2540, 1110282000],
];

describe('Bestandsschutz: Die Bambusberge bleiben (#2392)', () => {
  it('hat dieselben Höhen, Pflanzen und Orte wie vorher', () => {
    for (const [z0, summe] of BAMBUS_VORHER) {
      const t: string[] = [];
      for (let x = -1500; x <= -740; x += 10) for (let z = z0; z < z0 + 320; z += 10) t.push(relief.y(x, z).toFixed(3));
      expect(seedNumber(t.join(';')), `ab z = ${z0}`).toBe(summe);
    }
    const g = baueBiome(welt, [BAMBUSBERGE]);
    const t = [...g.gross, ...g.klein].map((p) => `${p.id}:${p.pos.map((v) => v.toFixed(2))}:${p.model}`);
    expect([t.length, seedNumber(t.join(';'))]).toEqual([8470, 3283218721]);
  });
});

describe('Gebiet des Regenwalds', () => {
  it('schließt östlich an und bleibt in der Reichweite des Raums', () => {
    expect(REGEN_GEBIET.x0).toBe(FERN_GEBIET.x1);
    for (const v of Object.values(REGEN_GEBIET)) expect(Math.abs(v)).toBeLessThan(WORLD_NET_RADIUS);
    expect(inFerne(800, 2400)).toBe(true);
    expect(inFerne(800, 2900)).toBe(false);
    expect(begrenze(1180, 1800)).toEqual([REGEN_GEBIET.x1, REGEN_GEBIET.z0]);
    expect(begrenze(800, 1800)).toEqual([800, REGEN_GEBIET.z0]);
  });

  it('hat Namen, Karte, Schnellreise und am Handy dichteren Nebel', () => {
    expect(landschaftAn(800, 2400)?.name).toBe('Regenwald');
    expect(blattFuer(800, 2400)).toBe(REGENWALDPLAN);
    const g = REGENWALDPLAN.grenzen;
    for (const a of REGENWALDPLAN.gebiete) expect(a.x0 >= g.minX && a.x1 <= g.maxX && a.z0 >= g.minZ && a.z1 <= g.maxZ, a.name).toBe(true);
    expect(MUTSCHELBACH_TRAVEL_TARGETS).toContainEqual([524, STUFE.tal, 2416]);
    expect(relief.y(524, 2416)).toBeCloseTo(STUFE.tal, 0);
    const sicht = (handy: boolean) => landschaftenFuer('', handy).find((l) => l.id === 'regenwald')!.sicht!;
    expect(sicht(true)).toBeLessThan(sicht(false));
  });

  it('hat bekannte Modelle, wenige Tiere und am Handy weniger Unterwuchs', () => {
    for (const t of [...urwaldTeile(), ...orte.gross]) expect(hasKenneyModel(t), t.model).toBe(true);
    const tiere = orte.wesen.filter((w) => w.id.startsWith('regenwald'));
    expect(tiere).toHaveLength(REGENWALD.wesen.length);
    expect(tiere.reduce((n, w) => n + w.n, 0)).toBeLessThanOrEqual(10);
    expect(new Set(tiere.map((w) => w.a))).toEqual(new Set(['affe', 'tiger', 'papagei']));
    const k = new FernKacheln(welt).at(6, 19)!;
    for (const t of [...k.gross, ...k.klein]) expect(hasKenneyModel(t), t.model).toBe(true);
    expect(k.gross.length).toBeGreaterThan(20);
    expect(duennerBambus(k.klein).length).toBeLessThan(k.klein.length * 0.8);
    // Ausgedünnt werden nur Pflanzen ohne festen Kern.
    expect(duennerBambus(k.gross)).toEqual(k.gross);
  });

  it('der Schauer kommt ab und zu und ist meist vorbei', () => {
    let an = 0;
    for (let t = 0; t < 2_400_000; t += 1000) if (schauerAktiv(t)) an += 1;
    expect(an).toBe(600);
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

/** Läuft die Punkte der Reihe nach ab (mit `sprint` oder gehend). */
function laufe(sim: Awaited<ReturnType<typeof figur>>, punkte: readonly (readonly [number, number])[], sekunden: number, { nah = 2, sprint = true } = {}) {
  const pruefer = new WorldMotionTracker();
  let s = sim.getState();
  let ziel = 0;
  let abweichung = 0;
  for (let i = 0; i < 60 * sekunden && ziel < punkte.length; i += 1) {
    const [dx, dz] = [punkte[ziel]![0] - s.pos[0], punkte[ziel]![1] - s.pos[2]];
    const d = Math.hypot(dx, dz);
    if (d < nah) {
      ziel += 1;
      continue;
    }
    s = sim.step({ moveX: dx / d, moveZ: dz / d, jumpHeld: false, jumpPressed: false, sprintHeld: sprint }, 1 / 60).state;
    if (i % 6 === 0) expect(pruefer.check(s.pos, 0, i * (1000 / 60)).ok, s.pos.join(' ')).toBe(true);
    if (i > 60) abweichung = Math.max(abweichung, Math.abs(s.pos[1] - standHoehe(relief, s.pos[0], s.pos[2])));
  }
  return { ziel, s, abweichung };
}

describe('Zu Fuß im Regenwald', () => {
  for (const [nr, weg] of URWALDWEGE.entries()) {
    it(`Weg ${nr + 1} ist ohne Hindernisse begehbar, hin und zurück`, async () => {
      // Aus der Savanne: beim Kesselrand beginnen.
      const punkte = nr === 0 ? [[100, 2420] as const, ...weg] : weg;
      for (const lauf of [punkte, [...punkte].reverse()]) {
        const sim = await figur(...lauf[0]!, standHoehe(relief, ...lauf[0]!));
        const { ziel, s, abweichung } = laufe(sim, lauf, 400);
        expect(ziel, s.pos.map(Math.round).join(' ')).toBe(lauf.length);
        expect(abweichung).toBeLessThan(1.6);
        sim.dispose();
      }
    }, 240_000);
  }

  it('führt über alle Hängebrücken, ohne in die Schlucht zu geraten', async () => {
    for (const b of REGENBRUECKEN) {
      expect(relief.y(b.x, b.z)).toBeLessThan(b.ebene - 9);
      for (const seite of [-1, 1]) expect(relief.y(b.x + seite * (b.lang + 1), b.z)).toBeCloseTo(b.ebene, 1);
      const sim = await figur(b.x - b.lang - 6, b.z);
      let s = sim.getState();
      let tiefste = Infinity;
      for (let i = 0; i < 60 * 12 && s.pos[0] < b.x + b.lang + 4; i += 1) {
        s = sim.step({ moveX: 0.95, moveZ: s.pos[0] < b.x - b.lang + 1 ? 0 : 0.3, sprintHeld: true, jumpHeld: false, jumpPressed: false }, 1 / 60).state;
        tiefste = Math.min(tiefste, s.pos[1]);
      }
      expect(s.pos[0], s.pos.join(' ')).toBeGreaterThan(b.x + b.lang + 3);
      expect(tiefste).toBeGreaterThan(b.ebene - 1.3);
      sim.dispose();
    }
  }, 60_000);

  it('hat Wasser im Fluss und trockenen Grund in der Farnschlucht', () => {
    expect(relief.y(FLUSS.x, 2500)).toBeLessThan(WASSER_Y - 1);
    expect(relief.y(FARNSCHLUCHT.x, 2500)).toBeCloseTo(STUFE.mitte - FARNSCHLUCHT.tiefe, 1);
  });

  for (const [name, s, ufer] of [
    ['Fluss', FLUSS, STUFE.tal],
    ['Farnschlucht', FARNSCHLUCHT, STUFE.mitte],
  ] as const) {
    it(`wer unten in der Schlucht (${name}) landet, kommt an beiden Enden wieder hinauf`, async () => {
      for (const ende of [s.z0 - 15, s.z1 + 15]) {
        const sim = await figur(s.x, 2500);
        expect(sim.getState().pos[1]).toBeLessThan(ufer - 9);
        const { ziel, s: st } = laufe(sim, [[s.x, ende]], 300);
        expect(ziel, st.pos.map(Math.round).join(' ')).toBe(1);
        expect(st.pos[1]).toBeGreaterThan(ufer - 2);
        sim.dispose();
      }
    }, 120_000);
  }

  it('geht man ohne Sprung durchs Baumdorf hinauf, hinüber und wieder hinunter', async () => {
    const punkte: [number, number][] = [
      [689, 2475.5],
      [700.5, 2475.5],
      [710, 2476.5],
      [721, 2476.5],
      [725, 2477],
      [725, 2500],
      [720, 2501.5],
      [703, 2501.5],
    ];
    for (const lauf of [punkte, [...punkte].reverse()]) {
      const sim = await figur(...lauf[0]!);
      let s = sim.getState();
      const hoehen: number[] = [];
      for (const p of lauf) {
        const r = laufe(sim, [p], 30, { nah: 0.7, sprint: false });
        expect(r.ziel, `${p} ${r.s.pos.map((v) => v.toFixed(1))}`).toBe(1);
        s = r.s;
        hoehen.push(s.pos[1]);
      }
      expect(Math.max(...hoehen)).toBeGreaterThan(15.8);
      expect(s.pos[1]).toBeCloseTo(STUFE.tal, 0);
      sim.dispose();
    }
  }, 120_000);

  it('steigt auf den Aussichtsbaum und wieder ab, das Geländer hält', async () => {
    const sim = await figur(982, 2267.5);
    let r = laufe(sim, [[1006, 2267.5]], 40, { nah: 0.8, sprint: false });
    expect(r.ziel).toBe(1);
    expect(r.s.pos[1]).toBeGreaterThan(32.8);
    // Gegen das Geländer: man bleibt oben.
    let s = r.s;
    for (let i = 0; i < 60 * 4; i += 1) s = sim.step({ moveX: 0, moveZ: 1, sprintHeld: true, jumpHeld: false, jumpPressed: false }, 1 / 60).state;
    expect(s.pos[1]).toBeGreaterThan(32.8);
    expect(s.pos[2]).toBeLessThan(2276.2);
    r = laufe(sim, [[1001, 2267.5], [982, 2267.5]], 40, { nah: 0.8, sprint: false });
    expect(r.ziel).toBe(2);
    expect(r.s.pos[1]).toBeCloseTo(STUFE.hoch, 0);
    sim.dispose();
  }, 60_000);

  it('unter dem Steg und der Treppe in der Luft läuft man durch', async () => {
    const sim = await figur(716, 2490);
    const r = laufe(sim, [[716, 2464]], 20, { sprint: false });
    expect(r.ziel).toBe(1);
    expect(r.s.pos[1]).toBeCloseTo(STUFE.tal, 0);
    sim.dispose();
  }, 60_000);

  it('hat Treppenstufen, die man ohne Sprung nimmt, und Decks auf ebenem Grund', () => {
    for (const t of TREPPEN_REGEN) {
      const s = stufen(t);
      let vor = t.tief;
      for (const d of s) {
        expect(d.oben - vor).toBeLessThanOrEqual(0.251);
        vor = d.oben;
      }
      expect(vor).toBeCloseTo(t.hoch, 6);
    }
    for (const t of TREPPEN_REGEN.filter((e) => e.grund < e.tief - 0.4)) expect(relief.y(t.von - 0.5, t.z0 + 1.5)).toBeCloseTo(t.tief, 1);
    for (const d of PLATTFORMEN_REGEN) expect(urwaldDeck((d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2)).toBe(d.oben);
  });

  for (const [name, x, z, dx, dz] of [
    ['Osten', 1130, 2200, 1, 0],
    ['Norden', 760, 1960, 0, -1],
    ['Süden', 760, 2800, 0, 1],
    ['Südostecke', 1130, 2800, 1, 1],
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
