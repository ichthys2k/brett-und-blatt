import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { WORLD_NET_RADIUS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { LIMITS, PINSEL_RADIUS_MAX, tierInfo } from '@brett-und-blatt/weltbau';
import { describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { FERNE_BIOME } from '../src/biome/index';
import { wasserSensoren } from '../src/bruecke';
import { ALBWEG, ALT_GRENZE, FERN_AB, FERN_GEBIET, AFFENFELSEN, WASSERLOCH, albwegDistance, begrenze } from '../src/ferne';
import { FernKacheln, KACHELN_MAX, fernOrte, kachelnUm } from '../src/fernKacheln';
import { landschaftAn, landschaftenFuer } from '../src/landschaften';
import { ABSCHNITT, dauerColliders, weltAbschnitte } from '../src/physik';
import { WASSER_Y, altesRelief, buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { FERNPLAN, STADTPLAN, blattFuer, karteBauen } from '../src/schnellreise';
import { sitzplaetze } from '../src/sitzen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);

/** Prüfsummen der Höhen (Millimeter, alle 20 m) von vor dem fernen Land, je Streifen von 370 m. Nie anpassen: Gebautes würde verrutschen. */
const HOEHEN_VORHER: readonly (readonly [number, number])[] = [
  [-1480, 613139895],
  [-1110, 244134374],
  [-740, 3802837783],
  [-370, 949030074],
  [0, 3598214094],
  [370, 2258202604],
  [740, 3458550637],
  [1110, 3675844005],
];

describe('Bestandsschutz: innerhalb der alten Welt ändert sich keine Höhe (#2257)', () => {
  it('beginnt erst dort, wo weder Bauen noch der größte Pinsel hinreicht', () => {
    expect(FERN_AB).toBeGreaterThan(LIMITS.radius + PINSEL_RADIUS_MAX + 2);
    expect(FERN_AB).toBeGreaterThan(ALT_GRENZE);
  });

  it('hat dieselben Höhen wie vorher', () => {
    for (const [z0, summe] of HOEHEN_VORHER) {
      const t: string[] = [];
      for (let x = -1480; x <= 1480; x += 20) for (let z = z0; z < z0 + 370; z += 20) t.push(relief.y(x, z).toFixed(3));
      expect(seedNumber(t.join(';')), `ab z = ${z0}`).toBe(summe);
    }
  });

  it('gleicht abseits des Flusses überall dem alten Relief', () => {
    // `altesRelief` ist eingefroren; ab 200 m neben der Echaz sind beide Formeln gleich.
    const alt = altesRelief();
    for (let x = -1480; x <= 1480; x += 13) for (let z = 620; z <= FERN_AB; z += 13) if (relief.y(x, z) !== alt.y(x, z)) throw new Error(`Höhe geändert bei ${x}, ${z}`);
    for (let x = -1200; x <= 800; x += 40) expect(Math.abs(relief.y(x, FERN_AB + 0.01) - relief.y(x, FERN_AB))).toBeLessThan(0.05);
  });
});

describe('Weg, Pass und Savanne', () => {
  it('führt ohne steile Stellen und trocken vom Fluss bis ans Wasserloch', () => {
    let vor: number | null = null;
    for (let i = 1; i < ALBWEG.length; i += 1) {
      const [ax, az] = ALBWEG[i - 1]!;
      const [bx, bz] = ALBWEG[i]!;
      const lang = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < lang; t += 2) {
        const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
        const y = relief.y(x, z);
        expect(albwegDistance(x, z)).toBeLessThan(1e-6);
        expect(y).toBeGreaterThan(WASSER_Y);
        if (vor !== null) expect(Math.abs(y - vor) / 2, `${x}, ${z}`).toBeLessThan(0.75);
        vor = y;
        expect(welt.kollision.blocked(x, z, 0.5), `${x}, ${z}`).toBe(false);
      }
    }
    // Der Sattel liegt tiefer als die Gipfel daneben, die Savanne tief im Kessel.
    expect(relief.y(-304, 1592)).toBeGreaterThan(relief.y(-200, 1592) + 35);
    expect(relief.y(-200, 2100)).toBeLessThan(10);
    expect(relief.y(WASSERLOCH.x, WASSERLOCH.z)).toBeLessThan(WASSER_Y - 0.8);
  });

  it('hält alles in der Reichweite, die Raum und alte Clients annehmen', () => {
    for (const v of Object.values(FERN_GEBIET)) expect(Math.abs(v)).toBeLessThan(WORLD_NET_RADIUS);
    expect(FERN_GEBIET.z1).toBeGreaterThan(2800);
  });

  it('begrenzt auf altes Quadrat und fernes Land', () => {
    expect(begrenze(100, 200)).toEqual([100, 200]);
    expect(begrenze(-200, 2000)).toEqual([-200, 2000]);
    expect(begrenze(2000, 0)).toEqual([ALT_GRENZE, 0]);
    expect(begrenze(900, 1500)).toEqual([900, ALT_GRENZE]);
    expect(begrenze(-200, 4000)).toEqual([-200, FERN_GEBIET.z1]);
    // Westlich der Savanne liegen die Bambusberge (#2385, `bambus.test.ts`); daneben geht es zum nächsten Gebiet zurück.
    expect(begrenze(-900, 2500)).toEqual([-900, 2500]);
    expect(begrenze(-900, 2900)).toEqual([-900, 2860]);
    expect(begrenze(-760, 2920)).toEqual([FERN_GEBIET.x0, 2920]);
  });

  it('hat Namen, Schilder, eine Karte und am Handy dichteren Nebel', () => {
    expect(landschaftAn(-200, 1600)?.name).toBe('Albpass');
    expect(landschaftAn(-200, 2400)?.name).toBe('Savanne');
    expect(orte.schilder.map((s) => s.text).sort()).toEqual(['Affenfelsen', 'Albhütte', 'Albpass', 'Alte Säulen', 'Aussichtsbaum', 'Aussichtsterrasse', 'Bambusberge', 'Bambusberge', 'Bambusberge', 'Baumdorf', 'Farnschlucht', 'Felsentor', 'Flussschlucht', 'Flussschlucht', 'Karawanserei', 'Lehmdorf', 'Nebelschlucht', 'Nebelschlucht', 'Palmenoase', 'Regenwald', 'Regenwald', 'Regenwald', 'Savanne', 'Savanne', 'Savanne', 'Savanne', 'Savanne', 'Sichelbogen', 'Sprungfelsen', 'Stille Quelle', 'Tafelfels', 'Teehaus', 'Tigerlichtung', 'Wasserloch', 'Wüste', 'Wüste', 'Wüste']);
    expect(blattFuer(0, 0)).toBe(STADTPLAN);
    expect(blattFuer(-200, 2400)).toBe(FERNPLAN);
    const punkte = karteBauen([-200, 2400], [[0, 0], [-100, 2300]]);
    expect(punkte.filter((p) => p.kind === 'player')).toHaveLength(1);
    expect(punkte.at(-1)).toMatchObject({ id: 'self', x: -200, z: 2400 });
    const sicht = (handy: boolean) => landschaftenFuer('', handy).find((l) => l.id === 'savanne')!.sicht!;
    expect(sicht(true)).toBeLessThan(sicht(false) * 0.6);
  });

  it('stellt alle Orte und Tiere auf festen Boden, mit Bänken zum Sitzen', () => {
    for (const t of orte.gross) expect(hasKenneyModel(t), t.model).toBe(true);
    expect(new Set(orte.gross.map((t) => t.id)).size).toBe(orte.gross.length);
    for (const b of FERNE_BIOME) for (const o of b.orte) expect(orte.gross.filter((t) => t.id.startsWith(`biom-${b.landschaft.id}-${o.id}-`))).toHaveLength(o.teile.length);
    expect(orte.wesen).toHaveLength(FERNE_BIOME.reduce((n, b) => n + b.wesen.length, 0));
    for (const w of orte.wesen) {
      expect(relief.y(w.p[0], w.p[2]), w.id).toBeGreaterThan(WASSER_Y);
      expect(tierInfo(w.a as 'reh')).toBeDefined();
      for (const o of orte.wesen) if (o !== w) expect(Math.hypot(w.p[0] - o.p[0], w.p[2] - o.p[2]), `${w.id} ${o.id}`).toBeGreaterThan(48);
    }
    expect(sitzplaetze(orte.gross).length).toBeGreaterThanOrEqual(2);
  });
});

describe('Kacheln des fernen Landes', () => {
  it('ergeben zusammen genau die ganze Streuung, jede Pflanze einmal', () => {
    const k = new FernKacheln(welt);
    const ids: string[] = [];
    for (let ix = -12; ix <= 16; ix += 1) for (let iz = 10; iz <= 23; iz += 1) {
      const kachel = k.at(ix, iz);
      for (const t of [...(kachel?.gross ?? []), ...(kachel?.klein ?? [])]) {
        ids.push(t.id);
        expect(hasKenneyModel(t), t.model).toBe(true);
        expect(albwegDistance(t.pos[0], t.pos[2])).toBeGreaterThanOrEqual(5);
      }
    }
    const ganz = baueBiome(welt, FERNE_BIOME);
    const streu = [...ganz.gross, ...ganz.klein].map((t) => t.id).filter((id) => /-\d+-(-?\d+)_(-?\d+)$/.test(id));
    // Am Rand des Gebiets stehen einzelne Pflanzen bis zu eine halbe Rasterweite außerhalb; auch sie gehören zu einer Kachel.
    expect(ids.length).toBeGreaterThan(5000);
    expect(new Set(ids).size).toBe(ids.length);
    const da = new Set(ids);
    expect(streu.filter((id) => !da.has(id)).length).toBeLessThan(20);
    expect(k.anzahl).toBeLessThanOrEqual(KACHELN_MAX);
  });

  it('sind wiederholbar und liegen nur im fernen Land', () => {
    const [a, b] = [new FernKacheln(welt), new FernKacheln(welt)];
    expect(a.at(-2, 17)).toEqual(b.at(-2, 17));
    expect(a.at(0, 0)).toBeNull();
    expect(kachelnUm(0, 5, 420)).toEqual([]);
    // So viele werden am Rechner höchstens zugleich gebraucht: weniger, als behalten werden.
    let meiste = 0;
    for (let z = 1500; z < 2900; z += 60) for (let x = -1500; x < 2100; x += 60) meiste = Math.max(meiste, kachelnUm(x, z, 420 + 48).filter(([ix, iz]) => a.at(ix, iz)).length);
    expect(meiste).toBeLessThanOrEqual(KACHELN_MAX);
  }, 30_000);
});

describe('Zu Fuß in die Savanne', () => {
  async function figur(x: number, z: number) {
    const kacheln = new FernKacheln(welt);
    return WorldPhysicsSimulation.create({
      spawn: [x, relief.y(x, z) + 0.1, z],
      colliders: dauerColliders(welt),
      sections: weltAbschnitte({ relief, blocker: [...welt.blocker, ...orte.blocker] }, undefined, (ix, iz) => kacheln.at(ix, iz)?.blocker ?? []),
      sensors: wasserSensoren(),
      character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
    });
  }

  it('läuft man vom Fluss bis ans Wasserloch durch, und der Raum nimmt jede Pose an', async () => {
    const sim = await figur(...ALBWEG[0]!);
    const pruefer = new WorldMotionTracker();
    let ziel = 1;
    let hoechstens = 0;
    let s = sim.getState();
    let i = 0;
    for (; i < 60 * 420 && ziel < ALBWEG.length; i += 1) {
      const [zx, zz] = ALBWEG[ziel]!;
      const [dx, dz] = [zx - s.pos[0], zz - s.pos[2]];
      const d = Math.hypot(dx, dz);
      if (d < 2) {
        ziel += 1;
        continue;
      }
      s = sim.step({ moveX: dx / d, moveZ: dz / d, jumpHeld: false, jumpPressed: false, sprintHeld: true }, 1 / 60).state;
      hoechstens = Math.max(hoechstens, sim.getStreamStats().sections);
      if (i % 6 === 0) expect(pruefer.check(s.pos, 0, i * (1000 / 60)).ok, s.pos.join(' ')).toBe(true);
      if (i > 60) expect(Math.abs(s.pos[1] - relief.y(s.pos[0], s.pos[2])), s.pos.map(Math.round).join(' ')).toBeLessThan(1.5);
    }
    expect(ziel, s.pos.map(Math.round).join(' ')).toBe(ALBWEG.length);
    // Vom Fluss etwa dreieinhalb Minuten; mit dem Weg vom Markt und quer durch die Savanne gut fünf.
    expect(i / 60).toBeGreaterThan(180);
    expect(i / 60).toBeLessThan(280);
    expect(hoechstens).toBeLessThanOrEqual(16);
    sim.dispose();
  }, 120_000);

  for (const [name, x, z, dx, dz] of [
    ['Westen', -640, 2400, -1, 0],
    ['Osten', 250, 2400, 1, 0],
    ['Süden', -200, 2820, 0, 1],
  ] as const) {
    it(`kommt nach ${name} niemand aus dem Kessel in die Tiefe`, async () => {
      const sim = await figur(x, z);
      let s = sim.getState();
      for (let i = 0; i < 60 * 40; i += 1) s = sim.step({ moveX: dx, moveZ: dz, sprintHeld: true, jumpHeld: i % 60 < 20, jumpPressed: i % 60 === 0 }, 1 / 60).state;
      expect(begrenze(s.pos[0], s.pos[2]).map(Math.round)).toEqual([Math.round(s.pos[0]), Math.round(s.pos[2])]);
      expect(s.pos[1]).toBeGreaterThan(relief.y(s.pos[0], s.pos[2]) - 1);
      expect(s.pos[2]).toBeGreaterThan(FERN_GEBIET.z0);
      sim.dispose();
    }, 60_000);
  }

  it('steigt man über die Stufen auf den Affenfelsen', async () => {
    const sim = await figur(AFFENFELSEN.x - 3, AFFENFELSEN.z + 8.4);
    const stufen = [[0.4, 8.4], [4.2, 8], [7.4, 5], [6, 1], [0, 0]] as const;
    let s = sim.getState();
    for (const [dx, dz] of stufen) {
      for (let i = 0; i < 60 * 5; i += 1) {
        const [wx, wz] = [AFFENFELSEN.x + dx - s.pos[0], AFFENFELSEN.z + dz - s.pos[2]];
        const d = Math.hypot(wx, wz);
        if (d < 0.6 && s.grounded) break;
        const k = Math.min(1, d);
        s = sim.step({ moveX: (wx / (d || 1)) * k, moveZ: (wz / (d || 1)) * k, jumpHeld: i % 70 > 8 && i % 70 < 40, jumpPressed: i % 70 === 9 }, 1 / 60).state;
      }
    }
    expect(s.pos[1]).toBeGreaterThan(relief.y(AFFENFELSEN.x, AFFENFELSEN.z) + 4);
    sim.dispose();
  }, 60_000);
});

it('Abschnitte und Kacheln haben dieselbe Größe', () => {
  expect(ABSCHNITT % 64).toBe(0);
});
