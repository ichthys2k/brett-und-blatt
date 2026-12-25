import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import { MeshHostTransport, type WorldRoomBridge } from '@brett-und-blatt/welt3d';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { LOCAL_ID, acceptMatchWire, moveToTeam, namesFromRoom, sameRoster, syncRoster, type LobbyState, type MatchWire, type RosterEntry, type StratGame } from '../light';

/*
 * Runde der Strategie-Spiele: Aufstellung, Uhr des Hosts und Netz. Allein rechnet das eigene Gerät; online rechnet nur die
 * Raumleitung, alle anderen schicken Befehle und bekommen Rahmen mit der Sicht ihres Teams. Auch der Host zeigt sich
 * selbst nur seinen Rahmen, damit niemand mehr sieht als sein Team.
 */

export interface MatchConnection {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
}

export interface MatchRoomInfo {
  status: string;
  you: string | null;
  room: RoomMessage | null;
}

export interface MatchInput<S, C, F, O> {
  game: StratGame<S, C, F, O>;
  /** Eigener Name im Einzelspiel. */
  localName?: string;
  connection?: MatchConnection | null;
  roomState?: MatchRoomInfo | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  /** Neuer Rahmen (eigene Sicht); läuft außerhalb von React, höchstens `frameHz` mal je Sekunde. */
  onFrame: (frame: F, now: number, round: number) => void;
}

export interface Match<S, C, O> {
  lobby: LobbyState<O>;
  /** Eigene Kennung: Mitglied im Raum bzw. `ich`. */
  me: string;
  online: boolean;
  isHost: boolean;
  /** Verbunden und Aufstellung bekannt. */
  ready: boolean;
  peers: number;
  /** Stand des Hosts (nur für Vorhersage im Einzelspiel und Proben); bei Gästen `null`. */
  stateRef: RefObject<S | null>;
  command: (c: C) => void;
  setOptions: (o: O) => void;
  wish: (w: { team?: 1 | 2; pick?: string }) => void;
  start: () => void;
  toLobby: () => void;
  /** Einzelspiel anhalten; online ohne Wirkung. */
  paused: boolean;
  setPaused: (on: boolean) => void;
}

const newSeed = (): string => Math.floor(Math.random() * 1e9).toString(36);
/** Rahmen über den Raum-Server: höchstens so viele je Sekunde an alle zusammen (der Raum lässt 10 Ereignisse durch). */
const FALLBACK_PER_SECOND = 7;
const SYNC_EVERY_MS = 4000;
const LOBBY_EVERY_MS = 3000;

