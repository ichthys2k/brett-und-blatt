import { describe, expect, it } from 'vitest';
import {
  FZ_HEAD_MS,
  FZ_PLAY_MS,
  FZ_GATE_HOLD_MS,
  BURG_LICHTENSTEIN,
  TEST_MAP,
  act,
  applyPose,
  cleanAction,
  createState,
  sightClear,
  setRunning,
  tick,
  viewFor,
  type FzRole,
  type FzState,
  type Vec3,
} from '../src';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${i + 1}`);

/** Laufende Runde mit fester Rollenverteilung, alle weit auseinander. */
function play(n = 6, seed = 'a'): { state: FzState; now: number; of: (r: FzRole) => string[]; put: (id: string, p: Vec3) => void } {
  const state = createState(seed);
  setRunning(state, true);
  tick(state, TEST_MAP, ids(n), 1000);
  const now = 1000 + FZ_HEAD_MS;
  tick(state, TEST_MAP, ids(n), now);
  const of = (r: FzRole) => Object.keys(state.players).filter((id) => state.players[id]!.role === r);
  const put = (id: string, p: Vec3) => void (state.players[id]!.pos = p);
  return { state, now, of, put };
}

describe('Rollen und Phasen', () => {
  it('wartet bei zu wenigen, beginnt mit Vorsprung, ein Verwandler bis 12, zwei ab 13', () => {
    const state = createState('x');
    setRunning(state, true);
    tick(state, TEST_MAP, ids(3), 0);
    expect(state.phase).toBe('waiting');
    for (const [n, k] of [[4, 1], [12, 1], [13, 2], [32, 2]] as const) {
      const g = play(n);
      expect(g.state.phase).toBe('play');
      expect([g.of('verwandler').length, g.of('waechter').length, g.of('gast').length]).toEqual([k, k, n - 2 * k]);
    }
  });

  it('wer lange keine Sonderrolle hatte, kommt eher dran', () => {
    let hits = 0;
    for (let i = 0; i < 400; i += 1) {
      const state = createState(`s${i}`);
      state.drought.m1 = 6;
      setRunning(state, true);
      tick(state, TEST_MAP, ids(8), 0);
      if (state.players.m1!.role !== 'gast') hits += 1;
    }
    // Ohne Gewicht wäre es etwa jede vierte Runde (100).
    expect(hits).toBeGreaterThan(300);
  });

  it('Zeitablauf: die Gäste gewinnen, danach die nächste Runde', () => {
    const g = play();
    tick(g.state, TEST_MAP, ids(6), g.now + FZ_PLAY_MS);
    expect(g.state.ending).toMatchObject({ winner: 'gaeste', reason: 'time' });
    tick(g.state, TEST_MAP, ids(6), g.state.until!);
    expect([g.state.phase, g.state.round]).toEqual(['head', 2]);
  });
});

describe('Aktionen', () => {
  it('Gehörtes: nur Lebende in Hörweite ohne Sicht, Ort gerundet, ohne wer; auch die getroffene Person', () => {
    const g = play();
    const [v] = g.of('verwandler');
    const [a, near, far] = g.of('gast');
    const [w] = g.of('waechter');
    // Die Querwand bei z = 0 trennt.
    g.put(v!, [-1.3, 0, 3.1]);
    g.put(a!, [0, 0, 3]);
    g.put(near!, [0, 0, -5]);
    g.put(far!, [19, 0, -14]);
    g.put(w!, [-19, 0, -14]);
    const outcome = act(g.state, TEST_MAP, v!, { act: 'card', target: a! }, g.now);
    expect(outcome.cue).toEqual({ kind: 'spell', at: [0, 0, 4] });
    expect(outcome.hearers).toContain(near);
    for (const id of [v!, far!, w!, ...outcome.witnesses!]) expect(outcome.hearers).not.toContain(id);
  });

  it('Berühren prüft Phase, Rolle, Abstand samt Höhe, Sicht und Abklingzeit', () => {
    const g = play();
    const [v] = g.of('verwandler');
    const [a, b] = g.of('gast');
    g.put(v!, [-8, 0, 11]);
    g.put(a!, [-8, 3, 11]);
    expect(act(g.state, TEST_MAP, v!, { act: 'touch', target: a! }, g.now).why).toBe('range');
    g.put(v!, [0, 0, 0.7]);
    g.put(a!, [0, 0, -0.7]);
    expect(act(g.state, TEST_MAP, v!, { act: 'touch', target: a! }, g.now).why).toBe('sight');
    expect(act(g.state, TEST_MAP, a!, { act: 'touch', target: v! }, g.now).why).toBe('role');
    g.put(v!, [-8, 0, 11]);
    g.put(a!, [-7, 0, 11]);
    g.put(b!, [-9, 0, 11]);
    g.state.phase = 'head';
    expect(act(g.state, TEST_MAP, v!, { act: 'touch', target: a! }, g.now).why).toBe('phase');
    g.state.phase = 'play';
    expect(act(g.state, TEST_MAP, v!, { act: 'touch', target: a! }, g.now).why).toBeUndefined();
    expect(g.state.players[a!]!.state).toBe('figure');
    expect(act(g.state, TEST_MAP, v!, { act: 'touch', target: b! }, g.now + 10).why).toBe('cooldown');
    expect(act(g.state, TEST_MAP, a!, { act: 'escape' }, g.now).why).toBe('dead');
  });

  it('Laterne: trifft den Verwandler (enttarnt, Gäste gewinnen) oder verwandelt den Träger; ein Gast hebt sie auf', () => {
    const g = play();
    const [w] = g.of('waechter');
    const [v] = g.of('verwandler');
    const [a, b] = g.of('gast');
    g.put(w!, [-8, 0, 11]);
    g.put(a!, [-7, 0, 11]);
    expect(act(g.state, TEST_MAP, a!, { act: 'lantern', target: v! }, g.now).why).toBe('role');
    act(g.state, TEST_MAP, w!, { act: 'lantern', target: a! }, g.now);
    expect([g.state.players[w!]!.state, g.state.players[a!]!.state]).toEqual(['figure', 'alive']);
    expect(g.state.lanterns[0]).toMatchObject({ holder: null, pos: [-8, 0, 11] });
    expect(act(g.state, TEST_MAP, v!, { act: 'pickup' }, g.now).why).toBe('role');
    g.put(b!, [-8.5, 0, 11]);
    expect(act(g.state, TEST_MAP, b!, { act: 'pickup' }, g.now).why).toBeUndefined();
    g.put(v!, [-8, 0, 13]);
    expect(act(g.state, TEST_MAP, b!, { act: 'lantern', target: v! }, g.now + 26_000).why).toBeUndefined();
    expect(g.state.players[v!]!.state).toBe('unmasked');
    expect(g.state.ending).toMatchObject({ winner: 'gaeste', reason: 'unmasked' });
  });

  it('zwei Verwandler kennen einander und können sich nicht verzaubern', () => {
    const g = play(13);
    const [v, w] = g.of('verwandler');
    g.put(v!, [-8, 0, 11]);
    g.put(w!, [-7, 0, 11]);
    expect(viewFor(g.state, TEST_MAP, v!, 13, 4, g.now).you.allies).toEqual([w]);
    expect(viewFor(g.state, TEST_MAP, g.of('gast')[0]!, 13, 4, g.now).you.allies).toBeUndefined();
    for (const action of ['touch', 'card'] as const) expect(act(g.state, TEST_MAP, v!, { act: action, target: w! }, g.now).why).toBe('target');
    expect(g.state.players[w!]!.state).toBe('alive');
  });

  it('alle übrigen verwandelt: der Zauber gewinnt; Verwandelte raten vor der Auflösung', () => {
    const g = play(4);
    const [v] = g.of('verwandler');
    const others = Object.keys(g.state.players).filter((id) => id !== v);
    g.put(v!, [-8, 0, 11]);
    let now = g.now;
    for (const id of others) {
      g.put(id, [-7, 0, 11]);
      expect(act(g.state, TEST_MAP, v!, { act: 'card', target: id }, (now += 9000)).why).toBeUndefined();
    }
    expect(g.state.ending).toMatchObject({ winner: 'zauber', revealed: false });
    expect(viewFor(g.state, TEST_MAP, others[0]!, 4, 4, now).revealed).toEqual({});
    for (const id of others) act(g.state, TEST_MAP, id, { act: 'guess', targets: [v!] }, now);
    tick(g.state, TEST_MAP, ids(4), now + 1);
    const view = viewFor(g.state, TEST_MAP, others[0]!, 4, 4, now + 1);
    expect(view.revealed[v!]).toBe('verwandler');
    expect(view.ending!.guesses!.every((x) => x.hits === 1)).toBe(true);
  });

  it('Siegel öffnen das Tor, ein Gast entkommt', () => {
    const g = play();
    const [a] = g.of('gast');
    g.put(a!, TEST_MAP.exit.pos);
    expect(act(g.state, TEST_MAP, a!, { act: 'escape' }, g.now).why).toBe('closed');
    for (const seal of TEST_MAP.seals) {
      g.put(a!, seal.pos);
      expect(act(g.state, TEST_MAP, g.of('verwandler')[0]!, { act: 'seal', seal: seal.id }, g.now).why).toBe('role');
      expect(act(g.state, TEST_MAP, a!, { act: 'seal', seal: seal.id }, g.now).why).toBeUndefined();
    }
    g.put(a!, TEST_MAP.exit.pos);
    expect(act(g.state, TEST_MAP, a!, { act: 'escape' }, g.now).why).toBeUndefined();
    expect(g.state.ending).toMatchObject({ winner: 'gaeste', reason: 'escaped' });
  });

  it('Posen: Gehen geht durch, Sprünge quer über die Karte nicht', () => {
    const g = play();
    const [a] = g.of('gast');
    g.put(a!, [0, 0, 8]);
    const pose = (p: Vec3, t: number) => applyPose(g.state, TEST_MAP, a!, g.state.round, p, 0, t);
    expect(pose([0, 0, 8], g.now).relay).toBe(true);
    expect(pose([1, 0, 8], g.now + 100).relay).toBe(true);
    expect(pose([15, 0, 8], g.now + 200)).toEqual({ relay: false, correct: [1, 0, 8] });
    expect(pose([1, 8, 8], g.now + 300).relay).toBe(false);
    expect(applyPose(g.state, TEST_MAP, a!, g.state.round - 1, [1, 0, 8], 0, g.now + 400)).toEqual({ relay: false });
  });

  it('Trittplatte öffnet die Tür; Sicht achtet auf die Höhe; Startplätze sind frei', () => {
    const g = play();
    const [a] = g.of('gast');
    g.put(a!, [-10, 0, 2]);
    expect(viewFor(g.state, TEST_MAP, a!, 6, 4, g.now).doors).toContain('platte');
    expect(sightClear([0, 1.5, 2], [0, 1.5, -2], TEST_MAP.solids)).toBe(false);
    expect(sightClear([0, 4, 2], [0, 4, -2], TEST_MAP.solids)).toBe(true);
    for (const [x, , z] of TEST_MAP.spawns) expect(TEST_MAP.solids.some((b) => b.y + b.h > 0 && Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)).toBe(false);
  });

  it('nimmt nur bekannte Aktionen an', () => {
    expect(cleanAction({ act: 'touch', target: 'm2', extra: 'x' })).toEqual({ act: 'touch', target: 'm2' });
    for (const bad of [null, { act: 'touch' }, { act: 'chat' }, { act: 'guess', targets: ['Hallo du'] }]) expect(cleanAction(bad)).toBeNull();
  });
});

describe('Ausgangstor mit Winden (Burg)', () => {
  const map = BURG_LICHTENSTEIN;
  const [west, ost] = map.winches!;

  function sealed(n: number) {
    const state = createState('winde');
    setRunning(state, true);
    tick(state, map, ids(n), 1000, 2);
    const now = 1000 + FZ_HEAD_MS;
    tick(state, map, ids(n), now, 2);
    state.seals = map.seals.map((s) => s.id);
    const all = ids(n);
    /** Stellt jemanden um und meldet die Pose, wie es der Client täte. */
    const stand = (id: string, pos: Vec3, at: number) => {
      state.players[id]!.pos = [...pos];
      state.players[id]!.poseAt = 0;
      applyPose(state, map, id, state.round, pos, 0, at);
    };
    const open = (at: number) => viewFor(state, map, all[0]!, n, 2, at).gateOpen;
    return { state, now, stand, open, all };
  }

  it('ab vier Lebenden: nur beide Winden zugleich öffnen, danach kurz nachlaufend', () => {
    const g = sealed(5);
    g.stand('m1', west!.pos, g.now);
    expect(g.open(g.now)).toBe(false);
    g.stand('m1', [0, 0, 0], g.now + 100);
    g.stand('m2', ost!.pos, g.now + 200);
    expect(g.open(g.now + 200)).toBe(false);
    g.stand('m1', west!.pos, g.now + 300);
    expect(g.open(g.now + 300)).toBe(true);
    g.stand('m1', [0, 0, 0], g.now + 400);
    g.stand('m2', [3, 0, 0], g.now + 500);
    expect(g.open(g.now + 500)).toBe(true);
    const later = g.now + 300 + FZ_GATE_HOLD_MS + 500;
    tick(g.state, map, g.all, later, 2);
    expect(g.open(later)).toBe(false);
    expect(viewFor(g.state, map, 'm1', 5, 2, later).winchLatches).toBe(false);
  });

  it('zu zweit rastet die erste Winde ein, eine Person schafft beide nacheinander', () => {
    const g = sealed(2);
    g.stand('m1', west!.pos, g.now);
    g.stand('m1', ost!.pos, g.now + 5000);
    expect(g.open(g.now + 5000)).toBe(true);
    expect(viewFor(g.state, map, 'm1', 2, 2, g.now + 5000).winches.map((w) => w.held)).toEqual([true, true]);
  });

  it('ohne alle Siegel tut sich an den Winden nichts', () => {
    const g = sealed(2);
    g.state.seals = [];
    g.stand('m1', west!.pos, g.now);
    g.stand('m2', ost!.pos, g.now + 100);
    expect(g.open(g.now + 100)).toBe(false);
    expect(viewFor(g.state, map, 'm1', 2, 2, g.now + 100).winches.every((w) => !w.held)).toBe(true);
  });
});
