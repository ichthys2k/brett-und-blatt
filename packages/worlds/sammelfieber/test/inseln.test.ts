import { describe, expect, it } from 'vitest';
import { emptyWorldInput, type WorldInput } from '@brett-und-blatt/welt3d/light';
import {
  BALL_VALUE,
  BASE_RADIUS,
  ISLAND_IDS,
  RAIN_STARTS,
  ROUND_DURATION_MS,
  WALK_RADIUS,
  WANDER,
  WATER_Y,
  applySammelEvent,
  ballsToWire,
  basketAt,
  buildField,
  createSammelState,
  dealTeams,
  deliveryValue,
  groundHeightAt,
  isAcceptableSammelEvent,
  isValidSammelEvent,
  isValidSammelSnapshot,
  mergeSammelSnapshot,
  resetRound,
  snapshotFromState,
  starThresholds,
  terrainHeight,
  withTeams,
  worldModule,
  type SammelEvent,
  type SammelState,
} from '../src';

const STEP = 1 / 60;
const none = new Map<string, WorldInput>();
const go = (x: number, z: number): ReadonlyMap<string, WorldInput> => new Map([['p0', { ...emptyWorldInput(), move: [x, -z] }]]);
const put = (s: SammelState, id: string, pos: [number, number, number]): SammelState => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, pos, vel: [0, 0, 0] } : p)) });

