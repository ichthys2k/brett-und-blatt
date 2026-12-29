import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import { MeshHostTransport, type WorldRoomBridge } from '@brett-und-blatt/welt3d';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import {
  DEFAULT_SETUP, FRAME_HZ, FrameReader, FrameWriter, LOCAL_ID, NET_SLOTS, RoundHost, SERVER_FRAMES_PER_SECOND, ServerMeter, SlowLane, acceptWire, heirsOf, mapFor, slimLobby, withMode, type Ack, type Held, type LobbyState, type OneShot, type RosterEntry, type RoundSetup, type Wire,
} from '../net';
import type { MapId } from '../karten';
import * as T from '../tuning';
import type { SquadView } from '../view';
import { loadMap, mapReady } from './laden';

/*
 * Verbindung der Runde: nur die Raumleitung rechnet (`RoundHost`), die übrigen schicken Eingaben und bekommen die Sicht
 * ihres Squads. Aufbau nach `useMatch` der Strategie-Spiele; allein läuft alles auf dem eigenen Gerät. Die Geräte bilden
 * einen Stern: Gäste verbinden sich nur mit der Leitung, damit auch 32 Plätze gehen (Plan, Abschnitt „Netz“).
 */

export interface RoundConnection {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
}

export interface RoundRoomInfo {
  status: string;
  you: string | null;
  room: RoomMessage | null;
}

export interface RoundInput {
  connection: RoundConnection | null;
  roomState: RoundRoomInfo | null;
  iceServerUrl: string | null;
  /** Nachweis der Raummitgliedschaft; ohne ihn gibt der Server keine Umweg-Adressen (TURN) heraus. */
  iceProof?: { room: string; token: string } | undefined;
  forceFallback: boolean;
  localName: string;
  figure: string | undefined;
  /** Spielart, mit der die Aufstellung beginnt (Link auf eine Spielart). */
  firstMode?: T.ModeId | undefined;
  /** Karte, mit der die Aufstellung beginnt (Link auf eine Karte). */
  firstMap?: MapId | undefined;
  /** Eingaben seit dem letzten Aufruf (gehaltene und einmalige). */
  takeInput: () => { held: Held; one: OneShot | undefined };
  onFrame: (view: SquadView, me: number, round: number, ack?: Ack) => void;
  /** Eine nummerierte Eingabe ging an die Leitung (Gast). */
  onSent?: (n: number) => void;
}

export interface Round {
  lobby: LobbyState;
  me: string;
  online: boolean;
  isHost: boolean;
  ready: boolean;
  /** Höhen der gewählten Karte: noch unterwegs, da oder nicht ladbar. */
  mapState: 'loading' | 'ready' | 'failed';
  peers: number;
  hostRef: RefObject<RoundHost | null>;
  setSetup: (s: RoundSetup) => void;
  start: () => void;
  toLobby: () => void;
  /** Allein anhalten (Fenster offen, Reiter verborgen); online ohne Wirkung. */
  setPaused: (on: boolean) => void;
}

const figureEntry = (figure: string | undefined): { figure?: string } => (figure && figure.length <= 320 ? { figure } : {});
const newSeed = (): string => Math.floor(Math.random() * 1e9).toString(36);
const SYNC_EVERY_MS = 5000;
/** Der Übergabe-Stand hat mehrere Teile; sie gehen einzeln hinaus, damit die Raumbremse keinen verschluckt. */
const SYNC_PART_MS = 400;
/** Über den Raum-Server langsamer, sonst bliebe für die Rahmen zu wenig übrig. */
const SYNC_PART_SLOW_MS = 1000;
const LOBBY_EVERY_MS = 3000;
/** Geänderte Aufstellung (Beitritt, Einstellung) geht gesammelt hinaus: 31 Beitritte auf einmal wären sonst 31 Nachrichten. */
const LOBBY_GAP_MS = 250;
const INPUT_EVERY_MS = 100;
/** Unveränderte gehaltene Eingaben schickt ein Gast nur so oft (`HELD_TICKS` der Leitung ist länger). */
const INPUT_IDLE_MS = 500;
/** Steckt so viel in der Leitung zu einem Gast, wartet der nächste Rahmen: Veraltetes hilft niemandem. */
const BACKLOG_BYTES = 32_000;
/** So viele Mitglieder ohne direkte Verbindung bekommen den Übergabe-Stand über den Raum-Server. */
const SLOW_HEIRS = 2;

