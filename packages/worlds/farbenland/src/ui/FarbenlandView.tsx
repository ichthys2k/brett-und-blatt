import { useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { ResultCard, modalOpen, useStratForm, type PeopleBandProps, type WorldMenuItem, type WorldMenuSection } from '@brett-und-blatt/hud';
import { dismissAlert, expireAlerts, pushAlert, type AlertTone, type DeckCommand, type HudAlert } from '@brett-und-blatt/hud/light';
import { BOT_LEVELS, BOT_LEVEL_NAMES, TEAM_INFO, TEAM_PHRASES, busiestSpot, type PingKind } from '@brett-und-blatt/strategie/light';
import { StratStage, type StageApi } from '@brett-und-blatt/strategie/stage';
import { InputLayer, LobbyOption, MatchLobby, PadControls, useMatch, type MatchConnection, type MatchRoomInfo } from '@brett-und-blatt/strategie/ui';
import type { SoundName } from '@brett-und-blatt/ui';
import type { WorldContext, WorldRunHooks } from '@brett-und-blatt/welt3d/light';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FARBENLAND_HUD, LAND_ACTIONS, LAND_CIRCLE } from '../hud';
import { meta } from '../meta';
import { BUILDINGS, LAND_ACTOR_KINDS, LAND_FX, LAND_NEWS, MAP_SIZE, MILL, createLand, landGame, landNews, snapBuilding, type LandFrame, type LandOptions, type LandTheme } from '../rules';
import { GameHud } from './GameHud';
import { LandActions, type ActionHooks } from './actions';
import { demoOf } from './demo';
import { unitOf } from './kinds';
import { ABILITY, readyFor } from './orders';
import { sceneryOf } from './scenery';
import { LandSession } from './session';
import { useTips } from './tips';
import './farbenland.css';
import { announce } from '@brett-und-blatt/ui/announcer';

export interface FarbenlandViewProps extends WorldRunHooks {
  code?: string;
  roomState?: MatchRoomInfo | null;
  connection?: MatchConnection | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  people?: PeopleBandProps;
  menuExtra?: WorldMenuItem[];
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName, opts?: { volume?: number }) => void;
  onGameEvent?: (name: string) => void;
  overlayOpen?: boolean;
}

const LANDS: readonly { value: LandTheme; label: string; hint: string }[] = [
  { value: 'wiese', label: 'Wiese', hint: 'Offenes Land mit einem See in der Mitte.' },
  { value: 'herbst', label: 'Herbstwald', hint: 'Ein Fluss trennt die Häuser, nur wenige Übergänge führen hinüber.' },
  { value: 'strand', label: 'Strand', hint: 'Lagunen und schmale Wege: Springer kürzen ab.' },
];
const LEVEL_HINTS = { leicht: 'Die Bots lassen sich viel Zeit.', mittel: 'Die Bots spielen ordentlich mit.', schwer: 'Die Bots bauen schnell und färben überall.' } as const;
const EDGE_KEY = 'brett-und-blatt:farbenland-rand';
const START_DIST = 27;
/** Knöpfe fürs Steuerkreuz. */
const PAD_BUTTONS = '.hud-deck-grid button, .hud-prodqueue button, .hud-ctrlgroups button, .fbl-overview button, .hud-units button, .fbl-touch button, .fbl-quick button, .fbl-banner button, .hud-alert button';
/** Meldungen ohne sinnvollen Ort. */
const NO_PLACE = new Set<number>([LAND_NEWS.minute, LAND_NEWS.vorsprung, LAND_NEWS.vorrat, LAND_NEWS.plaetze]);

