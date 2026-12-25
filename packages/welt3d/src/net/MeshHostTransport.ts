/*
 * `MeshHostTransport` für Echtzeit-2D/3D-Welten (#1611, W4 #1616):
 * Verbindet das gemeinsame `RtcMesh` (`packages/rtc`) mit Raum-Signaling (`packages/online`)
 * und einem 10-Hz-WebSocket-Rückfall für Netze ohne direktes WebRTC.
 * Öffentliche Räume und Tavernen erzwingen automatisch TURN-only (`setRelayOnly(true)`).
 */
import {
  DEFAULT_WORLD_MOVEMENT_LIMITS,
  WORLD_BAU_STAND,
  WorldMotionTracker,
  type ClientMessage,
  type MemberInfo,
  type RoomMessage,
  type RtcSignal,
  type WorldMovementLimits,
  type WorldFlightPaths,
} from '@brett-und-blatt/online';
import { RtcMesh, type PeerWish } from '@brett-und-blatt/rtc';
import {
  DEFAULT_WORLD_PLAUSIBILITY,
  WorldMessageBudget,
  WorldPushGuard,
  resolveHostTransition,
  validateWorldEvent,
  validateWorldPose,
  type WorldNetMemberInfo,
  type WorldPlausibilityConfig,
} from './authority';
import {
  RemotePoseRegistry,
  type InterpolatedRemotePose,
  type RemoteInterpolationConfig,
} from './interpolation';
import {
  MAX_EVENT_MESSAGE_BYTES,
  decodePushPayload,
  decodeWorldPose,
  decodeWorldWireMessage,
  isPushPayload,
  encodeWorldPose,
  encodeWorldWireMessage,
  isNewerSeq,
  type WorldWireMessage,
} from './protocol';
import type {
  WorldNetChannelMode,
  WorldNetPeerStatus,
  WorldNetPeerTransport,
  WorldNetSnapshotHandler,
  WorldNetSnapshotProvider,
  WorldPosePacket,
} from './transport';

export const DEFAULT_FALLBACK_AFTER_MS = 5_000;
export const DEFAULT_RTC_POSE_INTERVAL_MS = 50; // 20 Hz
export const DEFAULT_FALLBACK_POSE_INTERVAL_MS = 100; // max. 10 Hz über WebSocket-Relay
export const MAX_PENDING_RTC_SIGNALS = 32;
/** Stern: Kandidaten höchstens so lange sammeln, damit der Aufbau je Seite möglichst nur eine Vermittlungsnachricht kostet. */
export const STAR_BUNDLE_MS = 1_000;
/** Stern: So lange wartet der Aufbau auf die Adressen der Umweg-Server. */
const STAR_ICE_WAIT_MS = 3_000;
/** Stern: Steht eine Verbindung nach so langer Zeit nicht, baut die Leitung sie neu auf (jedes Mal doppelt so lange, höchstens dreimal). */
export const STAR_RETRY_MS = 15_000;
const STAR_RETRIES = 3;

