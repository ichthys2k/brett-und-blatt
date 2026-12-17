import { describe, expect, it } from 'vitest';
import { emptyWorldInput, worldContractChecks, type WorldInput } from '@brett-und-blatt/welt3d/light';
import {
  ARENA_HALF,
  BASE_RADIUS,
  CARRY_CAP,
  ITEM_COUNT,
  ROUND_DURATION_MS,
  applySammelEvent,
  buildDecorBoxes,
  buildField,
  buildGroundBoxes,
  buildObstacleBoxes,
  carriedValue,
  createSammelState,
  isValidSammelEvent,
  isValidSammelSnapshot,
  mergeSammelSnapshot,
  meta,
  resetRound,
  snapshotFromState,
  starsFor,
  worldModule,
  type SammelState,
} from '../src';

for (const check of worldContractChecks(worldModule, {
  seatCounts: [1, 3, 8],
  extraOptions: [{}, { bots: '2' }],
})) {
  it(check.name, check.run);
}

const none = new Map<string, WorldInput>();
const walk = (x: number, z: number): WorldInput => ({ ...emptyWorldInput(), move: [x, z] });

function runFor(state: SammelState, seconds: number, inputs: ReadonlyMap<string, WorldInput> = none): { state: SammelState; events: ReturnType<typeof worldModule.step>['events'] } {
  let s = state;
  const events: ReturnType<typeof worldModule.step>['events'] = [];
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    const r = worldModule.step(s, inputs, 1 / 60);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

describe('Sammelfieber: Steckbrief und Gelände', () => {
  it('ist ein Entwurf (draft), 1–8 Spieler, mit Kurzanleitung', () => {
    expect(meta.id).toBe('sammelfieber');
    expect(meta.draft).toBe(true);
    expect(meta.players).toEqual({ min: 1, max: 8 });
    expect(meta.howToPlay.length).toBeGreaterThanOrEqual(3);
  });

  it('erzeugt das Gelände deterministisch aus dem Seed', () => {
    const a = buildField('abc');
    const b = buildField('abc');
    expect(a).toBe(b);
    expect(JSON.stringify(buildField('abc'))).toEqual(JSON.stringify(buildField('abc')));
    expect(JSON.stringify(buildField('abc'))).not.toEqual(JSON.stringify(buildField('xyz')));
    expect(a.items.length).toBe(ITEM_COUNT);
    expect(a.items.some((i) => i.kind === 'gold')).toBe(true);
  });

  it('hält Sammelstücke und Hindernisse sauber getrennt, auf der Insel und vom Korb entfernt', () => {
    for (const seed of ['a', 'b', 'c', 'welt-vertrag/1 Spieler, {}']) {
      const f = buildField(seed);
      for (const it of f.items) {
        expect(Math.abs(it.x)).toBeLessThanOrEqual(ARENA_HALF);
        expect(Math.abs(it.z)).toBeLessThanOrEqual(ARENA_HALF);
        expect(Math.hypot(it.x, it.z)).toBeGreaterThan(BASE_RADIUS);
        for (const o of f.obstacles) expect(Math.hypot(it.x - o.x, it.z - o.z)).toBeGreaterThan(o.r + 0.5);
      }
    }
  });

  it('baut Boden, Hindernisse und Deko aus den Voxel-Generatoren (endliche Boxen)', () => {
    const f = buildField('abc');
    for (const boxes of [buildGroundBoxes(), buildObstacleBoxes(f), buildDecorBoxes(f)]) {
      expect(boxes.length).toBeGreaterThan(0);
      for (const b of boxes) {
        expect([...b.at, ...b.size].every(Number.isFinite)).toBe(true);
        expect(b.size.every((s) => s > 0)).toBe(true);
      }
    }
  });
});

describe('Sammelfieber: Spielablauf', () => {
  it('setzt Menschen und Bots (höchstens 8 Figuren)', () => {
    const s = createSammelState(1, { bots: '3' }, 'x');
    expect(s.players.map((p) => p.id)).toEqual(['p0', 'b0', 'b1', 'b2']);
    expect(s.players.filter((p) => p.bot).length).toBe(3);
    expect(createSammelState(7, { bots: '5' }, 'x').players.length).toBe(8);
    expect(createSammelState(1, {}, 'x').players.length).toBe(1);
  });

  it('sammelt ein Stück ein, trägt höchstens vier und liefert am Korb ab', () => {
    let s = createSammelState(1, {}, 'sammeln');
    const f = buildField('sammeln');
    // Spieler direkt neben das erste Stück stellen und zusätzlich drei weitere ins Revier legen
    const first = f.items[0]!;
    s = { ...s, players: s.players.map((p) => ({ ...p, pos: [first.x, 0, first.z] as [number, number, number] })) };
    const r = worldModule.step(s, none, 1 / 60);
    expect(r.events.some((e) => e.type === 'pickup' && e.itemId === first.id)).toBe(true);
    expect(r.state.players[0]!.carry).toContain(first.id);
    expect(r.state.items.find((i) => i.id === first.id)!.alive).toBe(false);

    const full = { ...r.state, players: r.state.players.map((p) => ({ ...p, carry: ['i0', 'i1', 'i2', 'i3'].slice(0, CARRY_CAP) })) };
    const near = full.items.find((i) => i.id === 'i4')!;
    const it4 = f.items.find((i) => i.id === near.id)!;
    const stuffed = { ...full, players: full.players.map((p) => ({ ...p, pos: [it4.x, 0, it4.z] as [number, number, number] })) };
    const r2 = worldModule.step(stuffed, none, 1 / 60);
    expect(r2.state.players[0]!.carry.length).toBe(CARRY_CAP);
    expect(r2.state.items.find((i) => i.id === 'i4')!.alive).toBe(true);

    const atBase = { ...r2.state, players: r2.state.players.map((p) => ({ ...p, pos: [1, 0, 1] as [number, number, number] })) };
    const value = carriedValue(f, atBase.players[0]!);
    const r3 = worldModule.step(atBase, none, 1 / 60);
    expect(r3.events.some((e) => e.type === 'deliver' && e.value === value)).toBe(true);
    expect(r3.state.teamScore).toBe(value);
    expect(r3.state.players[0]!.carry).toEqual([]);
  });

  it('Sammelstücke wachsen nach', () => {
    let s = createSammelState(1, {}, 'nach');
    const f = buildField('nach');
    const it = f.items[0]!;
    s = { ...s, players: s.players.map((p) => ({ ...p, pos: [it.x, 0, it.z] as [number, number, number] })) };
    s = worldModule.step(s, none, 1 / 60).state;
    expect(s.items[0]!.alive).toBe(false);
    s = { ...s, players: s.players.map((p) => ({ ...p, carry: [], pos: [0, 0, 0] as [number, number, number] })) };
    s = runFor(s, 15).state;
    expect(s.items[0]!.alive).toBe(true);
  });

  it('bewegt Menschen über Eingaben (Draufsicht: rechts = +x) und lässt sie hüpfen', () => {
    let s = createSammelState(1, {}, 'lauf');
    const x0 = s.players[0]!.pos[0];
    s = runFor(s, 0.5, new Map([['p0', walk(1, 0)]])).state;
    expect(s.players[0]!.pos[0]).toBeGreaterThan(x0 + 0.5);
    const j = new Map([['p0', { ...emptyWorldInput(), jumpPressed: true, jumpHeld: true }]]);
    s = worldModule.step(s, j, 1 / 60).state;
    s = worldModule.step(s, none, 1 / 60).state;
    expect(s.players[0]!.grounded).toBe(false);
    expect(s.players[0]!.pos[1]).toBeGreaterThan(0);
    s = runFor(s, 1.2).state;
    expect(s.players[0]!.grounded).toBe(true);
  });

  it('hält Figuren auf der Insel und aus Hindernissen heraus', () => {
    let s = createSammelState(1, {}, 'rand');
    s = runFor(s, 12, new Map([['p0', walk(1, 1)]])).state;
    expect(Math.abs(s.players[0]!.pos[0])).toBeLessThanOrEqual(ARENA_HALF + 1e-6);
    expect(Math.abs(s.players[0]!.pos[2])).toBeLessThanOrEqual(ARENA_HALF + 1e-6);
  });

  it('Bots sammeln und liefern selbstständig ab', () => {
    const s0 = createSammelState(1, { bots: '3' }, 'bots');
    const r = runFor(s0, 60);
    expect(r.state.teamScore).toBeGreaterThan(5);
    expect(r.events.some((e) => e.type === 'deliver' && e.by.startsWith('b'))).toBe(true);
  });

  it('endet nach drei Minuten mit Sternen und friert dann ein', () => {
    const s0 = createSammelState(1, { bots: '4' }, 'ende');
    const r = runFor(s0, ROUND_DURATION_MS / 1000 + 1);
    expect(r.state.phase).toBe('done');
    expect(r.events.filter((e) => e.type === 'finish').length).toBe(1);
    expect(r.state.stars).toBe(starsFor(r.state.teamScore));
    const after = runFor(r.state, 2);
    expect(after.state.teamScore).toBe(r.state.teamScore);
    expect(after.state.elapsedMs).toBe(ROUND_DURATION_MS);
    expect(resetRound(r.state).phase).toBe('play');
    expect(resetRound(r.state).teamScore).toBe(0);
  });

  it('Sterne-Stufen', () => {
    expect([0, 29, 30, 59, 60, 89, 90, 200].map(starsFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
});

describe('Sammelfieber: Mehrspieler (WorldNet)', () => {
  it('prüft Ereignisse und Snapshots', () => {
    expect(isValidSammelEvent({ type: 'pickup', itemId: 'i3', by: 'm1' })).toBe(true);
    expect(isValidSammelEvent({ type: 'pickup', itemId: 'i99', by: 'm1' })).toBe(false);
    expect(isValidSammelEvent({ type: 'pickup', itemId: 'x', by: 'm1' })).toBe(false);
    expect(isValidSammelEvent({ type: 'deliver', count: 2, value: 4, by: 'm1' })).toBe(true);
    expect(isValidSammelEvent({ type: 'deliver', count: 2, value: 40, by: 'm1' })).toBe(false);
    expect(isValidSammelEvent({ type: 'deliver', count: 2, value: 1, by: 'm1' })).toBe(false);
    expect(isValidSammelEvent({ type: 'bogus', by: 'm1' })).toBe(false);
    expect(isValidSammelEvent(null)).toBe(false);
    const s = createSammelState(1, {}, 'net');
    const snap = snapshotFromState(s, 3);
    expect(isValidSammelSnapshot(snap)).toBe(true);
    expect(isValidSammelSnapshot({ ...snap, teamScore: -1 })).toBe(false);
    expect(isValidSammelSnapshot({ ...snap, items: [['i0', 2, 0]] })).toBe(false);
    expect(JSON.parse(JSON.stringify(snap))).toEqual(snap);
  });

  it('wendet Fremd-Ereignisse an: Abholen, Abliefern, Konflikt um dasselbe Stück', () => {
    const s = createSammelState(1, {}, 'net2');
    const a = applySammelEvent(s, { type: 'pickup', itemId: 'i2', by: 'm2' }, 'm1');
    expect(a.items.find((i) => i.id === 'i2')!.alive).toBe(false);
    expect(s.items.find((i) => i.id === 'i2')!.alive).toBe(true);
    const b = applySammelEvent(a, { type: 'deliver', by: 'm2', count: 1, value: 1 }, 'm1');
    expect(b.teamScore).toBe(1);

    const mine: SammelState = { ...s, players: s.players.map((p) => ({ ...p, carry: ['i5'] })) };
    mine.items.find((i) => i.id === 'i5')!.alive = false;
    const lost = applySammelEvent(mine, { type: 'pickup', itemId: 'i5', by: 'a-klein' }, 'm1');
    expect(lost.players[0]!.carry).toEqual([]);
    const kept = applySammelEvent(mine, { type: 'pickup', itemId: 'i5', by: 'z-gross' }, 'm1');
    expect(kept.players[0]!.carry).toEqual(['i5']);
  });

  it('Nachzügler übernehmen den Host-Stand', () => {
    const host = runFor(createSammelState(1, {}, 'net3'), 3, new Map([['p0', walk(1, 0)]])).state;
    const hostState: SammelState = { ...host, teamScore: 7, items: host.items.map((i, k) => (k === 1 ? { ...i, alive: false, respawnAtMs: host.elapsedMs + 5000 } : i)) };
    const snap = snapshotFromState(hostState, 4);
    const joiner = mergeSammelSnapshot(createSammelState(1, {}, 'net3'), snap);
    expect(joiner.teamScore).toBe(7);
    expect(joiner.items[1]!.alive).toBe(false);
    expect(joiner.elapsedMs).toBe(snap.elapsedMs);
    expect(joiner.stars).toBe(starsFor(7));
  });
});