function run(state: SammelState, seconds: number, input: ReadonlyMap<string, WorldInput> | ((s: SammelState) => ReadonlyMap<string, WorldInput>) = none) {
  let s = state;
  const events: SammelEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    const r = worldModule.step(s, typeof input === 'function' ? input(s) : input, STEP);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/** Läuft hinter die Kugel und schiebt sie zum Ziel. */
function push(s: SammelState, target: readonly [number, number]): ReadonlyMap<string, WorldInput> {
  const b = s.balls[0]!;
  const p = s.players[0]!;
  const d = Math.hypot(b.p[0] - target[0], b.p[2] - target[1]) || 1;
  const ux = (b.p[0] - target[0]) / d;
  const uz = (b.p[2] - target[1]) / d;
  const gx = b.p[0] + ux * 0.6 - p.pos[0];
  const gz = b.p[2] + uz * 0.6 - p.pos[2];
  const l = Math.hypot(gx, gz) || 1;
  return go(gx / l, gz / l);
}

describe('Sammelfieber: drei Inseln', () => {
  it('sind punktsymmetrisch, Anlagen und Karrenweg liegen eben', () => {
    for (const island of ISLAND_IDS) {
      for (const seed of ['a', 'b', 'c', 'd', 'e']) {
        const f = buildField(seed, island);
        for (let i = 0; i < 200; i += 1) {
          const a = i * 2.4;
          const r = Math.sqrt(i / 200) * WALK_RADIUS;
          const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
          expect(groundHeightAt(f, x, z)).toBeCloseTo(groundHeightAt(f, -x, -z), 2);
        }
        for (let k = -14; k <= 14; k += 1) expect(Math.abs(terrainHeight(f, (f.bases[1]![0] * k) / 14, (f.bases[1]![1] * k) / 14))).toBeLessThan(0.01);
        for (const r of [...f.ice, ...f.belts, ...f.podiums]) {
          for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) expect(Math.abs(terrainHeight(f, r.x + sx * r.hx, r.z + sz * r.hz)), `${island} ${r.id}`).toBeLessThan(0.06);
        }
        for (const b of f.bars) for (let a = 0; a < 6.3; a += 0.5) expect(Math.abs(terrainHeight(f, b.x + Math.cos(a) * b.half, b.z + Math.sin(a) * b.half)), `${island} ${b.id}`).toBeLessThan(0.08);
        for (const g of f.gates) for (const at of [g.spec.start, g.spec.end]) expect(Math.abs(terrainHeight(f, at[0], at[2]))).toBeLessThan(0.08);
        for (const it of f.items) expect(Math.hypot(it.x, it.z)).toBeLessThan(WALK_RADIUS);
        expect(Math.max(...f.hills.map((h) => h.h))).toBeGreaterThan(2.5);
      }
    }
    expect(buildField('a', 'bach').stream).toBe(true);
    expect(buildField('a', 'bach').bridges).toHaveLength(2);
    expect(buildField('a', 'winter').ice.length).toBeGreaterThan(2);
  });

  it('man läuft Hügel hinauf und hinunter, ohne abzuheben oder einzusinken', () => {
    const f = buildField('berg', 'fels');
    const h = f.hills[0]!;
    const l = Math.hypot(h.x, h.z);
    let s = put(createSammelState(1, { island: 'fels' }, 'berg'), 'p0', [h.x - (h.x / l) * h.r, 0, h.z - (h.z / l) * h.r]);
    let top = 0;
    for (let i = 0; i < 60 * 6; i += 1) {
      const p = s.players[0]!;
      // erst hinauf, dann zurück
      const dir = i < 120 ? 1 : -1;
      s = worldModule.step(s, go((h.x / l) * dir, (h.z / l) * dir), STEP).state;
      const now = s.players[0]!;
      top = Math.max(top, now.pos[1]);
      expect(now.pos[1]).toBeGreaterThanOrEqual(groundHeightAt(f, now.pos[0], now.pos[2]) - 0.01);
      if (p.grounded && i > 2) expect(now.grounded).toBe(true);
    }
    expect(top).toBeGreaterThan(2.5);
  });

  it('im Bach watet man langsamer, über die Brücke geht es trocken', () => {
    const f = buildField('nass');
    const b = f.bridges[0]!;
    const alongX = b.hx > b.hz;
    let s = put(createSammelState(1, {}, 'nass'), 'p0', alongX ? [b.x - b.hx - 1, 0, b.z] : [b.x, 0, b.z - b.hz - 1]);
    let low = 9;
    for (let i = 0; i < 90; i += 1) {
      s = worldModule.step(s, alongX ? go(1, 0) : go(0, 1), STEP).state;
      low = Math.min(low, s.players[0]!.pos[1]);
    }
    expect(low).toBeGreaterThanOrEqual(-0.01);
    const wet = f.items.find((i) => i.spot === 'bach')!;
    expect(wet.y!).toBeLessThan(WATER_Y);
    s = put(createSammelState(1, {}, 'nass'), 'p0', [wet.x, wet.y!, wet.z]);
    s = run(s, 0.4, go(1, 0)).state;
    expect(Math.hypot(s.players[0]!.vel[0], s.players[0]!.vel[2])).toBeLessThan(5);
  });

  it('aus dem Wasser am Rand kommt man überall wieder zurück', () => {
    for (const island of ISLAND_IDS) {
      for (let k = 0; k < 24; k += 1) {
        const a = (k / 24) * Math.PI * 2;
        const at = [Math.cos(a) * WALK_RADIUS, Math.sin(a) * WALK_RADIUS] as const;
        const f = buildField('ufer', island);
        const s = run(put(createSammelState(1, { island }, 'ufer'), 'p0', [at[0], groundHeightAt(f, ...at), at[1]]), 1.5, go(-Math.cos(a), -Math.sin(a))).state;
        expect(Math.hypot(s.players[0]!.pos[0], s.players[0]!.pos[2]), `${island} ${k}`).toBeLessThan(WALK_RADIUS - 2);
      }
    }
  });
});