/** Minimale Brücke zu `RoomConnection` oder einer Test-Raumverbindung. */
export interface WorldRoomBridge {
  send(message: ClientMessage): void;
  onRtc(handler: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(handler: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(handler: (message: { from: string; payload: string }) => void): () => void;
}

export interface MeshHostTransportOptions<Event = unknown, Snapshot = unknown> {
  bridge: WorldRoomBridge;
  localMemberId: string;
  localSeat?: number;
  serverUrl?: string | null;
  /** Nachweis der Raummitgliedschaft für TURN (Raumcode und Gerätetoken); ohne ihn gibt es nur STUN (Audit SRV-B-09). */
  iceProof?: { room: string; token: string };
  forceRelayOnly?: boolean;
  /** Test-Schalter: deaktiviert WebRTC-Datenkanäle und erzwingt den 10-Hz-WebSocket-Rückfall. */
  forceFallback?: boolean;
  /**
   * Ereignisse, die der Server auch dann bekommt, wenn sonst niemand in der Welt ist (nur mit `forceFallback`): Ein Welt-Raum
   * merkt sich so auch, was jemand allein darin baut.
   */
  keepAlone?: (event: Event) => boolean;
  fallbackAfterMs?: number;
  poseIntervalMs?: number;
  fallbackPoseIntervalMs?: number;
  eventRateLimit?: number;
  plausibility?: Partial<WorldPlausibilityConfig>;
  interpolation?: RemoteInterpolationConfig;
  allowBuild?: boolean;
  eventFilter?: (senderId: string, event: Event, hostMemberId: string | null) => boolean;
  snapshotProvider?: WorldNetSnapshotProvider<Snapshot>;
  /**
   * Stöße (#1763, M4): Prüfer und Lieferant der eigenen Position. Ohne beides verwirft der Transport eingehende
   * Stoß-Ereignisse (sicherer Standard); mit beiden wendet er die Plausibilitätsprüfung an und reicht Gültiges weiter.
   */
  pushGuard?: WorldPushGuard;
  localPositionProvider?: () => readonly [number, number, number] | null;
  /** Tempo-Grenzen für fremde Posen (#1764, M5); Standard `DEFAULT_WORLD_MOVEMENT_LIMITS`. */
  movementLimits?: Partial<WorldMovementLimits>;
  /** Feste Reiseziele der Welt (#2251): Sprünge fremder Figuren dorthin werden auch ohne früheren Besuch angenommen. */
  travelTargets?: readonly (readonly [number, number, number])[];
  /** Flugbahnen der Welt (#2409): Fremde mit Flug-Merkmal dürfen nahe dabei schneller sein. */
  flightPaths?: WorldFlightPaths;
  now?: () => number;
  /**
   * `mesh` (Standard): jedes Gerät ist mit jedem direkt verbunden. `star`: Gäste verbinden sich nur mit der Raumleitung,
   * Ereignisse eines Gasts gehen nur an sie. Für Welten, in denen allein die Leitung rechnet und viele mitspielen.
   */
  topology?: 'mesh' | 'star';
}

export class MeshHostTransport<Event = unknown, Snapshot = unknown>
  implements WorldNetPeerTransport<Event, Snapshot>
{
  readonly localMemberId: string;
  readonly rtc: RtcMesh;
  readonly registry: RemotePoseRegistry;

  private readonly bridge: WorldRoomBridge;
  private readonly now: () => number;
  private readonly forceRelayOnly: boolean;
  private readonly forceFallback: boolean;
  private readonly keepAlone: ((event: Event) => boolean) | undefined;
  private readonly fallbackAfterMs: number;
  private readonly poseIntervalMs: number;
  private readonly fallbackPoseIntervalMs: number;
  private readonly plausibility: Partial<WorldPlausibilityConfig>;
  private allowBuild: boolean;
  private readonly eventFilter?: (senderId: string, event: Event, hostMemberId: string | null) => boolean;
  private snapshotProvider?: WorldNetSnapshotProvider<Snapshot>;
  private pushGuard: WorldPushGuard | undefined;
  private localPositionProvider: (() => readonly [number, number, number] | null) | undefined;
  private localSeat: number;
  private readonly movementLimits: WorldMovementLimits;
  private readonly travelTargets: readonly (readonly [number, number, number])[];
  private readonly flightPaths: WorldFlightPaths;

  private budget: WorldMessageBudget;
  private readonly wireBudget: WorldMessageBudget;
  private earlySnapshot: { from: string; raw: string } | null = null;
  private readonly star: boolean;
  private activePeers: string[] = [];
  /** Mit wem es eine direkte Verbindung gibt oder geben soll: im Stern bei Gästen nur die Leitung, sonst alle. */
  private links: string[] = [];
  private iceReady = true;
  private retries = new Map<string, number>();
  private blockedIds = new Set<string>();
  private lastMembers: readonly MemberInfo[] = [];
  private _hostMemberId: string | null = null;
  private _isHost = false;
  private relayOnly = false;
  private disposed = false;

  private seqOut = 1;
  private eventSeqOut = 1;
  private snapshotRevOut = 1;
  private lastRtcPoseSentAt = -Infinity;
  private lastWsPoseSentAt = -Infinity;
  private lastFallbackSnapshotReqAt = -Infinity;
  private lastSnapshotRevSeen: number | null = null;
  private hasReceivedSnapshot = false;

  private lastAcceptedPoseByPeer = new Map<string, { packet: WorldPosePacket; receivedAtMs: number }>();
  private lastPoseAtByPeer = new Map<string, number>();
  private lastEventSeqByPeer = new Map<string, number>();
  private peerJoinedAt = new Map<string, number>();
  private connectingSinceByPeer = new Map<string, number>();
  private pendingRtcSignals = new Map<string, RtcSignal[]>();

  private poseHandlers = new Set<(fromMemberId: string, packet: WorldPosePacket) => void>();
  private eventHandlers = new Set<(fromMemberId: string, event: Event) => void>();
  private snapshotHandlers = new Set<WorldNetSnapshotHandler<Snapshot>>();
  private hostHandlers = new Set<(hostMemberId: string | null, isHost: boolean) => void>();
  private joinHandlers = new Set<(memberId: string) => void>();
  private leaveHandlers = new Set<(memberId: string) => void>();
  private correctionHandlers = new Set<(restore: readonly [number, number, number]) => void>();
  private motionByPeer = new Map<string, WorldMotionTracker>();
  private unsubs: (() => void)[] = [];

  constructor(options: MeshHostTransportOptions<Event, Snapshot>) {
    this.bridge = options.bridge;
    this.localMemberId = options.localMemberId;
    this.localSeat = options.localSeat ?? 0;
    this.now = options.now ?? (() => Date.now());
    this.star = options.topology === 'star';
    this.forceRelayOnly = Boolean(options.forceRelayOnly);
    this.forceFallback = Boolean(options.forceFallback);
    this.keepAlone = options.keepAlone;
    this.fallbackAfterMs = options.fallbackAfterMs ?? DEFAULT_FALLBACK_AFTER_MS;
    this.poseIntervalMs = options.poseIntervalMs ?? DEFAULT_RTC_POSE_INTERVAL_MS;
    this.fallbackPoseIntervalMs = Math.max(100, options.fallbackPoseIntervalMs ?? DEFAULT_FALLBACK_POSE_INTERVAL_MS);
    this.plausibility = options.plausibility ?? DEFAULT_WORLD_PLAUSIBILITY;
    this.allowBuild = options.allowBuild ?? false;
    this.eventFilter = options.eventFilter;
    this.snapshotProvider = options.snapshotProvider;
    this.pushGuard = options.pushGuard;
    this.movementLimits = { ...DEFAULT_WORLD_MOVEMENT_LIMITS, ...options.movementLimits };
    this.travelTargets = options.travelTargets ?? [];
    this.flightPaths = options.flightPaths ?? [];
    this.localPositionProvider = options.localPositionProvider;
    this.budget = new WorldMessageBudget(options.eventRateLimit ?? 30, 40);
    // Ereignisse haben ein eigenes, größeres Budget: Posen dürfen schnelles Bauen nicht verdrängen.
    this.wireBudget = new WorldMessageBudget(60, 120);
    this.registry = new RemotePoseRegistry(options.interpolation);

    this.rtc = new RtcMesh((msg) => this.bridge.send(msg), this.localMemberId, {
      onData: (from, text) => this.handleIncomingPose(from, text, 'webrtc'),
      onEvent: (from, text) => this.handleIncomingWire(from, text),
      onOpen: (id) => {
        if (this.disposed || this.forceFallback) return;
        this.connectingSinceByPeer.delete(id);
        if (this._isHost && this.snapshotProvider) {
          this.sendSnapshot(this.snapshotProvider(), id);
        } else if (!this.hasReceivedSnapshot && this._hostMemberId === id) {
          this.sendWireTo(id, { k: 'q' });
        }
      },
    }, this.star ? { bundleCandidatesMs: STAR_BUNDLE_MS } : {});

    if (options.serverUrl && !this.forceFallback) {
      const loaded = this.rtc.loadIceServers(options.serverUrl, options.iceProof);
      if (this.star) {
        // Erst verbinden, wenn die Server bekannt sind, sonst fehlte den ersten Verbindungen der Umweg.
        this.iceReady = false;
        const go = () => {
          if (this.iceReady || this.disposed) return;
          this.iceReady = true;
          this.connectLinks();
        };
        void loaded.then(go);
        setTimeout(go, STAR_ICE_WAIT_MS);
      }
    }

    this.unsubs.push(
      this.bridge.onRtc((msg) => {
        if (this.disposed || this.forceFallback || this.blockedIds.has(msg.from)) return;
        if (msg.signal.kind === 'bye') {
          this.pendingRtcSignals.delete(msg.from);
          void this.rtc.handle(msg.from, msg.signal);
          // Im Stern heißt „bye“ auch „neuer Versuch“: gleich wieder bereitstehen.
          if (this.star && this.links.includes(msg.from)) this.connectLinks();
          return;
        }
        if (!this.links.includes(msg.from) || !this.iceReady) {
          const queue = this.pendingRtcSignals.get(msg.from) ?? [];
          if (queue.length < MAX_PENDING_RTC_SIGNALS) {
            queue.push(msg.signal);
            this.pendingRtcSignals.set(msg.from, queue);
          }
          return;
        }
        void this.rtc.handle(msg.from, msg.signal);
      }),
      this.bridge.onWorldPose((msg) => {
        // P2P hat Vorrang: sobald `pose` über WebRTC offen ist, WS-Kopie ignorieren.
        if (!this.forceFallback && this.rtc.isOpen(msg.from)) return;
        this.handleIncomingPose(msg.from, msg.packet, 'fallback');
      }),
      this.bridge.onWorldEvent((msg) => {
        // Zurücksetzen (#1764): kommt vom Raum und trägt die eigene Kennung als Absender; von Fremden wird es ignoriert.
        if (msg.from === this.localMemberId) {
          const wire = decodeWorldWireMessage(msg.payload, MAX_EVENT_MESSAGE_BYTES);
          if (wire?.k === 'c') for (const h of this.correctionHandlers) h(wire.p);
          return;
        }
        this.handleIncomingWire(msg.from, msg.payload);
      }),
    );

    this.bridge.send({ type: 'world', on: true, bau: WORLD_BAU_STAND });
  }

  get isHost(): boolean {
    return this._isHost;
  }

  get hostMemberId(): string | null {
    return this._hostMemberId;
  }

  get peers(): readonly string[] {
    return this.activePeers;
  }

  get isRelayOnly(): boolean {
    return this.relayOnly;
  }

  get isFallbackForced(): boolean {
    return this.forceFallback;
  }

  setLocalSeat(seat: number): void {
    this.localSeat = Math.max(0, Math.trunc(seat));
  }

  setAllowBuild(allowed: boolean): void {
    this.allowBuild = Boolean(allowed);
  }

  get isBuildAllowed(): boolean {
    return this._isHost || this.allowBuild;
  }

  setSnapshotProvider(provider: WorldNetSnapshotProvider<Snapshot> | undefined): void {
    this.snapshotProvider = provider;
  }

  /** Übernimmt Raum-Aktualisierungen (`RoomMessage`), steuert WebRTC-Peers, TURN-Pflicht & Host-Übergabe. */
  syncRoom(room: RoomMessage, extraHiddenIds: ReadonlySet<string> = new Set()): void {
    if (this.disposed) return;
    const nowMs = this.now();
    this.lastMembers = room.members;

    const blocked = new Set<string>(extraHiddenIds);
    for (const m of room.members) {
      if (typeof m.hiddenUntil === 'number' && m.hiddenUntil > nowMs) {
        blocked.add(m.id);
      }
    }
    this.blockedIds = blocked;
    for (const id of blocked) this.pendingRtcSignals.delete(id);

    // Datenschutz-Garantie: öffentliche Räume und Tavernen erzwingen TURN-only ohne IP-Leck.
    const requireRelayOnly = Boolean(this.forceRelayOnly || room.lobby.isPublic || room.tavern);
    this.relayOnly = requireRelayOnly;
    this.rtc.setRelayOnly(requireRelayOnly);
    this.rtc.setBlocked(blocked);

    const netMembers: WorldNetMemberInfo[] = room.members.map((m) => ({
      id: m.id,
      connected: m.connected,
      world: Boolean(m.world),
      ...(typeof m.hiddenUntil === 'number' ? { hiddenUntil: m.hiddenUntil } : {}),
    }));

    const prevHost = this._hostMemberId;
    const transition = resolveHostTransition(
      prevHost,
      netMembers,
      room.hostId,
      this.localMemberId,
      nowMs,
    );

    const nextPeers = room.members
      .filter((m) => m.id !== this.localMemberId && m.connected && Boolean(m.world) && !blocked.has(m.id))
      .map((m) => m.id)
      .sort();

    const prevSet = new Set(this.activePeers);
    const nextSet = new Set(nextPeers);
    const joined = nextPeers.filter((id) => !prevSet.has(id));
    const left = this.activePeers.filter((id) => !nextSet.has(id));
    this.activePeers = nextPeers;

    for (const id of left) {
      this.peerJoinedAt.delete(id);
      this.connectingSinceByPeer.delete(id);
      this.pendingRtcSignals.delete(id);
      this.lastAcceptedPoseByPeer.delete(id);
      this.lastPoseAtByPeer.delete(id);
      this.lastEventSeqByPeer.delete(id);
      this.budget.forget(id);
      this.wireBudget.forget(id);
      this.pushGuard?.forget(id);
      this.motionByPeer.delete(id);
      this.registry.remove(id);
      for (const h of this.leaveHandlers) h(id);
    }

    for (const id of joined) {
      this.peerJoinedAt.set(id, nowMs);
      this.connectingSinceByPeer.set(id, nowMs);
      for (const h of this.joinHandlers) h(id);
    }

    const reach = this.star && !transition.isHost ? nextPeers.filter((id) => id === transition.hostMemberId) : nextPeers;
    if (this.star) {
      for (const id of reach) if (!this.links.includes(id)) this.connectingSinceByPeer.set(id, nowMs);
      for (const id of this.retries.keys()) if (!reach.includes(id)) this.retries.delete(id);
    }
    this.links = reach;
    this.connectLinks();

    this._hostMemberId = transition.hostMemberId;
    this._isHost = transition.isHost;

    if (transition.changed) {
      this.lastSnapshotRevSeen = null;
      for (const h of this.hostHandlers) h(this._hostMemberId, this._isHost);
      if (transition.becameHost && this.snapshotProvider && nextPeers.length > 0) {
        this.sendSnapshot(this.snapshotProvider());
      }
    }
    const early = this.earlySnapshot;
    if (early && this._hostMemberId !== null) {
      this.earlySnapshot = null;
      if (early.from === this._hostMemberId && !this._isHost) this.handleIncomingWire(early.from, early.raw);
    }

    if (this.snapshotProvider && this._isHost && joined.length > 0 && this.forceFallback) {
      const snap = this.snapshotProvider();
      for (const id of joined) this.sendSnapshot(snap, id);
    } else if (!this._isHost && this._hostMemberId && joined.includes(this._hostMemberId) && !this.hasReceivedSnapshot && this.forceFallback) {
      this.sendWireTo(this._hostMemberId, { k: 'q' });
    }
  }

  /** Direkte Verbindungen mit `links` abgleichen und aufgehobene Signale nachholen. */
  private connectLinks(): void {
    if (this.forceFallback) {
      this.pendingRtcSignals.clear();
      this.rtc.setPeers([]);
      return;
    }
    if (!this.iceReady) return;
    const nowMs = this.now();
    const wishes: PeerWish[] = this.links.map((id) => ({ id, data: true, audio: false }));
    this.rtc.setPeers(wishes);
    for (const id of this.links) {
      if (this.rtc.isOpen(id)) this.connectingSinceByPeer.delete(id);
      else if (!this.connectingSinceByPeer.has(id)) this.connectingSinceByPeer.set(id, nowMs);
      const queued = this.pendingRtcSignals.get(id);
      if (queued) {
        this.pendingRtcSignals.delete(id);
        void (async () => {
          for (const sig of queued) {
            await this.rtc.handle(id, sig);
          }
        })();
      }
    }
  }

  /**
   * Nur im Stern, von der Leitung etwa einmal je Sekunde aufgerufen: Verbindungen, die nicht zustande kommen (etwa weil der
   * Raum eine Vermittlungsnachricht verworfen hat), neu aufbauen. Solange läuft der Weg über den Raum-Server.
   */
  retryStalled(): void {
    if (this.disposed || !this.star || !this._isHost || this.forceFallback || !this.iceReady) return;
    const wall = Date.now();
    let again = false;
    for (const id of this.links) {
      const since = this.rtc.waitingSince(id);
      const tries = this.retries.get(id) ?? 0;
      if (since === null || tries >= STAR_RETRIES || wall - since < STAR_RETRY_MS * 2 ** tries) continue;
      this.retries.set(id, tries + 1);
      this.rtc.reset(id);
      again = true;
    }
    if (again) this.connectLinks();
  }

  /** Byte, die zu diesem Mitglied noch in der direkten Verbindung stecken; 0 ohne direkte Verbindung. */
  backlog(memberId: string): number {
    return this.rtc.backlog(memberId);
  }

  /** Sendet die eigene Pose gedrosselt über WebRTC (20 Hz) und bei Bedarf über WS-Fallback (<= 10 Hz). */
  sendPose(packet: WorldPosePacket): void {
    if (this.disposed || this.activePeers.length === 0) return;
    const nowMs = this.now();
    const withMeta: WorldPosePacket = {
      ...packet,
      seat: Number.isInteger(packet.seat) ? packet.seat : this.localSeat,
      seq: packet.seq > 0 ? packet.seq : this.seqOut++,
    };
    const encoded = encodeWorldPose(withMeta);

    if (!this.forceFallback && nowMs - this.lastRtcPoseSentAt >= this.poseIntervalMs) {
      if (this.activePeers.some((id) => this.rtc.isOpen(id))) {
        this.lastRtcPoseSentAt = nowMs;
        this.rtc.broadcast(encoded);
      }
    }

    if (this.needsPoseFallback(nowMs) && nowMs - this.lastWsPoseSentAt >= this.fallbackPoseIntervalMs) {
      this.lastWsPoseSentAt = nowMs;
      this.bridge.send({ type: 'worldPose', packet: encoded });

      if (
        !this._isHost &&
        this._hostMemberId &&
        !this.hasReceivedSnapshot &&
        nowMs - this.lastFallbackSnapshotReqAt >= 1500
      ) {
        this.lastFallbackSnapshotReqAt = nowMs;
        this.sendWireTo(this._hostMemberId, { k: 'q' });
      }
    }
  }

  sendEvent(event: Event): void {
    if (this.disposed) return;
    const wire: WorldWireMessage<Event, Snapshot> = { k: 'e', s: this.eventSeqOut++, p: event };
    if (this.activePeers.length === 0 && this.forceFallback && this.keepAlone?.(event)) {
      const encoded = encodeWorldWireMessage(wire, MAX_EVENT_MESSAGE_BYTES);
      if (encoded) this.bridge.send({ type: 'worldEvent', payload: encoded });
      return;
    }
    this.sendWireBroadcast(wire);
  }

  sendEventTo(memberId: string, event: Event): void {
    if (this.disposed || memberId === this.localMemberId || !this.activePeers.includes(memberId)) return;
    this.sendWireTo(memberId, { k: 'e', s: this.eventSeqOut++, p: event });
  }

  sendSnapshot(snapshot: Snapshot, toMemberId?: string): void {
    if (this.disposed) return;
    const wire: WorldWireMessage<Event, Snapshot> = {
      k: 's',
      r: this.snapshotRevOut++,
      d: snapshot,
    };
    if (toMemberId) {
      this.sendWireTo(toMemberId, wire);
    } else {
      this.sendWireBroadcast(wire);
    }
  }

  onPose(handler: (fromMemberId: string, packet: WorldPosePacket) => void): () => void {
    this.poseHandlers.add(handler);
    return () => this.poseHandlers.delete(handler);
  }

  onEvent(handler: (fromMemberId: string, event: Event) => void): () => void {
    this.eventHandlers.add(handler);
    return () => this.eventHandlers.delete(handler);
  }

  onSnapshot(handler: WorldNetSnapshotHandler<Snapshot>): () => void {
    this.snapshotHandlers.add(handler);
    return () => this.snapshotHandlers.delete(handler);
  }

  onHostChange(handler: (hostMemberId: string | null, isHost: boolean) => void): () => void {
    this.hostHandlers.add(handler);
    return () => this.hostHandlers.delete(handler);
  }

  onPeerJoin(handler: (memberId: string) => void): () => void {
    this.joinHandlers.add(handler);
    return () => this.joinHandlers.delete(handler);
  }

  onPeerLeave(handler: (memberId: string) => void): () => void {
    this.leaveHandlers.add(handler);
    return () => this.leaveHandlers.delete(handler);
  }

  /** Aggregierte Zustandssicht für Diagnose, UI und `window.__worldNet`. */
  getPrimaryMode(): WorldNetChannelMode {
    if (this.activePeers.length === 0) return 'offline';
    if (!this.forceFallback && this.activePeers.some((id) => this.rtc.isOpen(id))) return 'webrtc';
    if (this.needsPoseFallback(this.now())) return 'fallback';
    return 'offline';
  }

  getPeerStatuses(): readonly WorldNetPeerStatus[] {
    const nowMs = this.now();
    return this.activePeers.map((id) => {
      const open = !this.forceFallback && this.rtc.isOpen(id);
      if (open) this.connectingSinceByPeer.delete(id);
      const ref = this.connectingSinceByPeer.get(id) ?? this.peerJoinedAt.get(id) ?? nowMs;
      const waitMs = open ? 0 : Math.max(0, nowMs - ref);
      const mode: WorldNetChannelMode = open
        ? 'webrtc'
        : this.forceFallback || waitMs >= this.fallbackAfterMs
          ? 'fallback'
          : 'offline';
      return {
        memberId: id,
        mode,
        lastPoseAt: this.lastPoseAtByPeer.get(id) ?? null,
        waitingFallbackMs: Math.round(waitMs),
        blocked: this.blockedIds.has(id),
      };
    });
  }

  sampleRemotePoses(nowMs = this.now()): Map<string, InterpolatedRemotePose> {
    return this.registry.sampleAll(nowMs);
  }

  /** Der Raum meldet eine unplausible eigene Pose: die Figur soll auf die letzte gültige Lage zurück (#1764, M5). */
  onCorrection(handler: (restore: readonly [number, number, number]) => void): () => void {
    this.correctionHandlers.add(handler);
    return () => this.correctionHandlers.delete(handler);
  }

  sampleRemotePose(memberId: string, nowMs = this.now()): InterpolatedRemotePose | null {
    return this.registry.sample(memberId, nowMs);
  }

  knownMembers(): readonly MemberInfo[] {
    return this.lastMembers;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsub of this.unsubs) unsub();
    this.unsubs.length = 0;
    this.pendingRtcSignals.clear();
    this.bridge.send({ type: 'world', on: false });
    this.rtc.close();
    this.registry.clear();
    this.budget.clear();
    this.wireBudget.clear();
    this.pushGuard?.clear();
    this.motionByPeer.clear();
    this.correctionHandlers.clear();
    this.poseHandlers.clear();
    this.eventHandlers.clear();
    this.snapshotHandlers.clear();
    this.hostHandlers.clear();
    this.joinHandlers.clear();
    this.leaveHandlers.clear();
  }

  private needsPoseFallback(nowMs: number): boolean {
    if (this.forceFallback) return this.activePeers.length > 0;
    return this.links.some((id) => {
      if (this.rtc.isOpen(id)) {
        this.connectingSinceByPeer.delete(id);
        return false;
      }
      const ref = this.connectingSinceByPeer.get(id) ?? this.peerJoinedAt.get(id) ?? nowMs;
      return nowMs - ref >= this.fallbackAfterMs;
    });
  }

  private sendWireTo(targetId: string, wire: WorldWireMessage<Event, Snapshot>): void {
    const encoded = encodeWorldWireMessage(wire, MAX_EVENT_MESSAGE_BYTES);
    if (!encoded) return;
    if (!this.forceFallback && this.rtc.isReliableOpen(targetId)) {
      this.rtc.sendEvent(encoded, targetId);
      return;
    }
    this.bridge.send({ type: 'worldEvent', payload: encoded, to: targetId });
  }

  private sendWireBroadcast(wire: WorldWireMessage<Event, Snapshot>): void {
    const encoded = encodeWorldWireMessage(wire, MAX_EVENT_MESSAGE_BYTES);
    if (!encoded || this.activePeers.length === 0) return;

    const fallbackPeers: string[] = [];
    for (const id of this.links) {
      if (!this.forceFallback && this.rtc.isReliableOpen(id)) {
        this.rtc.sendEvent(encoded, id);
      } else {
        fallbackPeers.push(id);
      }
    }

    if (this.star && fallbackPeers.length === 1) {
      this.bridge.send({ type: 'worldEvent', payload: encoded, to: fallbackPeers[0]! });
    } else if (this.star && fallbackPeers.length > 1) {
      // Eine Nachricht an alle statt vieler gerichteter; wer sie schon direkt hat, verwirft die zweite an der Folgenummer.
      this.bridge.send({ type: 'worldEvent', payload: encoded });
    } else if (fallbackPeers.length === this.activePeers.length) {
      // Alle über WS-Fallback -> nur eine Server-Nachricht verbrauchen.
      this.bridge.send({ type: 'worldEvent', payload: encoded });
    } else {
      for (const id of fallbackPeers) {
        this.bridge.send({ type: 'worldEvent', payload: encoded, to: id });
      }
    }
  }

  private handleIncomingPose(from: string, raw: string, via: 'webrtc' | 'fallback'): void {
    if (this.disposed || from === this.localMemberId || this.blockedIds.has(from)) return;
    const nowMs = this.now();
    if (!this.budget.take(from, nowMs)) return;

    const packet = decodeWorldPose(raw);
    if (!packet) return;

    const prev = this.lastAcceptedPoseByPeer.get(from) ?? null;
    const check = validateWorldPose(packet, prev, nowMs, this.plausibility);
    if (!check.ok) return;
    // Höchsttempo und Sprünge (#1764, M5): Verstöße werden verworfen; die letzte gültige Lage bleibt stehen.
    let motion = this.motionByPeer.get(from);
    if (!motion) {
      motion = new WorldMotionTracker(this.movementLimits);
      this.motionByPeer.set(from, motion);
    }
    if (!motion.check(packet.pos, packet.flags, nowMs, [], this.travelTargets, this.flightPaths).ok) return;

    this.lastAcceptedPoseByPeer.set(from, { packet, receivedAtMs: nowMs });
    this.lastPoseAtByPeer.set(from, nowMs);
    this.registry.push(from, packet, nowMs);
    for (const h of this.poseHandlers) h(from, packet);

    if (
      via === 'fallback' &&
      !this._isHost &&
      !this.hasReceivedSnapshot &&
      (this._hostMemberId === null || this._hostMemberId === from) &&
      nowMs - this.lastFallbackSnapshotReqAt >= 1500
    ) {
      this.lastFallbackSnapshotReqAt = nowMs;
      this.sendWireTo(from, { k: 'q' });
    }
  }

  private handleIncomingWire(from: string, raw: string): void {
    if (this.disposed || from === this.localMemberId || this.blockedIds.has(from)) return;
    const nowMs = this.now();
    if (!this.wireBudget.take(from, nowMs)) return;

    const wire = decodeWorldWireMessage<Event, Snapshot>(raw, MAX_EVENT_MESSAGE_BYTES);
    if (!wire) return;

    if (wire.k === 'q') {
      if (this._isHost && this.snapshotProvider) {
        this.sendSnapshot(this.snapshotProvider(), from);
      }
      return;
    }

    if (wire.k === 's') {
      // Ohne bekannte Leitung wartet der Schnappschuss, bis der Raum sie nennt.
      if (this._hostMemberId === null) {
        this.earlySnapshot = { from, raw };
        return;
      }
      if (from !== this._hostMemberId) return;
      if (this.lastSnapshotRevSeen !== null && wire.r < this.lastSnapshotRevSeen) return;
      const check = validateWorldEvent(from, wire.d, {
        hostMemberId: from,
        isHostOnly: true,
        maxBytes: MAX_EVENT_MESSAGE_BYTES,
      });
      if (!check.ok) return;
      this.lastSnapshotRevSeen = wire.r;
      this.hasReceivedSnapshot = true;
      for (const h of this.snapshotHandlers) h(from, wire.d);
      return;
    }

    if (wire.k === 'e') {
      const prevSeq = this.lastEventSeqByPeer.get(from);
      if (!isNewerSeq(wire.s, prevSeq)) return;
      const requiresBuildRight =
        typeof wire.p === 'object' &&
        wire.p !== null &&
        !Array.isArray(wire.p) &&
        (wire.p as { requiresBuildRight?: unknown }).requiresBuildRight === true;
      const check = validateWorldEvent(from, wire.p, {
        hostMemberId: this._hostMemberId,
        requiresBuildRight,
        allowBuild: this.allowBuild,
        maxBytes: MAX_EVENT_MESSAGE_BYTES,
      });
      if (!check.ok) return;
      if (isPushPayload(wire.p)) {
        // Stoß: nur das Opfer nimmt ihn an; Form, Entfernung, Stärke und Raten prüft der Wächter.
        const push = decodePushPayload(wire.p);
        if (!push || !this.pushGuard || !this.localPositionProvider) return;
        const sender = this.registry.sample(from, nowMs);
        const verdict = this.pushGuard.check(
          from,
          { to: push.toId, d: push.dir, s: push.strength, q: push.seq },
          { localMemberId: this.localMemberId, senderPos: sender?.pos ?? null, victimPos: this.localPositionProvider(), nowMs },
        );
        if (!verdict.ok) return;
      }
      if (this.eventFilter && !this.eventFilter(from, wire.p, this._hostMemberId)) return;
      this.lastEventSeqByPeer.set(from, wire.s);
      for (const h of this.eventHandlers) h(from, wire.p);
    }
  }
}
