import { HUD_PRESSURE_WORDS, HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import {
  BAECKEREI, BELL_SPOTS, GLOCKEN, NEWS, TUNE, arenaGame, isGiant, needOf, newsText, slideAt, spawnOf,
  type ArenaState, type Hero,
} from '../src/rules';

/* Winterbäckerei und Lawinenglocken. */

const dt = 1 / 20;
const run = (s: ArenaState, seconds: number): void => {
  for (let i = 0; i < seconds * 20 && !s.over; i += 1) arenaGame.tick(s, dt);
};

/** Ruhige Runde: nur Menschen, die nichts tun, keine Helfer; alle stehen weit auseinander. */
function quiet(map: 'baeckerei' | 'glocken'): { s: ArenaState; brett: Hero; blatt: Hero } {
  const roster = [1, 2].flatMap((team) => (['ente', 'bruno', 'herzeline'] as const).map((pick, i) => ({ id: `t${team}${i}`, name: 'x', team: team as 1 | 2, pick })));
  const s = arenaGame.create({ minutes: 8, bots: 'mittel', map }, roster, map);
  s.waves = 99;
  s.heroes.forEach((h, i) => {
    h.autoBuy = false;
    place(h, i < 3 ? -26 : 26, ((i % 3) - 1) * 3);
  });
  return { s, brett: s.heroes[0]!, blatt: s.heroes[3]! };
}
function place(h: Hero, x: number, z: number): void {
  h.x = x;
  h.z = z;
  h.order = { k: 'none' };
  h.cd = 999;
}

describe('Winterbäckerei', () => {
  it('lässt nasse Helfer-Schlitten und Lager Zutaten verlieren, die man im Vorbeilaufen aufhebt', () => {
    const { s, brett } = quiet('baeckerei');
    s.helpers.push({ id: 500, team: 2, sort: 'helfer', kind: 1, x: 0, z: -19, yaw: 0, r: 0.5, speed: 0, goal: null, arrive: 1, moving: false, dry: 1, max: 400, guard: 0, cd: 99, tgt: 0, act: 0, buffs: [], vis: 3, lane: 0, wp: 3, life: 0, amt: 0, by: 0 });
    s.areas.push({ id: 900, kind: 'platscher', team: 1, by: brett.id, x: 0, z: -19, x2: 0, z2: 0, r: 2, t: 0.01, amt: 50, v: 0, eff: {}, beat: 0 });
    run(s, 0.2);
    expect(s.bakery!.items).toHaveLength(1);
    const item = s.bakery!.items[0]!;
    place(brett, item.x, item.z);
    run(s, 0.1);
    expect([s.bakery!.items.length, s.bakery!.carry[0]]).toEqual([0, 1]);
    const f = arenaGame.frame(s, 't10', 1);
    expect([f.carry![0], f.stock]).toEqual([1, [0, TUNE.bakery.need, 0, TUNE.bakery.need]]);
    expect(arenaGame.validFrame(f)).toBe(true);
  });

  it('nimmt Zutaten nur am eigenen Ofen an und lässt Nasse alles verlieren', () => {
    const { s, brett, blatt } = quiet('baeckerei');
    s.bakery!.carry[0] = 3;
    place(brett, ...(spawnOf(2) as [number, number]));
    run(s, 0.1);
    expect(s.bakery!.stock).toEqual([0, 0]);
    place(brett, ...(spawnOf(1) as [number, number]));
    run(s, 0.1);
    expect([s.bakery!.stock[0], s.bakery!.carry[0]]).toEqual([3, 0]);
    s.bakery!.carry[3] = 4;
    place(blatt, 0, 19);
    blatt.dry = 1;
    s.areas.push({ id: 901, kind: 'platscher', team: 1, by: brett.id, x: 0, z: 19, x2: 0, z2: 0, r: 2, t: 0.01, amt: 500, v: 0, eff: {}, beat: 0 });
    run(s, 0.2);
    expect(blatt.wet).toBeGreaterThan(0);
    expect([s.bakery!.carry[3], s.bakery!.items.length]).toEqual([0, 4]);
  });

  it('schickt je Weg einen Riesen-Mutschelmann, danach braucht das Team mehr', () => {
    const { s } = quiet('baeckerei');
    s.bakery!.stock[0] = TUNE.bakery.need;
    run(s, 0.1);
    const giants = s.helpers.filter(isGiant);
    expect(giants.map((g) => [g.team, g.lane])).toEqual([[1, 0], [1, 1]]);
    expect([needOf(s.bakery!, 1), needOf(s.bakery!, 2)]).toEqual([TUNE.bakery.need + TUNE.bakery.needUp, TUNE.bakery.need]);
    expect(s.news.some((n) => n.row[0] === NEWS.indexOf('riese'))).toBe(true);
    const banner = s.banners[1]!.dry;
    const snowmen = (): number => s.snowmen.filter((f) => f.team === 2).reduce((a, f) => a + f.dry, 0);
    const before = snowmen();
    for (const h of s.heroes) h.cd = 999;
    run(s, 50);
    expect(snowmen()).toBeLessThan(before);
    expect(s.banners[1]!.dry).toBeLessThanOrEqual(banner);
    run(s, TUNE.bakery.giant.life);
    expect(s.helpers.filter(isGiant)).toHaveLength(0);
  });
});

describe('Lawinenglocken', () => {
  const ringing = (): ReturnType<typeof quiet> => {
    const q = quiet('glocken');
    q.s.time = GLOCKEN.event!.timing[8].first;
    q.s.event = { phase: 2, at: 0, done: [0, 0] };
    return q;
  };

  it('wird nach etwa 1:45 angekündigt und läutet dann', () => {
    const { s } = quiet('glocken');
    s.time = GLOCKEN.event!.timing[8].first - 0.1;
    run(s, 0.2);
    expect(s.event!.phase).toBe(1);
    run(s, GLOCKEN.event!.timing[8].announce);
    expect(s.event!.phase).toBe(2);
    expect(Math.hypot(BELL_SPOTS[0]![0] - BELL_SPOTS[1]![0], BELL_SPOTS[0]![1] - BELL_SPOTS[1]![1])).toBeGreaterThan(30);
  });

  it('gibt eine Glocke an die, die allein daneben stehen, und füllt mit beiden viel schneller', () => {
    const { s, brett, blatt } = ringing();
    place(brett, 0, -19);
    place(blatt, 1, -19);
    run(s, 5);
    expect(s.bells!.owner).toEqual([0, 0]);
    place(blatt, 26, 0);
    run(s, TUNE.bells.capture + 0.2);
    expect(s.bells!.owner).toEqual([1, 0]);
    const one = s.bells!.fill[0];
    run(s, 2);
    expect((s.bells!.fill[0] - one) / 2).toBeCloseTo(TUNE.bells.one, 1);
    place(brett, 0, 19);
    run(s, TUNE.bells.capture + 0.2);
    const two = s.bells!.fill[0];
    run(s, 2);
    expect((s.bells!.fill[0] - two) / 2).toBeCloseTo(TUNE.bells.both, 1);
    expect(arenaGame.validFrame(arenaGame.frame(s, '', 3))).toBe(true);
  });

  it('rollt beim vollen Balken Lawinen nach Anteil; sie schieben, machen nass und brechen am Schneemann', () => {
    const { s, blatt } = ringing();
    s.bells!.owner = [1, 1];
    s.bells!.pull = [1, 1];
    s.bells!.fill = [74, 25.8];
    run(s, 0.2);
    expect(s.event).toMatchObject({ phase: 0, done: [1, 0] });
    const sizes = [1, 2].map((team) => s.bells!.slides.filter((l) => l.team === team));
    expect(sizes.map((l) => l.length)).toEqual([2, 2]);
    expect(sizes[0]![0]!.k).toBeGreaterThan(sizes[1]![0]!.k * 2);
    // Eine Figur im Weg der großen Lawine.
    const at = slideAt(s, sizes[0]![0]!);
    place(blatt, at.x + at.dx * 4, at.z + at.dz * 4);
    const x = blatt.x;
    const outer = s.snowmen.find((f) => f.team === 2 && f.spot === 4)!;
    run(s, TUNE.bells.warn + 0.9);
    expect(blatt.dry).toBeLessThan(blatt.max);
    expect(blatt.x).toBeGreaterThan(x);
    run(s, 8);
    expect(s.bells!.slides).toHaveLength(0);
    expect(outer.dry).toBeLessThan(outer.max);
    expect(outer.dry).toBeGreaterThan(0);
  });
});

describe('Beide Karten', () => {
  it('überstehen die Übergabe der Raumleitung', () => {
    for (const map of ['baeckerei', 'glocken'] as const) {
      const s = arenaGame.create({ minutes: 8, bots: 'schwer', map }, [], `übergabe-${map}`);
      for (let i = 0; i < 400; i += 1) {
        run(s, 1);
        if (map === 'baeckerei' ? s.helpers.some(isGiant) && s.bakery!.items.length > 0 : s.bells!.slides.length > 0) break;
      }
      const saved = JSON.parse(JSON.stringify(arenaGame.save(s))) as unknown;
      expect(JSON.stringify(saved).length).toBeLessThan(9000);
      const t = arenaGame.load(saved, [])!;
      expect(t.options.map).toBe(map);
      if (map === 'baeckerei') {
        expect([t.bakery!.stock, t.bakery!.done, t.bakery!.carry, t.bakery!.items.length]).toEqual([s.bakery!.stock, s.bakery!.done, s.bakery!.carry, s.bakery!.items.length]);
        expect(t.helpers.filter(isGiant)).toHaveLength(s.helpers.filter(isGiant).length);
      } else expect([t.bells!.owner, t.bells!.slides.length, t.event!.done]).toEqual([s.bells!.owner, s.bells!.slides.length, s.event!.done]);
      run(t, 10);
      expect(arenaGame.load({ ...(saved as object), x: [1], y: [1] }, [])).toBeNull();
    }
  });

  it('spielt ganze Bot-Runden mit etwa zwei bis drei Belohnungen', { timeout: 120_000 }, () => {
    for (const map of ['baeckerei', 'glocken'] as const) {
      let rewards = 0;
      for (const seed of ['a', 'b', 'c', 'd']) {
        const s = arenaGame.create({ minutes: 8, bots: 'mittel', map }, [], `${map}-${seed}`);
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
        expect(biggest).toBeLessThan(6500);
        const done = map === 'baeckerei' ? s.bakery!.done : s.event!.done;
        rewards += done[0]! + done[1]!;
      }
      expect(rewards / 4, map).toBeGreaterThanOrEqual(1);
      expect(rewards / 4, map).toBeLessThanOrEqual(4);
    }
  });

  it('spricht ohne Gewalt- oder Druckwörter', () => {
    const texts = [BAECKEREI, GLOCKEN].flatMap((m) => [m.name, m.hint, m.intro]);
    for (const kind of ['riese', 'glockenKommen', 'glockenLos', 'glocke', 'lawine'] as const) texts.push(newsText([1, NEWS.indexOf(kind), 1, 0], [], 0)!);
    for (const t of texts) {
      expect(t.length, t).toBeLessThanOrEqual(140);
      expect([...HUD_VIOLENCE_WORDS, ...HUD_PRESSURE_WORDS].filter((w) => t.toLowerCase().includes(w)), t).toEqual([]);
    }
  });
});
