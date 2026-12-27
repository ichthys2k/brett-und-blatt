import { HUD_PRESSURE_WORDS, HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import {
  FIRE_SPOTS, GIANT_ABILITIES, MANTLE_SPOT, NEWS, RIESE, TUNE, abilitiesFor, arenaGame, castAbility, isSnowGiant, newsText, spawnOf,
  type ArenaState, type Hero,
} from '../src/rules';

/* Karte „Schneeriese“: Feuerschalen, Mantel, Riese und Gegenwehr. */

const dt = 1 / 20;
const run = (s: ArenaState, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 20) && !s.over; i += 1) arenaGame.tick(s, dt);
};
function place(h: Hero, x: number, z: number): void {
  h.x = x;
  h.z = z;
  h.order = { k: 'none' };
  h.cd = 999;
}
/** Ruhige Runde mit brennenden Schalen: nur Menschen, die nichts tun, keine Helfer. */
function burning(): { s: ArenaState; brett: Hero[]; blatt: Hero[] } {
  const roster = [1, 2].flatMap((team) => (['ente', 'bruno', 'herzeline'] as const).map((pick, i) => ({ id: `t${team}${i}`, name: 'x', team: team as 1 | 2, pick })));
  const s = arenaGame.create({ minutes: 8, bots: 'mittel', map: 'riese' }, roster, 'riese');
  s.waves = 99;
  s.heroes.forEach((h, i) => {
    h.autoBuy = false;
    place(h, i < 3 ? -26 : 26, ((i % 3) - 1) * 3);
  });
  s.time = RIESE.event!.timing[8].first;
  s.event = { phase: 2, at: 0, done: [0, 0] };
  return { s, brett: s.heroes.slice(0, 3), blatt: s.heroes.slice(3) };
}
/** Brett hält beide Schalen und nimmt den Mantel. */
function giant(): ReturnType<typeof burning> & { big: Hero } {
  const q = burning();
  const [a, b, c] = q.brett as [Hero, Hero, Hero];
  place(a, ...(FIRE_SPOTS[0] as [number, number]));
  place(b, ...(FIRE_SPOTS[1] as [number, number]));
  run(q.s, TUNE.snowGiant.capture + 0.2);
  place(c, ...(MANTLE_SPOT as [number, number]));
  run(q.s, TUNE.snowGiant.take + 0.2);
  place(a, -26, -3);
  place(b, -26, 0);
  return { ...q, big: c };
}

describe('Feuerschalen', () => {
  it('lässt eine Figur allein nicht beide halten', () => {
    const { s, brett } = burning();
    const h = brett[0]!;
    place(h, ...(FIRE_SPOTS[0] as [number, number]));
    run(s, TUNE.snowGiant.capture + 0.2);
    expect(s.snowgiant!.owner).toEqual([1, 0]);
    // Wer trödelt, bis die erste Schale halb erloschen ist, hat nie beide.
    place(h, 0, 0);
    run(s, TUNE.snowGiant.cool / 2);
    place(h, ...(FIRE_SPOTS[1] as [number, number]));
    run(s, TUNE.snowGiant.capture + 0.2);
    expect(s.snowgiant!.owner).toEqual([0, 1]);
    expect(s.snowgiant!.take).toBe(0);
  });

  it('geben den Mantel erst, wenn beide brennen und niemand von den anderen daneben steht', () => {
    const { s, brett, blatt } = burning();
    place(brett[2]!, 0, 0);
    run(s, 3);
    expect(s.snowgiant!.slot).toBe(-1);
    place(brett[0]!, ...(FIRE_SPOTS[0] as [number, number]));
    place(brett[1]!, ...(FIRE_SPOTS[1] as [number, number]));
    place(blatt[0]!, 1, 0);
    run(s, TUNE.snowGiant.capture + TUNE.snowGiant.take + 1);
    expect(s.snowgiant!.slot).toBe(-1);
    place(blatt[0]!, 26, 0);
    run(s, TUNE.snowGiant.take + 0.2);
    expect(s.snowgiant!.slot).toBe(2);
    expect(s.event).toMatchObject({ phase: 0, done: [1, 0] });
  });
});

