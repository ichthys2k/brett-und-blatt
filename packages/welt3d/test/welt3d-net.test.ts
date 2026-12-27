import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WORLD_POSE_FLAG_DRAGON } from '@brett-und-blatt/online';
import {
  DEFAULT_INTERPOLATION_DELAY_MS,
  DEFAULT_MAX_EXTRAPOLATION_MS,
  LoopbackWorldNetHub,
  MAX_EVENT_MESSAGE_BYTES,
  MAX_POSE_PACKET_BYTES,
  RemotePoseBuffer,
  RemotePoseRegistry,
  WORLD_POSE_FLAG_CHEER,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_SIT,
  WORLD_POSE_FLAG_TELEPORT,
  LOD_DRAW_BUDGET,
  LOD_FULL_DISTANCE,
  LOD_HIDDEN_DISTANCE,
  LOD_MIN_FULL,
  estimateDrawCalls,
  fullDetailBudget,
  lodAssign,
  lodFor,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_WAVE,
  WorldMessageBudget,
  WorldPushGuard,
  clipIdToIndex,
  decodePushPayload,
  encodePushPayload,
  isPushPayload,
  decodeWorldPose,
  decodeWorldWireMessage,
  electWorldHost,
  encodeWorldPose,
  encodeWorldWireMessage,
  indexToClipId,
  isNewerSeq,
  poseFlagsToAction,
  remoteWins,
  resolveHostTransition,
  validateWorldEvent,
  validateWorldPose,
  type WorldPosePacket,
} from '@brett-und-blatt/welt3d/light';
import { MeshHostTransport, STAR_RETRY_MS, type WorldRoomBridge } from '../src/net/MeshHostTransport';
import { Room, type ClientMessage, type RoomDeps, type RoomMessage, type RtcSignal, type ServerMessage } from '@brett-und-blatt/online';
import { inlineBotRunner } from '@brett-und-blatt/engine';

// ---------------------------------------------------------------------------
// 1. Kompaktes Drahtformat (Pose ~45 B & Wire-Events/Snapshots)

