import { describe, expect, it } from 'vitest';

import { botInputs, createBots } from '../src/bot';
import { FROST_MAX_ROUNDS, FROST_PAUSE_SECONDS, FROST_ROUND_SECONDS, FROST_WINS, PILES, VORRAT_BALLS, VORRAT_REACH } from '../src/modi';
import { arena } from '../src/karten/arena';
import { wayThrough } from '../src/bau/wege';
import { blockedAt, heightAt, slopeAt, zoneAt } from '../src/map';
import { DEFAULT_SETUP, RoundHost, acceptWire, mapFor, packView, planOf, unpackView, validSetup, withMode, type RoundSetup } from '../src/net';
import { createRound, hitFigure, roundResult, stepRound } from '../src/sim';
import * as T from '../src/tuning';
import type { Inputs, RoundState } from '../src/types';
import { viewFor } from '../src/view';

const { map } = arena();
const seconds = (s: RoundState, n: number, inputs: Inputs = {}): void => {
  for (let i = 0; i < Math.round(n * T.TICK_HZ); i += 1) stepRound(s, inputs);
};
const begin = (mode: 'frost' | 'vorrat', slots = 8, seed = 'modi'): RoundState => {
  const s = createRound({ seed, mode, squadSize: 1, slots, map });
  seconds(s, T.LOBBY_SECONDS + 0.1);
  return s;
};
const freeze = (s: RoundState, id: number): void => {
  const f = s.figures[id]!;
  while (f.state === 'up') {
    f.guardT = 0;
    hitFigure(s, f);
  }
};
const team = (s: RoundState, squad: number) => s.figures.filter((f) => f.squad === squad);
const roster = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

describe('Aufstellung der neuen Spielarten', () => {
  it('spielt im Schneekessel, „Einfrieren“ immer in zwei Teams', () => {
    for (const mode of ['frost', 'vorrat'] as const) {
      const setup: RoundSetup = withMode(DEFAULT_SETUP, mode);
      expect(mapFor(setup).id).toBe(map.id);
      expect(validSetup(setup)).toBe(true);
      expect(acceptWire('h', { t: 'lobby', lobby: { phase: 'lobby', round: 0, setup, seed: 's', roster: [] } }, 'h')).toBe(true);
    }
    expect(planOf(withMode(DEFAULT_SETUP, 'frost'), 1)).toMatchObject({ squadSize: 4, slots: 8 });
    expect(planOf(withMode(DEFAULT_SETUP, 'frost'), 11)).toMatchObject({ squadSize: 8, slots: 16 });
    expect(planOf(withMode(DEFAULT_SETUP, 'vorrat'), 1)).toMatchObject({ squadSize: 1, slots: 8 });
    expect(withMode(withMode(DEFAULT_SETUP, 'frost'), 'klassisch')).toMatchObject({ squadSize: 1, slots: 16 });
    expect(createRound({ seed: 'x', mode: 'frost', squadSize: 1, slots: 16 }).squads).toHaveLength(2);
    const host = RoundHost.create(withMode(DEFAULT_SETUP, 'frost'), roster(5), 'teams');
    expect([0, 1].map((q) => team(host.state, q).filter((f) => f.by).length)).toEqual([3, 2]);
  });
});