interface Outgoing {
  lobbyDirty: boolean;
  writers: Map<string, FrameWriter>;
  lane: SlowLane;
}

export function useRound(input: RoundInput): Round {
  const { connection, iceServerUrl, forceFallback, localName, figure } = input;
  const proofRoom = input.iceProof?.room;
  const proofToken = input.iceProof?.token;
  const online = Boolean(connection);
  const you = input.roomState?.you ?? null;
  const me = online ? (you ?? '') : LOCAL_ID;
  const [lobby, setLobbyState] = useState<LobbyState>(() => ({
    phase: 'lobby',
    round: 0,
    setup: { ...(input.firstMode ? withMode(DEFAULT_SETUP, input.firstMode) : DEFAULT_SETUP), ...(input.firstMap ? { map: input.firstMap } : {}) },
    seed: newSeed(),
    roster: online ? [] : [{ id: LOCAL_ID, name: localName, ...(figure ? { figure } : {}) }],
  }));
  const lobbyRef = useRef(lobby);
  const [isHost, setIsHost] = useState(!online);
  const [ready, setReady] = useState(!online);
  const map = mapFor(lobby.setup);
  const [failed, setFailed] = useState<string | null>(null);
  const [, setLoaded] = useState(0);
  const mapState = mapReady(map) ? 'ready' : failed === map.id ? 'failed' : 'loading';
  // Jedes Gerät lädt die Höhen selbst; im Netz geht nur die Kennung der Karte.
  useEffect(() => {
    let live = true;
    setFailed(null);
    loadMap(map).then(
      () => live && setLoaded((n) => n + 1),
      () => live && setFailed(map.id),
    );
    return () => {
      live = false;
    };
  }, [map]);
  const [peers, setPeers] = useState(0);
  const hostRef = useRef<RoundHost | null>(null);
  const leads = useRef(!online);
  const paused = useRef(false);
  const transportRef = useRef<MeshHostTransport<Wire, null> | null>(null);
  const takeRef = useRef(input.takeInput);
  takeRef.current = input.takeInput;
  const onFrameRef = useRef(input.onFrame);
  onFrameRef.current = input.onFrame;
  const onSentRef = useRef(input.onSent);
  onSentRef.current = input.onSent;
  const out = useRef<Outgoing>({ lobbyDirty: false, writers: new Map(), lane: new SlowLane() });
  const reader = useRef(new FrameReader());
  const frameNo = useRef(0);
  const lastSeen = useRef(-1);
  const save = useRef<{ round: number; parts: string[] } | null>(null);
  const partial = useRef<{ round: number; id: number; parts: (string | undefined)[] } | null>(null);

  const setLobby = useCallback((next: LobbyState, tell = true) => {
    lobbyRef.current = next;
    setLobbyState(next);
    if (tell) out.current.lobbyDirty = true;
  }, []);

  useEffect(() => {
    if (!connection || !you) return undefined;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    leads.current = false;
    setIsHost(false);
    setReady(false);
    // `<StrictMode>` mountet doppelt: ein 0-ms-Timer schützt den ersten Verbindungsaufbau.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (h) => connection.onRtc((m) => h({ from: m.from, signal: m.signal })),
        onWorldPose: (h) => connection.onWorldPose((m) => h({ from: m.from, packet: m.packet })),
        onWorldEvent: (h) => connection.onWorldEvent((m) => h({ from: m.from, payload: m.payload })),
      };
      const transport = new MeshHostTransport<Wire, null>({ bridge, localMemberId: you, serverUrl: iceServerUrl, forceFallback, topology: 'star', ...(proofRoom && proofToken ? { iceProof: { room: proofRoom, token: proofToken } } : {}), eventFilter: (from, ev, hostId) => acceptWire(from, ev, hostId) });
      transportRef.current = transport;
      const refreshRoster = () => {
        if (!transport.isHost) return;
        const room = connection.getState().room;
        if (!room) return;
        const roster: RosterEntry[] = room.members
          .filter((m) => m.connected && (m.id === you || Boolean(m.world)))
          .slice(0, NET_SLOTS)
          .map((m) => ({ id: m.id, name: m.name.slice(0, 64), ...figureEntry(m.figure) }));
        const cur = lobbyRef.current;
        // Beitrittsreihenfolge behalten, damit die Squads beim Nachrücken gleich bleiben.
        const known = cur.roster.flatMap((r) => roster.filter((x) => x.id === r.id));
        const next = [...known, ...roster.filter((r) => !known.some((k) => k.id === r.id))];
        if (JSON.stringify(next) === JSON.stringify(cur.roster)) return;
        setLobby({ ...cur, roster: next });
        if (cur.phase === 'run') hostRef.current?.setRoster(next);
      };
      const offEvent = transport.onEvent((from, ev) => {
        if (ev.t === 'lobby') {
          if (transport.isHost) return;
          if (ev.lobby.round !== lobbyRef.current.round || ev.lobby.phase !== lobbyRef.current.phase) {
            lastSeen.current = -1;
            reader.current.reset();
          }
          // Spielfiguren stehen nicht in der Nachricht, der Raum kennt sie. Gleiches nicht neu setzen: Das baute die Szene neu auf.
          // Auch die Namen kommen aus dem Raum, nicht aus der Nachricht der Leitung.
          const known = new Map(connection.getState().room?.members.map((m) => [m.id, m]));
          const next: LobbyState = { ...ev.lobby, roster: ev.lobby.roster.map((r) => ({ ...r, name: known.get(r.id)?.name.slice(0, 64) ?? 'Gast', ...figureEntry(known.get(r.id)?.figure) })) };
          if (JSON.stringify(next) !== JSON.stringify(lobbyRef.current)) setLobby(next, false);
          setReady(true);
        } else if (ev.t === 'in') {
          if (transport.isHost && ev.round === lobbyRef.current.round) hostRef.current?.input(from, ev.h, ev.o, ev.n);
        } else if (ev.t === 'frame') {
          if (transport.isHost || ev.round !== lobbyRef.current.round || ev.n <= lastSeen.current) return;
          lastSeen.current = ev.n;
          const seen = mapFor(lobbyRef.current.setup);
          if (!mapReady(seen)) return;
          const frame = reader.current.read(ev.f, seen);
          if (frame) onFrameRef.current(frame.view, frame.me, ev.round, ev.a);
        } else if (ev.t === 'sync' && !transport.isHost) {
          // Erst ein vollständiger Stand ersetzt den letzten; halbe Stände bleiben in `partial`.
          if (!partial.current || partial.current.id !== ev.id || partial.current.round !== ev.round) partial.current = { round: ev.round, id: ev.id, parts: Array.from({ length: ev.parts }, () => undefined) };
          const p = partial.current;
          if (ev.part >= 0 && ev.part < p.parts.length) p.parts[ev.part] = ev.text;
          if (p.parts.every((x) => x !== undefined)) save.current = { round: p.round, parts: p.parts as string[] };
        }
      });
      const offHost = transport.onHostChange((_id, host) => {
        leads.current = host;
        setIsHost(host);
        out.current = { lobbyDirty: host, writers: new Map(), lane: new SlowLane() };
        reader.current.reset();
        // Jede Leitung zählt für sich: Sonst verwürfen Gäste nach der Rückkehr der alten Leitung jeden ihrer Rahmen.
        const seen = lastSeen.current;
        lastSeen.current = -1;
        if (!host) {
          hostRef.current = null;
          return;
        }
        // Übernahme: mit dem letzten vollständigen Stand weiterspielen, sonst zurück in die Aufstellung.
        const cur = lobbyRef.current;
        if (cur.phase === 'run' && !hostRef.current) {
          const s = save.current;
          const loaded = s && s.round === cur.round ? RoundHost.load(s.parts) : null;
          if (loaded) {
            loaded.setRoster(cur.roster);
            hostRef.current = loaded;
            frameNo.current = Math.max(frameNo.current, seen + 1000);
          } else setLobby({ ...cur, phase: 'lobby' }, false);
        }
        refreshRoster();
        setLobby(lobbyRef.current);
        setReady(true);
      });
      const offJoin = transport.onPeerJoin((id) => {
        setPeers(transport.peers.length);
        out.current.lobbyDirty = true;
        out.current.writers.delete(id);
      });
      const offLeave = transport.onPeerLeave((id) => {
        setPeers(transport.peers.length);
        out.current.writers.delete(id);
        out.current.lane.forget(id);
      });
      let last: RoomMessage | null = null;
      const sync = () => {
        const room = connection.getState().room;
        if (!room || room === last) return;
        last = room;
        transport.syncRoom(room);
        setPeers(transport.peers.length);
        refreshRoster();
      };
      sync();
      const offConn = connection.subscribe(sync);
      cleanup = () => {
        offConn();
        offEvent();
        offHost();
        offJoin();
        offLeave();
        transport.dispose();
        if (transportRef.current === transport) transportRef.current = null;
      };
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, [connection, you, iceServerUrl, forceFallback, proofRoom, proofToken, setLobby]);

  // Uhr: Zeitgeber statt Bildschleife, damit die Runde der Raumleitung auch im Hintergrund weiterläuft.
  useEffect(() => {
    const dt = 1000 / T.TICK_HZ;
    let last = performance.now();
    let acc = 0;
    let frameAcc = 0;
    let lastSync = 0;
    let lastLobby = 0;
    let lastInput = 0;
    let inputNo = 0;
    let syncNo = 0;
    let lastHeld = '';
    let lastRetry = 0;
    let writersRound = -1;
    const meter = new ServerMeter();
    let outbox: Extract<Wire, { t: 'sync' }>[] = [];
    let lastPart = 0;
    let fallbackAcc = 0;
    let pending: OneShot = {};
    const run = () => {
      const now = performance.now();
      const gone = Math.min(1500, now - last);
      last = now;
      const t = transportRef.current;
      const round = lobbyRef.current.round;
      if (online && !t?.isHost) {
        // Gast: Eingaben gesammelt und höchstens zehnmal je Sekunde an die Raumleitung.
        if (!t?.hostMemberId || lobbyRef.current.phase !== 'run' || now - lastInput < INPUT_EVERY_MS) return;
        const { held, one } = takeRef.current();
        pending = { ...pending, ...one };
        const text = JSON.stringify(held);
        if (text === lastHeld && Object.keys(pending).length === 0 && now - lastInput < INPUT_IDLE_MS) return;
        lastInput = now;
        lastHeld = text;
        inputNo += 1;
        onSentRef.current?.(inputNo);
        t.sendEventTo(t.hostMemberId, { t: 'in', round, n: inputNo, h: held, ...(Object.keys(pending).length ? { o: pending } : {}) });
        pending = {};
        return;
      }
      const direct = new Set<string>();
      const slow: string[] = [];
      for (const p of t?.getPeerStatuses() ?? []) {
        if (p.mode === 'webrtc') direct.add(p.memberId);
        else slow.push(p.memberId);
      }
      if (t && now - lastRetry > 1000) {
        lastRetry = now;
        t.retryStalled();
      }
      // Reihenfolge nach Wichtigkeit: Aufstellung, Übergabe-Stand, Rahmen. Der Zähler deckt alle drei Wege über den Raum-Server.
      if (t && (now - lastLobby > LOBBY_EVERY_MS || (out.current.lobbyDirty && now - lastLobby > LOBBY_GAP_MS)) && (slow.length === 0 || meter.take(now))) {
        lastLobby = now;
        out.current.lobbyDirty = false;
        t.sendEvent({ t: 'lobby', lobby: slimLobby(lobbyRef.current) });
      }
      if (t && outbox.length && now - lastPart >= SYNC_PART_MS) {
        const heirs = heirsOf((connection?.getState().room?.members ?? []).map((m) => m.id).filter((id) => direct.has(id) || slow.includes(id)));
        const viaServer = heirs.filter((id) => !direct.has(id)).slice(0, SLOW_HEIRS);
        if (viaServer.length === 0 || (now - lastPart >= SYNC_PART_SLOW_MS && meter.take(now, viaServer.length))) {
          lastPart = now;
          const part = outbox.shift()!;
          if (part.round === round) for (const id of heirs) if (direct.has(id) || viaServer.includes(id)) t.sendEventTo(id, part);
        }
      }
      const host = hostRef.current;
      if (!host || lobbyRef.current.phase !== 'run') return;
      const self = online ? (you ?? '') : LOCAL_ID;
      let stepped = false;
      if (!(paused.current && !online)) {
        acc += gone;
        while (acc >= dt) {
          acc -= dt;
          const { held, one } = takeRef.current();
          host.input(self, held, one);
          try {
            host.step();
          } catch (error) {
            // Ein Stand, mit dem sich nicht rechnen lässt, führt zurück in die Aufstellung.
            console.error(error);
            hostRef.current = null;
            setLobby({ ...lobbyRef.current, phase: 'lobby' });
            return;
          }
          stepped = true;
        }
      }
      if (stepped) {
        const own = host.frameFor(self);
        onFrameRef.current(own.view, own.me, round);
      }
      frameAcc += gone;
      const every = 1000 / FRAME_HZ;
      if (!t || frameAcc < every) return;
      frameAcc = Math.min(frameAcc - every, every);
      const n = (frameNo.current += 1);
      const { writers, lane } = out.current;
      if (round !== writersRound) {
        writersRound = round;
        writers.clear();
      }
      const send = (id: string) => {
        const f = host.frameFor(id);
        let writer = writers.get(id);
        if (!writer) writers.set(id, (writer = new FrameWriter(writers.size)));
        const a = host.ackOf(id);
        t.sendEventTo(id, { t: 'frame', round, n, f: writer.write(f.view, f.me), ...(a ? { a } : {}) });
      };
      for (const id of direct) if (t.backlog(id) < BACKLOG_BYTES) send(id);
      // Ohne direkte Verbindung über den Raum, die Dringendsten zuerst und nie mehr, als dessen Bremse durchlässt.
      fallbackAcc = Math.min(1.5, fallbackAcc + (SERVER_FRAMES_PER_SECOND * every) / 1000);
      if (slow.length > 0 && fallbackAcc >= 1 && meter.take(now, 1, SERVER_FRAMES_PER_SECOND)) {
        fallbackAcc -= 1;
        const id = lane.next(slow, now, (m) => host.urgency(m));
        if (id) send(id);
      }
      if (now - lastSync > SYNC_EVERY_MS && outbox.length === 0 && t.peers.length > 0) {
        lastSync = now;
        syncNo += 1;
        const parts = host.save();
        outbox = parts.map((text, part) => ({ t: 'sync', round, id: syncNo, part, parts: parts.length, text }));
      }
    };
    const id = window.setInterval(run, 33);
    return () => window.clearInterval(id);
  }, [online, you, connection]);

  const setSetup = useCallback(
    (setup: RoundSetup) => {
      if (leads.current) setLobby({ ...lobbyRef.current, setup });
    },
    [setLobby],
  );
  const start = useCallback(() => {
    if (!leads.current) return;
    const cur = lobbyRef.current;
    if (!mapReady(mapFor(cur.setup))) return;
    const seed = newSeed();
    const next: LobbyState = { ...cur, phase: 'run', round: cur.round + 1, seed };
    hostRef.current = RoundHost.create(next.setup, next.roster, seed);
    save.current = null;
    paused.current = false;
    setLobby(next);
  }, [setLobby]);
  const toLobby = useCallback(() => {
    if (!leads.current) return;
    hostRef.current = null;
    setLobby({ ...lobbyRef.current, phase: 'lobby' });
  }, [setLobby]);
  const setPaused = useCallback((on: boolean) => {
    paused.current = on;
  }, []);

  return useMemo(() => ({ lobby, me, online, isHost, ready, mapState, peers, hostRef, setSetup, start, toLobby, setPaused }), [lobby, me, online, isHost, ready, mapState, peers, setSetup, start, toLobby, setPaused]);
}
