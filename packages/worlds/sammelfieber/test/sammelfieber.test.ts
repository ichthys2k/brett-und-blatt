import { describe, expect, it } from 'vitest';
import { emptyWorldInput, worldContractChecks, type WorldInput } from '@brett-und-blatt/welt3d/light';
import {
  ARENA_HALF,
  BASE_RADIUS,
  CARRY_CAP,
  ITEM_TOTAL,
  ROUND_DURATION_MS,
  adoptBots,
  applyBotWire,
  applySammelEvent,
  botsToWire,
  dropBots,
  ghostsToSeeds,
  isAcceptableSammelEvent,
  isValidBotWire,
  stepBotGhost,
  type BotGhost,
  buildField,
  buildMechanicBoxes,
  carriedValue,
  createSammelState,
  isValidSammelEvent,
  isValidSammelSnapshot,
  mergeSammelSnapshot,
  meta,
  resetRound,
  snapshotFromState,
  starScore,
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
  it('ist freigegeben (kein draft), 1–8 Spieler, mit Kurzanleitung', () => {
    expect(meta.id).toBe('sammelfieber');
    expect(meta.draft).toBeFalsy();
    expect(meta.players).toEqual({ min: 1, max: 8 });
    expect(meta.howToPlay.length).toBeGreaterThanOrEqual(3);
  });

  it('erzeugt das Gelände deterministisch aus dem Seed', () => {
    const a = buildField('abc');
    const b = buildField('abc');
    expect(a).toBe(b);
    expect(JSON.stringify(buildField('abc'))).toEqual(JSON.stringify(buildField('abc')));
    expect(JSON.stringify(buildField('abc'))).not.toEqual(JSON.stringify(buildField('xyz')));
    expect(a.items.length).toBe(ITEM_TOTAL);
    expect(a.items.some((i) => i.kind === 'gold')).toBe(true);
  });

  it('hält Sammelstücke und Hindernisse sauber getrennt, auf der Insel und vom Korb entfernt', () => {
    for (const seed of ['a', 'b', 'c', 'welt-vertrag/1 Spieler, {}']) {
      const f = buildField(seed);
      for (const it of f.items) {
        expect(Math.abs(it.x)).toBeLessThanOrEqual(ARENA_HALF);
        expect(Math.abs(it.z)).toBeLessThanOrEqual(ARENA_HALF);
        if (it.spot !== 'regen') expect(Math.hypot(it.x, it.z)).toBeGreaterThan(BASE_RADIUS);
        for (const o of f.obstacles) expect(Math.hypot(it.x - o.x, it.z - o.z)).toBeGreaterThan(o.r + 0.5);
      }
    }
  });

  it('baut die Anlagen aus Boxen (endliche Boxen)', () => {
    const f = buildField('abc');
    for (const boxes of [buildMechanicBoxes(f), buildMechanicBoxes(buildField('abc', 'winter'))]) {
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
    s = { ...s, players: s.players.map((p) => ({ ...p, pos: [first.x, first.y ?? 0, first.z] as [number, number, number] })) };
    const r = worldModule.step(s, none, 1 / 60);
    expect(r.events.some((e) => e.type === 'pickup' && e.itemId === first.id)).toBe(true);
    expect(r.state.players[0]!.carry).toContain(first.id);
    expect(r.state.items.find((i) => i.id === first.id)!.alive).toBe(false);

    const full = { ...r.state, players: r.state.players.map((p) => ({ ...p, carry: ['i0', 'i1', 'i2', 'i3'].slice(0, CARRY_CAP) })) };
    const near = full.items.find((i) => i.id === 'i4')!;
    const it4 = f.items.find((i) => i.id === near.id)!;
    const stuffed = { ...full, players: full.players.map((p) => ({ ...p, pos: [it4.x, it4.y ?? 0, it4.z] as [number, number, number] })) };
    const r2 = worldModule.step(stuffed, none, 1 / 60);
    expect(r2.state.players[0]!.carry.length).toBe(CARRY_CAP);
    expect(r2.state.items.find((i) => i.id === 'i4')!.alive).toBe(true);

    const atBase = { ...r2.state, players: r2.state.players.map((p) => ({ ...p, pos: [1, 0, 1] as [number, number, number] })) };
    const value = carriedValue(f, atBase.players[0]!);
    const r3 = worldModule.step(atBase, none, 1 / 60);
    expect(r3.events.some((e) => e.type === 'deliver' && e.value === value + 2)).toBe(true);
    expect(r3.state.teamScore).toBe(value + 2);
    expect(r3.state.players[0]!.carry).toEqual([]);
  });

  it('Sammelstücke wachsen nach', () => {
    let s = createSammelState(1, {}, 'nach');
    const f = buildField('nach');
    const it = f.items[0]!;
    s = { ...s, players: s.players.map((p) => ({ ...p, pos: [it.x, it.y ?? 0, it.z] as [number, number, number] })) };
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

  it('allein spielende Bots bringen keinen Stern, wenn der Mensch nichts tut', () => {
    for (const bots of ['1', '3', '7']) {
      // Ganze Runde ohne jede Eingabe.
      const s = runFor(createSammelState(1, { bots }, 'untätig'), ROUND_DURATION_MS / 1000 + 1).state;
      expect(s.phase).toBe('done');
      expect(s.teamScore).toBeGreaterThan(0);
      expect(s.botScore).toBe(s.teamScore);
      expect(s.stars).toBe(0);
    }
  });

  it('Bot-Punkte zählen für Sterne höchstens so viel wie die eigenen', () => {
    expect(starScore(71, 71)).toBe(0);
    expect(starScore(50, 40)).toBe(20);
    expect(starScore(50, 10)).toBe(50);
    expect(starScore(40, 0)).toBe(40);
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
    expect(r.state.stars).toBe(starsFor(starScore(r.state.teamScore, r.state.botScore)));
    const after = runFor(r.state, 2);
    expect(after.state.teamScore).toBe(r.state.teamScore);
    expect(after.state.elapsedMs).toBe(ROUND_DURATION_MS);
    expect(resetRound(r.state).phase).toBe('play');
    expect(resetRound(r.state).teamScore).toBe(0);
  });

  it('Sterne-Stufen', () => {
    expect([0, 59, 60, 119, 120, 199, 200, 900].map((n) => starsFor(n))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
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

describe('Sammelfieber: Bots im Online-Raum (#1713)', () => {
  it('prüft Bot-Meldungen', () => {
    const s = createSammelState(1, { bots: '3' }, 'bw');
    const list = botsToWire(s);
    expect(list).toHaveLength(3);
    expect(list.every(isValidBotWire)).toBe(true);
    expect(isValidSammelEvent({ type: 'bots', by: 'h', list })).toBe(true);
    expect(isValidSammelEvent({ type: 'bots', by: 'h', list: [[9, 0, 0, 0, 0, 0, 0]] })).toBe(false);
    expect(isValidSammelEvent({ type: 'bots', by: 'h', list: [[0, 999, 0, 0, 0, 0, 0]] })).toBe(false);
    expect(isValidSammelEvent({ type: 'bots', by: 'h', list: [[0, 0, 0]] })).toBe(false);
    expect(isValidSammelEvent({ type: 'bots', by: 'h' })).toBe(false);
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });

  it('lässt Bot-Ereignisse, Ende und Neustart nur vom Host zu', () => {
    const bots = { type: 'bots' as const, by: 'h', list: [] };
    expect(isAcceptableSammelEvent('h', bots, 'h')).toBe(true);
    expect(isAcceptableSammelEvent('g', bots, 'h')).toBe(false);
    expect(isAcceptableSammelEvent('h', bots, null)).toBe(false);
    expect(isAcceptableSammelEvent('g', { type: 'reset', by: 'g' }, 'h')).toBe(false);
    expect(isAcceptableSammelEvent('g', { type: 'finish', by: 'g', teamScore: 3, stars: 0 }, 'h')).toBe(false);
    expect(isAcceptableSammelEvent('h', { type: 'pickup', itemId: 'i1', by: 'b0' }, 'h')).toBe(true);
    expect(isAcceptableSammelEvent('g', { type: 'pickup', itemId: 'i1', by: 'b0' }, 'h')).toBe(false);
    expect(isAcceptableSammelEvent('g', { type: 'pickup', itemId: 'i1', by: 'g' }, 'h')).toBe(true);
    expect(isAcceptableSammelEvent('g', { type: 'pickup', itemId: 'i1', by: 'x' }, 'h')).toBe(false);
  });

  it('Host nimmt Bots auf und gibt sie ab; Menschen bleiben', () => {
    const s0 = createSammelState(1, {}, 'ad');
    const s1 = adoptBots(s0, [{ id: 'b0' }, { id: 'b1' }, { id: 'x7' }]);
    expect(s1.players.map((p) => p.id)).toEqual(['p0', 'b0', 'b1']);
    expect(adoptBots(s1, [{ id: 'b0' }]).players).toHaveLength(3);
    expect(createSammelState(1, { bots: '2' }, 'ad').players.map((p) => p.figure)).toEqual(s1.players.map((p) => p.figure));
    const r = runFor(s1, 20);
    expect(r.state.players.some((p) => p.bot && (p.carry.length > 0 || p.delivered > 0))).toBe(true);
    const s2 = dropBots(r.state);
    expect(s2.players.map((p) => p.id)).toEqual(['p0']);
  });

  it('Host-Wechsel: neuer Host führt die Bots an der zuletzt gesehenen Stelle weiter', () => {
    let host = createSammelState(1, { bots: '2' }, 'wechsel');
    host = runFor(host, 6).state;
    const ghosts = new Map<string, BotGhost>();
    applyBotWire(ghosts, botsToWire(host), 1000);
    expect([...ghosts.keys()]).toEqual(['b0', 'b1']);
    // Gast ohne Bots übernimmt
    const guest = createSammelState(1, {}, 'wechsel');
    expect(guest.players).toHaveLength(1);
    const taken = adoptBots(guest, ghostsToSeeds(ghosts));
    const b0 = host.players.find((p) => p.id === 'b0')!;
    const t0 = taken.players.find((p) => p.id === 'b0')!;
    expect(Math.hypot(t0.pos[0] - b0.pos[0], t0.pos[2] - b0.pos[2])).toBeLessThan(0.05);
    expect(taken.players.find((p) => p.id === 'b0')!.bot).toBe(true);
    // und spielt weiter
    const later = runFor(taken, 30).state;
    expect(later.teamScore).toBeGreaterThan(0);
  });

  it('Geister folgen der Meldung und fallen weg, wenn der Host sie nicht mehr nennt', () => {
    const ghosts = new Map<string, BotGhost>();
    applyBotWire(ghosts, [[0, 1, 1, 0, 2, 0, 0], [1, 5, 5, 0, 0, 0, 2]], 0);
    expect(ghosts.size).toBe(2);
    const g = ghosts.get('b0')!;
    for (let i = 0; i < 40; i += 1) stepBotGhost(g, 250, 1 / 60);
    expect(g.shownX).toBeGreaterThan(1.3);
    expect(g.shownX).toBeLessThanOrEqual(1.5 + 1e-6);
    stepBotGhost(g, 60_000, 1);
    expect(g.shownX).toBeLessThanOrEqual(1 + 2 * 0.6 + 1e-6);
    applyBotWire(ghosts, [[1, 5, 5, 0, 0, 0, 2]], 500);
    expect([...ghosts.keys()]).toEqual(['b1']);
  });

  it('Menschen gewinnen gegen Bots um dasselbe Stück', () => {
    let s = adoptBots(createSammelState(1, {}, 'duell'), [{ id: 'b0' }]);
    s = { ...s, players: s.players.map((p) => (p.id === 'b0' ? { ...p, carry: ['i4'] } : p)) };
    s.items.find((i) => i.id === 'i4')!.alive = false;
    const after = applySammelEvent(s, { type: 'pickup', itemId: 'i4', by: 'mensch' }, 'p0');
    expect(after.players.find((p) => p.id === 'b0')!.carry).toEqual([]);
    // Gast: eigenes Stück bleibt, wenn ein Bot gleichzeitig zugreift
    let g = createSammelState(1, {}, 'duell');
    g = { ...g, players: g.players.map((p) => ({ ...p, carry: ['i4'] })) };
    g.items.find((i) => i.id === 'i4')!.alive = false;
    expect(applySammelEvent(g, { type: 'pickup', itemId: 'i4', by: 'b0' }, 'zzz').players[0]!.carry).toEqual(['i4']);
    // Bot-Pose verändert den Stand nicht
    expect(applySammelEvent(g, { type: 'bots', by: 'h', list: [] }, 'zzz')).toBe(g);
  });
});