describe('Einfrieren und Auftauen', () => {
  it('lässt Eingeschneite liegen, bis ein Mitglied sie auftaut', () => {
    const s = begin('frost');
    const [helper, fallen] = team(s, 0);
    freeze(s, fallen!.id);
    seconds(s, T.SNOWED_SECONDS + 5);
    expect(fallen!.state).toBe('snowed');
    Object.assign(helper!, { x: fallen!.x, y: fallen!.y, z: fallen!.z });
    seconds(s, T.THAW_SECONDS + 0.1, { [helper!.id]: { thaw: true } });
    expect([fallen!.state, fallen!.warmth, helper!.thawed]).toEqual(['up', T.THAW_WARMTH, 1]);
  });

  it('gibt den Durchgang ans andere Team, pausiert und stellt alle neu auf', () => {
    const s = begin('frost');
    for (const f of team(s, 1)) freeze(s, f.id);
    s.figures[0]!.clothing = 2;
    stepRound(s);
    expect(s.freeze).toMatchObject({ wins: [1, 0], last: 0 });
    expect(viewFor(s, 0).arena!.freeze).toMatchObject({ round: 1, pause: FROST_PAUSE_SECONDS, warm: [4, 0] });
    seconds(s, FROST_PAUSE_SECONDS + 0.1);
    expect(s.freeze).toMatchObject({ round: 2, pause: 0 });
    expect(s.figures.every((f) => f.state === 'up' && f.warmth === T.MAX_WARMTH && f.clothing === 0 && f.balls === T.ARENA_BALLS)).toBe(true);
    expect(s.items).toHaveLength(map.arena!.loot.length);
  });

  it('endet nach drei gewonnenen Durchgängen', () => {
    const s = begin('frost');
    while (s.phase !== 'over') {
      if (!s.freeze!.pause) for (const f of team(s, 1)) freeze(s, f.id);
      stepRound(s);
    }
    expect(s.freeze!.wins).toEqual([FROST_WINS, 0]);
    expect(roundResult(s)).toMatchObject({ winner: 0, squads: [{ id: 0, place: 1 }, { id: 1, place: 2 }] });
  });

  it('wertet nach Ablauf der Zeit die Zahl der Warmen und endet auch bei lauter Unentschieden', () => {
    const s = begin('frost');
    freeze(s, team(s, 0)[0]!.id);
    s.freeze!.t = FROST_ROUND_SECONDS - 0.1;
    seconds(s, 0.2);
    expect(s.freeze).toMatchObject({ wins: [0, 1], last: 1 });
    const even = begin('frost');
    seconds(even, FROST_MAX_ROUNDS * (FROST_ROUND_SECONDS + FROST_PAUSE_SECONDS) + 5);
    expect(even.phase).toBe('over');
    expect(even.squads.map((q) => q.place)).toEqual([1, 1]);
  });

  it('kommt samt Durchgängen durch Rahmen und Übergabe', () => {
    const host = RoundHost.create(withMode(DEFAULT_SETUP, 'frost'), roster(2), 'netz');
    host.fastForward(90);
    const view = viewFor(host.state, 0);
    const back = unpackView(packView(view, 0), map)!.view;
    expect(back.mode).toBe('frost');
    expect(back.arena).toEqual(view.arena);
    expect(RoundHost.load(host.save())!.state.freeze).toEqual(host.state.freeze);
  });
});

describe('Schneeballvorrat', () => {
  it('hat frei stehende, erreichbare Haufen', () => {
    const zone = zoneAt(map, 0, 0)!;
    for (const p of PILES) {
      expect(blockedAt(map, [], p.x, p.z), `${p.x}/${p.z}`).toBe(false);
      expect(slopeAt(map, p.x, p.z).steep, `${p.x}/${p.z}`).toBeLessThan(0.6);
      for (const spawn of map.arena!.spawns) {
        const end = wayThrough(map, zone, { ...spawn, y: heightAt(map, spawn.x, spawn.z) }, { ...p, y: heightAt(map, p.x, p.z) })?.at(-1);
        expect(end && Math.hypot(end.x - p.x, end.z - p.z), `${spawn.x}/${spawn.z} -> ${p.x}/${p.z}`).toBeLessThan(VORRAT_REACH - 0.5);
      }
    }
  });

  it('beginnt mit drei Bällen, ohne Funde, und füllt nur an den Haufen nach', () => {
    const s = begin('vorrat');
    expect(s.items).toEqual([]);
    const f = s.figures[0]!;
    expect(f.balls).toBe(VORRAT_BALLS);
    Object.assign(f, { balls: 0, x: 6, z: 3, y: heightAt(map, 6, 3) });
    seconds(s, 3, { 0: { pack: true } });
    expect(f.balls).toBe(0);
    const pile = PILES[0]!;
    Object.assign(f, { x: pile.x, z: pile.z, y: heightAt(map, pile.x, pile.z) });
    seconds(s, 4);
    expect(f.balls).toBe(VORRAT_BALLS);
    expect(s.items).toEqual([]);
  });

  it('schneit mit einem Treffer ein und holt mit drei Bällen zurück', () => {
    const s = begin('vorrat');
    const f = s.figures[3]!;
    f.balls = 0;
    f.clothing = 2;
    hitFigure(s, f);
    expect(f.state).toBe('snowed');
    seconds(s, T.ARENA_BACK_SECONDS + 0.1);
    expect([f.state, f.balls]).toEqual(['up', VORRAT_BALLS]);
  });

  it('zählt je Einschneien einen Punkt und füllt beim Fangen den Beutel', () => {
    const s = begin('vorrat');
    const [a, b] = s.figures;
    Object.assign(a!, { x: 0, z: 13, y: heightAt(map, 0, 13) });
    Object.assign(b!, { x: 0, z: 16, y: heightAt(map, 0, 16), yaw: 0, balls: 0 });
    const toss = { 0: { throw: { yaw: Math.PI, pitch: 0.05, power: 1 } } };
    stepRound(s, toss);
    b!.catchT = 1;
    seconds(s, 0.6);
    expect([b!.state, b!.balls]).toEqual(['up', VORRAT_BALLS]);
    b!.catchT = 0;
    seconds(s, 1);
    Object.assign(b!, { x: 0, z: 16, y: heightAt(map, 0, 16) });
    stepRound(s, toss);
    seconds(s, 0.6);
    expect([b!.state, a!.score]).toEqual(['snowed', 1]);
  });
});

