import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { BAMBUS_GEBIET, BAMBUSWEGE, BRUECKEN_EBENE, HAENGEBRUECKEN, HB, SCHLUCHT, haengeHoehe, haengeTeile } from '../src/bambus';
import { baueBiome } from '../src/biome';
import { ALBPASS } from '../src/biome/albpass';
import { BAMBUSBERGE, SPRUNGFELSEN, SPRUNGSTUFEN } from '../src/biome/bambusberge';
import { SAVANNE } from '../src/biome/savanne';
import { UFER_GRUEN } from '../src/biome/savannenBauten';
import { standHoehe, wasserSensoren } from '../src/bruecke';
import { FERN_GEBIET, begrenze, inFerne } from '../src/ferne';
import { FernKacheln, fernOrte } from '../src/fernKacheln';
import { landschaftAn, landschaftenFuer } from '../src/landschaften';
import { dauerColliders, weltAbschnitte } from '../src/physik';
import { buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { BAMBUSPLAN, FERNPLAN, blattFuer, karteBauen } from '../src/schnellreise';
import { duennerBambus } from '../src/sicht';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);

/**
 * Nur an diesen beiden Rändern des Kessels durfte sich etwas ändern: im Westen für die Bambusberge (Westschlucht), im Osten
 * für den Regenwald (#2392, Ostschlucht).
 */
const anschluss = (x: number, z: number) => (x < -520 || x > 150) && z >= 2340 && z <= 2500;

/**
 * Prüfsummen von Albpass und Savanne von vor den Bambusbergen (#2385): Höhen (Millimeter, alle 10 m, x -740 bis 340) je
 * Streifen von 290 m und alle Pflanzen und Orte samt Höhe. Nie anpassen. Einzige Ausnahme: Mit der Ostschlucht (#2392) kam
 * der Ostrand in den Anschluss; die Werte der beiden betroffenen Streifen und der Pflanzen wurden vorher am unveränderten
 * Gelände neu gerechnet.
 */
const HOEHEN_VORHER: readonly (readonly [number, number])[] = [
  [1490, 734627366],
  [1780, 3333522250],
  [2070, 2863823779],
  [2360, 4146859637],
  [2650, 2623589875],
];
const PFLANZEN_VORHER = [8938, 2593300145] as const;

/**
 * Die beiden Länder ohne den Feinschliff (#2426: zwei bzw. drei angehängte Streuschichten, neue Orte, das Ufergrün und das
 * Schild der Albhütte): Die ursprüngliche Bepflanzung ergibt weiter genau die alte Prüfsumme.
 */
const ALBPASS_ALT = { ...ALBPASS, schichten: ALBPASS.schichten.slice(0, 2), orte: ALBPASS.orte.filter((o) => o.id === 'passrast'), schilder: ALBPASS.schilder.filter((s) => s.id !== 'biom-albhuette') };
const SAVANNE_ALT = {
  ...SAVANNE,
  schichten: SAVANNE.schichten.slice(0, 2),
  orte: SAVANNE.orte.filter((o) => ['wasserloch', 'affenfelsen', 'rastlager'].includes(o.id)).map((o) => (o.id === 'wasserloch' ? { ...o, teile: o.teile.slice(0, -UFER_GRUEN.length) } : o)),
};

describe('Bestandsschutz: Albpass und Savanne bleiben (#2385)', () => {
  it('hat außerhalb des Anschlusses dieselben Höhen wie vorher', () => {
    for (const [z0, summe] of HOEHEN_VORHER) {
      const t: string[] = [];
      for (let x = -740; x <= 340; x += 10) for (let z = z0; z < z0 + 290; z += 10) if (!anschluss(x, z)) t.push(relief.y(x, z).toFixed(3));
      expect(seedNumber(t.join(';')), `ab z = ${z0}`).toBe(summe);
    }
  });

  it('trägt im Anschluss nur ab und lässt den Kessel darunter in Ruhe', () => {
    // Östlich von x = -600 liegt der Kesselboden: dort bleibt alles (die Höhen dort sind niedriger als der Schluchtboden).
    for (let x = -600; x <= -520; x += 5) for (let z = 2340; z <= 2500; z += 5) expect(relief.y(x, z), `${x}, ${z}`).toBeLessThan(14);
  });

  it('hat dieselben Pflanzen und Orte', () => {
    const g = baueBiome(welt, [ALBPASS_ALT, SAVANNE_ALT]);
    const t = [...g.gross, ...g.klein].filter((p) => !anschluss(p.pos[0], p.pos[2])).map((p) => `${p.id}:${p.pos.map((v) => v.toFixed(2))}:${p.model}`);
    expect([t.length, seedNumber(t.join(';'))]).toEqual(PFLANZEN_VORHER);
  });
});

