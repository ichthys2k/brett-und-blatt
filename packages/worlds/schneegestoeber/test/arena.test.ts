import { describe, expect, it } from 'vitest';

import { aloft } from '../src/map';
import { SHAPES, SOFT } from '../src/bau/kenney';
import { wayThrough } from '../src/bau/wege';
import { arena } from '../src/karten/arena';
import { blockedAt, floorAt, heightAt, slopeAt, zoneAt } from '../src/map';
import { DEFAULT_SETUP, RoundHost, mapFor, packView, planOf, unpackView, validSetup, type RoundSetup } from '../src/net';
import { botInputs, createBots } from '../src/bot';
import { createRound, hitFigure, roundResult, stepRound } from '../src/sim';
import * as T from '../src/tuning';
import type { RoundState } from '../src/types';
import { viewFor } from '../src/view';

const { map, buildings, placements, trees } = arena();
const setup = (over: Partial<RoundSetup> = {}): RoundSetup => ({ ...DEFAULT_SETUP, mode: 'arena', slots: 8, ...over });
const round = (over: Partial<Parameters<typeof createRound>[0]> = {}): RoundState => createRound({ seed: 'kessel', mode: 'arena', squadSize: 1, slots: 8, map, ...over });
const seconds = (s: RoundState, n: number, inputs = {}): void => {
  for (let i = 0; i < Math.round(n * T.TICK_HZ); i += 1) stepRound(s, inputs);
};

