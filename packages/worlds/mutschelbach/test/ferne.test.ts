import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { WORLD_NET_RADIUS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { tierInfo } from '@brett-und-blatt/weltbau';
import { describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { FERNE_BIOME, UEBERGANG } from '../src/biome/index';
import { brueckenHoehe, standHoehe, wasserSensoren } from '../src/bruecke';
import { NEUE_LANDSCHAFT } from '../src/geo/landschaft';
import { HEIM_R } from '../src/kranz';
import { FERN_GEBIETE } from '../src/lande';
import { ALBWEG, FERN_AB, FERN_GEBIET, WELT_GRENZE, AFFENFELSEN, WASSERLOCH, albwegDistance, begrenze } from '../src/ferne';
import { suedGrenze } from '../src/geo/bodensee';
import { westGrenze } from '../src/geo/schlucht';
import { nordGrenze } from '../src/geo/tafelberge';
import { LAGEN, toWelt } from '../src/lage';
import { FernKacheln, KACHELN_MAX, fernOrte, kachelnUm } from '../src/fernKacheln';
import { landschaftAn, landschaftenFuer } from '../src/landschaften';
import { ABSCHNITT, dauerColliders, weltAbschnitte } from '../src/physik';
import { WASSER_Y, buildRelief } from '../src/relief';
import { FERNPLAN, STADTPLAN, blattFuer, karteBauen } from '../src/schnellreise';
import { sitzplaetze } from '../src/sitzen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);

describe('Übergang ins ferne Land (#2257)', () => {
  it('beginnt hinter der Heimat', () => {
    // Die Savanne ist an die Stadt gerückt: Albpass und Albhochland liegen in Reichweite des Welt-Editors, aber hinter der Heimat.
    expect(FERN_AB).toBeGreaterThan(HEIM_R);
  });

  // Die Höhen der Heimat (bis 950 m) und die Kerne der Länder hält `lage.test.ts` mit Prüfsummen fest.
  it('geht ohne Sprung in der Höhe in das ferne Land über', () => {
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
        // Über die Donau trägt die Brücke.
        expect(standHoehe(relief, x, z)).toBeGreaterThan(WASSER_Y);
        if (vor !== null && brueckenHoehe(x, z) === null) expect(Math.abs(y - vor) / 2, `${x}, ${z}`).toBeLessThan(0.75);
        vor = y;
        expect(welt.kollision.blocked(x, z, 0.5), `${x}, ${z}`).toBe(false);
      }
    }
    // Früher ein Sattel zwischen Gipfeln; in der neuen Landschaft läuft die Alb ohne Pass zur Donau aus.
    if (NEUE_LANDSCHAFT) expect(Math.abs(relief.y(-304, 1690) - relief.y(-200, 1690))).toBeLessThan(8);
    else expect(relief.y(-304, 1192)).toBeGreaterThan(relief.y(-200, 1192) + 35);
    expect(relief.y(-200, NEUE_LANDSCHAFT ? 1830 : 1700)).toBeLessThan(10);
    expect(relief.y(...toWelt(LAGEN.savanne, WASSERLOCH.x, WASSERLOCH.z))).toBeLessThan(WASSER_Y - 0.8);
  });

  it('hält alles in der Reichweite, die Raum und alte Clients annehmen', () => {
    for (const v of Object.values(FERN_GEBIET)) expect(Math.abs(v)).toBeLessThan(WORLD_NET_RADIUS);
    expect(FERN_GEBIET.z1).toBeGreaterThan(2400);
  });

  it('begrenzt auf das Quadrat der Welt', () => {
    for (const [x, z] of [[100, 200], [-200, 2000], [2000, 0], [900, 1500], [-900, 2900], [-2000, -240]] as const) expect(begrenze(x, z)).toEqual([x, z]);
    // Nach Süden reicht die neue Landschaft bis in den Bodensee und vor die Alpen.
    expect(begrenze(-200, 4000)).toEqual([-200, NEUE_LANDSCHAFT ? suedGrenze(-200) : WELT_GRENZE]);
    // Im Westen endet die neue Landschaft an der Schlucht.
    const westen = NEUE_LANDSCHAFT ? westGrenze(-WELT_GRENZE) : -WELT_GRENZE;
    // Im Norden stehen die Tafelberge.
    expect(begrenze(-4000, -4000)).toEqual([westen, NEUE_LANDSCHAFT ? nordGrenze(westen) : -WELT_GRENZE]);
  });

  it('hat Namen, Schilder, eine Karte und am Handy dichteren Nebel', () => {
    expect(landschaftAn(-200, NEUE_LANDSCHAFT ? 1620 : 1200)?.name).toBe('Donautal');
    expect(landschaftAn(-200, 2000)?.name).toBe('Savanne');
    expect(orte.schilder.map((s) => s.text).sort()).toEqual(['Affenfelsen', 'Albhütte', 'Alte Säulen', 'Aussichtsbaum', 'Aussichtsterrasse', 'Bambusberge', 'Bambusberge', 'Bambusberge', 'Baumdorf', 'Donau', 'Donautal', 'Farnschlucht', 'Felsentor', 'Flussschlucht', 'Flussschlucht', 'Karawanserei', 'Lehmdorf', 'Nebelschlucht', 'Nebelschlucht', 'Palmenoase', 'Regenwald', 'Regenwald', 'Regenwald', 'Savanne', 'Savanne', 'Savanne', 'Savanne', ...(NEUE_LANDSCHAFT ? ['Schlossberg'] : []), 'Sichelbogen', 'Sprungfelsen', 'Stille Quelle', 'Tafelfels', 'Teehaus', 'Tigerlichtung', ...(NEUE_LANDSCHAFT ? ['Tübingen', 'Tübingen'] : []), 'Wasserloch', 'Wüste', 'Wüste', 'Wüste']);
    expect(blattFuer(0, 0)).toBe(STADTPLAN);
    expect(blattFuer(-200, 2000)).toBe(FERNPLAN);
    const punkte = karteBauen([-200, 2000], [[0, 0], [-100, 1900]]);
    expect(punkte.filter((p) => p.kind === 'player')).toHaveLength(1);
    expect(punkte.at(-1)).toMatchObject({ id: 'self', x: -200, z: 2000 });
    const sicht = (handy: boolean) => landschaftenFuer('', handy).find((l) => l.id === 'savanne')!.sicht!;
    expect(sicht(true)).toBeLessThan(sicht(false) * 0.6);
  });

  it('stellt alle Orte und Tiere auf festen Boden, mit Bänken zum Sitzen', () => {
    for (const t of orte.gross) expect(hasKenneyModel(t), t.model).toBe(true);
    expect(new Set(orte.gross.map((t) => t.id)).size).toBe(orte.gross.length);
    for (const b of FERNE_BIOME) for (const o of b.orte) expect(orte.gross.filter((t) => t.id.startsWith(`biom-${b.landschaft.id}-${o.id}-`))).toHaveLength(o.teile.length);
    expect(orte.wesen).toHaveLength([...FERNE_BIOME, UEBERGANG].reduce((n, b) => n + b.wesen.length, 0));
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
    const kacheln = new Set<string>();
    for (const g of FERN_GEBIETE) {
      for (let ix = Math.floor(g.x0 / ABSCHNITT) - 1; ix <= Math.floor(g.x1 / ABSCHNITT) + 1; ix += 1) {
        for (let iz = Math.floor(g.z0 / ABSCHNITT) - 1; iz <= Math.floor(g.z1 / ABSCHNITT) + 1; iz += 1) kacheln.add(`${ix},${iz}`);
      }
    }
    for (const key of kacheln) {
      const [ix, iz] = key.split(',').map(Number) as [number, number];
      // Jedes Mal neu rechnen lassen reicht: Dieselbe Kachel ergibt immer dieselben Teile.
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
    // Ob eine Kachel Inhalt hat, je Kachel nur einmal rechnen: Seit den Übergängen ist fast überall etwas.
    const inhalt = new Map<string, boolean>();
    const hat = (ix: number, iz: number) => {
      let v = inhalt.get(`${ix},${iz}`);
      if (v === undefined) inhalt.set(`${ix},${iz}`, (v = a.at(ix, iz) !== null));
      return v;
    };
    for (let z = -2100; z < 2900; z += 90) for (let x = -2000; x < 2100; x += 90) meiste = Math.max(meiste, kachelnUm(x, z, 420 + 48).filter(([ix, iz]) => hat(ix, iz)).length);
    expect(meiste).toBeLessThanOrEqual(KACHELN_MAX);
    // Rechnet Tausende Kacheln des ganzen Landes und braucht auf den CI-Läufern über 30 s.
  }, 90_000);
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
      if (i > 60) expect(Math.abs(s.pos[1] - standHoehe(relief, s.pos[0], s.pos[2])), s.pos.map(Math.round).join(' ')).toBeLessThan(1.5);
    }
    expect(ziel, s.pos.map(Math.round).join(' ')).toBe(ALBWEG.length);
    // Vom Fluss knapp drei Minuten (die Savanne ist 400 m näher gerückt); mit dem Weg vom Markt und quer durch sie gut vier.
    expect(i / 60).toBeGreaterThan(150);
    expect(i / 60).toBeLessThan(280);
    expect(hoechstens).toBeLessThanOrEqual(16);
    sim.dispose();
  }, 120_000);

  for (const [name, x, z, dx, dz] of [
    ['Westen', -640, 2000, -1, 0],
    ['Osten', 250, 2000, 1, 0],
    ['Süden', -200, 2420, 0, 1],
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
    const fels = toWelt(LAGEN.savanne, AFFENFELSEN.x, AFFENFELSEN.z);
    const sim = await figur(fels[0] - 3, fels[1] + 8.4);
    const stufen = [[0.4, 8.4], [4.2, 8], [7.4, 5], [6, 1], [0, 0]] as const;
    let s = sim.getState();
    for (const [dx, dz] of stufen) {
      for (let i = 0; i < 60 * 5; i += 1) {
        const [wx, wz] = [fels[0] + dx - s.pos[0], fels[1] + dz - s.pos[2]];
        const d = Math.hypot(wx, wz);
        if (d < 0.6 && s.grounded) break;
        const k = Math.min(1, d);
        s = sim.step({ moveX: (wx / (d || 1)) * k, moveZ: (wz / (d || 1)) * k, jumpHeld: i % 70 > 8 && i % 70 < 40, jumpPressed: i % 70 === 9 }, 1 / 60).state;
      }
    }
    expect(s.pos[1]).toBeGreaterThan(relief.y(...fels) + 4);
    sim.dispose();
  }, 60_000);
});

it('Abschnitte und Kacheln haben dieselbe Größe', () => {
  expect(ABSCHNITT % 64).toBe(0);
});

describe('Wiese vor dem Nordwestgrat', () => {
  const teile = [...orte.gross, ...orte.klein].filter((t) => t.id.startsWith('biom-nordwestwiese-'));

  it('ist sparsam bepflanzt und bleibt im Nordwesten zwischen Waldrand und Grat', () => {
    expect(teile.length).toBeGreaterThan(80);
    expect(teile.length).toBeLessThan(900);
    for (const t of teile) {
      const [x, , z] = t.pos;
      expect(x, t.id).toBeLessThan(0);
      expect(z, t.id).toBeLessThan(0);
      expect(Math.hypot(x, z), t.id).toBeGreaterThan(500);
      expect(Math.hypot(x, z), t.id).toBeLessThan(HEIM_R + 50);
      expect(hasKenneyModel(t), t.model).toBe(true);
    }
  });
});