describe('WorldNet Protokoll & Kompakt-Pose (#1616)', () => {
  it('trägt Plätze bis 63 (Welt-Räume mit 64 Spielern, #1669)', () => {
    const packet: WorldPosePacket = { seat: 63, pos: [0, 1, 0], vel: [0, 0, 0], yaw: 0, clip: 'stehen', flags: 0, seq: 1 };
    expect(decodeWorldPose(encodeWorldPose(packet))?.seat).toBe(63);
    expect(decodeWorldPose(encodeWorldPose({ ...packet, seat: 99 }))?.seat).toBe(63);
  });

  it('encodiert Posen kompakt (~45 Bytes) und stellt alle Felder verlustarm wieder her', () => {
    const packet: WorldPosePacket = {
      seat: 0,
      pos: [1.2344, 0.0801, -2.5],
      vel: [0.123, 0, -1.456],
      yaw: 1.5708,
      clip: 'laufen',
      flags: WORLD_POSE_FLAG_GROUNDED | WORLD_POSE_FLAG_PET,
      seq: 42,
    };
    const raw = encodeWorldPose(packet);
    expect(raw.length).toBeLessThanOrEqual(60);
    expect(raw.length).toBeGreaterThanOrEqual(30);

    const decoded = decodeWorldPose(raw);
    expect(decoded).not.toBeNull();
    expect(decoded!.seat).toBe(0);
    expect(decoded!.pos).toEqual([1.234, 0.08, -2.5]);
    expect(decoded!.vel).toEqual([0.12, 0, -1.46]);
    expect(decoded!.yaw).toBeCloseTo(1.571, 3);
    expect(decoded!.clip).toBe('laufen');
    expect(decoded!.flags).toBe(WORLD_POSE_FLAG_GROUNDED | WORLD_POSE_FLAG_PET);
    expect(decoded!.seq).toBe(42);
  });

  it('lehnt manipulierte oder zu große Posen- und Event-Nachrichten sicher ab', () => {
    expect(decodeWorldPose('')).toBeNull();
    expect(decodeWorldPose('not-json')).toBeNull();
    expect(decodeWorldPose('[]')).toBeNull();
    expect(decodeWorldPose(JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7, 99999, 1, 1]))).toBeNull();
    expect(decodeWorldPose(JSON.stringify([-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]))).toBeNull();
    expect(decodeWorldPose('x'.repeat(MAX_POSE_PACKET_BYTES + 5))).toBeNull();

    expect(clipIdToIndex('stehen')).toBe(0);
    expect(indexToClipId(0)).toBe('stehen');
    expect(indexToClipId(-1)).toBe('stehen');

    expect(isNewerSeq(2, 1)).toBe(true);
    expect(isNewerSeq(2, 2)).toBe(false);
    expect(isNewerSeq(1, 2)).toBe(false);
    expect(isNewerSeq(1, 0xffff_fffe)).toBe(true);

    const encodedEvent = encodeWorldWireMessage({ k: 'e', s: 7, p: { kind: 'star', id: 'star-1' } });
    expect(encodedEvent).not.toBeNull();
    expect(decodeWorldWireMessage(encodedEvent!)).toEqual({ k: 'e', s: 7, p: { kind: 'star', id: 'star-1' } });
    expect(decodeWorldWireMessage('{"k":"e","s":1,"p":{"__proto__":{"evil":1}}}')).toBeNull();
    expect(decodeWorldWireMessage('{"k":"x"}')).toBeNull();
    expect(encodeWorldWireMessage({ k: 'e', s: 1, p: 'x'.repeat(MAX_EVENT_MESSAGE_BYTES) })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 2. Interpolationspuffer (80–100 ms & max. 150 ms Extrapolation)

describe('WorldNet Interpolationspuffer (#1616)', () => {
  it('interpoliert Position und Winkel weich im 90-ms-Pufferfenster', () => {
    const buf = new RemotePoseBuffer();
    const base: WorldPosePacket = {
      seat: 1,
      pos: [0, 0, 0],
      vel: [2, 0, 0],
      yaw: 0,
      clip: 'gehen',
      flags: WORLD_POSE_FLAG_GROUNDED,
      seq: 1,
    };
    expect(buf.push(base, 1000)).toBe(true);
    expect(buf.push({ ...base, pos: [4, 0, 0], yaw: 1, seq: 2 }, 1050)).toBe(true);
    // Ältere Seq wird verworfen.
    expect(buf.push({ ...base, pos: [99, 0, 0], seq: 1 }, 1060)).toBe(false);

    // Bei nowMs = 1025 + DEFAULT_INTERPOLATION_DELAY_MS -> renderTime = 1025 -> Mitte (t = 0.5).
    const mid = buf.sample(1025 + DEFAULT_INTERPOLATION_DELAY_MS)!;
    expect(mid.pos[0]).toBeCloseTo(2, 4);
    expect(mid.yaw).toBeCloseTo(0.5, 4);
    expect(mid.extrapolatedMs).toBe(0);
    expect(mid.stale).toBe(false);
  });

  it('begrenzt Extrapolation hart auf 150 ms und snappt bei großen Sprüngen', () => {
    const reg = new RemotePoseRegistry();
    reg.push(
      'm2',
      {
        seat: 1,
        pos: [0, 0, 0],
        vel: [4, 0, 0],
        yaw: Math.PI - 0.1,
        clip: 'laufen',
        flags: WORLD_POSE_FLAG_GROUNDED | WORLD_POSE_FLAG_WAVE | WORLD_POSE_FLAG_SPRINT | WORLD_POSE_FLAG_PET,
        seq: 1,
      },
      1000,
    );
    reg.push(
      'm2',
      {
        seat: 1,
        pos: [0.4, 0, 0],
        vel: [4, 0, 0],
        yaw: -Math.PI + 0.1,
        clip: 'laufen',
        flags: WORLD_POSE_FLAG_GROUNDED | WORLD_POSE_FLAG_CHEER,
        seq: 2,
      },
      1100,
    );

    // Kürzester Winkel über ±PI.
    const angled = reg.sample('m2', 1050 + DEFAULT_INTERPOLATION_DELAY_MS)!;
    expect(Math.abs(angled.yaw)).toBeGreaterThan(2.9);

    // Weit nach letztem Paket -> Extrapolation max. 150 ms (0.4 + 4 * 0.15 = 1.0) und Clip kehrt zu 'stehen' zurück.
    const capped = reg.sample('m2', 1100 + DEFAULT_INTERPOLATION_DELAY_MS + 1000)!;
    expect(capped.extrapolatedMs).toBe(DEFAULT_MAX_EXTRAPOLATION_MS);
    expect(capped.pos[0]).toBeCloseTo(1.0, 4);
    expect(capped.clip).toBe('stehen');

    // Großer Reset-Sprung (> 6 m) -> Snap statt Interpolation durch Wände.
    reg.push(
      'm2',
      {
        seat: 1,
        pos: [20, 0, 0],
        vel: [0, 0, 0],
        yaw: 0,
        clip: 'stehen',
        flags: WORLD_POSE_FLAG_GROUNDED,
        seq: 3,
      },
      1150,
    );
    const snapped = reg.sample('m2', 1125 + DEFAULT_INTERPOLATION_DELAY_MS)!;
    expect(snapped.pos[0]).toBe(20);
    expect(poseFlagsToAction(WORLD_POSE_FLAG_WAVE)).toBe('winken');
    expect(poseFlagsToAction(WORLD_POSE_FLAG_CHEER)).toBe('jubeln');
  });
});

// ---------------------------------------------------------------------------
// 3. Host-Übergabe, MessageBudget & Plausibilitätsprüfungen

describe('WorldNet Autorität, Host-Übergabe & Schutz (#1616)', () => {
  it('wählt Raumleitung als Host und übergibt deterministisch an kleinste aktive memberId', () => {
    const members = [
      { id: 'm1', connected: true, world: true },
      { id: 'm3', connected: true, world: true },
      { id: 'm2', connected: true, world: true },
    ];
    expect(electWorldHost(members, 'm3')).toBe('m3');

    // Raumleitung trennt sich -> kleinste aktive memberId ('m1') übernimmt deterministisch.
    const afterHostDrop = [
      { id: 'm1', connected: true, world: true },
      { id: 'm3', connected: false, world: true },
      { id: 'm2', connected: true, world: true },
    ];
    expect(electWorldHost(afterHostDrop, 'm3')).toBe('m1');
    expect(electWorldHost(afterHostDrop, null)).toBe('m1');

    const tr = resolveHostTransition('m3', afterHostDrop, 'm3', 'm1');
    expect(tr).toEqual({
      hostMemberId: 'm1',
      isHost: true,
      changed: true,
      becameHost: true,
      lostHost: false,
    });

    // Ausgeblendete Tavernengäste werden nie Host.
    expect(
      electWorldHost(
        [
          { id: 'm1', connected: true, world: true, hiddenUntil: 5000 },
          { id: 'm2', connected: true, world: true },
        ],
        'm1',
        1000,
      ),
    ).toBe('m2');

    expect(remoteWins('m2', 'm1', true)).toBe(true);
    expect(remoteWins('m1', 'm2', true)).toBe(false);
  });

  it('begrenzt Rate auf 30 msg/s und lehnt unplausible Posen & unerlaubte Events ab', () => {
    const budget = new WorldMessageBudget(30, 40);
    for (let i = 0; i < 40; i += 1) expect(budget.take('m2', 1000)).toBe(true);
    expect(budget.take('m2', 1000)).toBe(false);
    // Nach 100 ms wachsen 3 Marken nach.
    expect(budget.take('m2', 1100)).toBe(true);

    const prev = {
      packet: { seat: 1, pos: [0, 0, 0] as const, vel: [0, 0, 0] as const, yaw: 0, clip: 'gehen', flags: 1, seq: 1 },
      receivedAtMs: 1000,
    };
    expect(validateWorldPose({ ...prev.packet, pos: [2, 0.5, 0], seq: 2 }, prev, 1050).ok).toBe(true);
    expect(validateWorldPose({ ...prev.packet, pos: [999, 0, 0], seq: 2 }, prev, 1050)).toEqual({
      ok: false,
      reason: 'outOfBounds',
    });
    expect(validateWorldPose({ ...prev.packet, vel: [120, 0, 0], seq: 2 }, prev, 1050)).toEqual({
      ok: false,
      reason: 'tooFast',
    });
    expect(validateWorldPose({ ...prev.packet, pos: [50, 0, 0], seq: 2 }, prev, 1050)).toEqual({
      ok: false,
      reason: 'tooFast',
    });
    // Nach größerer Pause (>= 400 ms) ist Checkpoint-Respawn erlaubt.
    expect(validateWorldPose({ ...prev.packet, pos: [50, 0, 0], seq: 2 }, prev, 1500).ok).toBe(true);

    expect(validateWorldEvent('m2', { kind: 'place' }, { hostMemberId: 'm1', requiresBuildRight: true, allowBuild: false })).toEqual({
      ok: false,
      reason: 'buildLocked',
    });
    expect(validateWorldEvent('m1', { kind: 'place' }, { hostMemberId: 'm1', requiresBuildRight: true, allowBuild: false }).ok).toBe(true);
    expect(validateWorldEvent('m2', { kind: 'reset' }, { hostMemberId: 'm1', isHostOnly: true })).toEqual({
      ok: false,
      reason: 'notHost',
    });
  });

  it('LoopbackWorldNetHub syncs Posen, Events, Nachzügler-Snapshots und Host-Wechsel', () => {
    const hub = new LoopbackWorldNetHub<{ kind: string }, { stars: string[] }>();
    const a = hub.connect('m1');
    const b = hub.connect('m2');
    expect(a.isHost).toBe(true);
    expect(b.isHost).toBe(false);

    const eventsAtB: unknown[] = [];
    const snapsAtB: unknown[] = [];
    b.onEvent((_, ev) => eventsAtB.push(ev));
    b.onSnapshot((_, snap) => snapsAtB.push(snap));
    a.sendEvent({ kind: 'star' });
    a.sendSnapshot({ stars: ['star-1'] }, 'm2');
    expect(eventsAtB).toEqual([{ kind: 'star' }]);
    expect(snapsAtB).toEqual([{ stars: ['star-1'] }]);

    a.dispose();
    expect(b.isHost).toBe(true);
    expect(b.hostMemberId).toBe('m2');
  });
});

// ---------------------------------------------------------------------------
// 4. MeshHostTransport gegen Fake-RTCPeerConnection & echten Room

interface FakeChannel {
  label: string;
  options: { id: number; ordered?: boolean; maxRetransmits?: number };
  onmessage: ((event: { data: string }) => void) | null;
  onopen: (() => void) | null;
  readyState: string;
  sent: string[];
  send(text: string): void;
  close(): void;
}

class FakeRtcPeerConnection {
  static instances: FakeRtcPeerConnection[] = [];
  connectionState = 'new';
  signalingState = 'stable';
  remoteDescription: unknown = null;
  localDescription: unknown = null;
  onicecandidate: unknown = null;
  onnegotiationneeded: unknown = null;
  ontrack: unknown = null;
  onconnectionstatechange: unknown = null;
  readonly channels: FakeChannel[] = [];
  constructor(readonly config: { iceTransportPolicy?: string }) {
    FakeRtcPeerConnection.instances.push(this);
  }
  async setRemoteDescription(desc: unknown) {
    this.remoteDescription = desc;
  }
  async setLocalDescription() {
    this.localDescription = { type: 'answer', sdp: 'fake-sdp' };
  }
  async addIceCandidate(_candidate: unknown) {}
  createDataChannel(label: string, options: { id: number; ordered?: boolean; maxRetransmits?: number }) {
    const ch: FakeChannel = {
      label,
      options,
      onmessage: null,
      onopen: null,
      readyState: 'connecting',
      sent: [],
      send(text: string) {
        this.sent.push(text);
      },
      close() {},
    };
    this.channels.push(ch);
    return ch;
  }
  close() {}
  addTrack() {
    return {};
  }
}

function makeRoomRig() {
  let time = 10_000;
  const listeners = new Map<
    string,
    {
      room: Set<(r: RoomMessage) => void>;
      rtc: Set<(m: { from: string; signal: RtcSignal }) => void>;
      worldPose: Set<(m: { from: string; packet: string }) => void>;
      worldEvent: Set<(m: { from: string; payload: string }) => void>;
    }
  >();

  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: inlineBotRunner([]),
    randomSeed: () => 'WORLD-SEED-42',
    send: (conn, msg: ServerMessage) => {
      const l = listeners.get(conn);
      if (!l) return;
      const copy = JSON.parse(JSON.stringify(msg)) as ServerMessage;
      if (copy.type === 'room') for (const h of l.room) h(copy);
      else if (copy.type === 'rtc') for (const h of l.rtc) h({ from: copy.from, signal: copy.signal });
      else if (copy.type === 'worldPose') for (const h of l.worldPose) h({ from: copy.from, packet: copy.packet });
      else if (copy.type === 'worldEvent') for (const h of l.worldEvent) h({ from: copy.from, payload: copy.payload });
    },
    close: () => {},
  };

  const room = new Room('🌍🌲🏠⭐', deps, true);
  let lastRoom: RoomMessage | null = null;

  const join = (conn: string, name: string) => {
    const l = {
      room: new Set<(r: RoomMessage) => void>([(r) => (lastRoom = r)]),
      rtc: new Set<(m: { from: string; signal: RtcSignal }) => void>(),
      worldPose: new Set<(m: { from: string; packet: string }) => void>(),
      worldEvent: new Set<(m: { from: string; payload: string }) => void>(),
    };
    listeners.set(conn, l);
    room.connect(conn);
    room.receive(conn, JSON.stringify({ type: 'hello', protocol: 2, token: `tok-${conn}-01234567890`, name, avatar: 'A' }));
    const memberId = lastRoom!.members.find((m) => m.name === name)!.id;
    const bridge: WorldRoomBridge = {
      send: (msg: ClientMessage) => room.receive(conn, JSON.stringify(msg)),
      onRtc: (h) => (l.rtc.add(h), () => l.rtc.delete(h)),
      onWorldPose: (h) => (l.worldPose.add(h), () => l.worldPose.delete(h)),
      onWorldEvent: (h) => (l.worldEvent.add(h), () => l.worldEvent.delete(h)),
    };
    const onRoom = (h: (r: RoomMessage) => void) => {
      l.room.add(h);
      if (lastRoom) h(lastRoom);
      return () => l.room.delete(h);
    };
    return { memberId, bridge, onRoom, disconnect: () => room.disconnect(conn) };
  };

  return {
    room,
    join,
    advance: (ms: number) => {
      time += ms;
    },
    now: () => time,
  };
}

describe('MeshHostTransport mit Room + RtcMesh (#1616)', () => {
  const g = globalThis as unknown as { RTCPeerConnection?: unknown };
  let origRtc: unknown;

  beforeEach(() => {
    FakeRtcPeerConnection.instances = [];
    origRtc = g.RTCPeerConnection;
    g.RTCPeerConnection = FakeRtcPeerConnection;
  });

  afterEach(() => {
    g.RTCPeerConnection = origRtc;
  });

  it('erzwingt TURN-only in öffentlichen Räumen, schaltet ohne P2P auf 10-Hz-Fallback & übergibt Host', () => {
    const rig = makeRoomRig();
    const a = rig.join('c1', 'Anna');
    const b = rig.join('c2', 'Ben');

    let aRoom!: RoomMessage;
    let bRoom!: RoomMessage;
    a.onRoom((r) => (aRoom = r));
    b.onRoom((r) => (bRoom = r));

    const trA = new MeshHostTransport<{ kind: string }, { stars: string[] }>({
      bridge: a.bridge,
      localMemberId: a.memberId,
      now: rig.now,
      fallbackAfterMs: 1000,
      snapshotProvider: () => ({ stars: ['star-1', 'star-2'] }),
    });
    const trB = new MeshHostTransport<{ kind: string }, { stars: string[] }>({
      bridge: b.bridge,
      localMemberId: b.memberId,
      now: rig.now,
      fallbackAfterMs: 1000,
    });

    const posesAtB: WorldPosePacket[] = [];
    const snapsAtB: { stars: string[] }[] = [];
    trB.onPose((_, p) => posesAtB.push(p));
    trB.onSnapshot((_, s) => snapsAtB.push(s));

    trA.syncRoom(aRoom);
    trB.syncRoom(bRoom);

    // Öffentlicher Raum -> TURN-only erzwungen.
    expect(trA.isRelayOnly).toBe(true);
    expect(trB.isRelayOnly).toBe(true);
    expect(FakeRtcPeerConnection.instances.every((pc) => pc.config.iceTransportPolicy === 'relay')).toBe(true);
    expect(trA.isHost).toBe(true);
    expect(trB.isHost).toBe(false);
    expect(snapsAtB).toEqual([{ stars: ['star-1', 'star-2'] }]);

    // Ohne offenes WebRTC greift nach fallbackAfterMs der gedrosselte 10-Hz-WS-Fallback.
    rig.advance(1100);
    trA.sendPose({ seat: 0, pos: [1, 0, 2], vel: [1.5, 0, 0], yaw: 0.3, clip: 'gehen', flags: 1, seq: 1 });
    // Zweite Pose zu früh (< 100 ms) wird client- und serverseitig verworfen.
    rig.advance(40);
    trA.sendPose({ seat: 0, pos: [1.5, 0, 2], vel: [1.5, 0, 0], yaw: 0.3, clip: 'gehen', flags: 1, seq: 2 });
    expect(posesAtB).toHaveLength(1);
    expect(posesAtB[0]!.pos[0]).toBe(1);

    // Später Nachzügler Cara im WS-Fallback bekommt Snapshot über `{ k: 'q' }`-Anfrage bei erster Fallback-Pose.
    const c = rig.join('c3', 'Cara');
    let cRoom!: RoomMessage;
    c.onRoom((r) => (cRoom = r));
    const trC = new MeshHostTransport<{ kind: string }, { stars: string[] }>({
      bridge: c.bridge,
      localMemberId: c.memberId,
      now: rig.now,
      fallbackAfterMs: 1000,
    });
    const snapsAtC: { stars: string[] }[] = [];
    trC.onSnapshot((_, s) => snapsAtC.push(s));
    trC.syncRoom(cRoom);
    trA.syncRoom(aRoom);
    rig.advance(120);
    trA.sendPose({ seat: 0, pos: [1.8, 0, 2], vel: [1.5, 0, 0], yaw: 0.3, clip: 'gehen', flags: 1, seq: 3 });
    expect(snapsAtC).toEqual([{ stars: ['star-1', 'star-2'] }]);
    trC.dispose();
    c.disconnect();

    // Host verlässt den Raum -> zweiter Spieler übernimmt deterministisch.
    a.disconnect();
    trB.syncRoom(bRoom);
    expect(trB.isHost).toBe(true);
    expect(trB.hostMemberId).toBe(b.memberId);

    trA.dispose();
    trB.dispose();
  });

  it('sendet Posen über WebRTC DataChannel mit >= 20 Hz, wenn P2P offen ist, und begrüßt Nachzügler', () => {
    const rig = makeRoomRig();
    const a = rig.join('c1', 'Anna');
    const b = rig.join('c2', 'Ben');
    let aRoom!: RoomMessage;
    let bRoom!: RoomMessage;
    a.onRoom((r) => (aRoom = r));
    b.onRoom((r) => (bRoom = r));

    // Privater Raum -> normale ICE-Richtlinie.
    a.bridge.send({ type: 'setPublic', isPublic: false });

    const trA = new MeshHostTransport<{ kind: string }, { stars: string[] }>({
      bridge: a.bridge,
      localMemberId: a.memberId,
      now: rig.now,
      snapshotProvider: () => ({ stars: ['star-3'] }),
    });
    const trB = new MeshHostTransport<{ kind: string }, { stars: string[] }>({
      bridge: b.bridge,
      localMemberId: b.memberId,
      now: rig.now,
    });
    trA.syncRoom(aRoom);
    trB.syncRoom(bRoom);

    expect(trA.isRelayOnly).toBe(false);
    // DataChannels auf A und B öffnen & manuell verbinden.
    const pcA = FakeRtcPeerConnection.instances[0]!;
    const pcB = FakeRtcPeerConnection.instances[1]!;
    const chPoseA = pcA.channels.find((c) => c.label === 'pose')!;
    const chEvA = pcA.channels.find((c) => c.label === 'ereignis')!;
    const chPoseB = pcB.channels.find((c) => c.label === 'pose')!;
    const chEvB = pcB.channels.find((c) => c.label === 'ereignis')!;
    chPoseA.readyState = 'open';
    chEvA.readyState = 'open';
    chPoseB.readyState = 'open';
    chEvB.readyState = 'open';

    const snapsAtB: { stars: string[] }[] = [];
    trB.onSnapshot((_, s) => snapsAtB.push(s));

    // Host begrüßt B beim Öffnen von 'ereignis'.
    chEvA.onopen?.();
    for (const msg of chEvA.sent) chEvB.onmessage?.({ data: msg });
    expect(snapsAtB).toEqual([{ stars: ['star-3'] }]);

    const posesAtB: WorldPosePacket[] = [];
    trB.onPose((_, p) => posesAtB.push(p));
    trA.sendPose({ seat: 0, pos: [2, 0, -1], vel: [0, 0, -2], yaw: 0, clip: 'laufen', flags: 1, seq: 10 });
    expect(chPoseA.sent).toHaveLength(1);
    chPoseB.onmessage?.({ data: chPoseA.sent[0]! });
    expect(posesAtB).toHaveLength(1);
    expect(posesAtB[0]!.clip).toBe('laufen');

    trA.dispose();
    trB.dispose();
  });

  it('puffert verfrühte RTC-Signale vor syncRoom, vermeidet data:false-Ersatzpeers und spielt nach syncRoom ab', async () => {
    const rig = makeRoomRig();
    const a = rig.join('c1', 'Anna');
    let aRoom!: RoomMessage;
    a.onRoom((r) => (aRoom = r));

    // m2 tritt als normales Mitglied ohne world:true bei; a synchronisiert zunächst nur sich selbst.
    const trA = new MeshHostTransport({
      bridge: a.bridge,
      localMemberId: a.memberId,
      now: rig.now,
    });
    trA.syncRoom(aRoom);
    expect(FakeRtcPeerConnection.instances).toHaveLength(0);

    const b = rig.join('c2', 'Ben');
    // Simuliert Race-Condition: Bs `world:true` + `offer` kommen am Relay an, bevor A sein `room`-Update synchronisiert hat.
    b.bridge.send({ type: 'world', on: true });
    // `a.bridge` erhält Bs Signal synchron über den Mock-Room, während trA.syncRoom(aRoom) noch aussteht:
    const earlyA = new MeshHostTransport({
      bridge: a.bridge,
      localMemberId: a.memberId,
      now: rig.now,
    });
    // Offer von m2 manuell über Room an a zustellen (b -> room -> a):
    b.bridge.send({ type: 'rtc', to: a.memberId, signal: { kind: 'offer', sdp: 'early-offer-sdp' } });
    // Weder bei trA noch bei earlyA darf ohne syncRoom ein data:false-Ersatzpeer entstehen:
    expect(FakeRtcPeerConnection.instances).toHaveLength(0);

    // Erst sobald syncRoom das aktualisierte aRoom mit m2 (world:true) erhält, entsteht genau eine Verbindung mit Kanälen und übernimmt das Offer.
    earlyA.syncRoom(aRoom);
    await Promise.resolve();
    expect(FakeRtcPeerConnection.instances).toHaveLength(1);
    const pc = FakeRtcPeerConnection.instances[0]!;
    expect(pc.channels.map((c) => c.label)).toEqual(['pose', 'ereignis']);
    expect(pc.remoteDescription).toEqual({ type: 'offer', sdp: 'early-offer-sdp' });

    earlyA.dispose();
    trA.dispose();
  });

  describe('Stern (viele Gäste, nur die Leitung rechnet)', () => {
    type Ev = { t: string; n: number };
    const starRig = (count: number, topology: 'mesh' | 'star', forceFallback = false) => {
      const rig = makeRoomRig();
      const seats = Array.from({ length: count }, (_, i) => {
        const j = rig.join(`c${i}`, `Gast ${i}`);
        const sent: ClientMessage[] = [];
        const got: Ev[] = [];
        const bridge: WorldRoomBridge = { ...j.bridge, send: (m) => (sent.push(m), j.bridge.send(m)) };
        const tr = new MeshHostTransport<Ev>({ bridge, localMemberId: j.memberId, topology, forceFallback, now: rig.now });
        tr.onEvent((_from, ev) => got.push(ev));
        j.onRoom((r) => tr.syncRoom(r));
        return { ...j, tr, sent, got };
      });
      return { rig, seats, done: () => seats.forEach((x) => x.tr.dispose()) };
    };
    const links = (tr: MeshHostTransport<Ev>) => Object.keys(tr.rtc.status());

    it('32 Geräte: die Leitung hält 31 Verbindungen, jeder Gast genau eine; im Netz ohne Option jeder 31', () => {
      const { seats, done } = starRig(32, 'star');
      const hostId = seats[0]!.memberId;
      expect(seats[0]!.tr.isHost).toBe(true);
      expect(links(seats[0]!.tr)).toHaveLength(31);
      for (const g of seats.slice(1)) {
        expect(links(g.tr)).toEqual([hostId]);
        expect(g.tr.peers).toHaveLength(31);
      }
      done();
      const mesh = starRig(5, 'mesh');
      for (const g of mesh.seats) expect(links(g.tr)).toHaveLength(4);
      mesh.done();
    });

    it('geht die Leitung, bildet sich der Stern um die nächste neu', () => {
      const { seats, rig, done } = starRig(8, 'star');
      seats[0]!.disconnect();
      rig.room.tick?.();
      const next = seats.slice(1).find((x) => x.tr.isHost)!;
      expect(next).toBeDefined();
      expect(links(next.tr)).toHaveLength(6);
      for (const g of seats.slice(1)) if (g !== next) expect(links(g.tr)).toEqual([next.memberId]);
      done();
    });

    it('über den Raum-Server: ein Ereignis an alle kostet die Leitung eine Nachricht, ein Gast erreicht nur sie', () => {
      const { seats, rig, done } = starRig(6, 'star', true);
      rig.advance(2000);
      const host = seats[0]!;
      const before = host.sent.length;
      host.tr.sendEvent({ t: 'lobby', n: 1 });
      expect(host.sent.length - before).toBe(1);
      for (const g of seats.slice(1)) expect(g.got).toEqual([{ t: 'lobby', n: 1 }]);
      seats[1]!.tr.sendEvent({ t: 'in', n: 2 });
      expect(host.got).toEqual([{ t: 'in', n: 2 }]);
      for (const g of seats.slice(2)) expect(g.got).toHaveLength(1);
      done();
    });

    it('eine stockende Verbindung baut die Leitung neu auf und gibt der Gegenseite Bescheid', () => {
      const { seats, done } = starRig(2, 'star');
      const [host, guest] = [seats[0]!, seats[1]!];
      const realNow = Date.now;
      try {
        const count = FakeRtcPeerConnection.instances.length;
        host.tr.retryStalled();
        expect(FakeRtcPeerConnection.instances).toHaveLength(count);
        Date.now = () => realNow() + STAR_RETRY_MS + 100;
        host.tr.retryStalled();
        // Beide Seiten legen je eine neue Verbindung mit Datenkanal an.
        expect(FakeRtcPeerConnection.instances).toHaveLength(count + 2);
        expect(FakeRtcPeerConnection.instances.at(-1)!.channels).toHaveLength(2);
        guest.tr.retryStalled();
        expect(FakeRtcPeerConnection.instances).toHaveLength(count + 2);
      } finally {
        Date.now = realNow;
        done();
      }
    });
  });

  it('steuert Baurechte live über setAllowBuild und isBuildAllowed', () => {
    const rig = makeRoomRig();
    const a = rig.join('c1', 'Anna');
    const b = rig.join('c2', 'Ben');
    let aRoom!: RoomMessage;
    let bRoom!: RoomMessage;
    a.onRoom((r) => (aRoom = r));
    b.onRoom((r) => (bRoom = r));
    a.bridge.send({ type: 'world', on: true });
    b.bridge.send({ type: 'world', on: true });

    const trA = new MeshHostTransport<{ requiresBuildRight?: boolean }>({
      bridge: a.bridge,
      localMemberId: a.memberId,
      now: rig.now,
      allowBuild: false,
    });
    const trB = new MeshHostTransport<{ requiresBuildRight?: boolean }>({
      bridge: b.bridge,
      localMemberId: b.memberId,
      now: rig.now,
      allowBuild: false,
    });
    trA.syncRoom(aRoom);
    trB.syncRoom(bRoom);

    expect(trA.isHost).toBe(true);
    expect(trA.isBuildAllowed).toBe(true);
    expect(trB.isHost).toBe(false);
    expect(trB.isBuildAllowed).toBe(false);

    const receivedAtA: unknown[] = [];
    trA.onEvent((_from, ev) => receivedAtA.push(ev));

    // Gast sendet Event mit requiresBuildRight während allowBuild = false -> verworfen.
    b.bridge.send({
      type: 'worldEvent',
      payload: JSON.stringify({ k: 'e', s: 1, p: { requiresBuildRight: true } }),
    });
    expect(receivedAtA).toEqual([]);

    // Host gibt Bauen frei -> Event mit s=2 wird akzeptiert.
    trA.setAllowBuild(true);
    trB.setAllowBuild(true);
    expect(trB.isBuildAllowed).toBe(true);
    b.bridge.send({
      type: 'worldEvent',
      payload: JSON.stringify({ k: 'e', s: 2, p: { requiresBuildRight: true } }),
    });
    expect(receivedAtA).toEqual([{ requiresBuildRight: true }]);

    trA.dispose();
    trB.dispose();
  });
});

describe('Allein im Welt-Raum gebaut', () => {
  it('geht an den Server, der den Stand hält; alles andere bleibt auf dem Gerät', () => {
    const sent: string[] = [];
    const none = () => () => undefined;
    const make = (forceFallback: boolean) =>
      new MeshHostTransport<{ type: string }>({
        bridge: { send: (m) => void (m.type === 'worldEvent' && sent.push(m.payload)), onRtc: none, onWorldPose: none, onWorldEvent: none },
        localMemberId: 'ich',
        forceFallback,
        keepAlone: (ev) => ev.type === 'delta',
      });
    const world = make(true);
    world.sendEvent({ type: 'emote' });
    world.sendEvent({ type: 'delta' });
    expect(sent.map((p) => (JSON.parse(p) as { p: unknown }).p)).toEqual([{ type: 'delta' }]);
    world.dispose();
    const other = make(false);
    other.sendEvent({ type: 'delta' });
    expect(sent).toHaveLength(1);
    other.dispose();
  });
});

// ---------------------------------------------------------------------------
// 5. Stöße zwischen Spielern (#1763, M4): Drahtformat, Plausibilitätswächter, Weg über Raum und Transport

describe('Stoß-Ereignis (#1763)', () => {
  const ok = { t: 'push', to: 'b', d: [0, 1], s: 6, q: 1 } as const;

  it('encodiert und decodiert einen Stoß strikt', () => {
    const wire = encodePushPayload({ toId: 'b', dir: [0.123456, 0.992345], strength: 6.00004, seq: 3 });
    expect(wire).toEqual({ t: 'push', to: 'b', d: [0.1235, 0.9923], s: 6, q: 3 });
    expect(decodePushPayload(wire)).toEqual({ toId: 'b', dir: [0.1235, 0.9923], strength: 6, seq: 3 });
    expect(isPushPayload(wire)).toBe(true);
    expect(isPushPayload({ type: 'emote' })).toBe(false);
    for (const bad of [
      { ...ok, to: '' },
      { ...ok, d: [1] },
      { ...ok, d: [Number.NaN, 0] },
      { ...ok, s: 0 },
      { ...ok, s: '6' },
      { ...ok, q: 1.5 },
      { ...ok, q: -1 },
      null,
      [],
    ]) {
      expect(decodePushPayload(bad)).toBeNull();
    }
  });

  it('Wächter lehnt zu weit entfernte, zu starke, zu schnell wiederholte und alte Stöße ab', () => {
    const guard = new WorldPushGuard();
    const base = { localMemberId: 'b', senderPos: [0, 0, 0] as const, victimPos: [0, 0, 1] as const, nowMs: 10_000 };
    expect(guard.check('a', ok, base)).toEqual({ ok: true });
    // zu schnell wiederholt (Absender), danach (Opfer) erst nach beiden Abklingzeiten
    expect(guard.check('a', { ...ok, q: 2 }, { ...base, nowMs: 10_200 })).toEqual({ ok: false, reason: 'senderRate' });
    expect(guard.check('c', { ...ok, q: 1 }, { ...base, nowMs: 10_300 })).toEqual({ ok: false, reason: 'victimRate' });
    expect(guard.check('a', { ...ok, q: 2 }, { ...base, nowMs: 11_000 })).toEqual({ ok: true });
    // alte oder doppelte Nummer
    expect(guard.check('a', { ...ok, q: 2 }, { ...base, nowMs: 12_000 })).toEqual({ ok: false, reason: 'staleSeq' });
    // zu stark
    expect(guard.check('a', { ...ok, q: 3, s: 9.5 }, { ...base, nowMs: 13_000 })).toEqual({ ok: false, reason: 'tooStrong' });
    // zu weit entfernt (waagerecht und senkrecht)
    expect(guard.check('a', { ...ok, q: 3 }, { ...base, victimPos: [0, 0, 4], nowMs: 14_000 })).toEqual({ ok: false, reason: 'tooFar' });
    expect(guard.check('a', { ...ok, q: 3 }, { ...base, victimPos: [0, 5, 1], nowMs: 14_000 })).toEqual({ ok: false, reason: 'tooFar' });
    // Opfer unbekannt, falsches Ziel, ungültige Richtung
    expect(guard.check('a', { ...ok, q: 3 }, { ...base, senderPos: null, nowMs: 14_000 })).toEqual({ ok: false, reason: 'unknownPosition' });
    expect(guard.check('a', { ...ok, q: 3, to: 'x' }, { ...base, nowMs: 14_000 })).toEqual({ ok: false, reason: 'wrongTarget' });
    expect(guard.check('a', { ...ok, q: 3, d: [3, 4] }, { ...base, nowMs: 14_000 })).toEqual({ ok: false, reason: 'malformed' });
    // abgelehnte Stöße verbrauchen nichts: Nummer 3 geht danach noch
    expect(guard.check('a', { ...ok, q: 3 }, { ...base, nowMs: 15_000 })).toEqual({ ok: true });
  });

  function pushRig() {
    const rig = makeRoomRig();
    rig.room.makeWorld(); // Welt-Raum: der Server prüft Stöße vor dem Weiterleiten mit
    const a = rig.join('c1', 'Anna');
    const b = rig.join('c2', 'Ben');
    let aRoom!: RoomMessage;
    let bRoom!: RoomMessage;
    a.onRoom((r) => (aRoom = r));
    b.onRoom((r) => (bRoom = r));
    let victimPos: [number, number, number] = [0, 0, 1];
    const trA = new MeshHostTransport<unknown>({ bridge: a.bridge, localMemberId: a.memberId, forceFallback: true, now: rig.now });
    const trB = new MeshHostTransport<unknown>({
      bridge: b.bridge,
      localMemberId: b.memberId,
      forceFallback: true,
      now: rig.now,
      pushGuard: new WorldPushGuard(),
      localPositionProvider: () => victimPos,
    });
    trA.syncRoom(aRoom);
    trB.syncRoom(bRoom);
    const got: unknown[] = [];
    trB.onEvent((_from, ev) => got.push(ev));
    const sendPose = (pos: [number, number, number], seq: number) => {
      rig.advance(120);
      trA.sendPose({ seat: 0, pos, vel: [0, 0, 0], yaw: 0, clip: 'stehen', flags: 1, seq });
    };
    return { rig, a, b, trA, trB, got, sendPose, setVictim: (p: [number, number, number]) => (victimPos = p) };
  }

  it('leitet einen plausiblen Stoß an das Opfer weiter, ohne Wächter oder bei Fälschung nicht', () => {
    const { rig, b, trA, trB, got, sendPose } = pushRig();
    sendPose([0, 0, 0], 1);
    const push = encodePushPayload({ toId: b.memberId, dir: [0, 1], strength: 6, seq: 1 });
    trA.sendEventTo(b.memberId, push);
    expect(got).toEqual([push]);

    // Zu schnell hinterher: der Raum (300 ms) bzw. der Wächter lässt ihn nicht durch.
    rig.advance(100);
    trA.sendEventTo(b.memberId, encodePushPayload({ toId: b.memberId, dir: [0, 1], strength: 6, seq: 2 }));
    expect(got).toHaveLength(1);

    // Zu stark: der Raum verwirft ihn schon.
    rig.advance(2000);
    trA.sendEventTo(b.memberId, { ...encodePushPayload({ toId: b.memberId, dir: [0, 1], strength: 6, seq: 3 }), s: 50 });
    expect(got).toHaveLength(1);

    // Ohne gerichtetes Ziel (an alle) lehnt der Raum Stöße ab.
    trA.sendEvent(encodePushPayload({ toId: b.memberId, dir: [0, 1], strength: 6, seq: 4 }));
    expect(got).toHaveLength(1);
    trA.dispose();
    trB.dispose();
  });

  it('Opfer-Transport verwirft Stöße, wenn der Absender zu weit weg ist oder kein Wächter eingerichtet ist', () => {
    const { rig, b, trA, trB, got, sendPose, setVictim } = pushRig();
    sendPose([0, 0, 0], 1);
    setVictim([0, 0, 6]);
    trA.sendEventTo(b.memberId, encodePushPayload({ toId: b.memberId, dir: [0, 1], strength: 6, seq: 1 }));
    expect(got).toHaveLength(0);

    // Ein Transport ohne Wächter nimmt gar keine Stöße an.
    const rig2 = makeRoomRig();
    rig2.room.makeWorld();
    const a2 = rig2.join('c1', 'Anna');
    const b2 = rig2.join('c2', 'Ben');
    let a2Room!: RoomMessage;
    let b2Room!: RoomMessage;
    a2.onRoom((r) => (a2Room = r));
    b2.onRoom((r) => (b2Room = r));
    const t1 = new MeshHostTransport<unknown>({ bridge: a2.bridge, localMemberId: a2.memberId, forceFallback: true, now: rig2.now });
    const t2 = new MeshHostTransport<unknown>({ bridge: b2.bridge, localMemberId: b2.memberId, forceFallback: true, now: rig2.now });
    t1.syncRoom(a2Room);
    t2.syncRoom(b2Room);
    const got2: unknown[] = [];
    t2.onEvent((_f, ev) => got2.push(ev));
    rig2.advance(120);
    t1.sendPose({ seat: 0, pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, clip: 'stehen', flags: 1, seq: 1 });
    t1.sendEventTo(b2.memberId, encodePushPayload({ toId: b2.memberId, dir: [0, 1], strength: 6, seq: 1 }));
    expect(got2).toHaveLength(0);
    // Andere Ereignisse laufen unverändert.
    t1.sendEventTo(b2.memberId, { type: 'emote', by: a2.memberId, id: 'winken' });
    expect(got2).toHaveLength(1);
    rig.advance(0);
    for (const t of [trA, trB, t1, t2]) t.dispose();
  });
});

// ---------------------------------------------------------------------------
// M5 (#1764): Plausibilität eigener Posen, Zurücksetzen, Fernfiguren-Detailstufe

describe('Plausibilität und Zurücksetzen (#1764)', () => {
  const pose = (pos: [number, number, number], seq: number, flags = 1): WorldPosePacket => ({ seat: 0, pos, vel: [0, 0, 0], yaw: 0, clip: 'stehen', flags, seq });

  it('Raum verwirft den Sprung, der Absender erhält die letzte gültige Lage, der andere sieht ihn nie', () => {
    const rig = makeRoomRig();
    rig.room.makeWorld();
    const a = rig.join('c1', 'Anna');
    const b = rig.join('c2', 'Ben');
    let aRoom!: RoomMessage;
    let bRoom!: RoomMessage;
    a.onRoom((r) => (aRoom = r));
    b.onRoom((r) => (bRoom = r));
    const t1 = new MeshHostTransport<unknown>({ bridge: a.bridge, localMemberId: a.memberId, forceFallback: true, now: rig.now });
    const t2 = new MeshHostTransport<unknown>({ bridge: b.bridge, localMemberId: b.memberId, forceFallback: true, now: rig.now });
    t1.syncRoom(aRoom);
    t2.syncRoom(bRoom);
    const fixes: (readonly number[])[] = [];
    t1.onCorrection((p) => fixes.push([...p]));
    const seenByB: WorldPosePacket[] = [];
    t2.onPose((_f, p) => seenByB.push(p));

    rig.advance(120);
    t1.sendPose(pose([0, 1, 0], 1));
    rig.advance(120);
    t1.sendPose(pose([60, 1, 0], 2)); // Teleport ohne Flag
    expect(fixes).toEqual([[0, 1, 0]]);
    expect(seenByB.map((p) => p.pos[0])).toEqual([0]);

    // Auch mit Flag geht ein Sprung an einen nie besuchten Ort nicht durch (SRV-B-13).
    rig.advance(120);
    t1.sendPose(pose([60, 1, 0], 3, 1 | WORLD_POSE_FLAG_TELEPORT));
    expect(seenByB.map((p) => p.pos[0])).toEqual([0]);
    expect(fixes).toHaveLength(2);
    for (const t of [t1, t2]) t.dispose();
  });

  it('Empfänger verwirft Sprünge selbst (ohne Raum-Prüfung), erlaubt aber den Sprung mit Flag', () => {
    const prev = { packet: pose([0, 1, 0], 1), receivedAtMs: 1000 };
    expect(validateWorldPose(pose([30, 1, 0], 2), prev, 1050).ok).toBe(false);
    expect(validateWorldPose(pose([30, 1, 0], 2, 1 | WORLD_POSE_FLAG_TELEPORT), prev, 1050).ok).toBe(true);
    expect(decodeWorldPose(encodeWorldPose(pose([1, 1, 1], 3, 1 | WORLD_POSE_FLAG_TELEPORT)))?.flags).toBe(1 | WORLD_POSE_FLAG_TELEPORT);
  });

  it('Zurücksetzen auf dem Draht: Form strikt', () => {
    expect(decodeWorldWireMessage('{"k":"c","p":[1,2,3]}')).toEqual({ k: 'c', p: [1, 2, 3] });
    expect(decodeWorldWireMessage('{"k":"c","p":[1,2]}')).toBeNull();
    expect(decodeWorldWireMessage('{"k":"c","p":[1,2,"x"]}')).toBeNull();
  });
});

describe('Fernfiguren-Detailstufe (#1764)', () => {
  it('lodFor: voll bis 25 m, einfach bis 80 m, danach weg', () => {
    expect(lodFor(3, 10)).toBe('full');
    expect(lodFor(LOD_FULL_DISTANCE, 10)).toBe('full');
    expect(lodFor(LOD_FULL_DISTANCE + 0.1, 10)).toBe('simple');
    expect(lodFor(LOD_HIDDEN_DISTANCE, 10)).toBe('simple');
    expect(lodFor(LOD_HIDDEN_DISTANCE + 1, 10)).toBe('hidden');
    expect(lodFor(Number.NaN, 10)).toBe('hidden');
  });

  it('bei 64 Figuren bleibt das Zeichenaufruf-Budget gewahrt, die nächsten sind voll', () => {
    const figs = Array.from({ length: 64 }, (_, i) => ({ id: `m${i}`, distance: 1 + i * 0.3 }));
    const assign = lodAssign(figs);
    expect(estimateDrawCalls(assign)).toBeLessThanOrEqual(LOD_DRAW_BUDGET);
    const full = [...assign.entries()].filter(([, d]) => d === 'full').map(([id]) => id);
    expect(full.length).toBe(fullDetailBudget(64));
    expect(full.length).toBeGreaterThanOrEqual(LOD_MIN_FULL);
    expect(assign.get('m0')).toBe('full');
    expect(assign.get('m63')).toBe('simple'); // 19,9 m, aber außerhalb des Budgets
    // Wenige Figuren bleiben alle voll.
    expect(fullDetailBudget(6)).toBe(6);
    // Weit entfernte verschwinden.
    expect(lodAssign([{ id: 'x', distance: 200 }]).get('x')).toBe('hidden');
  });
});

describe('Sitz-Flag (L5 #1872)', () => {
  it('überlebt Kodieren und Lesen und ergibt die Aktion „sitzen“', () => {
    const packet = { seat: 0, pos: [8, 9, 12] as [number, number, number], vel: [0, 0, 0] as [number, number, number], yaw: 1, clip: 'stehen', flags: WORLD_POSE_FLAG_GROUNDED | WORLD_POSE_FLAG_SIT, seq: 1 };
    const back = decodeWorldPose(encodeWorldPose(packet));
    expect(back?.flags).toBe(WORLD_POSE_FLAG_GROUNDED | WORLD_POSE_FLAG_SIT);
    expect(poseFlagsToAction(back!.flags)).toBe('sitzen');
    expect(WORLD_POSE_FLAG_SIT).not.toBe(WORLD_POSE_FLAG_TELEPORT);
  });
});

describe('Drachen-Posen bei Mitspielern', () => {
  const packet = (flags: number, v: number) => ({ seat: 0, pos: [0, 50, 0] as [number, number, number], vel: [v, 0, 0] as [number, number, number], yaw: 0, clip: 'sitzen', flags, seq: 1 });
  it('lässt das Drachentempo nur mit Drachen-Bits und nur dort zu, wo es eingestellt ist', () => {
    const drache = WORLD_POSE_FLAG_DRAGON;
    expect(validateWorldPose(packet(drache, 65), null, 0, { dragonSpeed: 72 }).ok).toBe(true);
    expect(validateWorldPose(packet(drache, 65), null, 0).ok).toBe(false);
    expect(validateWorldPose(packet(0, 65), null, 0, { dragonSpeed: 72 }).ok).toBe(false);
  });
});
