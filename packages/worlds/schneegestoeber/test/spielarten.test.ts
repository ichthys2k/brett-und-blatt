import { beforeAll, describe, expect, it } from 'vitest';

import {
  BAG_MAX, COOP_FOES, DT, EVEN_FOES, GRAUKARTE_1KM, LOBBY_SECONDS, MODES, MODE_IDS, START_BALLS, STORM_STEPS, THAW_SECONDS, TICK_HZ, URACHER_KESSEL,
  allied, botFor, botInputs, createRound, mapById, moveStep, playBotRound, roundResult, stepRound, viewFor,
  type Figure, type Inputs, type MapSpec, type ModeId, type RoundState,
} from '../src';
import { DEFAULT_SETUP, FrameReader, FrameWriter, RoundHost, acceptWire, coopPeople, modeOf, packView, planOf, unpackView, validLobby, validSetup, type LobbyState } from '../src/net';
import { ClientStore } from '../src/ui/store';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const FLAT: MapSpec = { id: 'pruefwiese', size: 1000, places: [{ id: 'mitte', name: 'Mitte', class: 'hot', x: 0, z: 0, r: 40 }], obstacles: [], campfires: [{ x: 0, z: 60 }] };
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `Mitglied ${i}` }));
const run = (s: RoundState, seconds: number, inputs: Inputs = {}): void => {
  for (let i = 0; i < Math.round(seconds * TICK_HZ) && s.phase !== 'over'; i += 1) stepRound(s, inputs);
};
const put = (f: Figure, x: number, z: number): void => void Object.assign(f, { state: 'up', x, y: 0, z, glide: null, warmth: 3, clothing: 0 });

/** Gemeinsam gegen Bots auf der Prüfwiese: `humans` Menschen, alle Figuren weit verteilt, der Sturm steht still. */
function coop(humans: number, slots = 16): RoundState {
  const s = createRound({ seed: 'gemeinsam', mode: 'koop', squadSize: 4, slots, map: FLAT, players: people(humans).map((p) => p.id) });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  s.storm.t = 1e6;
  s.figures.forEach((f, i) => put(f, -300 + 40 * (i % 16), 100 + 40 * Math.floor(i / 16)));
  return s;
}
const leave = (f: Figure): void => void Object.assign(f, { state: 'out', warmth: 0 });

describe('Spielarten: Aufstellung und Netz', () => {
  it('ohne Feld oder von einem älteren Client gilt „Klassisch“, Unbekanntes wird abgelehnt', () => {
    expect(modeOf(DEFAULT_SETUP)).toBe('klassisch');
    expect(validSetup(DEFAULT_SETUP)).toBe(true);
    for (const mode of MODE_IDS) expect(validSetup({ ...DEFAULT_SETUP, mode })).toBe(true);
    for (const mode of ['anders', '', null, 1, {}, 'toString']) expect(validSetup({ ...DEFAULT_SETUP, mode })).toBe(false);
    const lobby = (mode: unknown) => ({ phase: 'lobby', round: 0, seed: 'x', setup: { ...DEFAULT_SETUP, mode }, roster: [] }) as unknown as LobbyState;
    expect(acceptWire('h', { t: 'lobby', lobby: lobby('koop') }, 'h')).toBe(true);
    expect(acceptWire('h', { t: 'lobby', lobby: lobby('sonst') }, 'h')).toBe(false);
    expect(validLobby(lobby(undefined))).toBe(true);
    expect(RoundHost.create(DEFAULT_SETUP, people(1), 'x').state).toMatchObject({ mode: 'klassisch', allies: 0 });
  });

  it('gemeinsam gegen Bots: Squads zu viert, genug Plätze für Bot-Squads, höchstens 24 Menschen', () => {
    const plan = (n: number, slots: 8 | 16 | 32 = 16) => planOf({ ...DEFAULT_SETUP, mode: 'koop', slots }, n);
    expect(plan(1)).toEqual({ mode: 'koop', squadSize: 4, slots: 16, people: 1 });
    expect(plan(4, 8).slots).toBe(8);
    expect(plan(5, 8).slots).toBe(16);
    expect(plan(13).slots).toBe(32);
    expect(plan(32)).toMatchObject({ slots: 32, people: coopPeople(mapById(DEFAULT_SETUP.map)) });
    for (const n of [1, 4, 5, 8, 12, 16, 24, 32]) {
      const s = RoundHost.create({ ...DEFAULT_SETUP, mode: 'koop', map: 'graukarte-1km', slots: 8 }, people(n), 'plan').state;
      expect(s.squads.length).toBeGreaterThan(s.allies);
      expect(s.figures.filter((f) => f.by).every((f) => f.squad < s.allies)).toBe(true);
    }
    expect(planOf({ ...DEFAULT_SETUP, squadSize: 2 }, 3)).toMatchObject({ mode: 'klassisch', squadSize: 2, slots: 16 });
  });

  it('Übergabe trägt Spielart und Team; ein Stand ohne Spielart wird klassisch weitergespielt', () => {
    for (const mode of MODE_IDS) {
      const host = RoundHost.create({ ...DEFAULT_SETUP, mode, map: 'graukarte-1km' }, people(6), `erbe-${mode}`);
      host.fastForward(70);
      const next = RoundHost.load(host.save())!;
      expect(next.state).toMatchObject({ mode, allies: host.state.allies, squadSize: host.state.squadSize, area: host.state.area });
      expect(next.state.figures).toEqual(host.state.figures);
      next.step();
    }
  });

  it('Nachrückende kommen gemeinsam gegen Bots nur ins eigene Team', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, mode: 'koop', map: 'graukarte-1km' }, people(2), 'nach');
    host.setRoster(people(6));
    expect(host.state.figures.filter((f) => f.by).map((f) => f.squad)).toEqual([0, 0, 0, 0]);
    expect(host.figureOf('m5')).toBe(-1);
    // Wer keinen Platz hat, sieht dem Team zu.
    expect(host.frameFor('m5').view.squad).toBe(0);
  });
});

