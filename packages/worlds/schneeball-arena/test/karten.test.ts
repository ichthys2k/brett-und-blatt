import { HUD_PRESSURE_WORDS, HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { buildFlow, cellIndex, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';
import {
  ARENA_SIZE, KUGEL, MAPS, MAP_IDS, NEWS, TUNE, arenaGame, ballAt, ballLightness, ballRadius, ballTarget, flagsOf, freshMap, newsText, spawnOf,
  type ArenaState, type Hero,
} from '../src/rules';
import { worldModule } from '../src/world';

const dt = 1 / 20;
const run = (s: ArenaState, seconds: number): void => {
  for (let i = 0; i < seconds * 20 && !s.over; i += 1) arenaGame.tick(s, dt);
};

/** Ruhige Runde auf der Schneegasse: nur Menschen, die nichts tun, ohne Helfer, die Kugel schon los. */
function alley(): { s: ArenaState; brett: Hero; blatt: Hero } {
  const roster: RosterEntry[] = [1, 2].flatMap((team) => (['ente', 'bruno', 'herzeline'] as const).map((pick, i) => ({ id: `t${team}${i}`, name: 'x', team: team as 1 | 2, pick })));
  const s = arenaGame.create({ minutes: 8, bots: 'mittel', map: 'kugel' }, roster, 'gasse');
  s.waves = 99;
  for (const h of s.heroes) h.autoBuy = false;
  s.time = 119.99;
  s.event = { phase: 1, at: 120, done: [0, 0] };
  s.ball = { s: 27, rolled: 0, push: 0 };
  return { s, brett: s.heroes[0]!, blatt: s.heroes[3]! };
}
/** Stellt eine Figur seitlich der Kugel hin (rollt also mit, steht nicht im Weg). */
const beside = (s: ArenaState, h: Hero, side: 1 | -1): void => {
  const b = ballAt(s)!;
  h.x = b.x + (h.team === 1 ? -1 : 1) * (b.r + 0.8);
  h.z = side * 0.8;
  h.order = { k: 'none' };
  h.cd = 99;
  h.dry = h.max;
};

describe('Karten', () => {
  it('kennt genau die eigenen Kennungen; ohne Angabe gilt der Marktplatz', () => {
    expect(arenaGame.validOptions({ minutes: 8, bots: 'leicht' })).toBe(true);
    for (const map of MAP_IDS) expect(arenaGame.validOptions({ minutes: 8, bots: 'leicht', map })).toBe(true);
    for (const map of ['mond', '', 3, null]) expect(arenaGame.validOptions({ minutes: 8, bots: 'leicht', map })).toBe(false);
    const s = arenaGame.create({ minutes: 8, bots: 'leicht' }, [], 'x');
    expect([s.options.map, s.event, s.ball]).toEqual([undefined, undefined, undefined]);
    const f = arenaGame.frame(s, '', 1);
    expect([f.map, f.ball, f.event]).toEqual([undefined, undefined, undefined]);
    expect(arenaGame.validFrame({ ...f, map: 'mond' })).toBe(false);
    expect(worldModule.setup(2, { map: 'kugel' }, 'x').arena.options.map).toBe('kugel');
    expect(worldModule.setup(2, { map: 'mond' }, 'x').arena.options.map).toBeUndefined();
  });

  for (const id of MAP_IDS) {
    it(`${MAPS[id].name}: Belegung ist gespiegelt und alles Freie erreichbar`, () => {
      const { layout, snowmen, camps, lanes } = MAPS[id];
      const n = ARENA_SIZE;
      for (let cz = 0; cz < n; cz += 1) for (let cx = 0; cx < n; cx += 1) /* Nur die Buden stehen wie auf dem Marktplatz schräg gegenüber. */ if (id === 'kugel' && !(Math.abs(cx - 35.5) > 28 && Math.abs(Math.abs(cz - 35.5) - 6) < 2)) expect(layout.blocked[cz * n + cx]).toBe(layout.blocked[cz * n + (n - 1 - cx)]);
      const map = freshMap(layout);
      const [ax, az] = spawnOf(1);
      const flow = buildFlow(map, cellIndex(map, ax, az));
      for (let i = 0; i < map.blocked.length; i += 1) if (!map.blocked[i]) expect(flow.dist[i]).toBeLessThan(0xffff);
      for (const line of lanes) for (const [x, z] of line) expect(map.blocked[cellIndex(map, x, z)]).toBe(0);
      expect(snowmen.filter((p) => p.team === 1)).toHaveLength(snowmen.length / 2);
      expect(camps.length % 2).toBe(0);
    });
  }
});

describe('Die große Kugel', () => {
  it('wird angekündigt, liegt dann da und ist in jedem Rahmen zu sehen', () => {
    const s = arenaGame.create({ minutes: 8, bots: 'leicht', map: 'kugel' }, [], 'ansage');
    s.time = KUGEL.event!.timing[8].first - 1;
    expect(arenaGame.frame(s, '', 1).ball).toBeUndefined();
    run(s, 2);
    const f = arenaGame.frame(s, '', 1);
    expect(f.event![0]).toBe(1);
    expect(f.ball!.slice(0, 2)).toEqual([0, 0]);
    expect(f.ball![4]).toBe(50);
    expect(arenaGame.validFrame(f)).toBe(true);
    expect(s.news.some((n) => n.row[0] === NEWS.indexOf('kugelKommt'))).toBe(true);
    run(s, KUGEL.event!.timing[8].announce);
    expect(s.event!.phase).toBe(2);
  });

  it('rollt mit mehr Figuren schneller, wächst dabei und liegt bei Gerangel still', () => {
    const speed = (helpers: number): number => {
      const { s } = alley();
      run(s, 0.1);
      const from = s.ball!.s;
      for (let i = 0; i < 20; i += 1) {
        for (let k = 0; k < helpers; k += 1) beside(s, s.heroes[k]!, k % 2 ? 1 : -1);
        arenaGame.tick(s, dt);
      }
      return s.ball!.s - from;
    };
    expect(speed(1)).toBeGreaterThan(1);
    expect(speed(2)).toBeGreaterThan(speed(1) * 1.3);
    expect(speed(3)).toBeGreaterThan(speed(2) * 1.1);
    const { s, brett, blatt } = alley();
    run(s, 0.1);
    const r = ballRadius(s.ball!);
    for (let i = 0; i < 40; i += 1) {
      beside(s, brett, 1);
      arenaGame.tick(s, dt);
    }
    expect(ballRadius(s.ball!)).toBeGreaterThan(r + 0.1);
    const at = s.ball!.s;
    for (let i = 0; i < 20; i += 1) {
      beside(s, brett, 1);
      beside(s, blatt, -1);
      arenaGame.tick(s, dt);
    }
    expect([s.ball!.s, s.ball!.push]).toEqual([at, 3]);
  });

  it('schiebt Figuren im Weg zur Seite und macht sie nass, mehr nicht', () => {
    const { s, brett, blatt } = alley();
    run(s, 0.1);
    for (const h of s.heroes) if (h !== brett && h !== blatt) h.z = 20;
    const b = ballAt(s)!;
    // Blatt steht knapp außer Reichweite zum Mithelfen, aber nicht im Weg: trocken. Im Weg eines Rollens: Helfer.
    brett.x = b.x - b.r - 0.6;
    brett.z = 0;
    s.helpers.push({ id: 500, team: 2, sort: 'helfer', kind: 0, x: b.x + b.r + 0.1, z: 0.1, yaw: 0, r: 0.35, speed: 0, goal: null, arrive: 1, moving: false, dry: 200, max: 200, guard: 0, cd: 99, tgt: 0, act: 0, buffs: [], vis: 3, lane: 0, wp: 1, life: 0, amt: 0, by: 0 });
    for (let i = 0; i < 20; i += 1) arenaGame.tick(s, dt);
    const u = s.helpers.find((h) => h.id === 500)!;
    const now = ballAt(s)!;
    expect(Math.hypot(u.x - now.x, u.z - now.z)).toBeGreaterThanOrEqual(now.r);
    expect(u.dry).toBeLessThan(200);
  });

  it('rollt den vordersten Schneemann um, danach den inneren, zuletzt nass an die Fahne', () => {
    const { s, brett } = alley();
    const arrive = (): void => {
      s.ball = { s: 27, rolled: 0, push: 0 };
      s.event!.phase = 2;
      for (let i = 0; i < 800 && s.ball; i += 1) {
        beside(s, brett, 1);
        arenaGame.tick(s, dt);
      }
      expect(s.ball).toBeNull();
    };
    const cookies = brett.cookies;
    expect(ballTarget(s, 1).spot).toBe(2);
    arrive();
    expect([s.snowmen[2]!.dry, s.snowmen[3]!.dry > 0, flagsOf(s, 1)]).toEqual([0, true, 1]);
    expect(brett.cookies).toBeGreaterThan(cookies + TUNE.ball.cookies);
    expect(s.event).toMatchObject({ phase: 0, done: [1, 0] });
    expect(s.event!.at).toBeCloseTo(s.time + KUGEL.event!.timing[8].gap, 0);
    arrive();
    expect(flagsOf(s, 1)).toBe(2);
    arrive();
    expect(s.banners[1]!.dry).toBeLessThan(s.banners[1]!.max * 0.6);
    expect(s.banners[1]!.dry).toBeGreaterThan(0);
  });

  it('ist für das Team im Rückstand leichter', () => {
    const { s } = alley();
    expect([ballLightness(s, 1), ballLightness(s, 2)]).toEqual([1, 1]);
    s.snowmen[0]!.dry = 0;
    expect(ballLightness(s, 1)).toBeGreaterThan(1);
    expect(ballLightness(s, 2)).toBe(1);
  });

  it('übersteht die Übergabe der Raumleitung', () => {
    const s = arenaGame.create({ minutes: 5, bots: 'schwer', map: 'kugel' }, [], 'übergabe');
    run(s, 100);
    // Ist die Kugel gerade angekommen, warten wir auf die nächste.
    for (let i = 0; i < 120 && !s.ball; i += 1) run(s, 1);
    expect(s.ball).toBeTruthy();
    const saved = JSON.parse(JSON.stringify(arenaGame.save(s))) as unknown;
    expect(JSON.stringify(saved).length).toBeLessThan(7000);
    const t = arenaGame.load(saved, [])!;
    expect(t.options.map).toBe('kugel');
    expect(t.event!.phase).toBe(s.event!.phase);
    expect(t.ball!.s).toBeCloseTo(s.ball!.s, 1);
    expect(t.snowmen).toHaveLength(4);
    run(t, 10);
    expect(arenaGame.load({ ...(saved as object), o: [5, 'schwer', 'mond'] }, [])).toBeNull();
  });

  it('spielt ganze Bot-Runden, in denen die Kugel ankommt', { timeout: 60_000 }, () => {
    let arrived = 0;
    for (const bots of ['leicht', 'mittel', 'schwer'] as const) {
      const s = arenaGame.create({ minutes: 8, bots, map: 'kugel' }, [], `gasse-${bots}`);
      let biggest = 0;
      for (let i = 0; i < 481 * 20 && !s.over; i += 1) {
        arenaGame.tick(s, dt);
        if (i % 200 === 0) {
          const f = arenaGame.frame(s, '', 3);
          expect(arenaGame.validFrame(f)).toBe(true);
          biggest = Math.max(biggest, JSON.stringify(f).length);
        }
      }
      expect(arenaGame.isOver(s)).toBe(true);
      expect(biggest).toBeLessThan(6000);
      arrived += s.event!.done[0] + s.event!.done[1];
    }
    expect(arrived).toBeGreaterThanOrEqual(2);
  });

  it('spricht ohne Gewalt- oder Druckwörter', () => {
    const texts = Object.values(MAPS).flatMap((m) => [m.name, m.hint, m.intro, ...m.laneNames]);
    for (const kind of ['kugelKommt', 'kugelLos', 'kugelTrifft'] as const) for (const a of [-1, 0]) texts.push(newsText([1, NEWS.indexOf(kind), 1, a], [], 0, KUGEL)!);
    for (const t of texts) {
      expect(t.length, t).toBeLessThanOrEqual(140);
      expect([...HUD_VIOLENCE_WORDS, ...HUD_PRESSURE_WORDS].filter((w) => t.toLowerCase().includes(w)), t).toEqual([]);
    }
  });
});
