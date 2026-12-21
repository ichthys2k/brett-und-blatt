import { describe, expect, it } from 'vitest';
import { landGame, shareOf, type LandOptions, type LandState } from '../src/rules';

const play = (options: LandOptions, seed: string, roster: Parameters<typeof landGame.create>[1] = [], each?: (s: LandState) => void): LandState => {
  const s = landGame.create(options, roster, seed);
  while (!s.over) {
    landGame.tick(s, 1 / 20);
    if (s.tick % 20 === 0) each?.(s);
  }
  return s;
};

describe('Bots', () => {
  it('spielen eine ganze Runde mit Bauten, Figuren und fast ganz gefärbtem Land', () => {
    let stuck = 0;
    const s = play({ minutes: 12, bots: 'mittel', land: 'herbst' }, 'runde', [], (st) => {
      for (const u of st.units) if ((u.stuck ?? 0) > 5) stuck += 1;
    });
    expect(shareOf(s, 1) + shareOf(s, 2)).toBeGreaterThan(900);
    for (const team of [1, 2]) {
      const kinds = new Set(s.units.filter((u) => u.team === team).map((u) => u.kind));
      expect(kinds.size).toBeGreaterThanOrEqual(5);
    }
    expect(new Set(s.buildings.map((b) => b.kind)).size).toBe(6);
    expect(stuck).toBeLessThan(5);
    for (const team of [1, 2]) expect(s.units.filter((u) => u.team === team).length).toBeLessThanOrEqual(60);
  }, 60_000);

  it('die schwere Stufe schlägt die leichte', () => {
    for (const [seed, strong] of [['a', 1], ['b', 2]] as const) {
      const s = landGame.create({ minutes: 6, bots: 'leicht', land: 'wiese' }, [], seed);
      s.brains[strong - 1]!.level = 'schwer';
      while (!s.over) landGame.tick(s, 1 / 20);
      expect(s.over.winner).toBe(strong);
    }
  }, 60_000);

  it('greifen Menschen nicht ins Spiel, übernehmen aber beim Weggang', () => {
    const s = landGame.create({ minutes: 12, bots: 'schwer', land: 'wiese' }, [{ id: 'ich', name: 'Ich', team: 1, pick: '' }], 'mensch');
    for (let i = 0; i < 20 * 60; i += 1) landGame.tick(s, 1 / 20);
    expect(s.buildings.filter((b) => b.team === 1)).toHaveLength(1);
    expect(s.buildings.filter((b) => b.team === 2).length).toBeGreaterThan(2);
    landGame.setRoster(s, []);
    for (let i = 0; i < 20 * 40; i += 1) landGame.tick(s, 1 / 20);
    expect(s.buildings.filter((b) => b.team === 1).length).toBeGreaterThan(2);
  }, 60_000);

  it('die leichte Stufe lässt Anfängern Luft: Wer nichts tut, verliert nicht vorzeitig', () => {
    const s = play({ minutes: 6, bots: 'leicht', land: 'strand' }, 'ruhig', [{ id: 'ich', name: 'Ich', team: 1, pick: '' }]);
    expect(s.over!.why).toBe('flaeche');
  }, 60_000);
});