describe('Sammelfieber: Ablauf der Runde', () => {
  it('wartet auf den Start: Laufen geht, Uhr und Sammeln ruhen', () => {
    const f = buildField('warten');
    const it0 = f.items[20]!;
    let s = createSammelState(1, { wait: true, bots: '1' }, 'warten');
    s = run(put(s, 'p0', [it0.x, it0.y ?? 0, it0.z]), 1, go(1, 0)).state;
    expect(s.elapsedMs).toBe(0);
    expect(s.players[0]!.carry).toEqual([]);
    expect(Math.hypot(s.players[0]!.pos[0] - it0.x, s.players[0]!.pos[2] - it0.z)).toBeGreaterThan(1);
    s = run(applySammelEvent(s, { type: 'start', by: 'h' }, 'p0'), 1).state;
    expect(s.elapsedMs).toBeGreaterThan(900);
  });

  it('Mutschelregen: Stücke fallen zur festen Zeit und wachsen nicht nach', () => {
    const f = buildField('regen');
    const rain = f.items.filter((i) => i.spot === 'regen');
    expect(rain.length).toBeGreaterThan(16);
    let s = createSammelState(1, {}, 'regen');
    const first = rain[0]!;
    expect(s.items.find((i) => i.id === first.id)!.alive).toBe(false);
    s = run({ ...s, elapsedMs: RAIN_STARTS[0] - 100 }, 0.3).state;
    expect(s.items.find((i) => i.id === first.id)!.alive).toBe(true);
    s = run(put(s, 'p0', [first.x, first.y ?? 0, first.z]), 0.1).state;
    expect(s.players[0]!.carry).toContain(first.id);
    s = run(put({ ...s, players: s.players.map((p) => ({ ...p, carry: [] })) }, 'p0', [0, 0, 0]), 20).state;
    expect(s.items.find((i) => i.id === first.id)!.alive).toBe(false);
  });

  it('der Korb wandert nur im Miteinander und kommt in die Mitte zurück', () => {
    const f = buildField('korb');
    expect(basketAt(f, 'miteinander', 0, 0)).toEqual([0, 0]);
    let far = 0;
    let before = basketAt(f, 'miteinander', 0, WANDER[0]);
    for (let t = WANDER[0]; t <= WANDER[1]; t += 100) {
      const at = basketAt(f, 'miteinander', 0, t);
      far = Math.max(far, Math.hypot(...at));
      // langsamer als eine Figur
      expect(Math.hypot(at[0] - before[0], at[1] - before[1]) * 10).toBeLessThan(3);
      before = at;
    }
    expect(far).toBeGreaterThan(10);
    expect(basketAt(f, 'miteinander', 0, WANDER[1])).toEqual([0, 0]);
    expect(basketAt(f, 'teams', 0, 90_000)).toEqual([...f.bases[0]!]);
  });

  it('volle Hände, Serie und Endspurt zählen extra', () => {
    expect(deliveryValue(2, 2, 1, 0)).toBe(2);
    expect(deliveryValue(4, 4, 1, 0)).toBe(6);
    expect(deliveryValue(4, 4, 9, 0)).toBe(9);
    expect(deliveryValue(4, 4, 9, ROUND_DURATION_MS - 1000)).toBe(18);
  });

  it('Sternschwellen steigen mit der Zahl der Menschen, aber nicht im gleichen Maß', () => {
    const one = starThresholds(1);
    const four = starThresholds(4);
    one.forEach((n, i) => {
      expect(four[i]!).toBeGreaterThan(n);
      expect(four[i]!).toBeLessThan(n * 4);
    });
  });
});

describe('Sammelfieber: Riesen-Teigkugel', () => {
  it('rollt geschoben bis in den Korb und kommt später wieder', () => {
    for (const island of ISLAND_IDS) {
      const f = buildField('kugel', island);
      const [x, z] = f.balls[0]!;
      const l = Math.hypot(x, z);
      let s = put(createSammelState(1, { island }, 'kugel'), 'p0', [x + (x / l) * 2, 0, z + (z / l) * 2]);
      const events: SammelEvent[] = [];
      for (let i = 0; i < 60 * 14 && !events.some((e) => e.type === 'goal'); i += 1) {
        const r = worldModule.step(s, push(s, [0, 0]), STEP);
        s = r.state;
        events.push(...r.events);
      }
      expect(events.filter((e) => e.type === 'goal'), island).toEqual([expect.objectContaining({ ball: 0, value: BALL_VALUE, team: 0 })]);
      expect(events.some((e) => e.type === 'goal' && e.bot)).toBe(false);
      expect(s.teamScore).toBeGreaterThanOrEqual(BALL_VALUE);
      expect(s.balls[0]!.goneUntilMs).toBeGreaterThan(s.elapsedMs);
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    }
  });

  it('zu zweit rollt sie deutlich schneller als allein', () => {
    const way = (mates: number) => {
      const f = buildField('zwei', 'fels');
      const [x, z] = f.balls[0]!;
      const l = Math.hypot(x, z);
      let s = put(createSammelState(1, { island: 'fels' }, 'zwei'), 'p0', [x + (x / l) * 1.4, 0, z + (z / l) * 1.4]);
      for (let i = 0; i < 90; i += 1) {
        // Die zweite Person schiebt schräg versetzt von hinten mit.
        const b = s.balls[0]!;
        s = { ...s, neighbors: mates ? [{ id: 'm2', pos: [b.p[0] + (x / l) * 0.9 - (z / l) * 0.7, b.p[1] - 0.8, b.p[2] + (z / l) * 0.9 + (x / l) * 0.7], vel: [(-x / l) * 5, 0, (-z / l) * 5] }] : [] };
        s = worldModule.step(s, push(s, [0, 0]), STEP).state;
      }
      return Math.hypot(s.balls[0]!.p[0] - x, s.balls[0]!.p[2] - z);
    };
    expect(way(1)).toBeGreaterThan(way(0) * 1.3);
  });

  it('bleibt auf der Insel, auch wenn man sie quer durchs Gelände jagt', () => {
    for (const island of ISLAND_IDS) {
      let s = createSammelState(1, { island, bots: '7', mode: 'teams' }, 'jagd');
      for (let i = 0; i < 60 * 50; i += 1) {
        const a = Math.floor(i / 200) * 2.2;
        s = worldModule.step(s, push(s, [Math.cos(a) * 30, Math.sin(a) * 30]), STEP).state;
        for (const b of s.balls) {
          expect(b.p.every(Number.isFinite)).toBe(true);
          expect(Math.hypot(b.p[0], b.p[2])).toBeLessThan(WALK_RADIUS + 0.5);
          expect(b.p[1]).toBeGreaterThan(-1.5);
        }
      }
    }
  });
});