describe('Kurze Runde', () => {
  it('Sturm, Flug und Ausschnitt sind kürzer, die Rückkehr bleibt möglich', () => {
    const sum = (mode: ModeId, k: number): number => MODES[mode].storm.reduce((n, step) => n + step.wait + step.shrink, 0) * k;
    for (const slots of [8, 16, 32]) {
      const s = createRound({ seed: 'kurz', mode: 'kurz', squadSize: 4, slots, map: URACHER_KESSEL });
      expect(s.area.w).toBeLessThan(MODES.klassisch.section(slots).size);
      const seconds = LOBBY_SECONDS + MODES.kurz.flight + sum('kurz', s.storm.k);
      expect(seconds).toBeGreaterThan(8.5 * 60);
      expect(seconds).toBeLessThan(10 * 60);
      expect(MODES.kurz.drops[1]).toBeLessThan(seconds / 2);
    }
    expect(MODES.kurz.storm).toHaveLength(STORM_STEPS.length);
    expect(MODES.kurz.returnSteps).toBeGreaterThan(0);
    expect(MODES.klassisch.storm).toBe(STORM_STEPS);
  });

  it('der Sturm läuft nach den eigenen Zeiten', () => {
    const s = createRound({ seed: 'zeiten', mode: 'kurz', squadSize: 1, slots: 2, map: FLAT });
    s.phase = 'play';
    s.figures.forEach((f) => Object.assign(f, { state: 'up', x: 0, z: 0, y: 0 }));
    const { k } = s.storm;
    run(s, MODES.kurz.storm[0]!.wait * k + DT);
    expect(s.storm.stage).toBe('shrink');
    run(s, MODES.kurz.storm[0]!.shrink * k + DT);
    expect(s.storm).toMatchObject({ step: 1, stage: 'wait' });
    expect(s.storm.r).toBeCloseTo((MODES.kurz.storm[0]!.diameter * 1000) / 2);
  });

  for (const [slots, squadSize] of [[8, 1], [16, 4], [32, 1]] as const) {
    it(`Bots spielen ${slots} Plätze (Squads zu ${squadSize}) in unter 10 Minuten zu Ende, genau ein Sieger`, () => {
      const s = createRound({ seed: `pause-${slots}`, mode: 'kurz', squadSize, slots, map: URACHER_KESSEL });
      expect(playBotRound(s)).toBeLessThan(10 * 60);
      expect(s.phase).toBe('over');
      expect(s.squads.filter((q) => q.place === 1)).toHaveLength(1);
    });
  }
});