describe('Schneeriese', () => {
  it('ist groß, für alle zu sehen, hat zwei eigene Fähigkeiten und wird nach der Zeit wieder klein', () => {
    const { s, big } = giant();
    expect(isSnowGiant(big)).toBe(true);
    expect([big.max, big.speed, big.vis]).toEqual([TUNE.snowGiant.dry[8], TUNE.snowGiant.speed, 3]);
    const f = arenaGame.frame(s, big.by, 3);
    expect(arenaGame.validFrame(f)).toBe(true);
    expect(f.own!.giant).toHaveLength(3);
    expect(abilitiesFor(f.own!)).toBe(GIANT_ABILITIES);
    expect(f.giant![6]).toBe(big.id);
    expect(castAbility(s, big, 2, {})).toBe(false);
    arenaGame.command(s, big.by, { c: 'recall' });
    expect(big.recall).toBe(0);
    run(s, TUNE.snowGiant.seconds + 0.5);
    expect(isSnowGiant(big)).toBe(false);
    expect(big.max).toBeLessThan(1500);
    expect(big.dry).toBe(big.max);
    expect(big.wet).toBe(0);
  });

  it('wirft mit Riesenball und Stampfer nur Figuren der anderen nass', () => {
    const { s, big, blatt, brett } = giant();
    run(s, 4);
    const foe = blatt[0]!;
    place(foe, big.x + 6, big.z);
    place(brett[0]!, big.x + 3, big.z);
    expect(castAbility(s, big, 0, { x: foe.x, z: foe.z })).toBe(true);
    run(s, 1);
    expect(foe.dry).toBeLessThan(foe.max);
    expect(brett[0]!.dry).toBe(brett[0]!.max);
    place(foe, big.x, big.z + 3);
    const before = foe.dry;
    expect(castAbility(s, big, 1, {})).toBe(true);
    run(s, TUNE.snowGiant.stomp.warn + 0.2);
    expect(foe.dry).toBeLessThan(before);
    expect(castAbility(s, big, 1, {})).toBe(false);
  });

  it('lässt sich nicht festhalten oder wegschieben, aber nass bekommen: Dann fällt nur der Mantel', () => {
    const { s, big, blatt } = giant();
    big.dry = 5;
    const [x, z] = [big.x, big.z];
    const cookies = blatt[0]!.cookies;
    s.areas.push({ id: 900, kind: 'platscher', team: 2, by: blatt[0]!.id, x, z, x2: 0, z2: 0, r: 2, t: 0.01, amt: 500, v: 0, eff: { fest: 3, push: 4 }, beat: 0 });
    run(s, 0.2);
    expect(isSnowGiant(big)).toBe(false);
    expect(big.wet).toBe(0);
    expect(big.dry / big.max).toBeCloseTo(TUNE.snowGiant.after, 1);
    expect(Math.hypot(big.x - x, big.z - z)).toBeLessThan(0.5);
    expect(big.buffs.some((b) => b.k === 'fest')).toBe(false);
    expect(blatt[0]!.cookies).toBeGreaterThanOrEqual(cookies + TUNE.snowGiant.reward.cookies);
    expect(s.news.some((n) => n.row[0] === NEWS.indexOf('riesenEnde') && n.row[2] === 1)).toBe(true);
    expect(Math.hypot(big.x - spawnOf(1)[0], big.z)).toBeGreaterThan(10);
  });

  it('übersteht die Übergabe der Raumleitung', () => {
    const { s, big } = giant();
    big.dry -= 700;
    run(s, 2);
    const saved = JSON.parse(JSON.stringify(arenaGame.save(s))) as unknown;
    const roster = s.heroes.map((h) => ({ id: h.by, name: 'x', team: h.team, pick: '' }));
    const t = arenaGame.load(saved, roster)!;
    const again = t.heroes[big.slot]!;
    expect(isSnowGiant(again)).toBe(true);
    expect([again.max, again.dry, again.r]).toEqual([big.max, Math.round(big.dry * 10) / 10, TUNE.snowGiant.body]);
    expect(t.snowgiant!.left).toBeCloseTo(s.snowgiant!.left, 1);
    run(t, TUNE.snowGiant.seconds);
    expect(isSnowGiant(again)).toBe(false);
    expect(arenaGame.load({ ...(saved as object), z: [1] }, [])).toBeNull();
  });
});

describe('Bot-Runden', () => {
  it('bringen Riesen hervor, die ein Ziel erreichen und auch aufzuhalten sind', { timeout: 120_000 }, () => {
    let giants = 0;
    for (const seed of ['a', 'b', 'c', 'd']) {
      const s = arenaGame.create({ minutes: 8, bots: 'schwer', map: 'riese' }, [], `riese-${seed}`);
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
      giants += s.event!.done[0]! + s.event!.done[1]!;
    }
    expect(giants / 4).toBeGreaterThanOrEqual(1);
    expect(giants / 4).toBeLessThanOrEqual(4);
  });

  it('spricht ohne Gewalt- oder Druckwörter', () => {
    const texts = [RIESE.name, RIESE.hint, RIESE.intro, ...GIANT_ABILITIES.map((a) => `${a.name}: ${a.describe(1)}`)];
    for (const kind of ['feuer', 'feuerLos', 'feuerschale', 'mantel', 'riesenEnde'] as const) texts.push(newsText([1, NEWS.indexOf(kind), 1, 0], [], 0)!);
    for (const t of texts) {
      expect(t.length, t).toBeLessThanOrEqual(140);
      expect([...HUD_VIOLENCE_WORDS, ...HUD_PRESSURE_WORDS].filter((w) => t.toLowerCase().includes(w)), t).toEqual([]);
    }
  });
});
