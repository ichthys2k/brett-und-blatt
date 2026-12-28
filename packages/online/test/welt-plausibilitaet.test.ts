import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORLD_MOVEMENT_LIMITS,
  PROTOCOL_VERSION,
  Room,
  WORLD_POSE_FLAG_DRAGON,
  WORLD_POSE_FLAG_FLIGHT,
  WORLD_POSE_FLAG_TELEPORT,
  WorldMotionTracker,
  parseWorldTargets,
  createCheckpointProgress,
  decodeWorldChunk,
  worldChunkDeltas,
  reachCheckpoint,
  worldEventAllowed,
  worldPoseMotion,
  type ClientMessage,
  type RoomDeps,
  type ServerMessage,
} from '../src';

/* Plausibilität eigener Posen (#1764, M5): Höchsttempo, Teleportsprünge, Checkpoint-Reihenfolge. */

describe('WorldMotionTracker', () => {
  it('lässt Laufen, Hecht, Sprungfeder und freien Fall mit Reserve durch', () => {
    const t = new WorldMotionTracker();
    expect(t.check([0, 1, 0], 0, 0).ok).toBe(true);
    // Hecht 10 m/s über 50 ms
    expect(t.check([0.5, 1, 0], 0, 50).ok).toBe(true);
    // 20-Hz-Fall mit 28 m/s: 1,4 m je Paket
    expect(t.check([0.5, -0.4, 0], 0, 100).ok).toBe(true);
    // Sprungfeder 14,5 m/s aufwärts
    expect(t.check([0.5, 0.35, 0], 0, 150).ok).toBe(true);
  });

  it('verwirft Teleportsprünge ohne Flag und nennt die letzte gültige Lage', () => {
    const t = new WorldMotionTracker();
    t.check([1, 2, 3], 0, 1000);
    const r = t.check([40, 2, 3], 0, 1050);
    expect(r).toEqual({ ok: false, reason: 'tooFast', restore: [1, 2, 3] });
    // die nächste glaubwürdige Pose gilt wieder (keine Sperre)
    expect(t.check([1.3, 2, 3], 0, 1100).ok).toBe(true);
  });

  it('erlaubt einen Sprung mit Flag höchstens alle 2 Sekunden; Wiederholungen des Flags am Ziel bleiben gültig', () => {
    const t = new WorldMotionTracker();
    // Orte besuchen, damit sie als Sprungziele (Checkpoints) gelten
    t.check([30, 5, 0], 0, 0);
    t.check([60, 5, 0], 0, 0 + 5000);
    t.check([0, 0, 0], 0, 20_000);
    expect(t.check([30, 5, 0], WORLD_POSE_FLAG_TELEPORT, 20_100).ok).toBe(true);
    expect(t.check([30.2, 5, 0], WORLD_POSE_FLAG_TELEPORT, 20_150).ok).toBe(true);
    const again = t.check([60, 5, 0], WORLD_POSE_FLAG_TELEPORT, 20_600);
    expect(again.ok).toBe(false);
    expect(again.ok === false && again.reason).toBe('tooFast');
    expect(t.check([60, 5, 0], WORLD_POSE_FLAG_TELEPORT, 22_200).ok).toBe(true);
  });

  it('mit gemeldeten Zielen gilt ein Sprung nur dorthin, nicht an besuchte Orte (#1940)', () => {
    const t = new WorldMotionTracker({ ...DEFAULT_WORLD_MOVEMENT_LIMITS, maxHorizontalSpeed: 1 });
    const targets = [[100, 1, 0]] as const;
    t.check([0, 1, 0], 0, 0, targets);
    t.check([3, 1, 0], 0, 1000, targets);
    t.check([6, 1, 0], 0, 2000, targets);
    t.check([9, 1, 0], 0, 3000, targets);
    t.check([12, 1, 0], 0, 4000, targets);
    t.check([15, 1, 0], 0, 5000, targets);
    t.check([18, 1, 0], 0, 6000, targets);
    t.check([21, 1, 0], 0, 7000, targets);
    expect(t.check([0, 1, 0], WORLD_POSE_FLAG_TELEPORT, 5000, targets).ok).toBe(false); // besucht, aber kein Ziel
    expect(t.check([101, 1, 0], WORLD_POSE_FLAG_TELEPORT, 9000, targets).ok).toBe(true); // Ziel
  });

  it('parseWorldTargets verwirft Ungültiges und begrenzt die Zahl (#1940)', () => {
    expect(parseWorldTargets([[1, 2, 3], [1, 2], ['a', 2, 3], [NaN, 0, 0], [1e9, 0, 0]])).toEqual([[1, 2, 3]]);
    expect(parseWorldTargets(Array.from({ length: 200 }, (_, i) => [i, 0, 0]))).toHaveLength(64);
    expect(parseWorldTargets('x')).toEqual([]);
  });

  it('erlaubt Sprünge nur an schon besuchte Orte (SRV-B-13)', () => {
    const t = new WorldMotionTracker();
    t.check([0, 1, 0], 0, 0);
    const r = t.check([80, 1, 0], WORLD_POSE_FLAG_TELEPORT, 100);
    expect(r).toEqual({ ok: false, reason: 'tooFast', restore: [0, 1, 0] });
    t.check([10, 1, 0], 0, 1000);
    t.check([0, 1, 0], WORLD_POSE_FLAG_TELEPORT, 5000); // zurück zum Start: erlaubt
    expect(t.check([9, 1, 0], WORLD_POSE_FLAG_TELEPORT, 8000).ok).toBe(true); // neben besuchter Zelle
    t.reset();
    t.check([200, 1, 0], 0, 9000);
    expect(t.check([0, 1, 0], WORLD_POSE_FLAG_TELEPORT, 9100).ok).toBe(false); // nach Reset vergessen
  });

  it('rechnet längere Lücken großzügiger, aber nicht unbegrenzt', () => {
    const t = new WorldMotionTracker();
    t.check([0, 0, 0], 0, 0);
    expect(t.check([40, 0, 0], 0, 4000).ok).toBe(true); // 4 s: bis 72 + 1,5 m
    const t2 = new WorldMotionTracker();
    t2.check([0, 0, 0], 0, 0);
    expect(t2.check([200, 0, 0], 0, 60_000).ok).toBe(false); // Lücke zählt höchstens 5 s
  });

  it('weist nicht-endliche Werte ab', () => {
    const t = new WorldMotionTracker();
    expect(t.check([Number.NaN, 0, 0], 0, 0).ok).toBe(false);
  });

  it('liest Lage und Flags aus dem Paket', () => {
    expect(worldPoseMotion('[0,1.5,2,3,0,0,0,0,0,33,7]')).toEqual({ pos: [1.5, 2, 3], flags: 33 });
    expect(worldPoseMotion('kaputt')).toBeNull();
    expect(DEFAULT_WORLD_MOVEMENT_LIMITS.teleportMinIntervalMs).toBe(2000);
  });
});