describe('Sammelfieber: zwei Teams', () => {
  it('verteilt gleichmäßig, behält Zugehörigkeit und füllt mit Bots auf', () => {
    const t = dealTeams(['a', 'b', 'c'], ['b0'], {});
    expect(Object.values(t).filter((n) => n === 0)).toHaveLength(2);
    expect(Object.values(t).filter((n) => n === 1)).toHaveLength(2);
    expect(dealTeams(['a', 'x'], [], { a: 1 })).toEqual({ a: 1, x: 0 });
  });

  it('jedes Team hat seinen Korb und seinen Punktestand; Sterne gibt es nicht', () => {
    const f = buildField('duo');
    let s = createSammelState(1, { mode: 'teams', bots: '1' }, 'duo');
    expect(s.players.map((p) => p.team)).toEqual([0, 1]);
    s = { ...s, players: s.players.map((p) => (p.id === 'p0' ? { ...p, carry: ['i22', 'i23'] } : p)) };
    // Fremder Korb nimmt nichts an
    s = run(put(s, 'p0', [f.bases[1]![0], 0, f.bases[1]![1]]), 0.1).state;
    expect(s.scores).toEqual([0, 0]);
    const r = run(put(s, 'p0', [f.bases[0]![0], 0, f.bases[0]![1]]), 0.1);
    expect(r.state.scores[0]).toBeGreaterThan(0);
    expect(r.state.scores[1]).toBe(0);
    expect(r.state.stars).toBe(0);
    const full = run(createSammelState(1, { mode: 'teams', bots: '7' }, 'duo'), 181).state;
    expect(full.phase).toBe('done');
    expect(full.scores[0] + full.scores[1]).toBe(full.teamScore);
    expect(Math.min(...full.scores)).toBeGreaterThan(40);
    expect(resetRound(full).scores).toEqual([0, 0]);
  });
});

