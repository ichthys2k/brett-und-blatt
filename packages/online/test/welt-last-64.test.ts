import { describe, expect, it } from 'vitest';
import { MAX_WORLD_MEMBERS, PROTOCOL_VERSION, Room, WORLD_POSE_INTERVAL_MS, type RoomDeps, type ServerMessage } from '../src';

/*
 * Last mit 64 Spielern gegen die Raum-Klasse im Speicher (#1764, M5): Posen mit 20 Hz im echten Drahtformat, Stöße,
 * Ping/Pong. Der Lauf gegen den echten Server (Wrangler) steht in `scripts/welt-last-64.mjs`; dieser Test hält
 * die Eckwerte in der CI fest (Nachrichten je Sekunde, Bytes je Spieler, keine Fehler, kein Zurücksetzen).
 */
describe('Welt-Raum mit 64 Spielern unter Last (#1764)', () => {
  function run(areaMeters: number, seconds: number) {
    let time = 1_000_000;
    const out = { messages: 0, bytes: 0, poses: 0, events: 0, errors: 0, rollbacks: 0, pushes: 0 };
    const perClient = new Map<string, number>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m: ServerMessage) => {
        const text = JSON.stringify(m);
        out.messages += 1;
        out.bytes += text.length;
        perClient.set(c, (perClient.get(c) ?? 0) + text.length);
        if (m.type === 'worldPose') out.poses += 1;
        else if (m.type === 'worldEvent') {
          out.events += 1;
          if (m.payload.includes('"k":"c"')) out.rollbacks += 1;
          if (m.payload.includes('"push"')) out.pushes += 1;
        } else if (m.type === 'error') out.errors += 1;
      },
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, true);
    room.makeWorld();
    const ids: string[] = [];
    for (let i = 0; i < MAX_WORLD_MEMBERS; i += 1) {
      const c = `c${i}`;
      room.connect(c);
      room.receive(c, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${i}-0123456789abcdef`, name: `S${i}`, avatar: '🦊' }));
      room.receive(c, JSON.stringify({ type: 'world', on: true }));
    }
    expect(room.presentCount()).toBe(MAX_WORLD_MEMBERS);
    // Mitglieds-Kennungen sind fortlaufend (m0, m1, …).
    const memberIds = [...Array(MAX_WORLD_MEMBERS).keys()].map((i) => `m${i}`);
    ids.push(...memberIds);

    // Zufallsgang
    let seed = 42;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
    const pos = Array.from({ length: MAX_WORLD_MEMBERS }, () => ({ x: (rnd() - 0.5) * areaMeters, z: (rnd() - 0.5) * areaMeters, dir: rnd() * 6.28 }));
    const seq = new Array<number>(MAX_WORLD_MEMBERS).fill(1);
    out.messages = 0;
    out.bytes = 0;
    out.poses = 0;
    perClient.clear();
    const stepMs = 50; // 20 Hz
    for (let tick = 0; tick < (seconds * 1000) / stepMs; tick += 1) {
      time += stepMs;
      for (let i = 0; i < MAX_WORLD_MEMBERS; i += 1) {
        const p = pos[i]!;
        p.x += Math.cos(p.dir) * 5 * (stepMs / 1000);
        p.z += Math.sin(p.dir) * 5 * (stepMs / 1000);
        if (Math.abs(p.x) > areaMeters / 2 || Math.abs(p.z) > areaMeters / 2) p.dir += Math.PI;
        const packet = `[${i},${p.x.toFixed(3)},1,${p.z.toFixed(3)},${p.dir.toFixed(3)},${(Math.cos(p.dir) * 5).toFixed(2)},0,${(Math.sin(p.dir) * 5).toFixed(2)},1,1,${seq[i]!++}]`;
        room.receive(`c${i}`, JSON.stringify({ type: 'worldPose', packet }));
      }
      // einige Stöße (an ein anderes Mitglied) und Pings
      if (tick % 10 === 0) {
        const from = Math.floor(rnd() * MAX_WORLD_MEMBERS);
        const to = (from + 1 + Math.floor(rnd() * (MAX_WORLD_MEMBERS - 1))) % MAX_WORLD_MEMBERS;
        const payload = JSON.stringify({ k: 'e', s: tick + 1, p: { t: 'push', to: ids[to], d: [1, 0], s: 6, q: tick + 1 } });
        room.receive(`c${from}`, JSON.stringify({ type: 'worldEvent', payload, to: ids[to] }));
      }
      if (tick % 40 === 0) for (let i = 0; i < MAX_WORLD_MEMBERS; i += 1) room.receive(`c${i}`, JSON.stringify({ type: 'ping' }));
    }
    const perClientBytes = [...perClient.values()].sort((a, b) => a - b);
    return {
      ...out,
      msgPerSecond: out.messages / seconds,
      posesPerClientPerSecond: out.poses / MAX_WORLD_MEMBERS / seconds,
      medianBytesPerClientPerSecond: perClientBytes[Math.floor(perClientBytes.length / 2)]! / seconds,
      maxBytesPerClientPerSecond: perClientBytes.at(-1)! / seconds,
    };
  }

  it('alle nah beieinander (schlimmster Fall): Gedränge dünnt die Posen aus, keine Fehler, kein Zurücksetzen', () => {
    const r = run(40, 10);
    expect(r.errors).toBe(0);
    expect(r.rollbacks).toBe(0);
    expect(r.pushes).toBeGreaterThan(0);
    // Ohne Ausdünnung wären es 63 × 10 Posen je Sekunde und Spieler.
    expect(r.posesPerClientPerSecond).toBeLessThan(63 * (1000 / WORLD_POSE_INTERVAL_MS) * 0.5);
    expect(r.medianBytesPerClientPerSecond).toBeLessThan(60 * 1024);
  });

  it('verteilt über das Feld: Ferne nur selten, deutlich weniger Verkehr', () => {
    const dense = run(40, 10);
    const sparse = run(400, 10);
    expect(sparse.errors).toBe(0);
    expect(sparse.rollbacks).toBe(0);
    expect(sparse.msgPerSecond).toBeLessThan(dense.msgPerSecond);
  });
});