describe('Checkpoint-Reihenfolge', () => {
  const course = ['a', 'b', 'c'];
  it('erlaubt den nächsten, den selben und frühere, lehnt Überspringen und Unbekanntes ab', () => {
    let p = createCheckpointProgress(course);
    const first = reachCheckpoint(p, 'a');
    expect(first.ok && first.advanced).toBe(true);
    p = first.progress;
    expect(reachCheckpoint(p, 'c').ok).toBe(false);
    const again = reachCheckpoint(p, 'a');
    expect(again.ok && again.advanced).toBe(false);
    const b = reachCheckpoint(p, 'b');
    expect(b.ok && b.progress.reached).toBe(1);
    expect(reachCheckpoint(p, 'x')).toMatchObject({ ok: false, reason: 'unknown' });
    expect(reachCheckpoint(p, 'c', 1).ok).toBe(true);
  });
});

describe('Welt-Raum: unplausible Posen', () => {
  function setup() {
    let time = 1_000_000;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, true);
    room.makeWorld();
    const client = (id: string) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊' });
      send({ type: 'world', on: true });
      return { send, all: () => inbox.get(id) ?? [] };
    };
    return { client, advance: (ms: number) => (time += ms) };
  }
  const pose = (x: number, y: number, z: number, flags = 0, seq = 1) => `[0,${x},${y},${z},0,0,0,0,0,${flags},${seq}]`;

  it('verwirft den Sprung, reicht ihn nicht weiter und meldet dem Absender die letzte gültige Lage', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send({ type: 'worldPose', packet: pose(0, 1, 0) });
    env.advance(100);
    anna.send({ type: 'worldPose', packet: pose(80, 1, 0, 0, 2) });
    const seen = ben.all().filter((m) => m.type === 'worldPose');
    expect(seen).toHaveLength(1); // nur die erste
    const fix = anna.all().filter((m) => m.type === 'worldEvent');
    expect(fix).toHaveLength(1);
    expect(JSON.parse((fix[0] as { payload: string }).payload)).toEqual({ k: 'c', p: [0, 1, 0] });
    env.advance(100);
    anna.send({ type: 'worldPose', packet: pose(0.4, 1, 0, 0, 3) });
    expect(ben.all().filter((m) => m.type === 'worldPose')).toHaveLength(2);
  });

  it('reicht das Flugtempo der Greifenreisen nur mit Merkmal und nahe einer Bahn weiter (#2409)', () => {
    // 3 m je 100 ms (30 m/s) den Albpass hinauf, gebündelt im Sekundentakt auch 30 m.
    const fliege = (flags: number, x: number) => {
      const env = setup();
      const anna = env.client('anna');
      const ben = env.client('ben');
      for (let i = 0; i < 12; i += 1) {
        anna.send({ type: 'worldPose', packet: pose(x, 100, 1320 + i * 30, flags, i + 1) });
        env.advance(1000);
      }
      return { weiter: ben.all().filter((m) => m.type === 'worldPose').length, zurueck: anna.all().filter((m) => m.type === 'worldEvent').length };
    };
    expect(fliege(WORLD_POSE_FLAG_FLIGHT, -202)).toEqual({ weiter: 12, zurueck: 0 });
    expect(fliege(0, -202).zurueck).toBeGreaterThan(0);
    expect(fliege(WORLD_POSE_FLAG_FLIGHT, 600).zurueck).toBeGreaterThan(0);
  });

  it('lässt einen Sprung mit Flag durch; Clients dürfen kein Zurücksetzen vortäuschen', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send({ type: 'worldPose', packet: pose(0, 1, 0) });
    env.advance(100);
    anna.send({ type: 'worldPose', packet: pose(300, 1, 0, WORLD_POSE_FLAG_TELEPORT, 2) });
    expect(ben.all().filter((m) => m.type === 'worldPose')).toHaveLength(1); // unbekanntes Ziel: verworfen
    env.advance(100);
    anna.send({ type: 'worldPose', packet: pose(0.5, 1, 0, WORLD_POSE_FLAG_TELEPORT, 3) });
    expect(ben.all().filter((m) => m.type === 'worldPose')).toHaveLength(2); // besuchter Ort: erlaubt
    env.advance(100);
    anna.send({ type: 'worldPose', packet: '[0,0.5,1,0]' }); // zu kurz
    expect(ben.all().filter((m) => m.type === 'worldPose')).toHaveLength(2);
    expect(worldEventAllowed(JSON.stringify({ k: 'c', p: [0, 0, 0] }), 'm1', null, true, true)).toBe(false);
  });
});