/** Tasten der Kamera. */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const readFlag = (key: string, or: boolean): boolean => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? or : v === '1';
  } catch {
    return or;
  }
};
const coarse = (): boolean => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function FarbenlandView(props: FarbenlandViewProps) {
  const { code, roomState = null, connection = null, iceServerUrl = null, forceFallback = false, onBack, onSound, overlayOpen = false } = props;
  const online = Boolean(code) && Boolean(connection);
  const shell = useRef<HTMLDivElement>(null);
  useVollbildMaus(shell, { fangErlaubt: false });
  const form = useStratForm(shell);
  const phone = form !== 'desktop';
  const [touch, setTouch] = useState(coarse);
  const session = useMemo(() => new LandSession(), []);
  useEffect(() => () => session.dispose(), [session]);

  const match = useMatch({
    game: landGame,
    connection: online ? connection : null,
    roomState: online ? roomState : null,
    iceServerUrl,
    forceFallback,
    onFrame: useCallback(
      (f: LandFrame, now: number, round: number) => {
        // Rahmen der neuen Runde erst annehmen, wenn die Ansicht die Karte dazu hat.
        if (round === session.round) session.apply(f, now);
      },
      [session],
    ),
  });
  const { lobby } = match;
  const running = lobby.phase === 'run';
  const land = useMemo(() => createLand(lobby.options.land, lobby.seed), [lobby.options.land, lobby.seed]);
  const scenery = useMemo(() => sceneryOf(land), [land]);
  const demo = useMemo(() => demoOf(land), [land]);

  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);

  /* ---------- Klang ---------- */
  const heard = useRef(new Map<string, number>());
  const soundRef = useRef(onSound);
  soundRef.current = onSound;
  const sound = useCallback((name: SoundName, volume = 0.5, gap = 220) => {
    const now = performance.now();
    if (now - (heard.current.get(name) ?? -1e9) < gap || now - (heard.current.get('*') ?? -1e9) < 60) return;
    heard.current.set(name, now);
    heard.current.set('*', now);
    soundRef.current?.(name, { volume });
  }, []);

  /* ---------- Meldungen ---------- */
  const [alerts, setAlerts] = useState<readonly HudAlert[]>([]);
  const serial = useRef(0);
  /** Orte der letzten Meldungen, neueste zuerst (Leertaste springt der Reihe nach). */
  const places = useRef<{ list: { x: number; z: number }[]; at: number; ms: number }>({ list: [], at: 0, ms: 0 });
  const alert = useCallback(
    (a: { text: string; tone: AlertTone; kind?: string; at?: { x: number; z: number }; ttlMs?: number; cooldownMs?: number }) => {
      if (!a.text) return;
      const id = `m${(serial.current += 1)}`;
      const at = a.at;
      if (at) places.current = { list: [at, ...places.current.list].slice(0, 5), at: 0, ms: performance.now() };
      setAlerts((list) =>
        pushAlert(
          list,
          { id, text: a.text, tone: a.tone, kind: a.kind ?? a.text, ttlMs: a.ttlMs ?? 5500, cooldownMs: a.cooldownMs ?? 6000, ...(at ? { onGo: () => session.api.current?.focus(at.x, at.z, { glide: true }) } : {}) },
          performance.now(),
        ),
      );
    },
    [session],
  );
  useEffect(() => {
    const t = window.setInterval(() => setAlerts((l) => expireAlerts(l, performance.now())), 500);
    return () => window.clearInterval(t);
  }, []);

  /* ---------- Handlungen ---------- */
  const tips = useTips();
  const [shaking, setShaking] = useState(false);
  const shakeTimer = useRef(0);
  const [wheel, setWheel] = useState(false);
  const [bigMap, setBigMap] = useState(false);
  const [storing, setStoring] = useState(false);
  const [lasso, setLasso] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [padUsed, setPadUsed] = useState(false);
  const [edgePan, setEdgePan] = useState(() => readFlag(EDGE_KEY, true));
  const [closedResult, setClosedResult] = useState(false);
  const wheelAt = useRef<{ x: number; z: number } | null>(null);

  const shake = useCallback(() => {
    window.clearTimeout(shakeTimer.current);
    setShaking(true);
    shakeTimer.current = window.setTimeout(() => setShaking(false), 420);
  }, []);
  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);

  const openPhrases = useCallback(() => {
    wheelAt.current = null;
    setBigMap(false);
    setWheel(true);
  }, []);
  const hooks: ActionHooks = {
    send: match.command,
    sound,
    say: (text, tone = 'info') => alert({ text, tone, ttlMs: 3200, cooldownMs: 1500 }),
    shake,
    tip: tips.done,
    openMap: () => {
      setWheel(false);
      setBigMap(true);
    },
    openPhrases,
  };
  const actions = useMemo(() => new LandActions(session, land, hooks), [session]);
  actions.land = land;
  actions.hooks = hooks;

  session.onNews = (row) => {
    const news = landNews(row, session.team);
    const at = { x: news.x, z: news.z };
    const placed = (at.x !== 0 || at.z !== 0) && !NO_PLACE.has(row[1] ?? -1);
    switch (row[1]) {
      case LAND_NEWS.figur:
        sound('stein-setzen', 0.3);
        return;
      case LAND_NEWS.figuren:
      case LAND_NEWS.gebaeude:
      case LAND_NEWS.verloren:
        sound('ansage-glocke', 0.45, 4000);
        break;
      case LAND_NEWS.gewonnen:
        sound('punkte-sammeln', 0.55);
        break;
      case LAND_NEWS.gebaut:
        sound('basteln-fertig', 0.5);
        break;
      case LAND_NEWS.besser:
        sound('stapel-fertig', 0.55);
        break;
      case LAND_NEWS.minute:
      case LAND_NEWS.vorsprung:
        sound('zeit-knapp', 0.5);
        announce(row[1] === LAND_NEWS.minute ? 'minute' : 'flaecheFast');
        break;
      case LAND_NEWS.vorrat:
      case LAND_NEWS.plaetze:
        shake();
        sound('kenney-hud-geht-nicht', 0.35);
        break;
      default:
        break;
    }
    alert({ text: news.text, tone: news.tone, kind: `n${row[1]}-${row[4] ?? 0}`, ...(placed ? { at } : {}) });
  };
  const nameAt = (seat: number | undefined): string => {
    const who = lobby.roster[seat ?? -1];
    return who ? (who.id === match.me ? 'Du' : who.name) : 'Team';
  };
  session.onPhrase = (row) => {
    alert({ text: `${nameAt(row[2])}: ${TEAM_PHRASES[row[1] ?? 0] ?? ''}`, tone: 'info', kind: `satz-${row[0]}` });
    sound('schnellnachricht', 0.4);
  };
  session.onPing = (ping, row) => {
    sound('zug-hinweis', 0.5);
    if (online && lobby.roster[row[4] ?? -1]?.id !== match.me) alert({ text: `${nameAt(row[4])} zeigt auf eine Stelle.`, tone: 'info', kind: `zeichen-${row[4]}`, at: { x: ping.x, z: ping.z } });
    else places.current = { list: [{ x: ping.x, z: ping.z }, ...places.current.list].slice(0, 5), at: 0, ms: performance.now() };
  };
  session.onFx = (fx, x, z) => {
    const cam = session.api.current?.camera();
    if (!cam || Math.hypot(cam.x - x, cam.z - z) > cam.dist) return;
    if (fx === LAND_FX.platsch) sound('wasser-platschen', 0.16, 700);
    else if (fx === LAND_FX.regen) sound('wetter-regen', 0.4, 3000);
    else if (fx === LAND_FX.sprung) sound('parcours-stups', 0.3, 400);
  };

  /* ---------- Runde ---------- */
  const apiRef = useRef<StageApi | null>(null);
  session.api = apiRef;
  const myTeam = lobby.roster.find((r) => r.id === match.me)?.team ?? 1;
  useLayoutEffect(() => {
    if (!running) {
      session.round = -1;
      return;
    }
    session.begin(lobby.round);
    setAlerts([]);
    setWheel(false);
    setBigMap(false);
    setStoring(false);
    setLasso(false);
    setClosedResult(false);
    places.current = { list: [], at: 0, ms: 0 };
    sound('los-pfiff', 0.5);
  }, [running, lobby.round, session, sound]);

  const over = running ? (session.frame?.over ?? null) : null;
  const share = session.frame?.s[session.team - 1] ?? 0;
  const { done: tipDone } = tips;
  // Engpasshinweise: nur aus der Sicht des eigenen Teams, gebremst durch den `Hinter`.
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      const f = session.frame;
      if (!f || f.over) return;
      const hint = session.hinter.next(session.teamStand(), f.t);
      if (hint) alert({ text: hint.text, tone: hint.tone, kind: `engpass-${hint.kind}`, ttlMs: 7000 });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running, session, alert]);
  useEffect(() => {
    if (running && share >= 100) tipDone('flaeche');
  }, [running, share >= 100, tipDone]);
  const { onGameEvent } = props;
  useEffect(() => {
    if (!over) return;
    session.targeting = null;
    session.select([]);
    setAlerts([]);
    session.api.current?.focus(0, 0, { dist: 46, glide: true });
    sound(over.winner === 0 ? 'unentschieden' : over.winner === session.team ? 'sieg' : 'niederlage', 0.7);
    announce(over.winner === 0 ? 'unentschieden' : over.winner === session.team ? 'gewonnen' : 'verloren');
    onGameEvent?.('runde');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over !== null]);

  // Im Einzelspiel hält ein offenes Menü die Runde an.
  const [paused, setPaused] = useState(false);
  const hold = running && !online && (paused || menuOpen || overlayOpen);
  const { setPaused: setMatchPaused } = match;
  useEffect(() => setMatchPaused(hold), [hold, setMatchPaused]);
  useEffect(() => {
    setPaused(false);
  }, [lobby.round, running]);
  useEffect(() => {
    if (online || !running) return undefined;
    const on = () => document.hidden && setPaused(true);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [online, running]);

  /* ---------- Kamera und Zielhilfen je Bild ---------- */
  const held = useRef(new Set<string>());
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const live = running && !over;
  const free = live && !menuOpen && !overlayOpen && !bigMap && !wheel;
  const tickState = useRef({ free, edgePan, phone, touch });
  tickState.current = { free, edgePan, phone, touch };
  const demoTime = useRef(0);
  const runningRef = useRef(running);
  runningRef.current = running;

  const onTick = useCallback(
    (dt: number) => {
      const api = apiRef.current;
      if (!api) return;
      if (!runningRef.current) {
        demoTime.current += dt;
        const a = demoTime.current * 0.05 + 2.4;
        api.focus(Math.cos(a) * 17, Math.sin(a) * 17, { dist: 30 });
        return;
      }
      const cur = tickState.current;
      if (cur.free) {
        let dx = 0;
        let dz = 0;
        for (const k of held.current) {
          dx += ARROWS[k]?.[0] ?? 0;
          dz += ARROWS[k]?.[1] ?? 0;
        }
        const box = shell.current;
        const m = mouse.current;
        if (cur.edgePan && !cur.touch && m && box && document.hasFocus()) {
          if (m.x <= 6) dx -= 1;
          else if (m.x >= box.clientWidth - 7) dx += 1;
          if (m.y <= 6) dz -= 1;
          else if (m.y >= box.clientHeight - 7) dz += 1;
        }
        if (dx || dz) {
          const v = (api.camera().dist * 0.95 * dt) / Math.max(1, Math.hypot(dx, dz));
          api.pan(dx * v, dz * v);
        }
      }
      // Zielhilfen
      const s = session;
      const t = s.targeting;
      const g = s.pointer && !s.pointer.touch ? api.groundAt(s.pointer.x, s.pointer.y) : null;
      const aims: LandSession['live']['aims'] = [];
      if (t?.mode === 'build') {
        if (cur.touch && !s.ghost) {
          const { width, height } = api.size();
          const c = api.groundAt(width / 2, height / 2);
          if (c) {
            s.ghost = actions.freeSpot(t.building, c[0], c[1]);
            // Etwas über die Bildmitte, damit die Knöpfe unten nichts verdecken.
            api.focus(s.ghost.x, s.ghost.z + api.camera().dist * 0.1, { glide: true });
          }
        }
        const at = cur.touch ? s.ghost : g ? { x: g[0], z: g[1] } : null;
        if (at) {
          const [x, z] = snapBuilding(t.building, at.x, at.z);
          const ok = actions.canPlaceAt(t.building, x, z);
          aims.push({ kind: 'ghost', structure: t.building, team: s.team, x, z, cells: BUILDINGS[t.building].cells, ok });
          if (t.building === 'muehle') aims.push({ kind: 'range', x, z, r: MILL.radius });
        }
      } else if (t?.mode === 'ability') {
        const def = ABILITY[t.ability];
        for (const v of readyFor(s, t.ability).slice(0, 6)) aims.push({ kind: 'range', x: v.x, z: v.z, r: def.range });
        if (g) aims.push({ kind: 'circle', x: g[0], z: g[1], r: def.radius, ok: actions.inRange(t.ability, g[0], g[1]) });
      }
      s.live.aims = aims;
    },
    [actions, session],
  );

  /* ---------- Tasten ---------- */
  const keyState = useRef({ live, free, wheel, bigMap, online });
  keyState.current = { live, free, wheel, bigMap, online };
  const jump = useCallback(() => {
    const p = places.current;
    if (p.list.length === 0) return actions.homeView();
    const at = p.list[p.at % p.list.length]!;
    p.at += 1;
    session.api.current?.focus(at.x, at.z, { glide: true });
  }, [actions, session]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') actions.shift = true;
      const k = keyState.current;
      if (!k.live || typing(e.target) || modalOpen() || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (k.wheel) return;
        if (k.bigMap) setBigMap(false);
        else if (!actions.escape()) return;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.code in ARROWS) {
        // Steht der Fokus auf einem Knopf, gehören die Pfeile trotzdem der Kamera.
        held.current.add(e.code);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.altKey) return;
      const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      const run = (fn: () => void) => {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) fn();
      };
      if (digit) return run(() => actions.group(Number(digit[1]) - 1, e.shiftKey));
      switch (e.code) {
        case 'Space':
          return run(jump);
        case 'KeyH':
          return run(() => actions.homeView());
        case 'Period':
          return run(() => actions.nextIdle());
        case 'Tab':
          return run(() => session.cycleSub());
        case 'F2':
          return run(() => actions.selectFighters());
        case 'KeyM':
          return run(() => setBigMap((o) => !o));
        case 'KeyG':
          return run(() => {
            const p = session.pointer;
            const g = p ? session.api.current?.groundAt(p.x, p.y) : null;
            wheelAt.current = g ? { x: g[0], z: g[1] } : null;
            setBigMap(false);
            setWheel((o) => !o);
          });
        case 'KeyP':
          return run(() => !k.online && setPaused((o) => !o));
        default:
          return undefined;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        actions.shift = false;
        // Nach einer Kette mit Umschalt endet der Zielmodus von selbst.
        if (session.targeting && session.targeting.mode !== 'build') session.targeting = null;
        session.publish(true);
      }
      held.current.delete(e.code);
    };
    const blur = () => {
      held.current.clear();
      actions.shift = false;
      mouse.current = null;
    };
    const move = (e: PointerEvent) => {
      const fingers = e.pointerType !== 'mouse';
      if (e.type === 'pointerdown' || !fingers) setTouch(fingers);
      if (e.type === 'pointerdown') setPadUsed(false);
      const r = shell.current?.getBoundingClientRect();
      mouse.current = !fingers && r ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
    };
    const leave = () => {
      mouse.current = null;
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', blur);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', move, true);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [actions, jump, session]);

  /* ---------- Name unter dem Zeiger ---------- */
  const [hover, setHover] = useState<{ x: number; y: number; id: number } | null>(null);
  const hoverText = hover && live && !session.targeting ? actions.describe(hover.id) : '';

  /* ---------- Proben ---------- */
  const probe = useRef({ match, land });
  probe.current = { match, land };
  useEffect(() => {
    const win = window as unknown as { __farbenland?: unknown };
    win.__farbenland = {
      session,
      actions,
      get api() {
        return session.api.current;
      },
      get state() {
        return probe.current.match.stateRef.current;
      },
      get match() {
        return probe.current.match;
      },
      get land() {
        return probe.current.land;
      },
      command: (c: Parameters<typeof match.command>[0]) => probe.current.match.command(c),
      /** Stellt die Uhr des Hosts so, dass noch `seconds` Sekunden bleiben. */
      timeLeft: (seconds: number) => {
        const st = probe.current.match.stateRef.current;
        if (st) st.time = Math.max(st.time, st.len - seconds);
      },
      /** Für Vorschaubilder: Bots übernehmen beide Teams, die Runde läuft `seconds` vor. */
      demo: (seconds: number) => {
        const st = probe.current.match.stateRef.current;
        if (!st) return;
        landGame.setRoster(st, []);
        for (let i = 0; i < seconds * landGame.tickHz && !landGame.isOver(st); i += 1) landGame.tick(st, 1 / landGame.tickHz);
        window.setTimeout(() => {
          const at = busiestSpot(session.book.list);
          if (at) session.api.current?.focus(at[0], at[1], { dist: 24 });
        }, 900);
      },
    };
    return () => {
      delete win.__farbenland;
    };
  }, [actions, session]);
  const tick = session.version;
  useEffect(() => {
    const win = window as unknown as { __worldContext?: WorldContext };
    const cam = session.api.current?.camera() ?? { x: 0, z: 0 };
    const units = session.frame ? session.ownUnits() : [];
    win.__worldContext = {
      worldId: meta.id,
      camera: 'topdown',
      tick: Math.max(0, Math.round((session.frame?.t ?? 0) * landGame.tickHz)),
      player: { pos: [cam.x, 0, cam.z], vel: [0, 0, 0], grounded: true, clip: 'idle', score: share },
      nearbyObjects: units.slice(0, 12).map((v) => ({ id: `${unitOf(v.kind)}-${v.id}`, kind: 'npc', pos: [v.x, 0, v.z], dist: Math.hypot(v.x - cam.x, v.z - cam.z) })),
    };
  }, [tick, session, share]);
  useEffect(
    () => () => {
      delete (window as unknown as { __worldContext?: WorldContext }).__worldContext;
    },
    [],
  );

  /* ---------- Menü ---------- */
  const room: WorldMenuItem[] = !code
    ? [
        ...(props.onCreateRoom ? [{ id: 'create-room', label: props.roomBusy ? 'Erstelle …' : 'Online mit anderen', ...(props.roomBusy ? { disabled: true } : {}), onSelect: props.onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
        ...(props.onJoinRoom ? [{ id: 'join-room', label: 'Tisch beitreten', onSelect: props.onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
      ]
    : [
        { id: 'room-code', label: 'Tischcode', value: code },
        ...(props.onCopyRoom ? [{ id: 'copy-room', label: props.copied ? 'Kopiert!' : 'Link kopieren', onSelect: props.onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' } }] : []),
        ...(props.onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: props.onLeaveRoom, attrs: { 'data-action': 'leave-room' } }] : []),
      ];
  const menuSections: WorldMenuSection[] = [
    {
      id: 'view',
      items: [
        {
          id: 'rand',
          label: 'Kamera am Bildschirmrand schieben',
          hint: 'Mit der Maus am Rand',
          checked: edgePan,
          onToggle: (on) => {
            setEdgePan(on);
            try {
              localStorage.setItem(EDGE_KEY, on ? '1' : '0');
            } catch {
              // gilt dann nur jetzt
            }
          },
        },
        { id: 'tipps', label: 'Anleitung von vorn', hint: 'Zeigt die ersten Schritte noch einmal', onSelect: tips.restart },
        { id: 'bedienung', label: 'Bedienung', content: <KeyHelp first={touch ? 'finger' : padUsed ? 'pad' : 'maus'} /> },
      ],
    },
    { id: 'room', items: room },
    {
      id: 'restart',
      items:
        running && match.isHost
          ? [
              { id: 'neu', label: 'Neue Runde', hint: 'Gleiche Aufstellung, neue Karte', onSelect: match.start, attrs: { 'data-action': 'restart' } },
              { id: 'aufstellung', label: 'Zur Aufstellung', onSelect: match.toLobby, attrs: { 'data-action': 'lobby' } },
            ]
          : [],
    },
    { id: 'world', items: props.menuExtra ?? [] },
  ];

  /* ---------- Ergebnis ---------- */
  const result = over && !closedResult && (() => {
    const [a, b] = session.frame!.s;
    const won = over.winner === session.team;
    const title = over.winner === 0 ? 'Gleichstand!' : `${TEAM_INFO[over.winner].name} gewinnt!`;
    const why = over.why === 'vorsprung' ? '70 Prozent der Fläche, 20 Sekunden lang gehalten.' : over.winner === 0 ? 'Beide Teams haben gleich viel gefärbt.' : won ? 'Euer Team hat mehr Fläche gefärbt.' : 'Das andere Team hat diesmal mehr Fläche gefärbt.';
    const d = session.deeds;
    const own = `Dein Beitrag: ${d.orders} ${d.orders === 1 ? 'Befehl' : 'Befehle'}, ${d.builds} Gebäude geplant, ${d.trains} ${d.trains === 1 ? 'Figur' : 'Figuren'} bestellt.`;
    return (
      <div className="fbl-result bub-game-panel" data-fbl-result={over.winner}>
        <div className="fbl-result-bar" aria-hidden="true">
          <span style={{ width: `${a / 10}%`, background: TEAM_INFO[1].paint }} />
          <span style={{ width: `${b / 10}%`, background: TEAM_INFO[2].paint }} />
        </div>
        <ResultCard
          title={title}
          timeMs={null}
          rows={[
            { label: TEAM_INFO[1].name, value: `${(a / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %` },
            { label: TEAM_INFO[2].name, value: `${(b / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %` },
          ]}
          note={`${why} ${own}${match.isHost ? '' : ' Die Tischleitung startet die nächste Runde.'}`}
          onAgain={match.isHost ? match.start : () => setClosedResult(true)}
          onBack={match.isHost ? match.toLobby : onBack}
          againLabel={match.isHost ? 'Nochmal' : 'Karte ansehen'}
          backLabel={match.isHost ? 'Zur Aufstellung' : 'Verlassen'}
        />
      </div>
    );
  })();

  const home = land.homes[myTeam];
  const start = running ? { x: home[0], z: home[1], dist: form === 'phone-portrait' ? 29 : phone ? 24 : START_DIST } : { x: -12, z: 12, dist: 30 };
  const setOption = (o: Partial<LandOptions>) => match.setOptions({ ...lobby.options, ...o });

  return (
    <div ref={shell} className={`fbl-shell fbl-${form}`} data-farbenland={running ? 'run' : 'lobby'} data-touch={touch ? '' : undefined}>
      <div className="fbl-stage">
        <StratStage
          key={running ? `runde-${lobby.round}` : 'aufstellung'}
          size={MAP_SIZE}
          cell={1}
          kinds={LAND_ACTOR_KINDS}
          book={running ? session.book : demo.book}
          ground={running ? session.ground : demo.ground}
          live={running ? session.live : demo.live}
          myTeam={myTeam}
          theme={land.theme}
          scenery={scenery}
          water={land.water}
          floor={land.floor}
          start={start}
          minDist={13}
          maxDist={46}
          apiRef={apiRef}
          onTick={onTick}
        />
        {running && <InputLayer prefix="fbl" actions={actions} lasso={lasso} onLassoDone={() => setLasso(false)} onHover={setHover} />}
        {hoverText && hover && (
          <div className="fbl-hover" style={{ left: hover.x + 16, top: hover.y + 14 }} aria-hidden="true">
            {hoverText}
          </div>
        )}
        {padUsed && live && <div className="fbl-reticle" aria-hidden="true" />}
      </div>
      {running ? (
        <>
          {live && (
            <PadControls spec={FARBENLAND_HUD} ids={LAND_ACTIONS} mode="befehlen" circle={LAND_CIRCLE} selector={PAD_BUTTONS} actions={actions} root={shell} enabled={!menuOpen && !overlayOpen} onMap={() => setBigMap((o) => !o)} onPhrases={() => (wheel ? setWheel(false) : openPhrases())} onUse={() => setPadUsed(true)} />
          )}
          <GameHud
            s={session}
            actions={actions}
            land={land}
            form={form}
            touch={touch}
            alerts={alerts}
            onDismiss={(id) => setAlerts((l) => dismissAlert(l, id))}
            tips={tips}
            menuSections={menuSections}
            menuOpen={menuOpen}
            onMenu={setMenuOpen}
            onBack={onBack}
            people={props.people}
            storing={storing}
            onStoring={setStoring}
            lasso={lasso}
            onLasso={setLasso}
            wheel={wheel && live}
            onWheel={setWheel}
            onPing={(kind: PingKind) => {
              setWheel(false);
              actions.ping(kind, wheelAt.current);
            }}
            onPhrase={(i) => {
              setWheel(false);
              match.command({ c: 'phrase', i });
            }}
            bigMap={bigMap && live}
            onBigMap={setBigMap}
            shaking={shaking}
            keys={free && !paused}
            paused={paused}
            onPause={online || !live ? null : setPaused}
            onBlocked={(c: DeckCommand) => {
              if (c.reason?.startsWith('Es fehlen') || c.reason?.startsWith('Zu wenig Plätze')) shake();
              if (c.reason) alert({ text: c.reason, tone: 'info', ttlMs: 3000, cooldownMs: 1200 });
              sound('kenney-hud-geht-nicht', 0.4);
            }}
            result={result || null}
          />
        </>
      ) : (
        <div className="fbl-lobby">
          <MatchLobby
            title="Farbenland"
            subtitle="Färbt mehr Land ein als das andere Team. Wer nass wird, trocknet zu Hause und spielt weiter."
            roster={lobby.roster}
            me={match.me}
            isHost={match.isHost}
            ready={match.ready}
            online={online}
            perTeam={landGame.perTeam}
            onTeam={(team) => match.wish({ team })}
            onStart={match.start}
            {...(code ? { code } : {})}
            {...(props.copied ? { copied: true } : {})}
            onCopyRoom={props.onCopyRoom}
            onCreateRoom={props.onCreateRoom}
            onJoinRoom={props.onJoinRoom}
            {...(props.roomBusy ? { roomBusy: true } : {})}
          >
            <div className="fbl-options">
              <LobbyOption label="Bots" value={lobby.options.bots} disabled={!match.isHost} choices={BOT_LEVELS.map((v) => ({ value: v, label: BOT_LEVEL_NAMES[v], hint: LEVEL_HINTS[v] }))} onPick={(bots) => setOption({ bots })} />
              <LobbyOption label="Dauer" value={lobby.options.minutes} disabled={!match.isHost} choices={[{ value: 6 as const, label: '6 Minuten' }, { value: 12 as const, label: '12 Minuten' }]} onPick={(minutes) => setOption({ minutes })} />
              <LobbyOption label="Landschaft" value={lobby.options.land} disabled={!match.isHost} choices={LANDS} onPick={(theme) => setOption({ land: theme })} />
            </div>
          </MatchLobby>
          <button type="button" className="fbl-lobby-back bub-game-button" onClick={onBack}>
            Zurück
          </button>
        </div>
      )}
    </div>
  );
}

const KEYS: readonly (readonly [string, string])[] = [
  ['Ziehen, Doppelklick', 'Rahmen, alle derselben Art'],
  ['Rechtsklick', 'Hingehen, sammeln, umfärben, Sammelpunkt'],
  ['Umschalt', 'Befehle anhängen, Auswahl ergänzen'],
  ['Q W E, A S D, Y X C', 'Knöpfe unten rechts'],
  ['Umschalt + 1–4, 1–4', 'Gruppe merken, rufen (zweimal: hinschauen)'],
  ['Pfeile, Mausrad', 'Kamera schieben, zoomen'],
  ['Leertaste, H', 'Zur letzten Meldung, nach Hause'],
  ['Punkt, F2, Tab', 'Freier Bauer, alle Figuren, nächste Art'],
  ['M, G, P', 'Karte, Zurufe, Pause'],
];
const FINGER: readonly (readonly [string, string])[] = [
  ['Antippen', 'Wählen, mit Auswahl: losschicken, sammeln, umfärben'],
  ['Ziehen, zwei Finger', 'Karte schieben, zoomen'],
  ['Lange drücken und ziehen', 'Rahmen um Figuren (oder „Auswählen“)'],
  ['Doppelt antippen', 'Alle derselben Art'],
  ['Eigenes Haus antippen', 'Haus wählen (an Baustellen arbeiten Bauern)'],
  ['„Abwählen“', 'Auswahl aufheben'],
  ['Minikarte', 'Antippen schaut hin, lange drücken schickt los'],
];
const PAD: readonly (readonly [string, string])[] = [
  ['Linker Stick, rechter Stick', 'Karte schieben, zoomen'],
  ['A, B', 'Wählen oder losschicken, abwählen'],
  ['X, Y', 'Figuren im Umkreis, alle Figuren'],
  ['RT, LT halten', 'Vorrücken, Befehle anhängen'],
  ['LB, RB, linker Stick drücken', 'Freier Bauer, nächste Gruppe, Zurufe'],
  ['Steuerkreuz', 'Durch die Knöpfe unten, A drückt'],
];
const HELP = { maus: ['Maus und Tastatur', KEYS], finger: ['Finger', FINGER], pad: ['Controller', PAD] } as const;
function KeyHelp({ first }: { first: keyof typeof HELP }) {
  return (
    <div className="fbl-keys">
      {[first, ...(['maus', 'finger', 'pad'] as const).filter((k) => k !== first)].map((id) => (
        <section key={id}>
          <h4>{HELP[id][0]}</h4>
          <dl>
            {HELP[id][1].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
