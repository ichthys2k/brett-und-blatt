/*
 * Abstrakter Echtzeit-Netzwerktransport für 2D/3D-Welten (#1611, W4 #1616).
 * Frei von three.js, React, Rapier, DOM und WebRTC – reines Interface plus
 * deterministisches Loopback-Hub für Modul- und Simulationstests.
 */
import type { WorldNetTransport, WorldPosePacket } from '../light/types';

export type { WorldNetTransport, WorldPosePacket };

export type WorldNetChannelMode = 'webrtc' | 'fallback' | 'offline';

export interface WorldNetPeerStatus {
  memberId: string;
  mode: WorldNetChannelMode;
  lastPoseAt: number | null;
  waitingFallbackMs: number;
  blocked: boolean;
}

export type WorldNetSnapshotProvider<Snapshot> = () => Snapshot;
export type WorldNetSnapshotHandler<Snapshot> = (fromMemberId: string, snapshot: Snapshot) => void;

/** Erweiterter Raum-Transport mit Host-Status, Nachzügler-Snapshots und Peer-Ereignissen. */
export interface WorldNetPeerTransport<Event = unknown, Snapshot = unknown> extends WorldNetTransport<Event> {
  readonly hostMemberId: string | null;
  readonly peers: readonly string[];
  sendEventTo(memberId: string, event: Event): void;
  sendSnapshot(snapshot: Snapshot, toMemberId?: string): void;
  onSnapshot(handler: WorldNetSnapshotHandler<Snapshot>): () => void;
  onHostChange(handler: (hostMemberId: string | null, isHost: boolean) => void): () => void;
  onPeerJoin(handler: (memberId: string) => void): () => void;
  onPeerLeave(handler: (memberId: string) => void): () => void;
  getPeerStatuses(): readonly WorldNetPeerStatus[];
}

interface LoopbackNode<Event, Snapshot> {
  memberId: string;
  poseHandlers: Set<(fromMemberId: string, packet: WorldPosePacket) => void>;
  eventHandlers: Set<(fromMemberId: string, event: Event) => void>;
  snapshotHandlers: Set<WorldNetSnapshotHandler<Snapshot>>;
  hostHandlers: Set<(hostMemberId: string | null, isHost: boolean) => void>;
  joinHandlers: Set<(memberId: string) => void>;
  leaveHandlers: Set<(memberId: string) => void>;
  disposed: boolean;
}

/**
 * Reines In-Memory-Transport-Hub für automatisierte Tests ohne Browser oder WebSockets.
 * Verhält sich wie ein vollvermaschter Raum mit Host-Wahl (Standard: kleinste `memberId`).
 */
export class LoopbackWorldNetHub<Event = unknown, Snapshot = unknown> {
  private nodes = new Map<string, LoopbackNode<Event, Snapshot>>();
  private explicitHostId: string | null = null;

  get hostMemberId(): string | null {
    if (this.explicitHostId && this.nodes.has(this.explicitHostId)) {
      return this.explicitHostId;
    }
    const ids = [...this.nodes.keys()].sort();
    return ids[0] ?? null;
  }

  setHost(memberId: string | null): void {
    this.explicitHostId = memberId;
    this.notifyHosts();
  }

  private notifyHosts(): void {
    const hostId = this.hostMemberId;
    for (const node of this.nodes.values()) {
      for (const h of node.hostHandlers) h(hostId, hostId === node.memberId);
    }
  }

  connect(memberId: string): WorldNetPeerTransport<Event, Snapshot> {
    if (this.nodes.has(memberId)) {
      throw new Error(`Mitglied ${memberId} ist bereits im Loopback-Hub.`);
    }
    const node: LoopbackNode<Event, Snapshot> = {
      memberId,
      poseHandlers: new Set(),
      eventHandlers: new Set(),
      snapshotHandlers: new Set(),
      hostHandlers: new Set(),
      joinHandlers: new Set(),
      leaveHandlers: new Set(),
      disposed: false,
    };
    const existingIds = [...this.nodes.keys()];
    this.nodes.set(memberId, node);

    for (const other of this.nodes.values()) {
      if (other.memberId === memberId) continue;
      for (const h of other.joinHandlers) h(memberId);
    }
    this.notifyHosts();

    const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
    const hub = this;

    return {
      get isHost() {
        return hub.hostMemberId === memberId;
      },
      localMemberId: memberId,
      get hostMemberId() {
        return hub.hostMemberId;
      },
      get peers() {
        return [...hub.nodes.keys()].filter((id) => id !== memberId);
      },
      sendPose(packet) {
        if (node.disposed) return;
        const copy = clone(packet);
        for (const other of hub.nodes.values()) {
          if (other.memberId === memberId) continue;
          for (const h of other.poseHandlers) h(memberId, clone(copy));
        }
      },
      sendEvent(event) {
        if (node.disposed) return;
        const copy = clone(event);
        for (const other of hub.nodes.values()) {
          if (other.memberId === memberId) continue;
          for (const h of other.eventHandlers) h(memberId, clone(copy));
        }
      },
      sendEventTo(targetId, event) {
        if (node.disposed || targetId === memberId) return;
        const target = hub.nodes.get(targetId);
        if (!target) return;
        const copy = clone(event);
        for (const h of target.eventHandlers) h(memberId, clone(copy));
      },
      sendSnapshot(snapshot, toMemberId) {
        if (node.disposed) return;
        const copy = clone(snapshot);
        if (toMemberId) {
          const target = hub.nodes.get(toMemberId);
          if (!target || target.memberId === memberId) return;
          for (const h of target.snapshotHandlers) h(memberId, clone(copy));
          return;
        }
        for (const other of hub.nodes.values()) {
          if (other.memberId === memberId) continue;
          for (const h of other.snapshotHandlers) h(memberId, clone(copy));
        }
      },
      onPose(handler) {
        node.poseHandlers.add(handler);
        return () => node.poseHandlers.delete(handler);
      },
      onEvent(handler) {
        node.eventHandlers.add(handler);
        return () => node.eventHandlers.delete(handler);
      },
      onSnapshot(handler) {
        node.snapshotHandlers.add(handler);
        return () => node.snapshotHandlers.delete(handler);
      },
      onHostChange(handler) {
        node.hostHandlers.add(handler);
        return () => node.hostHandlers.delete(handler);
      },
      onPeerJoin(handler) {
        node.joinHandlers.add(handler);
        for (const id of existingIds) handler(id);
        return () => node.joinHandlers.delete(handler);
      },
      onPeerLeave(handler) {
        node.leaveHandlers.add(handler);
        return () => node.leaveHandlers.delete(handler);
      },
      getPeerStatuses() {
        return [...hub.nodes.keys()]
          .filter((id) => id !== memberId)
          .map((id) => ({
            memberId: id,
            mode: 'webrtc',
            lastPoseAt: null,
            waitingFallbackMs: 0,
            blocked: false,
          }));
      },
      dispose() {
        if (node.disposed) return;
        node.disposed = true;
        hub.nodes.delete(memberId);
        if (hub.explicitHostId === memberId) hub.explicitHostId = null;
        for (const other of hub.nodes.values()) {
          for (const h of other.leaveHandlers) h(memberId);
        }
        hub.notifyHosts();
      },
    };
  }
}