describe('Sammelfieber: Spielart, Insel und Kugeln im Netz', () => {
  it('nur der Host stellt ein, startet und meldet Tore', () => {
    const setup = { type: 'setup', by: 'h', mode: 'teams', island: 'fels', crew: 2, teams: [['h', 0], ['g', 1], ['b0', 0]] };
    const goal = { type: 'goal', by: 'h', ball: 1, value: 24, team: 1 };
    for (const ev of [setup, goal, { type: 'start', by: 'h' }, { type: 'reset', by: 'h', mode: 'teams', island: 'winter' }]) {
      expect(isValidSammelEvent(ev)).toBe(true);
      expect(isAcceptableSammelEvent('h', ev, 'h')).toBe(true);
      expect(isAcceptableSammelEvent('g', { ...ev, by: 'g' }, 'h')).toBe(false);
    }
    expect(isAcceptableSammelEvent('g', { type: 'seite', by: 'g' }, 'h')).toBe(true);
    expect(isAcceptableSammelEvent('g', { type: 'seite', by: 'x' }, 'h')).toBe(false);
    expect(isValidSammelEvent({ ...setup, island: 'mond' })).toBe(false);
    expect(isValidSammelEvent({ ...setup, teams: [['h', 2]] })).toBe(false);
    expect(isValidSammelEvent({ ...goal, value: 500 })).toBe(false);
    expect(isValidSammelEvent({ type: 'reset', by: 'h', mode: 'krieg' })).toBe(false);
    const guest = applySammelEvent(createSammelState(1, { host: false }, 'n'), setup as never, 'g');
    expect(guest.mode).toBe('teams');
    expect(guest.players[0]!.team).toBe(1);
    expect(applySammelEvent(guest, goal as never, 'g').scores).toEqual([0, 24]);
  });

  it('Nachzügler bekommen Spielart, Insel, Teams, Punktestände und Kugeln', () => {
    let host = withTeams(createSammelState(1, { mode: 'teams', island: 'winter', bots: '3' }, 'spaet'), { h: 0, g: 1, b0: 1, b1: 0, b2: 1 }, 'h');
    host = run(host, 45).state;
    const snap = snapshotFromState(host, 3);
    expect(isValidSammelSnapshot(snap)).toBe(true);
    expect(JSON.stringify(snap).length).toBeLessThan(7000);
    expect(isValidSammelSnapshot({ ...snap, balls: [[0, 0, 0]] })).toBe(false);
    const late = mergeSammelSnapshot(createSammelState(1, { host: false }, 'spaet'), JSON.parse(JSON.stringify(snap)), 'g');
    expect([late.mode, late.island, late.players[0]!.team, late.scores]).toEqual(['teams', 'winter', 1, host.scores]);
    expect(late.balls[0]!.p[0]).toBeCloseTo(host.balls[0]!.p[0], 1);
    // Ein älterer Stand ohne die neuen Felder bleibt lesbar.
    const old = { rev: 1, elapsedMs: 500, teamScore: 3, items: [['i0', 1, 0]] };
    expect(isValidSammelSnapshot(old)).toBe(true);
    expect(mergeSammelSnapshot(createSammelState(1, {}, 'spaet'), old as never).teamScore).toBe(3);
  });

  it('Gast meldet selbst kein Tor und folgt der Kugel des Hosts', () => {
    const f = buildField('folge', 'fels');
    const [x, z] = f.balls[0]!;
    const l = Math.hypot(x, z);
    let host = put(createSammelState(1, { island: 'fels' }, 'folge'), 'p0', [x + (x / l) * 1.6, 0, z + (z / l) * 1.6]);
    let guest = put(createSammelState(1, { island: 'fels', host: false }, 'folge'), 'p0', [20, 0, 0]);
    const seen: SammelEvent[] = [];
    let gap = 0;
    for (let i = 0; i < 60 * 12; i += 1) {
      const r = worldModule.step(host, push(host, [0, 0]), STEP);
      host = r.state;
      const me = host.players[0]!;
      guest = { ...guest, neighbors: [{ id: 'h', pos: me.pos, vel: me.vel }] };
      const g = worldModule.step(guest, none, STEP);
      guest = g.state;
      seen.push(...g.events);
      const goal = r.events.find((e) => e.type === 'goal');
      if (goal) {
        guest = applySammelEvent(guest, goal, 'g');
        break;
      }
      if (i % 15 === 0) guest = applySammelEvent(guest, { type: 'bots', by: 'h', list: [], balls: ballsToWire(host), t: Math.round(host.elapsedMs) }, 'g');
      gap = Math.max(gap, Math.hypot(guest.balls[0]!.p[0] - host.balls[0]!.p[0], guest.balls[0]!.p[2] - host.balls[0]!.p[2]));
    }
    expect(host.teamScore).toBeGreaterThanOrEqual(BALL_VALUE);
    expect(guest.teamScore).toBe(BALL_VALUE);
    expect(seen.some((e) => e.type === 'goal')).toBe(false);
    expect(gap).toBeLessThan(1);
    expect(BASE_RADIUS).toBeGreaterThan(2);
  });
});