export function useMatch<S, C, F, O>({ game, localName = 'Du', connection = null, roomState = null, iceServerUrl = null, forceFallback = false, onFrame }: MatchInput<S, C, F, O>): Match<S, C, O> {
  type Wire = MatchWire<C, F, O>;
  const online = Boolean(connection);
  const you = roomState?.you ?? null;
  const me = online ? (you ?? '') : LOCAL_ID;
  const [lobby, setLobbyState] = useState<LobbyState<O>>(() => ({
    phase: 'lobby',
    round: 0,
    options: game.defaultOptions,
    seed: newSeed(),
    roster: online ? [] : [{ id: LOCAL_ID, name: localName, team: 1, pick: '' }],
  }));
  const lobbyRef = useRef(lobby);
  const [isHost, setIsHost] = useState(!online);
  const [ready, setReady] = useState(!online);
  const [peers, setPeers] = useState(0);
  const [paused, setPausedState] = useState(false);
  const pausedRef = useRef(false);
  const stateRef = useRef<S | null>(null);
  const saveRef = useRef<{ round: number; save: unknown } | null>(null);
  const transportRef = useRef<MeshHostTransport<Wire, null> | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const frameNo = useRef(0);
  const lastFrameSeen = useRef(-1);
  const hostRef = useRef(!online);

  const setLobby = useCallback((next: LobbyState<O>, tell = true) => {
    lobbyRef.current = next;
    setLobbyState(next);
    const t = transportRef.current;
    if (tell && t?.isHost) t.sendEvent({ t: 'lobby', lobby: next });
  }, []);

  const applyWish = useCallback(
    (from: string, w: { team?: 1 | 2; pick?: string }) => {
      const cur = lobbyRef.current;
      if (cur.phase !== 'lobby') return;
      let roster: RosterEntry[] = cur.roster;
      if (w.team) roster = moveToTeam(roster, from, w.team, game.perTeam);
      if (w.pick !== undefined) {
        const mine = roster.find((r) => r.id === from);
        // Eine Wahl gibt es je Team nur einmal; leer heißt „noch offen“.
        if (mine && (w.pick === '' || !roster.some((r) => r.id !== from && r.team === mine.team && r.pick === w.pick))) {
          roster = roster.map((r) => (r.id === from ? { ...r, pick: w.pick! } : r));
        }
      }
      if (!sameRoster(roster, cur.roster)) setLobby({ ...cur, roster });
    },
    [game, setLobby],
  );

  // Verbindung zum Raum.
  useEffect(() => {
    if (!connection || !you) return undefined;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    hostRef.current = false;
    setIsHost(false);
    setReady(false);
    // `<StrictMode>` mountet doppelt: ein 0-ms-Timer schützt den ersten WebRTC-Aufbau (wie in den anderen Welten).
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (h) => connection.onRtc((m) => h({ from: m.from, signal: m.signal })),
        onWorldPose: (h) => connection.onWorldPose((m) => h({ from: m.from, packet: m.packet })),
        onWorldEvent: (h) => connection.onWorldEvent((m) => h({ from: m.from, payload: m.payload })),
      };
      const transport = new MeshHostTransport<Wire, null>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        forceFallback: Boolean(forceFallback),
        eventFilter: (from, ev, hostId) => acceptMatchWire(game, from, ev, hostId),
      });
      transportRef.current = transport;
      const refreshRoster = () => {
        if (!transport.isHost) return;
        const room = connection.getState().room;
        if (!room) return;
        const present = room.members.filter((m) => m.connected && (m.id === you || Boolean(m.world))).map((m) => ({ id: m.id, name: m.name }));
        const cur = lobbyRef.current;
        const roster = syncRoster(cur.roster, present, game.perTeam);
        if (sameRoster(roster, cur.roster)) return;
        setLobby({ ...cur, roster });
        if (cur.phase === 'run' && stateRef.current) game.setRoster(stateRef.current, roster);
      };
      const offEvent = transport.onEvent((from, ev) => {
        if (ev.t === 'lobby') {
          if (transport.isHost) return;
          const before = lobbyRef.current;
          if (ev.lobby.round !== before.round || ev.lobby.phase !== before.phase) lastFrameSeen.current = -1;
          setLobby({ ...ev.lobby, roster: namesFromRoom(ev.lobby.roster, connection.getState().room?.members ?? []) }, false);
          setReady(true);
        } else if (ev.t === 'wunsch') {
          if (transport.isHost) applyWish(from, { ...(ev.team ? { team: ev.team } : {}), ...(ev.pick !== undefined ? { pick: ev.pick } : {}) });
        } else if (ev.t === 'befehl') {
          const s = stateRef.current;
          if (transport.isHost && s && ev.round === lobbyRef.current.round) game.command(s, from, ev.c);
        } else if (ev.t === 'rahmen') {
          if (transport.isHost || ev.round !== lobbyRef.current.round || ev.n <= lastFrameSeen.current) return;
          lastFrameSeen.current = ev.n;
          onFrameRef.current(ev.f, performance.now(), ev.round);
        } else if (ev.t === 'sync' && !transport.isHost) saveRef.current = { round: ev.round, save: ev.save };
      });
      const offHost = transport.onHostChange((_id, host) => {
        hostRef.current = host;
        setIsHost(host);
        // Jede Leitung zählt ihre Rahmen für sich: Nach einem Wechsel gilt die Nummer der neuen Leitung.
        const seen = lastFrameSeen.current;
        lastFrameSeen.current = -1;
        if (!host) {
          stateRef.current = null;
          return;
        }
        // Übernahme: mit dem letzten Stand weiterspielen, sonst zurück in die Aufstellung.
        const cur = lobbyRef.current;
        const saved = saveRef.current;
        if (cur.phase === 'run' && !stateRef.current) {
          const state = saved && saved.round === cur.round ? game.load(saved.save, cur.roster) : null;
          if (state) {
            stateRef.current = state;
            frameNo.current = Math.max(frameNo.current, seen + 1000);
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
  }, [connection, you, iceServerUrl, forceFallback, game, setLobby, applyWish]);

  // Uhr des Hosts. Ein Zeitgeber statt der Bildschleife: Er läuft auch im Hintergrund weiter (dort einmal je Sekunde, mit Aufholen).
  useEffect(() => {
    const dt = 1 / game.tickHz;
    let last = performance.now();
    let acc = 0;
    let frameAcc = 0;
    let lastSync = 0;
    let lastLobby = 0;
    let turn = 0;
    // Eigene Rahmennummer je langsamer Verbindung: Spiele schicken große Raster in Teilen nach dieser Nummer.
    const slowNo = new Map<string, number>();
    let fallbackAcc = 0;
    const run = () => {
      const now = performance.now();
      const gone = Math.min(1.5, (now - last) / 1000);
      last = now;
      const t = transportRef.current;
      if (online && !t?.isHost) return;
      if (t && now - lastLobby > LOBBY_EVERY_MS) {
        lastLobby = now;
        t.sendEvent({ t: 'lobby', lobby: lobbyRef.current });
      }
      const s = stateRef.current;
      if (!s || lobbyRef.current.phase !== 'run') return;
      if (!(pausedRef.current && !online)) {
        acc += gone;
        while (acc >= dt) {
          acc -= dt;
          if (!game.isOver(s)) game.tick(s, dt);
        }
      }
      frameAcc += gone;
      const every = 1 / game.frameHz;
      if (frameAcc < every) return;
      frameAcc = Math.min(frameAcc - every, every);
      const n = (frameNo.current += 1);
      const round = lobbyRef.current.round;
      onFrameRef.current(game.frame(s, online ? (you ?? '') : LOCAL_ID, n), now, round);
      if (!t) return;
      const slow: string[] = [];
      for (const p of t.getPeerStatuses()) {
        if (p.mode === 'webrtc') t.sendEventTo(p.memberId, { t: 'rahmen', round, n, f: game.frame(s, p.memberId, n) });
        else slow.push(p.memberId);
      }
      // Ohne direkte Verbindung reihum über den Raum, damit dessen Bremse nie greift.
      fallbackAcc = Math.min(2, fallbackAcc + FALLBACK_PER_SECOND * every);
      while (slow.length > 0 && fallbackAcc >= 1) {
        fallbackAcc -= 1;
        const id = slow[turn % slow.length]!;
        turn += 1;
        const own = (slowNo.get(id) ?? 0) + 1;
        slowNo.set(id, own);
        t.sendEventTo(id, { t: 'rahmen', round, n, f: game.frame(s, id, own) });
      }
      if (now - lastSync > SYNC_EVERY_MS && t.peers.length > 0) {
        lastSync = now;
        t.sendEvent({ t: 'sync', round, save: game.save(s) });
      }
    };
    const id = window.setInterval(run, Math.max(16, Math.floor(1000 / game.tickHz / 1.5)));
    return () => window.clearInterval(id);
  }, [game, online, you]);

  const command = useCallback(
    (c: C) => {
      const s = stateRef.current;
      if (s) game.command(s, online ? (you ?? '') : LOCAL_ID, c);
      else {
        const t = transportRef.current;
        if (t && !t.isHost && t.hostMemberId) t.sendEventTo(t.hostMemberId, { t: 'befehl', round: lobbyRef.current.round, c });
      }
    },
    [game, online, you],
  );
  const wish = useCallback(
    (w: { team?: 1 | 2; pick?: string }) => {
      if (hostRef.current) applyWish(online ? (you ?? '') : LOCAL_ID, w);
      else {
        const t = transportRef.current;
        if (t?.hostMemberId) t.sendEventTo(t.hostMemberId, { t: 'wunsch', ...w });
      }
    },
    [applyWish, online, you],
  );
  const setOptions = useCallback(
    (options: O) => {
      if (hostRef.current) setLobby({ ...lobbyRef.current, options });
    },
    [setLobby],
  );
  const start = useCallback(() => {
    if (!hostRef.current) return;
    const cur = lobbyRef.current;
    const seed = newSeed();
    const next: LobbyState<O> = { ...cur, phase: 'run', round: cur.round + 1, seed };
    stateRef.current = game.create(next.options, next.roster, seed);
    saveRef.current = null;
    pausedRef.current = false;
    setPausedState(false);
    setLobby(next);
  }, [game, setLobby]);
  const toLobby = useCallback(() => {
    if (!hostRef.current) return;
    stateRef.current = null;
    setLobby({ ...lobbyRef.current, phase: 'lobby' });
  }, [setLobby]);
  const setPaused = useCallback((on: boolean) => {
    pausedRef.current = on;
    setPausedState(on);
  }, []);

  return useMemo(
    () => ({ lobby, me, online, isHost, ready, peers, stateRef, command, setOptions, wish, start, toLobby, paused, setPaused }),
    [lobby, me, online, isHost, ready, peers, command, setOptions, wish, start, toLobby, paused, setPaused],
  );
}