/** Spielt nur mit Bots bis zum Ende. */
function botRound(s: RoundState): { longest: number; thawed: number } {
  const bots = createBots(s);
  const jam = s.figures.map((f) => ({ x: f.x, z: f.z, n: 0 }));
  let longest = 0;
  for (let tick = 0; s.phase !== 'over' && tick < 20 * 60 * T.TICK_HZ; tick += 1) {
    const inputs = botInputs(s, bots);
    stepRound(s, inputs);
    for (const f of s.figures) {
      const [j, m] = [jam[f.id]!, inputs[f.id]?.move];
      if (f.state !== 'up' || Math.hypot(f.x - j.x, f.z - j.z) > 1) Object.assign(j, { x: f.x, z: f.z, n: 0 });
      else if (m && Math.hypot(m.x, m.z) > 0.5) longest = Math.max(longest, (j.n += 1));
    }
  }
  return { longest: longest * T.DT, thawed: s.figures.reduce((n, f) => n + f.thawed, 0) };
}

describe('Bots in den neuen Spielarten', () => {
  it.each([8, 16] as const)('spielen „Einfrieren und Auftauen“ zu Ende und tauen sich auf (%i Plätze)', (slots) => {
    let thawed = 0;
    for (const seed of ['eins', 'zwei']) {
      const s = createRound({ seed, mode: 'frost', squadSize: 1, slots, map });
      const r = botRound(s);
      thawed += r.thawed;
      console.info(`frost ${slots} ${seed}: ${Math.round(s.tick * T.DT)} s, ${s.freeze!.wins.join(':')} in ${s.freeze!.round}, ${r.thawed} aufgetaut, längster Stau ${r.longest.toFixed(1)} s`);
      expect(s.phase).toBe('over');
      expect(r.longest).toBeLessThan(8);
    }
    expect(thawed).toBeGreaterThan(0);
  }, 180_000);

  it.each([[1, 8], [8, 16]] as const)('spielen „Schneeballvorrat“ zu Ende und holen Nachschub (Squads zu %i, %i Plätze)', (squadSize, slots) => {
    for (const seed of ['eins', 'zwei']) {
      const s = createRound({ seed, mode: 'vorrat', squadSize, slots, map });
      const r = botRound(s);
      const total = s.figures.reduce((n, f) => n + f.score!, 0);
      console.info(`vorrat ${slots} ${seed}: ${total} Punkte, längster Stau ${r.longest.toFixed(1)} s`);
      expect(s.tick * T.DT).toBeCloseTo(T.LOBBY_SECONDS + T.ARENA_SECONDS, 0);
      expect(r.longest).toBeLessThan(8);
      // Mehr Punkte als Startbälle: Ohne Nachschub ginge das nicht.
      expect(total).toBeGreaterThan(slots * VORRAT_BALLS);
    }
  }, 180_000);
});