describe('Welt-Ereignisse: Blockformat und Bau-Stapel (WA-N)', () => {
  const ev = (p: Record<string, unknown>) => JSON.stringify({ k: 'e', s: 1, p });
  const delta = (d: unknown[]) => ev({ type: 'delta', by: 'm1', delta: d });
  const bau = (deltas: unknown[], by = 'm1') => ev({ type: 'bau', by, deltas });

  it('lässt Kennungen bis 255 zu, 256 nicht', () => {
    expect(worldEventAllowed(delta([0, 1, 0, 5, 63]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 64]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 255]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 256]), 'm1', null, true)).toBe(false);
  });

  it('nimmt 5er- und 6er-Deltas, 6. Element nur 0..255 als Ganzzahl', () => {
    expect(worldEventAllowed(delta([0, 1, 0, 5, 3, 0]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 3, 255]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 3, 256]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 3, -1]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 3, 1.5]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(delta([0, 1, 0, 5, 3, 1, 1]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(delta([0, 1, 0, 5]), 'm1', null, true)).toBe(false);
  });

  it('prüft bau: 1 bis 64 gültige Deltas, Absender, Rechte', () => {
    const ok = (n: number) => Array.from({ length: n }, (_, i) => [0, 1, 0, i, 70]);
    expect(worldEventAllowed(bau(ok(1)), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(bau(ok(64)), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(bau(ok(65)), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(bau([]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(bau([...ok(3), [0, 1, 0, 5, 300]]), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(bau([[0, 1, 0, 5, 3, 7]]), 'm1', null, true)).toBe(true);
    expect(worldEventAllowed(bau(ok(2), 'fremd'), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(ev({ type: 'bau', by: 'm1', deltas: 'x' }), 'm1', null, true)).toBe(false);
    // Gäste dürfen nur bauen, wenn die Raumleitung es erlaubt (wie bei delta)
    expect(worldEventAllowed(bau(ok(2)), 'm1', 'host', false)).toBe(false);
    expect(worldEventAllowed(bau(ok(2)), 'm1', 'host', true)).toBe(true);
    expect(worldEventAllowed(bau(ok(2), 'host'), 'host', 'host', false)).toBe(true);
  });
});

describe('Welt-Raum: Rate in Blöcken und Weltstand mit bau (WA-N)', () => {
  function setup() {
    let time = 1_000_000;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, true);
    room.makeWorld();
    const client = (id: string) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊' });
      send({ type: 'world', on: true });
      const me = () => room.snapshot().members.find((m: { name: string }) => m.name === id)!.id as string;
      return { send, all: () => inbox.get(id) ?? [], me };
    };
    return { room, client, advance: (ms: number) => (time += ms) };
  }
  const stapel = (by: string, n: number, offset = 0) =>
    JSON.stringify({ k: 'e', s: 1, p: { type: 'bau', by, deltas: Array.from({ length: n }, (_, i) => [0, 1, 0, offset + i, 70]) } });
  const received = (c: { all: () => ServerMessage[] }) => c.all().filter((m) => m.type === 'worldEvent').length;

  it('lässt eine Vorlage als Spitze durch und bremst danach nach Blöcken', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    const by = anna.me();
    // 7 Stapel zu 64 = 448 Blöcke ≤ Spitze 500
    for (let i = 0; i < 7; i += 1) anna.send({ type: 'worldEvent', payload: stapel(by, 64, i * 64) });
    expect(received(ben)).toBe(7);
    // der nächste Stapel (64) übersteigt den Rest (52) und wird still verworfen
    anna.send({ type: 'worldEvent', payload: stapel(by, 64) });
    expect(received(ben)).toBe(7);
    // nach einer halben Sekunde sind 60 Blöcke nachgelaufen
    env.advance(500);
    anna.send({ type: 'worldEvent', payload: stapel(by, 64) });
    expect(received(ben)).toBe(8);
  });

  it('zählt Stapel nicht gegen die Ereignisse je Sekunde', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    const by = anna.me();
    for (let i = 0; i < 10; i += 1) anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: i, p: { type: 'emote', by, id: 'winken' } }) });
    const before = received(ben);
    expect(before).toBeGreaterThan(0);
    anna.send({ type: 'worldEvent', payload: stapel(by, 10) });
    expect(received(ben)).toBe(before + 1);
  });

  it('merkt sich bau-Stapel und Zustand im Weltstand (5er bleiben 5er)', () => {
    const env = setup();
    const anna = env.client('anna');
    const by = anna.me();
    anna.send({
      type: 'worldEvent',
      payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'bau', by, deltas: [[0, 1, 0, 1, 70], [0, 1, 0, 2, 71, 9], [0, 1, 0, 3, 72, 0]] } }),
    });
    const runs = env.room.snapshot().worldState?.chunks?.['0,1,0'];
    expect(worldChunkDeltas([0, 1, 0], decodeWorldChunk(runs)!)).toEqual([[0, 1, 0, 1, 70], [0, 1, 0, 2, 71, 9], [0, 1, 0, 3, 72]]);
  });
});

describe('Drache', () => {
  const paths = [[[0, 0], [100, 0]]] as const;
  it('darf in der Stadt überall schnell fliegen und stürzen', () => {
    const t = new WorldMotionTracker();
    expect(t.check([900, 100, 900], WORLD_POSE_FLAG_DRAGON, 0, [], [], paths).ok).toBe(true);
    expect(t.check([965, 45, 900], WORLD_POSE_FLAG_DRAGON, 1000, [], [], paths).ok).toBe(true);
  });
  it('gilt außerhalb der Stadt nicht und nicht beliebig schnell', () => {
    const aussen = new WorldMotionTracker();
    aussen.check([0, 0, 0], WORLD_POSE_FLAG_DRAGON, 0);
    expect(aussen.check([60, 0, 0], WORLD_POSE_FLAG_DRAGON, 1000).ok).toBe(false);
    const t = new WorldMotionTracker();
    t.check([0, 50, 0], WORLD_POSE_FLAG_DRAGON, 0, [], [], paths);
    expect(t.check([300, 50, 0], WORLD_POSE_FLAG_DRAGON, 1000, [], [], paths).ok).toBe(false);
  });
});