describe('Schneekessel', () => {
  it('hat Start- und Fundplätze, an denen man frei steht', () => {
    for (const p of map.arena!.spawns) {
      expect(blockedAt(map, [], p.x, p.z), `Start ${p.x}/${p.z}`).toBe(false);
      expect(slopeAt(map, p.x, p.z).steep, `Start ${p.x}/${p.z}`).toBeLessThan(0.6);
    }
    for (const l of map.arena!.loot) {
      const floor = floorAt(map, l.x, l.z, l.y);
      expect(Math.abs(floor - l.y), `Fund ${l.x}/${l.z}`).toBeLessThan(0.3);
      expect(blockedAt(map, [], l.x, l.z, undefined, true, floor), `Fund ${l.x}/${l.z}`).toBe(false);
    }
  });

  it('ist überall erreichbar: von jedem Startplatz zu jedem Fund und zurück', () => {
    const zone = zoneAt(map, 0, 0)!;
    const spawns = map.arena!.spawns.map((p) => ({ ...p, y: heightAt(map, p.x, p.z) }));
    const bad: string[] = [];
    for (const l of map.arena!.loot.filter((s) => !aloft(map, s.x, s.y, s.z))) {
      for (const [a, b] of [...spawns.map((p) => [p, l] as const), ...spawns.slice(0, 4).map((p) => [l, p] as const)]) {
        const end = wayThrough(map, zone, a, b)?.at(-1);
        if (!end || Math.hypot(end.x - b.x, end.z - b.z) > 1 || Math.abs(end.y - b.y) > 0.6) bad.push(`${a.x.toFixed(1)}/${a.z.toFixed(1)} -> ${b.x.toFixed(1)}/${b.y.toFixed(1)}/${b.z.toFixed(1)}: ${end ? `${end.x.toFixed(1)}/${end.y.toFixed(1)}/${end.z.toFixed(1)}` : 'kein Weg'}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('hat mindestens drei begehbare Häuser und einen Rand, den niemand hinaufkommt', () => {
    expect(new Set(buildings.map((b) => b.place)).size).toBeGreaterThanOrEqual(7);
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      const steep = Math.max(...[45, 47, 49, 51].map((d) => slopeAt(map, Math.cos(a) * d, Math.sin(a) * d).steep));
      expect(steep, `Rand ${i * 5}°`).toBeGreaterThan(T.MAX_SLOPE);
    }
  });

  it('nutzt nur Teile mit festem Körper oder ausdrückliche Zierde', () => {
    for (const p of placements) expect(!!SHAPES[`${p.kit}/${p.model}`] || SOFT.has(`${p.kit}/${p.model}`), p.model).toBe(true);
    expect(trees.length).toBeGreaterThan(100);
  });
});

describe('Regeln der Arena', () => {
  it('stellt alle an getrennte Startplätze und beginnt ohne Luftschiff und Sturm', () => {
    const s = round({ slots: 16, players: ['a'] });
    expect(new Set(s.figures.map((f) => `${f.x}/${f.z}`)).size).toBe(16);
    expect(s.figures.every((f) => f.state === 'up' && f.balls === T.ARENA_BALLS)).toBe(true);
    expect(s.items).toHaveLength(map.arena!.loot.length);
    expect([s.sleds.length, s.drops.length]).toEqual([0, 0]);
    seconds(s, T.LOBBY_SECONDS + 0.1);
    expect(s.phase).toBe('play');
    seconds(s, 60);
    expect(s.figures.every((f) => f.warmth === T.MAX_WARMTH)).toBe(true);
  });

  it('nimmt auch ohne eigene Karte den Schneekessel', () => {
    expect(createRound({ seed: 'x', mode: 'arena', squadSize: 1, slots: 8 }).map.id).toBe(map.id);
    expect(mapFor(setup()).id).toBe(map.id);
    expect(mapFor(setup({ mode: 'kurz' })).id).toBe('uracher-kessel');
  });

  it('holt Eingeschneite nach kurzer Zeit warm, geschützt und mit ihrer Ausrüstung zurück', () => {
    const s = round();
    seconds(s, T.LOBBY_SECONDS + 0.1);
    const f = s.figures[3]!;
    f.bar[0] = { type: 'cocoa', rarity: 1, count: 2 };
    for (let i = 0; i < T.MAX_WARMTH; i += 1) hitFigure(s, f);
    expect(f.state).toBe('snowed');
    seconds(s, T.ARENA_BACK_SECONDS - 0.2);
    expect(f.state).toBe('snowed');
    seconds(s, 0.3);
    expect([f.state, f.warmth, f.bar[0]?.count]).toEqual(['up', T.MAX_WARMTH, 2]);
    expect(f.guardT).toBeGreaterThan(0);
    expect(viewFor(s, 0).others.concat(viewFor(s, 1).others).filter((o) => o.id === 3).every((o) => o.busy === 3)).toBe(true);
    seconds(s, T.ARENA_GUARD_SECONDS + 0.1);
    expect(f.guardT).toBeLessThanOrEqual(1e-9);
  });

  /** Stellt Figur 0 und 1 mit 4 m Abstand auf den Weg im Süden; 0 blickt nach Süden auf 1. */
  const duel = (squadSize: 1 | 4 = 1): RoundState => {
    const s = round({ squadSize });
    seconds(s, T.LOBBY_SECONDS + 0.1);
    const other = s.figures.find((f) => f.squad === 1)!;
    Object.assign(s.figures[0]!, { x: 0, z: 13, y: heightAt(map, 0, 13) });
    Object.assign(other, { x: 0, z: 16, y: heightAt(map, 0, 16) });
    return s;
  };
  const toss = { 0: { throw: { yaw: Math.PI, pitch: 0.05, power: 1 } } };

  it('zählt einen Punkt, wenn der letzte Treffer jemanden einschneit, und keinen auf Geschützte', () => {
    const s = duel();
    const other = s.figures[1]!;
    other.guardT = 1;
    stepRound(s, toss);
    seconds(s, 0.6);
    expect([other.warmth, s.figures[0]!.hits]).toEqual([T.MAX_WARMTH, 0]);
    other.guardT = 0;
    other.warmth = 1;
    seconds(s, 0.5);
    stepRound(s, toss);
    seconds(s, 0.6);
    expect(other.state).toBe('snowed');
    expect(s.figures[0]!.score).toBe(1);
    expect(viewFor(s, 5).arena!.board[0]).toEqual({ squad: 0, score: 1, by: [] });
  });

  it('gibt den Schutz auf, sobald man selbst wirft', () => {
    const s = duel();
    s.figures[0]!.guardT = 2;
    stepRound(s, toss);
    expect(s.figures[0]!.guardT).toBeLessThanOrEqual(0);
  });

  it('endet nach vier Minuten; Punkte, dann Treffer entscheiden, Gleichstand teilt den Platz', () => {
    const s = round();
    s.phase = 'play';
    s.phaseT = T.ARENA_SECONDS - 0.2;
    s.figures[2]!.score = 3;
    s.figures[5]!.score = 3;
    s.figures[5]!.hits = 9;
    s.figures[1]!.score = 1;
    expect(viewFor(s, 0).arena!.left).toBe(1);
    seconds(s, 0.5);
    const r = roundResult(s)!;
    expect(r.winner).toBe(5);
    expect(r.squads.map((q) => q.place)).toEqual([4, 3, 2, 4, 4, 1, 4, 4]);
    expect(JSON.stringify(s)).not.toContain('NaN');
  });

  it('legt geholte Funde nach und nach wieder aus', () => {
    const s = round();
    seconds(s, T.LOBBY_SECONDS + 0.1);
    s.items = [];
    seconds(s, T.ARENA_REFILL_SECONDS * 4 + 1);
    expect(s.items.length).toBe(4);
    expect(s.items.every((i) => i.type !== 'glider' && i.type !== 'bell')).toBe(true);
  });
});

describe('Aufstellung der Arena', () => {
  const roster = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

  it('bietet jeder für sich oder zwei Teams mit 8 oder 16 Plätzen', () => {
    expect(validSetup(setup())).toBe(true);
    expect(planOf(setup(), 3)).toMatchObject({ squadSize: 1, slots: 8, people: 3 });
    expect(planOf(setup({ squadSize: 4 }), 3)).toMatchObject({ squadSize: 4, slots: 8 });
    expect(planOf(setup({ squadSize: 4 }), 11)).toMatchObject({ squadSize: 8, slots: 16, people: 11 });
    expect(planOf(setup({ slots: 32 }), 20)).toMatchObject({ slots: 16, people: 16 });
  });

  it('verteilt Menschen abwechselnd auf beide Teams, auch wer später kommt', () => {
    const host = RoundHost.create(setup({ squadSize: 4 }), roster(5), 'teams');
    const crews = (): number[] => [0, 1].map((q) => host.state.figures.filter((f) => f.squad === q && f.by).length);
    expect(crews()).toEqual([3, 2]);
    expect(host.state.squads).toHaveLength(2);
    host.setRoster(roster(6));
    expect(crews()).toEqual([3, 3]);
  });

  it('kommt samt Punktestand durch Rahmen und Übergabe', () => {
    const host = RoundHost.create(setup(), roster(2), 'netz');
    host.fastForward(60);
    const view = viewFor(host.state, 0);
    const back = unpackView(packView(view, 0), map)!.view;
    expect(back.arena).toEqual(view.arena);
    expect(back.mode).toBe('arena');
    const next = RoundHost.load(host.save())!;
    expect(next.state.figures).toEqual(host.state.figures);
    for (let i = 0; i < 100; i += 1) next.step();
    expect(next.state.phase).toBe('play');
  });
});

describe('Bots in der Arena', () => {
  it.each([[1, 8], [8, 16]] as const)('spielen (Squads zu %i, %i Plätze) ganze Runden, ohne hängen zu bleiben', (squadSize, slots) => {
    for (const seed of ['eins', 'zwei']) {
      const s = round({ seed, squadSize, slots });
      const bots = createBots(s);
      // Wer laufen will, muss vorankommen: so lange (Schritte) blieb jemand dabei im Umkreis von einem Meter.
      const jam = s.figures.map((f) => ({ x: f.x, y: f.y, z: f.z, n: 0 }));
      let longest = 0;
      const upstairs = new Set<number>();
      while (s.phase !== 'over') {
        const inputs = botInputs(s, bots);
        stepRound(s, inputs);
        for (const f of s.figures) {
          const [j, m] = [jam[f.id]!, inputs[f.id]?.move];
          if (f.state !== 'up' || Math.hypot(f.x - j.x, f.z - j.z) > 1 || Math.abs(f.y - j.y) > 0.8) Object.assign(j, { x: f.x, y: f.y, z: f.z, n: 0 });
          else if (m && Math.hypot(m.x, m.z) > 0.5) longest = Math.max(longest, (j.n += 1));
          if (f.y > heightAt(map, f.x, f.z) + 2) upstairs.add(f.id);
        }
      }
      const total = s.figures.reduce((n, f) => n + f.score!, 0);
      expect(s.tick * T.DT).toBeCloseTo(T.LOBBY_SECONDS + T.ARENA_SECONDS, 0);
      expect(longest * T.DT).toBeLessThan(8);
      expect(total).toBeGreaterThan(slots / 2);
    }
  }, 120_000);
});