describe('Gebiet der Bambusberge', () => {
  it('schließt westlich an und bleibt in der Reichweite des Raums', () => {
    expect(BAMBUS_GEBIET.x1).toBe(FERN_GEBIET.x0);
    for (const v of Object.values(BAMBUS_GEBIET)) expect(Math.abs(v)).toBeLessThan(WORLD_NET_RADIUS);
    expect(inFerne(-1000, 2400)).toBe(true);
    expect(inFerne(-1000, 2900)).toBe(false);
    expect(begrenze(-1600, 2400)).toEqual([BAMBUS_GEBIET.x0, 2400]);
    expect(begrenze(-1000, 1800)).toEqual([-1000, BAMBUS_GEBIET.z0]);
  });

  it('hat Namen, Karte, Schnellreise und am Handy dichteren Nebel', () => {
    expect(landschaftAn(-1000, 2400)?.name).toBe('Bambusberge');
    expect(blattFuer(-1000, 2400)).toBe(BAMBUSPLAN);
    expect(blattFuer(-200, 2400)).toBe(FERNPLAN);
    const g = BAMBUSPLAN.grenzen;
    for (const a of BAMBUSPLAN.gebiete) expect(a.x0 >= g.minX && a.x1 <= g.maxX && a.z0 >= g.minZ && a.z1 <= g.maxZ, a.name).toBe(true);
    expect(karteBauen([-1000, 2400], [[-200, 2400]]).filter((p) => p.kind === 'player')).toHaveLength(0);
    expect(MUTSCHELBACH_TRAVEL_TARGETS).toContainEqual([-852, 39.9, 2420]);
    const sicht = (handy: boolean) => landschaftenFuer('', handy).find((l) => l.id === 'bambusberge')!.sicht!;
    expect(sicht(true)).toBeLessThan(sicht(false));
  });

  it('hat bekannte Modelle, Pandas und Koalas und am Handy nur halb so viel Bambus', () => {
    for (const t of haengeTeile()) expect(hasKenneyModel(t), t.model).toBe(true);
    const tiere = orte.wesen.filter((w) => w.a === 'panda' || w.a === 'koala');
    expect(tiere).toHaveLength(BAMBUSBERGE.wesen.length);
    expect(tiere.reduce((n, w) => n + w.n, 0)).toBeLessThanOrEqual(10);
    const k = new FernKacheln(welt).at(-8, 19)!;
    for (const t of [...k.gross, ...k.klein]) expect(hasKenneyModel(t), t.model).toBe(true);
    const bambus = (l: readonly { model: string }[]) => l.filter((t) => t.model.startsWith('crops_bamboo')).length;
    expect(bambus(k.gross)).toBeGreaterThan(5);
    expect(bambus(duennerBambus(k.gross))).toBe(Math.ceil(bambus(k.gross) / 2));
    expect(duennerBambus(k.gross).length).toBe(k.gross.length - Math.floor(bambus(k.gross) / 2));
    // Bambus hat keinen Kern: Am Handy wird nichts Unsichtbares im Weg stehen.
    for (const b of k.blocker) expect(k.gross.some((t) => t.model.startsWith('crops_bamboo') && t.pos[0] === (b.x0 + b.x1) / 2 && t.pos[2] === (b.z0 + b.z1) / 2)).toBe(false);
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

/** Läuft die Punkte der Reihe nach ab; gibt an, wie weit man kam und wie tief man dabei unter Grund oder Deck lag. */
function laufe(sim: Awaited<ReturnType<typeof figur>>, punkte: readonly (readonly [number, number])[], sekunden: number) {
  const pruefer = new WorldMotionTracker();
  let s = sim.getState();
  let ziel = 0;
  let abweichung = 0;
  for (let i = 0; i < 60 * sekunden && ziel < punkte.length; i += 1) {
    const [dx, dz] = [punkte[ziel]![0] - s.pos[0], punkte[ziel]![1] - s.pos[2]];
    const d = Math.hypot(dx, dz);
    if (d < 2) {
      ziel += 1;
      continue;
    }
    s = sim.step({ moveX: dx / d, moveZ: dz / d, jumpHeld: false, jumpPressed: false, sprintHeld: true }, 1 / 60).state;
    if (i % 6 === 0) expect(pruefer.check(s.pos, 0, i * (1000 / 60)).ok, s.pos.join(' ')).toBe(true);
    if (i > 60) abweichung = Math.max(abweichung, Math.abs(s.pos[1] - standHoehe(relief, s.pos[0], s.pos[2])));
  }
  return { ziel, s, abweichung };
}

describe('Zu Fuß in den Bambusbergen', () => {
  for (const [nr, weg] of BAMBUSWEGE.entries()) {
    it(`Weg ${nr + 1} ist ohne Stufen und Hindernisse begehbar, hin und zurück`, async () => {
      // Aus der Savanne: beim Kesselrand beginnen.
      const punkte = nr === 0 ? [[-480, 2420] as const, ...weg] : weg;
      for (const lauf of [punkte, [...punkte].reverse()]) {
        const sim = await figur(...lauf[0]!);
        const { ziel, s, abweichung } = laufe(sim, lauf, 400);
        expect(ziel, s.pos.map(Math.round).join(' ')).toBe(lauf.length);
        expect(abweichung).toBeLessThan(1.6);
        sim.dispose();
      }
    }, 240_000);
  }

  it('führt über beide Hängebrücken, ohne in die Schlucht zu geraten', async () => {
    for (const z of HAENGEBRUECKEN) {
      expect(relief.y(SCHLUCHT.x, z)).toBeLessThan(BRUECKEN_EBENE - 15);
      for (const seite of [-1, 1]) expect(relief.y(SCHLUCHT.x + seite * (HB.lang + 1), z)).toBeCloseTo(BRUECKEN_EBENE, 1);
      expect(haengeHoehe(SCHLUCHT.x, z)).toBeCloseTo(BRUECKEN_EBENE - HB.durchhang + 0.08, 1);
      const sim = await figur(SCHLUCHT.x - 32, z);
      let s = sim.getState();
      let tiefste = Infinity;
      // Schräg drauflos: Die Seile halten.
      for (let i = 0; i < 60 * 12 && s.pos[0] < SCHLUCHT.x + 28; i += 1) {
        s = sim.step({ moveX: 0.95, moveZ: s.pos[0] < SCHLUCHT.x - HB.lang + 1 ? 0 : 0.3, sprintHeld: true, jumpHeld: false, jumpPressed: false }, 1 / 60).state;
        tiefste = Math.min(tiefste, s.pos[1]);
      }
      expect(s.pos[0], s.pos.join(' ')).toBeGreaterThan(SCHLUCHT.x + 27);
      expect(tiefste).toBeGreaterThan(BRUECKEN_EBENE - 1.3);
      sim.dispose();
    }
  }, 60_000);

  it('wer in der Schlucht unten landet, kommt an beiden Enden wieder hinauf', async () => {
    for (const ende of [SCHLUCHT.z0 - 20, SCHLUCHT.z1 + 20]) {
      const sim = await figur(SCHLUCHT.x, HAENGEBRUECKEN[0] + 60);
      expect(sim.getState().pos[1]).toBeLessThan(BRUECKEN_EBENE - 15);
      const { ziel, s } = laufe(sim, [[SCHLUCHT.x, ende]], 200);
      expect(ziel, s.pos.map(Math.round).join(' ')).toBe(1);
      expect(s.pos[1]).toBeGreaterThan(BRUECKEN_EBENE - 2);
      sim.dispose();
    }
  }, 120_000);

  for (const [name, x, z, dx, dz] of [
    ['Westen', -1440, 2400, -1, 0],
    ['Norden', -1000, 1960, 0, -1],
    ['Süden', -1000, 2800, 0, 1],
    ['Nordostecke', -790, 1960, 1, -1],
  ] as const) {
    it(`kommt nach ${name} niemand in die Tiefe`, async () => {
      const sim = await figur(x, z);
      let s = sim.getState();
      for (let i = 0; i < 60 * 30; i += 1) s = sim.step({ moveX: dx, moveZ: dz, sprintHeld: true, jumpHeld: i % 60 < 20, jumpPressed: i % 60 === 0 }, 1 / 60).state;
      expect(begrenze(s.pos[0], s.pos[2]).map(Math.round)).toEqual([Math.round(s.pos[0]), Math.round(s.pos[2])]);
      expect(s.pos[1]).toBeGreaterThan(relief.y(s.pos[0], s.pos[2]) - 1);
      sim.dispose();
    }, 60_000);
  }

  it('steigt man über die Sprungfelsen nach oben', async () => {
    const sim = await figur(SPRUNGFELSEN.x + 14, SPRUNGFELSEN.z);
    let s = sim.getState();
    for (const [dx, dz] of SPRUNGSTUFEN) {
      for (let i = 0; i < 60 * 5; i += 1) {
        const [wx, wz] = [SPRUNGFELSEN.x + dx - s.pos[0], SPRUNGFELSEN.z + dz - s.pos[2]];
        const d = Math.hypot(wx, wz);
        if (d < 0.6 && s.grounded) break;
        const k = Math.min(1, d);
        s = sim.step({ moveX: (wx / (d || 1)) * k, moveZ: (wz / (d || 1)) * k, jumpHeld: i % 70 > 8 && i % 70 < 40, jumpPressed: i % 70 === 9 }, 1 / 60).state;
      }
    }
    expect(s.pos[1]).toBeGreaterThan(relief.y(SPRUNGFELSEN.x - 5, SPRUNGFELSEN.z) + 4);
    sim.dispose();
  }, 60_000);
});
