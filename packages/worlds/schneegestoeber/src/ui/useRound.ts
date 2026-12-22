import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import { MeshHostTransport, type WorldRoomBridge } from '@brett-und-blatt/welt3d';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import { DEFAULT_SETUP, FRAME_HZ, LOCAL_ID, NET_SLOTS, RoundHost, acceptWire, packView, unpackView, type Held, type LobbyState, type OneShot, type RosterEntry, type RoundSetup, type Wire } from '../net';
import { mapById } from '../karten';
import * as T from '../tuning';
import type { SquadView } from '../view';
import { loadMap, mapReady } from './laden';

/*
 * Verbindung der Runde: nur die Raumleitung rechnet (`RoundHost`), die übrigen schicken Eingaben und bekommen die Sicht
 * ihres Squads. Aufbau nach `useMatch` der Strategie-Spiele; allein läuft alles auf dem eigenen Gerät.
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
  forceFallback: boolean;
  localName: string;
  figure: string | undefined;
  /** Eingaben seit dem letzten Aufruf (gehaltene und einmalige). */
  takeInput: () => { held: Held; one: OneShot | undefined };
  onFrame: (view: SquadView, me: number, round: number) => void;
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

const newSeed = (): string => Math.floor(Math.random() * 1e9).toString(36);
/** Rahmen über den Raum-Server: höchstens so viele je Sekunde an alle zusammen (der Raum lässt 10 Ereignisse durch). */
const FALLBACK_PER_SECOND = 6;
const SYNC_EVERY_MS = 5000;
/** Der Übergabe-Stand hat mehrere Teile; sie gehen einzeln hinaus, damit die Raumbremse keinen verschluckt. */
const SYNC_PART_MS = 400;
const LOBBY_EVERY_MS = 3000;
const INPUT_EVERY_MS = 100;

export function useRound(input: RoundInput): Round {
  const { connection, iceServerUrl, forceFallback, localName, figure } = input;
  const online = Boolean(connection);
  const you = input.roomState?.you ?? null;
  const me = online ? (you ?? '') : LOCAL_ID;
  const [lobby, setLobbyState] = useState<LobbyState>(() => ({
    phase: 'lobby',
    round: 0,
    setup: DEFAULT_SETUP,
    seed: newSeed(),
    roster: online ? [] : [{ id: LOCAL_ID, name: localName, ...(figure ? { figure } : {}) }],
  }));
  const lobbyRef = useRef(lobby);
  const [isHost, setIsHost] = useState(!online);
  const [ready, setReady] = useState(!online);
  const map = mapById(lobby.setup.map)!;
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
  const frameNo = useRef(0);
  const lastSeen = useRef(-1);
  const save = useRef<{ round: number; parts: string[] } | null>(null);
  const partial = useRef<{ round: number; id: number; parts: (string | undefined)[] } | null>(null);

  const setLobby = useCallback((next: LobbyState, tell = true) => {
    lobbyRef.current = next;
    setLobbyState(next);
    const t = transportRef.current;
    if (tell && t?.isHost) t.sendEvent({ t: 'lobby', lobby: next });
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
      const transport = new MeshHostTransport<Wire, null>({ bridge, localMemberId: you, serverUrl: iceServerUrl, forceFallback, eventFilter: (from, ev, hostId) => acceptWire(from, ev, hostId) });
      transportRef.current = transport;
      const refreshRoster = () => {
        if (!transport.isHost) return;
        const room = connection.getState().room;
        if (!room) return;
        const roster: RosterEntry[] = room.members
          .filter((m) => m.connected && (m.id === you || Boolean(m.world)))
          .slice(0, NET_SLOTS)
          .map((m) => ({ id: m.id, name: m.name.slice(0, 64), ...(m.figure && m.figure.length <= 320 ? { figure: m.figure } : {}) }));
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
          if (ev.lobby.round !== lobbyRef.current.round || ev.lobby.phase !== lobbyRef.current.phase) lastSeen.current = -1;
          setLobby(ev.lobby, false);
          setReady(true);
        } else if (ev.t === 'in') {
          if (transport.isHost && ev.round === lobbyRef.current.round) hostRef.current?.input(from, ev.h, ev.o);
        } else if (ev.t === 'frame') {
          if (transport.isHost || ev.round !== lobbyRef.current.round || ev.n <= lastSeen.current) return;
          lastSeen.current = ev.n;
          const seen = mapById(lobbyRef.current.setup.map)!;
          if (!mapReady(seen)) return;
          const frame = unpackView(ev.f, seen);
          if (frame) onFrameRef.current(frame.view, frame.me, ev.round);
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
            frameNo.current = Math.max(frameNo.current, lastSeen.current + 1000);
          } else setLobby({ ...cur, phase: 'lobby' }, false);
        }
        refreshRoster();
        setLobby(lobbyRef.current);
        setReady(true);
      });
      const offJoin = transport.onPeerJoin(() => {
        setPeers(transport.peers.length);
        if (transport.isHost) transport.sendEvent({ t: 'lobby', lobby: lobbyRef.current });
      });
      const offLeave = transport.onPeerLeave(() => setPeers(transport.peers.length));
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
  }, [connection, you, iceServerUrl, forceFallback, setLobby]);

  // Uhr: Zeitgeber statt Bildschleife, damit die Runde der Raumleitung auch im Hintergrund weiterläuft.
  useEffect(() => {
    const dt = 1000 / T.TICK_HZ;
    let last = performance.now();
    let acc = 0;
    let frameAcc = 0;
    let lastSync = 0;
    let lastLobby = 0;
    let lastInput = 0;
    let syncNo = 0;
    let outbox: Extract<Wire, { t: 'sync' }>[] = [];
    let lastPart = 0;
    let fallbackAcc = 0;
    let turn = 0;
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
        lastInput = now;
        const { held, one } = takeRef.current();
        pending = { ...pending, ...one };
        t.sendEventTo(t.hostMemberId, { t: 'in', round, h: held, ...(Object.keys(pending).length ? { o: pending } : {}) });
        pending = {};
        return;
      }
      if (t && now - lastLobby > LOBBY_EVERY_MS) {
        lastLobby = now;
        t.sendEvent({ t: 'lobby', lobby: lobbyRef.current });
      }
      if (t && outbox.length && now - lastPart >= SYNC_PART_MS) {
        lastPart = now;
        const part = outbox.shift()!;
        if (part.round === round) t.sendEvent(part);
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
          host.step();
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
      const send = (id: string) => {
        const f = host.frameFor(id);
        t.sendEventTo(id, { t: 'frame', round, n, f: packView(f.view, f.me) });
      };
      const slow: string[] = [];
      for (const p of t.getPeerStatuses()) {
        if (p.mode === 'webrtc') send(p.memberId);
        else slow.push(p.memberId);
      }
      // Ohne direkte Verbindung reihum über den Raum, damit dessen Bremse nie greift.
      fallbackAcc = Math.min(2, fallbackAcc + (FALLBACK_PER_SECOND * every) / 1000);
      while (slow.length > 0 && fallbackAcc >= 1) {
        fallbackAcc -= 1;
        send(slow[turn % slow.length]!);
        turn += 1;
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
  }, [online, you]);

  const setSetup = useCallback(
    (setup: RoundSetup) => {
      if (leads.current) setLobby({ ...lobbyRef.current, setup });
    },
    [setLobby],
  );
  const start = useCallback(() => {
    if (!leads.current) return;
    const cur = lobbyRef.current;
    if (!mapReady(mapById(cur.setup.map)!)) return;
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
