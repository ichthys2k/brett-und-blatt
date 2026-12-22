import { HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { FLAG_MOVING, FLAG_REMEMBERED, FLAG_UNBUILT, FLAG_WET, MAX_ACTORS, buildFlow, cellIndex, unpackActors, unpackGrid, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';
import {
  ACTOR_KINDS, BUILDINGS, BUILDING_KINDS, DUTIES, DYE, GATHER, JUMP, LAND_ACTOR_KINDS, LAND_FX, LAND_NEWS, LEAD, QUEEN, START, UNITS, UNIT_KINDS, UPGRADE_DEFS, UPGRADE_FX, WELL, blockedFromRows, buildingCells, canPlace, createLand, freshRows, landGame, landNews, readLandFx, snapBuilding,
  type BuildingKind, type LandCommand, type LandState, type LandTheme, type UnitKind,
} from '../src/rules';
import { makeBuilding, makeUnit } from '../src/sim';
import { homeOf, paintDisc, refreshVision, runtimeOf, shareOf, type LandBuilding, type LandUnit, type Team } from '../src/state';
import { setOrder } from '../src/units';

const dt = 1 / 20;
const THEMES: readonly LandTheme[] = ['wiese', 'herbst', 'strand'];
const me = (id: string, team: 1 | 2): RosterEntry => ({ id, name: id, team, pick: '' });
const run = (s: LandState, seconds: number, until?: () => boolean): void => {
  for (let i = 0; i < seconds * 20 && !s.over && !until?.(); i += 1) landGame.tick(s, dt);
};
/** Runde nur mit Menschen, ohne Bots: ein ruhiger Übungsplatz. */
const quiet = (land: LandTheme = 'wiese', seed = 'ruhe'): LandState => landGame.create({ minutes: 12, bots: 'mittel', land }, [me('a', 1), me('b', 2)], seed);
const cmd = (s: LandState, c: LandCommand, who = 'a'): void => {
  expect(landGame.validCommand(c)).toBe(true);
  landGame.command(s, who, c);
};
const add = (s: LandState, team: Team, kind: UnitKind, x: number, z: number): LandUnit => makeUnit(s, team, UNIT_KINDS.indexOf(kind), x, z);
const raise = (s: LandState, team: Team, kind: BuildingKind, x: number, z: number, done = 1): LandBuilding => makeBuilding(s, team, BUILDING_KINDS.indexOf(kind), ...snapBuilding(kind, x, z), done);
const workers = (s: LandState, team: Team = 1): LandUnit[] => s.units.filter((u) => u.team === team && u.kind === 0);
/** Freier Fleck fürs Üben: das erste freie Quadrat der Kante `n` nahe (x, z). */
function field(s: LandState, n: number, x: number, z: number): [number, number] {
  const { map } = runtimeOf(s);
  let best: [number, number] = [x, z];
  let bestD = Infinity;
  for (let cz = 1; cz < 63 - n; cz += 1) for (let cx = 1; cx < 63 - n; cx += 1) {
    let ok = true;
    for (let b = 0; b < n && ok; b += 1) for (let a = 0; a < n && ok; a += 1) if (map.blocked[(cz + b) * 64 + cx + a]) ok = false;
    const [mx, mz] = [cx + n / 2 - 32, cz + n / 2 - 32];
    const d = Math.hypot(mx - x, mz - z);
    if (ok && d < bestD) {
      bestD = d;
      best = [mx, mz];
    }
  }
  expect(bestD).toBeLessThan(60);
  return best;
}
const rich = (s: LandState): void => {
  s.stock = [[2000, 2000], [2000, 2000]];
};
const rowsOf = (s: LandState, who = 'a') => unpackActors(landGame.frame(s, who, 0).a)!;

describe('Landschaften', () => {
  it.each(THEMES)('%s: punktsymmetrisch, zusammenhängend und mit erreichbaren Rohstoffen', (theme) => {
    for (let k = 0; k < 40; k += 1) {
      const land = createLand(theme, `karte${k}`);
      const last = 64 * 64 - 1;
      for (let i = 0; i <= last; i += 1) {
        if (land.map.blocked[i] !== land.map.blocked[last - i] || land.water[i] !== land.water[last - i] || land.paintable[i] !== land.paintable[last - i]) throw new Error(`Feld ${i} ist nicht symmetrisch (${theme} ${k})`);
      }
      const [hx, hz] = land.homes[1];
      const dist = buildFlow(land.map, cellIndex(land.map, hx, hz)).dist;
      for (let i = 0; i <= last; i += 1) if (!land.map.blocked[i] && dist[i] === 0xffff) throw new Error(`Feld ${i} ist abgeschnitten (${theme} ${k})`);
      expect(land.resources.length).toBeLessThanOrEqual(70);
      expect(land.resources.length).toBeGreaterThan(50);
      for (const r of land.resources) {
        expect(land.resources.some((o) => o.kind === r.kind && o.x === -r.x && o.z === -r.z)).toBe(true);
        expect(dist[cellIndex(land.map, r.x + 1, r.z)]).not.toBe(0xffff);
      }
      // Rund ums Haus ist Platz.
      for (const i of buildingCells(land, 'haus', hx, hz, 1)!) expect(land.map.blocked[i]).toBe(0);
    }
  });

  it('gleicher Samen, gleiche Karte; anderer Samen, andere Karte', () => {
    expect([...createLand('strand', 'x').map.blocked]).toEqual([...createLand('strand', 'x').map.blocked]);
    expect([...createLand('strand', 'x').map.blocked]).not.toEqual([...createLand('strand', 'y').map.blocked]);
  });
});

describe('Vorräte und Bauen', () => {
  it('Bauern sammeln von allein weiter und geben beim Haus ab', () => {
    const s = quiet();
    expect(workers(s)).toHaveLength(START.bauern);
    run(s, 60);
    const [color, wood] = s.stock[0];
    expect(color + wood).toBeGreaterThan(START.color + START.wood + 100);
    expect(color % 1).toBe(0);
    for (const u of workers(s)) expect(u.orders[0]?.k).toBe('gather');
    // Untätig nach „Stopp“, bis wieder jemand etwas sagt.
    cmd(s, { c: 'stop', u: workers(s).map((u) => u.id) });
    run(s, 5);
    expect(workers(s).every((u) => u.orders.length === 0 && !u.moving)).toBe(true);
    cmd(s, { c: 'gather', u: workers(s).map((u) => u.id), k: 'baum' });
    expect(workers(s).every((u) => u.orders[0]!.k === 'gather')).toBe(true);
    const before = s.stock[0][1];
    run(s, 40);
    expect(s.stock[0][1]).toBeGreaterThan(before);
  });

  it('erschöpfte Rohstoffe geben das Feld frei, der Bauer sucht den nächsten', () => {
    const s = quiet();
    const u = workers(s)[0]!;
    const { land, map } = runtimeOf(s);
    const id = (u.orders[0] as { id: number }).id;
    const place = land.resources[id - 1]!;
    s.res[id - 1]!.left = GATHER.carry;
    for (const o of workers(s)) if (o !== u) setOrder(o, null);
    run(s, 60, () => s.res[id - 1]!.left <= 0);
    run(s, 25);
    expect(map.blocked[cellIndex(map, place.x, place.z)]).toBe(0);
    expect((u.orders[0] as { id: number }).id).not.toBe(id);
    expect(rowsOf(s).some((r) => r.id === id)).toBe(false);
  });

  it('baut, bekommt Plätze und sammelt danach weiter', () => {
    const s = quiet();
    const [x, z] = field(s, 6, -14, 18);
    const u = workers(s)[0]!;
    cmd(s, { c: 'build', u: [u.id], b: 'huette', x, z });
    expect(s.stock[0][1]).toBe(START.wood - BUILDINGS.huette.wood);
    const site = s.buildings[2]!;
    expect(site.done).toBe(0);
    expect(rowsOf(s).find((r) => r.id === site.id)!.flags & FLAG_UNBUILT).toBeTruthy();
    expect(landGame.frame(s, 'a', 1).v[3]).toBe(BUILDINGS.haus.supply);
    run(s, 40, () => site.done >= 1);
    expect(site.done).toBe(1);
    expect(landGame.frame(s, 'a', 1).v[3]).toBe(BUILDINGS.haus.supply + BUILDINGS.huette.supply);
    expect(landGame.frame(s, 'a', 1).m.some((r) => r[1] === LAND_NEWS.gebaut)).toBe(true);
    run(s, 0.1);
    expect(u.orders[0]?.k).toBe('gather');
  });

  it('eine Kette baut mehrere Gebäude nacheinander', () => {
    const s = quiet();
    rich(s);
    const u = workers(s)[0]!;
    for (let k = 0; k < 2; k += 1) {
      const [x, z] = field(s, 6, -14, 18);
      cmd(s, { c: 'build', u: [u.id], b: 'huette', x, z, q: k > 0 });
    }
    expect(landGame.frame(s, 'a', 1).w).toHaveLength(1);
    run(s, 80, () => s.buildings.slice(2).every((b) => b.done >= 1));
    expect(s.buildings.slice(2).map((b) => b.done)).toEqual([1, 1]);
  });

  it('lehnt schlechte Bauplätze, fehlende Vorräte und fehlende Vorstufen ab', () => {
    const s = quiet();
    const u = [workers(s)[0]!.id];
    const [x, z] = field(s, 6, -14, 18);
    const count = (): number => s.buildings.length;
    cmd(s, { c: 'build', u, b: 'werkstatt', x, z });
    expect(count()).toBe(2);
    expect(landGame.frame(s, 'a', 1).m.map((r) => r[1])).toContain(LAND_NEWS.vorrat);
    rich(s);
    cmd(s, { c: 'build', u, b: 'burg', x, z });
    // Aufs Haus, direkt daneben, ins Unbekannte, neben das fremde Haus, mit fremden Bauern.
    cmd(s, { c: 'build', u, b: 'huette', x: -22, z: 22 });
    cmd(s, { c: 'build', u, b: 'huette', x: -19, z: 22 });
    cmd(s, { c: 'build', u, b: 'huette', x: 0, z: -28 });
    s.vision[0].fill(1);
    cmd(s, { c: 'build', u, b: 'huette', x: 16, z: -22 });
    cmd(s, { c: 'build', u: [workers(s, 2)[0]!.id], b: 'huette', x, z });
    cmd(s, { c: 'build', u, b: 'haus', x, z });
    expect(count()).toBe(2);
    expect(s.stock[0]).toEqual([2000, 2000]);
    cmd(s, { c: 'build', u, b: 'huette', x, z });
    expect(count()).toBe(3);
    // Abbrechen gibt alles zurück und den Platz frei.
    const site = s.buildings[2]!;
    cmd(s, { c: 'cancel', id: site.id }, 'b');
    expect(count()).toBe(3);
    cmd(s, { c: 'cancel', id: site.id });
    expect(count()).toBe(2);
    expect(s.stock[0]).toEqual([2000, 2000]);
    expect(runtimeOf(s).map.blocked[cellIndex(runtimeOf(s).map, x, z)]).toBe(0);
  });

  it('der Rand um Bauplätze hält alle Wege offen', () => {
    for (const theme of THEMES) {
      const s = quiet(theme, 'zaun');
      rich(s);
      s.vision[0].fill(1);
      const u = [workers(s)[0]!.id];
      const { map } = runtimeOf(s);
      let placed = 0;
      // So dicht bauen, wie es geht.
      for (let z = 30; z > -30 && placed < 24; z -= 1) for (let x = -30; x < 10 && placed < 24; x += 1) {
        const n = s.buildings.length;
        s.stock[0] = [2000, 2000];
        landGame.command(s, 'a', { c: 'build', u, b: placed % 2 ? 'huette' : 'muehle', x, z });
        placed += s.buildings.length - n;
      }
      expect(placed).toBe(24);
      const dist = buildFlow(map, cellIndex(map, -18.5, 22.5)).dist;
      for (let i = 0; i < 4096; i += 1) if (!map.blocked[i] && dist[i] === 0xffff) throw new Error(`Feld ${i} eingesperrt (${theme})`);
    }
  });

  it('die Vorschau der Ansicht stimmt mit den Regeln überein', () => {
    const s = quiet();
    rich(s);
    const land = createLand('wiese', 'ruhe');
    const f = landGame.frame(s, 'a', 3);
    const fog = new Uint8Array(32 * 32);
    expect(unpackGrid(f.f, fog)).toBe(true);
    const blocked = blockedFromRows(land, unpackActors(f.a)!);
    expect([...blocked]).toEqual([...runtimeOf(s).map.blocked].map((v, i) => (Math.abs((i % 64) - 53.5) < 2 && Math.abs(Math.floor(i / 64) - 9.5) < 2 ? 0 : v)));
    const [x, z] = field(s, 6, -14, 18);
    expect(canPlace(land, 'muehle', x, z, blocked, fog, 1)).toBe(true);
    expect(canPlace(land, 'muehle', -22, 22, blocked, fog, 1)).toBe(false);
    expect(canPlace(land, 'muehle', 0, -28, blocked, fog, 1)).toBe(false);
    expect(snapBuilding('huette', 1.4, -2.6)).toEqual([1, -3]);
    expect(snapBuilding('muehle', 1.4, -2.6)).toEqual([1.5, -2.5]);
  });
});

describe('Reihen und Verbesserungen', () => {
  it('bestellt Figuren, achtet auf Plätze und gibt beim Streichen alles zurück', () => {
    const s = quiet();
    rich(s);
    const h = homeOf(s, 1);
    cmd(s, { c: 'train', id: h.id, k: 'bauer', n: 5 });
    cmd(s, { c: 'train', id: h.id, k: 'bauer' });
    cmd(s, { c: 'train', id: h.id, k: 'bube' });
    cmd(s, { c: 'train', id: homeOf(s, 2).id, k: 'bauer' });
    expect(h.jobs).toHaveLength(5);
    expect(homeOf(s, 2).jobs).toHaveLength(0);
    expect(s.stock[0][0]).toBe(2000 - 5 * UNITS.bauer.color);
    cmd(s, { c: 'cancel', id: h.id });
    cmd(s, { c: 'cancel', id: h.id, n: 0 });
    expect(h.jobs).toHaveLength(3);
    expect(s.stock[0][0]).toBe(2000 - 3 * UNITS.bauer.color);
    cmd(s, { c: 'rally', id: h.id, x: -12, z: 20 });
    expect(landGame.frame(s, 'a', 1).r).toEqual([[h.id, -120, 200]]);
    run(s, 40);
    // Acht Plätze, sechs waren belegt.
    expect(s.units.filter((u) => u.team === 1)).toHaveLength(8);
    expect(h.jobs).toHaveLength(1);
    expect(landGame.frame(s, 'a', 1).q).toEqual([[h.id, 0, 0]]);
    expect(s.units.filter((u) => u.team === 1).slice(-1)[0]!.x).toBeGreaterThan(-16);
    raise(s, 1, 'huette', ...field(s, 6, -14, 10));
    run(s, 12);
    expect(h.jobs).toHaveLength(0);
  });

  it('Sammelpunkt auf einem Rohstoff schickt neue Bauern gleich zur Arbeit', () => {
    const s = quiet();
    const h = homeOf(s, 1);
    const id = runtimeOf(s).land.resources.findIndex((r) => r.kind === 'baum' && r.x < 0 && r.z > 0) + 1;
    cmd(s, { c: 'rally', id: h.id, x: 0, z: 0, t: id });
    cmd(s, { c: 'train', id: h.id, k: 'bauer' });
    run(s, UNITS.bauer.train + 1);
    expect(s.units.at(-1)!.orders[0]).toEqual({ k: 'gather', id });
  });

  it('eine Dame je Team, Verbesserungen wirken einmal', () => {
    const s = quiet();
    rich(s);
    const castle = raise(s, 1, 'burg', ...field(s, 8, -10, 12));
    raise(s, 1, 'huette', ...field(s, 6, -14, 6));
    cmd(s, { c: 'train', id: castle.id, k: 'dame', n: 2 });
    expect(castle.jobs).toHaveLength(1);
    for (const k of ['handtuch', 'handtuch', 'schuhe', 'pinsel'] as const) cmd(s, { c: 'upgrade', id: castle.id, k });
    expect(castle.jobs.map((j) => j.k)).toEqual([5, 12, 11, 10]);
    run(s, UNITS.dame.train + 3 * UPGRADE_DEFS.pinsel.time + 1);
    expect(landGame.frame(s, 'a', 1).up).toEqual([2, 1, 0]);
    const dame = s.units.find((u) => u.kind === 5)!;
    expect(dame.max).toBe(UNITS.dame.dry * UPGRADE_FX.dry);
    cmd(s, { c: 'upgrade', id: castle.id, k: 'pinsel' });
    cmd(s, { c: 'train', id: castle.id, k: 'dame' });
    expect(castle.jobs).toHaveLength(0);
  });
});

describe('Gehen und Färben', () => {
  it('eine Gruppe kommt in jeder Aufstellung an und färbt ihre Spur', () => {
    for (const f of ['haufen', 'reihe', 'kreis'] as const) {
      const s = quiet('herbst', 'gruppe');
      const list = Array.from({ length: 12 }, (_, i) => add(s, 1, i % 2 ? 'bube' : 'springer', -16 + (i % 4), 16 + Math.floor(i / 4)));
      const before = shareOf(s, 1);
      const [x, z] = field(s, 7, 14, 6);
      cmd(s, { c: 'go', u: list.map((u) => u.id), x, z, f });
      expect(landGame.frame(s, 'a', 1).u.filter((r) => r[1] === DUTIES.indexOf('gehen'))).toHaveLength(12);
      run(s, 40, () => list.every((u) => u.orders.length === 0));
      for (const u of list) expect(Math.hypot(u.x - x, u.z - z)).toBeLessThan(8);
      expect(shareOf(s, 1)).toBeGreaterThan(before + 15);
    }
  });

  it('niemand bleibt stecken, auch nicht dreißig Figuren im Gewimmel', () => {
    for (const theme of THEMES) {
      const s = quiet(theme, 'gewimmel');
      const list = Array.from({ length: 30 }, (_, i) => add(s, 1, UNIT_KINDS[1 + (i % 4)]!, -17 + (i % 6) * 0.9, 14 + Math.floor(i / 6) * 0.9));
      const u = list.map((v) => v.id);
      const { land } = runtimeOf(s);
      land.spots.slice(2, 6).forEach(([x, z], i) => cmd(s, { c: 'go', u, x, z, q: i > 0 }));
      let stuck = 0;
      for (let i = 0; i < 20 * 160; i += 1) {
        landGame.tick(s, dt);
        for (const v of list) if ((v.stuck ?? 0) > 5) stuck += 1;
      }
      expect(stuck).toBe(0);
      expect(list.every((v) => v.orders.length === 0)).toBe(true);
    }
  });

  it('Ketten laufen der Reihe nach, höchstens sechs Punkte', () => {
    const s = quiet();
    const u = add(s, 1, 'laeufer', -16, 16);
    for (let k = 0; k < 9; k += 1) cmd(s, { c: 'go', u: [u.id], x: -16 + (k % 2) * 4, z: 16 - k, q: true });
    expect(u.orders).toHaveLength(6);
    expect(landGame.frame(s, 'a', 1).w[0]).toHaveLength(13);
    cmd(s, { c: 'go', u: [u.id], x: -12, z: 14 });
    expect(u.orders).toHaveLength(1);
  });

  it('Streife pendelt, Halten steht', () => {
    const s = quiet();
    const [x, z] = field(s, 8, -12, 10);
    const u = add(s, 1, 'bube', x - 3, z);
    cmd(s, { c: 'patrol', u: [u.id], x: x + 3, z });
    let turns = 0;
    let last = 0;
    for (let i = 0; i < 20 * 14; i += 1) {
      landGame.tick(s, dt);
      const side = Math.sign(u.x - x);
      if (Math.abs(u.x - x) > 2 && side !== last) {
        turns += 1;
        last = side;
      }
    }
    expect(turns).toBeGreaterThan(4);
    cmd(s, { c: 'hold', u: [u.id] });
    const at = [u.x, u.z];
    run(s, 3);
    expect([u.x, u.z]).toEqual(at);
    expect(landGame.frame(s, 'a', 1).u.find((r) => r[0] === u.id)![1]).toBe(DUTIES.indexOf('halten'));
  });

  it('eigener Boden macht schneller, fremder langsamer', () => {
    const s = quiet();
    const [x, z] = field(s, 12, -10, 8);
    const time = (team: Team | 0): number => {
      if (team) paintDisc(s, x, z, 9, team);
      const u = add(s, 1, 'bauer', x - 5, z);
      const from = s.time;
      cmd(s, { c: 'go', u: [u.id], x: x + 5, z });
      run(s, 10, () => u.orders.length === 0);
      return s.time - from;
    };
    const [plain, own, foe] = [time(0), time(1), time(2)];
    expect(own).toBeLessThan(plain);
    expect(foe).toBeGreaterThan(plain);
  });

  it('Mühlen färben ihren Kreis und bringen Farbe', () => {
    const s = quiet();
    cmd(s, { c: 'stop', u: workers(s).map((u) => u.id) });
    const m = raise(s, 1, 'muehle', ...field(s, 11, -6, 6));
    const color = s.stock[0][0];
    run(s, 40);
    expect(s.stock[0][0] - color).toBeCloseTo(20, 0);
    const { map } = runtimeOf(s);
    for (const [dx, dz] of [[5, 0], [-5, 0], [0, 5], [0, -5]] as const) expect(s.ground[cellIndex(map, m.x + dx, m.z + dz)]).toBe(1);
    // Umgefärbter Boden kommt langsam zurück.
    paintDisc(s, m.x, m.z, 5, 2);
    run(s, 2);
    expect(s.ground[cellIndex(map, m.x + 4, m.z)]).toBe(2);
    run(s, 25);
    expect(s.ground[cellIndex(map, m.x + 4, m.z)]).toBe(1);
  });
});

describe('Wasser', () => {
  /** Zwei Figuren auf freiem Feld, einander im Blick. */
  function duel(mine: UnitKind, theirs: UnitKind, far = 4): { s: LandState; a: LandUnit; b: LandUnit } {
    const s = quiet();
    const [x, z] = field(s, 12, -6, 4);
    const a = add(s, 1, mine, x - far / 2, z);
    const b = add(s, 2, theirs, x + far / 2, z);
    refreshVision(s);
    return { s, a, b };
  }

  it('wer nass ist, läuft heim, trocknet dort und ist wieder dabei', () => {
    const { s, a, b } = duel('springer', 'bauer');
    b.load = 5;
    cmd(s, { c: 'use', u: [a.id], id: b.id });
    run(s, 12, () => b.wet);
    expect(b.wet).toBe(true);
    expect(b.load).toBe(0);
    expect(rowsOf(s).find((r) => r.id === b.id)!.flags & FLAG_WET).toBeTruthy();
    // Nass hört niemand, und niemand wirft weiter.
    cmd(s, { c: 'go', u: [b.id], x: 0, z: 0 }, 'b');
    expect(b.orders).toHaveLength(0);
    const start = s.time;
    run(s, 60, () => !b.wet);
    expect(b.wet).toBe(false);
    expect(b.dry).toBe(b.max);
    expect(s.time - start).toBeLessThan(35);
    const h = homeOf(s, 2);
    expect(Math.hypot(b.x - h.x, b.z - h.z)).toBeLessThan(7);
    // Der Bauer findet danach selbst wieder Arbeit.
    expect(b.orders[0]?.k).toBe('gather');
  });

  it('untätige Figuren wehren sich, gehende werfen im Vorbeigehen, Halten bleibt stehen', () => {
    const { s, a, b } = duel('springer', 'springer');
    cmd(s, { c: 'hold', u: [a.id] });
    const at = [a.x, a.z];
    run(s, 6);
    expect(a.dry).toBeLessThan(a.max);
    expect(b.dry).toBeLessThan(b.max);
    expect([a.x, a.z]).toEqual(at);
    expect(landGame.frame(s, 'a', 1).fx.some((r) => r[1] === LAND_FX.wurf)).toBe(true);
  });

  it('der Turmwagen trifft mehrere auf einmal', () => {
    const { s, a, b } = duel('turmwagen', 'bube', 6);
    const c = add(s, 2, 'bube', b.x + 1, b.z + 0.6);
    cmd(s, { c: 'hold', u: [b.id, c.id] }, 'b');
    cmd(s, { c: 'use', u: [a.id], id: b.id });
    run(s, 2);
    expect(b.dry).toBeLessThan(b.max);
    expect(c.dry).toBeLessThan(c.max);
  });

  it('Brunnen spritzt Fremde nass und trocknet Freunde', () => {
    const { s, a, b } = duel('bube', 'bauer', 5);
    const [x, z] = field(s, 6, a.x, a.z);
    const w = raise(s, 1, 'brunnen', x, z);
    const friend = add(s, 1, 'bube', w.x + 2, w.z);
    friend.dry = 20;
    [b.x, b.z] = [w.x - WELL.range + 1.5, w.z];
    setOrder(a, { k: 'hold' });
    cmd(s, { c: 'hold', u: [b.id] }, 'b');
    run(s, 4);
    expect(b.dry).toBeLessThan(b.max);
    expect(friend.dry).toBeGreaterThan(38);
  });

  it('„Heim“ trocknet am Haus, Ruhe auf eigenem Boden auch', () => {
    const s = quiet();
    const u = add(s, 1, 'bube', -14, 14);
    u.dry = 10;
    cmd(s, { c: 'home', u: [u.id] });
    run(s, 20, () => u.orders.length === 0);
    expect(u.dry).toBe(u.max);
    const v = add(s, 1, 'bube', -14, 14);
    v.dry = 30;
    v.hurtAt = s.time;
    paintDisc(s, -14, 14, 3, 1);
    run(s, 5);
    expect(v.dry).toBe(30);
    run(s, 10);
    expect(v.dry).toBeGreaterThan(38);
  });

  it('Unsichtbares lässt sich nicht anvisieren', () => {
    const s = quiet();
    const a = add(s, 1, 'springer', -14, 14);
    const foe = workers(s, 2)[0]!;
    cmd(s, { c: 'use', u: [a.id], id: foe.id });
    expect(a.orders).toHaveLength(0);
  });
});

describe('Umfärben und Fähigkeiten', () => {
  it('Pinselbuben färben ein Gebäude um, es wechselt das Team samt Plätzen', () => {
    const s = quiet();
    rich(s);
    const [x, z] = field(s, 11, -4, 4);
    const w = raise(s, 2, 'werkstatt', x, z);
    raise(s, 2, 'huette', ...field(s, 6, 16, -16));
    cmd(s, { c: 'train', id: w.id, k: 'bube', n: 2 }, 'b');
    w.jobs[0]!.left = 99;
    cmd(s, { c: 'stop', u: workers(s, 2).map((u) => u.id) }, 'b');
    const left = [...s.stock[1]];
    const list = [0, 1, 2, 3].map((i) => add(s, 1, 'bube', x - 5, z - 1.5 + i));
    refreshVision(s);
    cmd(s, { c: 'use', u: list.map((u) => u.id), id: w.id });
    run(s, 4);
    expect(s.told[1][LAND_NEWS.gebaeude]).toBeGreaterThan(0);
    run(s, 40, () => w.team === 1);
    expect(w.team).toBe(1);
    expect(w.jobs).toHaveLength(0);
    expect(s.stock[1][0]).toBe(left[0]! + 2 * UNITS.bube.color);
    expect(w.hold).toBeLessThanOrEqual(BUILDINGS.werkstatt.hold * DYE.after);
    expect(landGame.frame(s, 'a', 1).m.some((r) => r[1] === LAND_NEWS.gewonnen)).toBe(true);
    // Bauern bessern aus.
    const b = add(s, 1, 'bauer', x - 4, z);
    cmd(s, { c: 'use', u: [b.id], id: w.id });
    run(s, 25);
    expect(w.hold).toBe(BUILDINGS.werkstatt.hold);
    // Das Haus lässt sich nicht umfärben.
    const foe = homeOf(s, 2);
    s.memory[0].push({ id: foe.id, kind: 0, x: foe.x, z: foe.z, hold: 1, done: 1 });
    cmd(s, { c: 'use', u: [list[0]!.id], id: foe.id });
    expect(list[0]!.orders[0]!.k).toBe('vor');
  });

  it('Vorrücken färbt Gebäude am Weg um', () => {
    const s = quiet();
    const [x, z] = field(s, 11, -4, 4);
    const m = raise(s, 2, 'huette', x, z);
    const list = [0, 1, 2, 3].map((i) => add(s, 1, 'bube', x - 4.5, z - 1.5 + i));
    cmd(s, { c: 'advance', u: list.map((u) => u.id), x: x + 4, z });
    run(s, 40, () => m.team === 1);
    expect(m.team).toBe(1);
  });

  it('Springer setzen über Wasser, danach ist Pause', () => {
    const s = quiet('herbst', 'sprung');
    const { land, map } = runtimeOf(s);
    // Uferfeld auf der eigenen Seite mit freiem Feld gegenüber.
    let spot: [number, number, number, number] | null = null;
    for (let cx = 4; cx < 56 && !spot; cx += 1) for (let cz = 6; cz < 60 && !spot; cz += 1) {
      const [a, b] = [cz * 64 + cx, (cz - 3) * 64 + cx + 3];
      if (!map.blocked[a] && !map.blocked[b] && land.water[a - 63] && land.water[a - 126]) spot = [cx - 31.5, cz - 31.5, cx - 28.5, cz - 34.5];
    }
    const [x, z, tx, tz] = spot!;
    const u = add(s, 1, 'springer', x, z);
    cmd(s, { c: 'ability', u: [u.id], a: 'sprung', x: tx, z: tz });
    run(s, 1);
    expect(Math.hypot(u.x - tx, u.z - tz)).toBeLessThan(1);
    expect(landGame.frame(s, 'a', 1).u.find((r) => r[0] === u.id)![4]).toBe(JUMP.cooldown);
    cmd(s, { c: 'ability', u: [u.id], a: 'sprung', x, z });
    run(s, 1);
    expect(Math.hypot(u.x - tx, u.z - tz)).toBeLessThan(1);
  });

  it('Farbregen färbt einen Kreis, die Dame trocknet Freunde', () => {
    const s = quiet();
    const [x, z] = field(s, 12, -6, 6);
    const d = add(s, 1, 'dame', x, z);
    const u = add(s, 1, 'bube', x + 2, z);
    u.dry = 10;
    const before = shareOf(s, 1);
    cmd(s, { c: 'ability', u: [d.id], a: 'farbregen', x: x + 2, z });
    run(s, QUEEN.rainSeconds + 0.5);
    expect(shareOf(s, 1)).toBeGreaterThan(before + 12);
    expect(u.dry).toBeGreaterThan(30);
    expect(d.acd).toBeGreaterThan(QUEEN.rainCooldown - 6);
  });
});

describe('Ende der Runde', () => {
  it('70 Prozent über 20 Sekunden gewinnen vorzeitig', () => {
    const s = quiet();
    paintDisc(s, 0, 0, 60, 2);
    run(s, 1);
    expect(landGame.frame(s, 'a', 1).k[0]).toBe(2);
    run(s, LEAD.seconds + 1);
    expect(s.over).toEqual({ winner: 2, why: 'vorsprung' });
    expect(landGame.isOver(s)).toBe(true);
    expect(landGame.validFrame(landGame.frame(s, 'a', 1))).toBe(true);
  });

  it('nach Ablauf zählt die Fläche, fast gleich ist gleich', () => {
    const s = quiet();
    s.time = s.len - 2;
    run(s, 3);
    expect(s.over).toEqual({ winner: 0, why: 'gleich' });
    const t = quiet();
    paintDisc(t, -10, 10, 8, 1);
    t.time = t.len - 2;
    run(t, 3);
    expect(t.over).toEqual({ winner: 1, why: 'flaeche' });
  });
});

describe('Texte und Zeichen der Ansicht', () => {
  it('Meldungen sind deutsch und gewaltfrei', () => {
    const texts = [
      ...Object.values(LAND_NEWS).flatMap((code) => [0, 1, 2, 3].map((x) => landNews([1, code, 10, 20, x], 1).text)),
      ...Object.values(UNITS).flatMap((u) => [u.name, u.text]),
      ...Object.values(BUILDINGS).flatMap((b) => [b.name, b.text]),
      ...Object.values(UPGRADE_DEFS).flatMap((b) => [b.name, b.text]),
    ];
    for (const t of texts) {
      expect(t.length).toBeGreaterThan(2);
      for (const w of HUD_VIOLENCE_WORDS) expect(t.toLowerCase()).not.toContain(w);
    }
    expect(landNews([5, LAND_NEWS.figuren, 100, -50, 0])).toMatchObject({ tone: 'warn', x: 10, z: -5 });
  });

  it('Arten passen zur Liste, Wirkungen sind lesbar, Zeilen kommen einmal', () => {
    expect(LAND_ACTOR_KINDS.map((k) => k.id)).toEqual([...ACTOR_KINDS]);
    for (const code of Object.values(LAND_FX)) expect(readLandFx([1, code, 10, 10, 20, 20, 50, 1, 8]).length).toBeGreaterThan(0);
    expect(readLandFx([1, 99])).toEqual([]);
    const seen = { last: 0 };
    expect(freshRows([[1], [2]], seen)).toHaveLength(2);
    expect(freshRows([[2], [3]], seen)).toEqual([[3]]);
  });

  it('Rahmen: FLAG_MOVING und Erinnerung', () => {
    const s = quiet();
    run(s, 1);
    const rows = rowsOf(s);
    expect(rows.some((r) => r.flags & FLAG_MOVING)).toBe(true);
    expect(rows.filter((r) => r.kind >= 12 && r.flags & FLAG_REMEMBERED).length).toBeGreaterThan(20);
    expect(rows.length).toBeLessThan(MAX_ACTORS);
  });
});