describe('Gemeinsam gegen Bots', () => {
  it('Verbündete treffen sich nicht, Bot-Squads schon', () => {
    const shoot = (thrower: number, target: number): number => {
      const s = coop(8);
      put(s.figures[thrower]!, 0, 0);
      put(s.figures[target]!, 7, 0);
      stepRound(s, { [thrower]: { throw: { yaw: Math.PI / 2, pitch: 0.05, power: 1 } } });
      run(s, 1);
      return s.figures[target]!.warmth;
    };
    expect(shoot(0, 1)).toBe(3);
    expect(shoot(0, 4)).toBe(3);
    expect(shoot(0, 8)).toBe(2);
    expect(shoot(8, 0)).toBe(2);
    expect(shoot(8, 12)).toBe(2);
    const s = coop(8);
    expect([allied(s, 0, 1), allied(s, 1, 2), allied(s, 2, 3), allied(s, 2, 2)]).toEqual([true, false, false, true]);
  });

  it('Auftauen und Mützen gelten über Squads hinweg, bei Bot-Squads nicht', () => {
    const s = coop(8);
    const [helper, friend, bot] = [s.figures[0]!, s.figures[4]!, s.figures[8]!];
    put(helper, 0, 0);
    put(friend, 1, 0);
    put(bot, -1, 0);
    for (const f of [friend, bot]) Object.assign(f, { state: 'snowed', warmth: 0, snowT: 30 });
    run(s, THAW_SECONDS + 0.2, { 0: { thaw: true } });
    expect([friend.state, bot.state]).toEqual(['up', 'snowed']);
    expect(helper.thawed).toBe(1);

    leave(friend);
    s.items = [{ id: 900, type: 'cap', rarity: 1, count: 1, x: 0, z: 60, owner: friend.id }, { id: 901, type: 'cap', rarity: 1, count: 1, x: 0.5, z: 60, owner: 12 }];
    put(helper, 0, 60);
    run(s, DT, { 0: { pickup: true } });
    run(s, DT, { 0: { pickup: true } });
    expect(helper.caps).toEqual([friend.id]);
    run(s, 3.2, { 0: { thaw: true } });
    expect(friend.state).toBe('gliding');
  });

  it('ein ganz eingeschneites Squad bleibt dabei, solange ein verbündetes warm ist', () => {
    const s = coop(8);
    for (const id of [0, 1, 2, 3]) Object.assign(s.figures[id]!, { state: 'snowed', warmth: 0, snowT: 30 });
    run(s, 1);
    expect(s.phase).toBe('play');
    expect(s.figures.slice(0, 4).every((f) => f.state === 'snowed')).toBe(true);
    // Ein Bot-Squad in derselben Lage scheidet sofort aus.
    for (const id of [8, 9, 10, 11]) Object.assign(s.figures[id]!, { state: 'snowed', warmth: 0, snowT: 30 });
    run(s, DT);
    expect(s.figures.slice(8, 12).every((f) => f.state === 'out')).toBe(true);
    expect(viewFor(s, 0).squadsLeft).toBe(1);
  });

  it('geschafft, wenn kein Bot-Squad mehr da ist und noch ein Mensch, auch wenn verbündete Squads übrig sind', () => {
    const s = coop(5);
    expect(s.allies).toBe(2);
    for (const f of s.figures) if (f.squad >= 2) leave(f);
    leave(s.figures[0]!);
    run(s, DT);
    expect(s.phase).toBe('over');
    expect(roundResult(s)).toMatchObject({ winner: 0, team: { won: true } });
    expect(s.squads.filter((q) => q.place === 1).map((q) => q.id)).toEqual([0, 1]);
  });

  it('verloren, sobald kein Mensch mehr dabei ist, auch mit warmen Bot-Mitgliedern', () => {
    const s = coop(2);
    leave(s.figures[0]!);
    run(s, DT);
    expect(s.phase).toBe('play');
    leave(s.figures[1]!);
    run(s, DT);
    expect(s.phase).toBe('over');
    expect(roundResult(s)).toMatchObject({ winner: null, team: { won: false } });
    expect(viewFor(s, 0).place).toBeGreaterThan(1);
    // Auch wenn im selben Augenblick das letzte Bot-Squad geht.
    const both = coop(1);
    for (const f of both.figures) if (f.squad > 0 || f.id === 0) leave(f);
    run(both, DT);
    expect(roundResult(both)!.team!.won).toBe(false);
    expect(viewFor(both, 0).place).toBeGreaterThan(1);
  });

  it('ist das ganze Team eingeschneit, ist die Runde vorbei', () => {
    const s = coop(1);
    for (const id of [0, 1, 2, 3]) Object.assign(s.figures[id]!, { state: 'snowed', warmth: 0, snowT: 30 });
    run(s, DT);
    expect(roundResult(s)!.team!.won).toBe(false);
  });

  it('Sicht: Verbündete überall und ohne Vorräte, Marken fürs Team, Sätze nur im Squad, Bot-Squads bekommen nichts davon', () => {
    const s = coop(8);
    put(s.figures[0]!, -480, -480);
    put(s.figures[4]!, 480, 480);
    run(s, DT, { 4: { ping: { x: 1, z: 2, kind: 'hilfe' } }, 5: { say: 0 } });
    const view = viewFor(s, 0);
    expect(view.friends.map((f) => f.id)).toEqual([4, 5, 6, 7]);
    expect(view.others.every((o) => o.squad >= 2)).toBe(true);
    expect(Object.keys(view.friends[0]!)).not.toContain('bar');
    expect(view.pings).toHaveLength(1);
    expect(view.says).toHaveLength(0);
    expect(viewFor(s, 1).says).toHaveLength(1);
    expect(viewFor(s, 2).friends).toEqual([]);
    expect(viewFor(s, 2).pings).toEqual([]);
    expect(viewFor(s, 2).team).toBeNull();
    // Ausgeblendete Personen: auch ihre Marken aus einem verbündeten Squad fehlen.
    const store = new ClientStore();
    store.hidden = (id) => id === 'm4';
    store.apply(view, 0);
    expect(store.view!.pings).toHaveLength(0);
    expect(store.actors.get(4)?.own).toBe(true);
  });

  it('Rahmen: Verbündete kommen an, bleiben klein, und „Klassisch“ trägt keine neuen Felder', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, mode: 'koop', slots: 32, map: 'graukarte-1km' }, people(24), 'rahmen');
    const writer = new FrameWriter();
    const reader = new FrameReader();
    for (let i = 0; i < 40; i += 1) {
      host.fastForward(i % 10 ? 0.1 : 15);
      const { me, view } = host.frameFor('m3');
      const text = writer.write(view, me);
      expect(JSON.stringify(text).length).toBeLessThanOrEqual(7800);
      const got = reader.read(text, GRAUKARTE_1KM)!.view;
      expect(got).toMatchObject({ mode: 'koop', allies: 6, team: view.team });
      expect(got.friends.map((f) => [f.id, f.by, f.squad, f.state, f.warmth])).toEqual(view.friends.map((f) => [f.id, f.by, f.squad, f.state, f.warmth]));
    }
    const plain = RoundHost.create({ ...DEFAULT_SETUP, map: 'graukarte-1km' }, people(2), 'rahmen').frameFor('m0');
    const text = packView(plain.view, plain.me);
    for (const field of ['mode', 'allies', 'friends', 'pals', 'crew', 'team']) expect(text).not.toContain(`"${field}"`);
    expect(unpackView(text)!.view).toMatchObject({ mode: 'klassisch', allies: 0, friends: [], team: null });
  });

  it('Bots spielen zu Ende: das Team als „Menschen“ gegen Bot-Squads', () => {
    const s = createRound({ seed: 'zuende', mode: 'koop', squadSize: 4, slots: 16, map: URACHER_KESSEL, players: ['m0'] });
    const bots = s.figures.map((f) => botFor(s, f));
    while (s.phase !== 'over' && s.tick < 20 * 60 * TICK_HZ) stepRound(s, botInputs(s, bots));
    expect(s.phase).toBe('over');
    const { won } = roundResult(s)!.team!;
    expect(won).toBe(s.winner === 0);
    expect(won ? s.figures[0]!.state !== 'out' : s.squads.some((q) => q.id > 0 && q.place === 0) || s.figures[0]!.state === 'out').toBe(true);
  });

  it('Ausgleich: ab drei Menschen startet ein einzelnes Team-Squad mit einem Treffer weniger, nur gegen bis zu drei Bot-Squads', () => {
    const start = (n: number, slots: 8 | 16 | 32) => RoundHost.create({ ...DEFAULT_SETUP, mode: 'koop', map: 'graukarte-1km', slots }, people(n), 'start').state.figures;
    expect([1, 2, 3, 4].map((n) => start(n, 16)[0]!.clothing)).toEqual([4, 4, 3, 3]);
    expect([1, 4].map((n) => start(n, 32)[0]!.clothing)).toEqual([5, 5]);
    expect([1, 4].map((n) => start(n, 8)[0]!.clothing)).toEqual([0, 0]);
    expect(start(4, 16).slice(4).every((f) => f.clothing === 0)).toBe(true);
  });

  it('Ausgleich für mehrere Team-Squads: die Bot-Squads starten stärker, fangen aber höchstens acht Treffer ab', () => {
    const start = (n: number, slots: 16 | 32) => RoundHost.create({ ...DEFAULT_SETUP, mode: 'koop', map: 'graukarte-1km', slots }, people(n), 'start').state;
    const foes = (n: number, slots: 16 | 32) => start(n, slots).figures.at(-1)!.clothing;
    expect([8, 12].map((n) => foes(n, 16))).toEqual([2, 7]);
    expect([8, 12, 16, 20, 24].map((n) => foes(n, 32))).toEqual([0, 4, 7, 7, 8]);
    for (const n of [8, 12, 24]) expect(start(n, 32).figures.filter((f) => f.squad < Math.ceil(n / 4)).every((f) => f.clothing === 0)).toBe(true);
    // Jede Aufstellung mit mehreren Team-Squads, die `planOf` zulässt, hat einen Eintrag.
    for (const map of ['uracher-kessel', 'achalm', 'lichtenstein'] as const) for (const slots of [8, 16, 32] as const) for (let n = 5; n <= 24; n += 1) {
      const plan = planOf({ ...DEFAULT_SETUP, mode: 'koop', map, slots }, n);
      expect(COOP_FOES[plan.slots / 4]?.[Math.ceil(plan.people / 4) - 2], `${map} ${slots} ${n}`).toBeDefined();
    }
    for (const v of Object.values(COOP_FOES).flat()) {
      expect(v.hits).toBeLessThanOrEqual(8);
      expect(v.balls).toBeLessThanOrEqual(BAG_MAX);
    }
  });

  it('nur die Bot-Squads bekommen Beutel und Treffsicherheit des Ausgleichs, Team und kleine Runden nicht', () => {
    const state = (n: number) => RoundHost.create({ ...DEFAULT_SETUP, mode: 'koop', map: 'graukarte-1km', slots: 16 }, people(n), 'start').state;
    const full = state(12);
    const [mate, foe] = [full.figures[0]!, full.figures.at(-1)!];
    expect([mate.balls, foe.balls]).toEqual([START_BALLS, 12]);
    expect([botFor(full, mate).edge.spread, botFor(full, foe).edge.spread]).toEqual([1, 0.6]);
    for (const n of [1, 4]) for (const f of state(n).figures) expect([f.balls, botFor(state(n), f).edge]).toEqual([START_BALLS, EVEN_FOES]);
  });

  it('Stufen: Bot-Squads auf der gewählten, Mitglieder im Team immer auf „mittel“', () => {
    const s = createRound({ seed: 'stufe', mode: 'koop', squadSize: 4, slots: 16, botLevel: 'schwer', map: FLAT, players: ['m0'] });
    expect(new Set(s.figures.slice(0, 4).map((f) => botFor(s, f).level))).toEqual(new Set(['mittel']));
    expect(new Set(s.figures.slice(4).map((f) => botFor(s, f).level))).toEqual(new Set(['schwer']));
  });
});

describe('Bewegung im Turm', () => {
  it('zwischen Wand und Tisch bleibt in den neuen Spielarten niemand stecken', () => {
    const f = createRound({ seed: 'klemmt', map: URACHER_KESSEL, slots: 16, squadSize: 1 }).figures[0]!;
    // Turm in Bad Urach: links die Wand, rechts die Tischplatte, dazwischen weniger Platz als eine Figur braucht.
    Object.assign(f, { state: 'up', x: 511.001, y: 32.831, z: -156.849, glide: null });
    const world = { map: URACHER_KESSEL, walls: [], mode: 'kurz' as const };
    for (let i = 0; i < 3 * TICK_HZ; i += 1) moveStep(world, f, { move: { x: 0, z: 1 } });
    expect(Math.hypot(f.x - 511.001, f.z + 156.849)).toBeGreaterThan(1);
  });
});
