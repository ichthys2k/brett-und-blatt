import { useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { ResultCard, modalOpen, useStratForm, type PeopleBandProps, type WorldMenuItem, type WorldMenuSection } from '@brett-und-blatt/hud';
import { dismissAlert, expireAlerts, pushAlert, type AlertTone, type HudAlert } from '@brett-und-blatt/hud/light';
import { BOT_LEVELS, BOT_LEVEL_NAMES, FOG_VISIBLE, TEAM_INFO } from '@brett-und-blatt/strategie/light';
import { StratStage, type StageApi } from '@brett-und-blatt/strategie/stage';
import { InputLayer, LobbyOption, MatchLobby, PadControls, useMatch } from '@brett-und-blatt/strategie/ui';
import type { SoundName } from '@brett-und-blatt/ui';
import type { WorldContext, WorldRunHooks } from '@brett-und-blatt/welt3d/light';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AMEISENBAU_HUD, ANT_ACTIONS, ANT_CIRCLE } from '../hud';
import { meta } from '../meta';
import { ANT_ACTOR_KINDS, CELLS, FX, HOMES, NEWS, antGame, createAntMap, floorGrid, readNews, unitOf, type AntCommand, type AntFrame, type AntOptions } from '../rules';
import { GameHud, TIPS } from './GameHud';
import { AntActions, type ActionHooks } from './actions';
import { sceneryOf } from './scenery';
import { AntSession } from './session';
import './ameisenbau.css';

export interface AmeisenbauViewProps extends WorldRunHooks {
  onBack: () => void;
  people?: PeopleBandProps;
  menuExtra?: WorldMenuItem[];
  onSound?: (name: SoundName, opts?: { volume?: number }) => void;
  onGameEvent?: (name: string) => void;
  overlayOpen?: boolean;
}

const LEVEL_HINTS = { leicht: 'Das andere Volk sammelt gemütlich und spritzt nicht.', mittel: 'Das andere Volk gräbt mehr Kammern und hat ein paar Wächterinnen.', schwer: 'Das andere Volk wächst schnell und bewacht sein Futter.' } as const;
const PAD_BUTTONS = '.hud-deck-grid button, .hud-prodqueue button, .hud-units button, .abu-touch button, .abu-banner button, .hud-alert button';
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FLOOR = floorGrid();

const coarse = (): boolean => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Hintergrund der Aufstellung: der erste Rahmen einer Runde ohne Nebel. */
function demoOf(seed: string): AntSession {
  const s = new AntSession();
  const state = antGame.create(antGame.defaultOptions, [], seed);
  for (let i = 0; i < 30 * antGame.tickHz; i += 1) antGame.tick(state, 1 / antGame.tickHz);
  s.apply(antGame.frame(state, '', 1), performance.now() - 5000);
  s.ground.fog!.fill(FOG_VISIBLE);
  return s;
}

export function AmeisenbauView(props: AmeisenbauViewProps) {
  const { onBack, onSound, overlayOpen = false } = props;
  const shell = useRef<HTMLDivElement>(null);
  useVollbildMaus(shell, { fangErlaubt: false });
  const form = useStratForm(shell);
  const phone = form !== 'desktop';
  const [touch, setTouch] = useState(coarse);
  const session = useMemo(() => new AntSession(), []);
  useEffect(() => () => session.dispose(), [session]);

  const match = useMatch({
    game: antGame,
    connection: null,
    roomState: null,
    iceServerUrl: null,
    forceFallback: false,
    onFrame: useCallback(
      (f: AntFrame, now: number, round: number) => {
        if (round === session.round) session.apply(f, now);
      },
      [session],
    ),
  });
  const { lobby } = match;
  const running = lobby.phase === 'run';
  const map = useMemo(() => createAntMap(lobby.seed), [lobby.seed]);
  const scenery = useMemo(() => sceneryOf(map), [map]);
  const demo = useMemo(() => (running ? null : demoOf(lobby.seed)), [running, lobby.seed]);
  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);

  /* ---------- Klang und Meldungen ---------- */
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
  const [alerts, setAlerts] = useState<readonly HudAlert[]>([]);
  const serial = useRef(0);
  const place = useRef<{ x: number; z: number } | null>(null);
  const alert = useCallback(
    (text: string, tone: AlertTone = 'info', at: { x: number; z: number } | null = null, kind = text) => {
      if (!text) return;
      if (at) place.current = at;
      const id = `m${(serial.current += 1)}`;
      setAlerts((list) => pushAlert(list, { id, text, tone, kind, ttlMs: at ? 5000 : 3500, cooldownMs: 2500, ...(at ? { onGo: () => session.api.current?.focus(at.x, at.z, { glide: true }) } : {}) }, performance.now()));
    },
    [session],
  );
  useEffect(() => {
    const t = window.setInterval(() => setAlerts((l) => expireAlerts(l, performance.now())), 500);
    return () => window.clearInterval(t);
  }, []);

  /* ---------- Handlungen ---------- */
  const [done, setDone] = useState<readonly string[]>([]);
  const [tipsOff, setTipsOff] = useState(false);
  const tip = tipsOff ? null : (TIPS.find((t) => !done.includes(t.id)) ?? null);
  const [shaking, setShaking] = useState(false);
  const shakeTimer = useRef(0);
  const shake = useCallback(() => {
    window.clearTimeout(shakeTimer.current);
    setShaking(true);
    shakeTimer.current = window.setTimeout(() => setShaking(false), 420);
  }, []);
  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);
  const [bigMap, setBigMap] = useState(false);
  const [lasso, setLasso] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [padUsed, setPadUsed] = useState(false);
  const [closedResult, setClosedResult] = useState(false);

  const hooks: ActionHooks = {
    send: match.command,
    sound,
    say: (text, tone) => alert(text, tone),
    shake,
    // Wer weiter ist, braucht die Schritte davor nicht mehr.
    tip: (id) => setDone((d) => (d.includes(id) ? d : [...d, ...(id === 'waehlen' || id === 'schluepfen' ? [id] : TIPS.slice(0, TIPS.findIndex((t) => t.id === id) + 1).map((t) => t.id).filter((t) => t !== 'schluepfen' && !d.includes(t)))])),
    openMap: () => setBigMap(true),
  };
  const actions = useMemo(() => new AntActions(session, hooks), [session]);
  actions.hooks = hooks;

  session.onNews = (row) => {
    const news = readNews(row, session.team);
    if (row[1] === NEWS.nachwuchs) return sound('stein-setzen', 0.3);
    if (row[1] === NEWS.nass) sound('ansage-glocke', 0.45, 4000);
    else if (row[1] === NEWS.kammer) sound('basteln-fertig', 0.5);
    else if (row[1] === NEWS.fund) sound('punkte-sammeln', 0.55);
    else if (row[1] === NEWS.minute || row[1] === NEWS.vorn) sound('zeit-knapp', 0.5);
    else if (row[1] === NEWS.vorrat || row[1] === NEWS.platz) shake();
    alert(news.text, news.tone, news.at, `n${row[1]}`);
  };
  session.onFx = (fx, x, z) => {
    const cam = session.api.current?.camera();
    if (!cam || Math.hypot(cam.x - x, cam.z - z) > cam.dist) return;
    if (fx === FX.tropfen) sound('wasser-platschen', 0.14, 700);
  };

  /* ---------- Runde ---------- */
  const apiRef = useRef<StageApi | null>(null);
  session.api = apiRef;
  useLayoutEffect(() => {
    if (!running) {
      session.round = -1;
      return;
    }
    session.begin(lobby.round);
    setAlerts([]);
    setBigMap(false);
    setLasso(false);
    setClosedResult(false);
    place.current = null;
    sound('los-pfiff', 0.5);
  }, [running, lobby.round, session, sound]);

  const over = running ? (session.frame?.over ?? null) : null;
  const { onGameEvent } = props;
  useEffect(() => {
    if (!over) return;
    actions.clear();
    setAlerts([]);
    session.api.current?.focus(0, 0, { dist: 42, glide: true });
    sound(over.winner === 0 ? 'unentschieden' : over.winner === session.team ? 'sieg' : 'niederlage', 0.7);
    onGameEvent?.('runde');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over !== null]);

  const [paused, setPaused] = useState(false);
  const { setPaused: setMatchPaused } = match;
  const hold = running && (paused || menuOpen || overlayOpen);
  useEffect(() => setMatchPaused(hold), [hold, setMatchPaused]);
  useEffect(() => setPaused(false), [lobby.round, running]);
  useEffect(() => {
    if (!running) return undefined;
    const on = () => document.hidden && setPaused(true);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [running]);

  /* ---------- Kamera ---------- */
  const held = useRef(new Set<string>());
  const live = running && !over;
  const free = live && !menuOpen && !overlayOpen && !bigMap;
  const cur = useRef({ free, running, live, bigMap });
  cur.current = { free, running, live, bigMap };
  const drift = useRef(0);
  const onTick = useCallback((dt: number) => {
    const api = apiRef.current;
    if (!api) return;
    if (!cur.current.running) {
      drift.current += dt;
      const a = drift.current * 0.05 + 2.4;
      return api.focus(Math.cos(a) * 12, Math.sin(a) * 12, { dist: 26 });
    }
    if (!cur.current.free || held.current.size === 0) return;
    let [dx, dz] = [0, 0];
    for (const k of held.current) {
      dx += ARROWS[k]?.[0] ?? 0;
      dz += ARROWS[k]?.[1] ?? 0;
    }
    const v = (api.camera().dist * 0.95 * dt) / Math.max(1, Math.hypot(dx, dz));
    api.pan(dx * v, dz * v);
  }, []);

  /* ---------- Tasten ---------- */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') actions.shift = true;
      if (!cur.current.live || typing(e.target) || modalOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      const run = (fn: () => void) => {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) fn();
      };
      if (e.key === 'Escape') {
        if (cur.current.bigMap) return run(() => setBigMap(false));
        if (session.targeting || session.live.selected.size > 0) run(() => actions.escape());
        return;
      }
      if (e.code in ARROWS) {
        held.current.add(e.code);
        return run(() => undefined);
      }
      switch (e.code) {
        case 'Space':
          return run(() => (place.current ? session.api.current?.focus(place.current.x, place.current.z, { glide: true }) : actions.homeView()));
        case 'KeyH':
          return run(() => actions.homeView());
        case 'KeyB':
          return run(() => actions.nextSpot());
        case 'Period':
          return run(() => actions.nextIdle());
        case 'KeyM':
          return run(() => setBigMap((o) => !o));
        case 'KeyP':
          return run(() => setPaused((o) => !o));
        default:
          return undefined;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') actions.shift = false;
      held.current.delete(e.code);
    };
    const blur = () => {
      held.current.clear();
      actions.shift = false;
    };
    const point = (e: PointerEvent) => {
      if (e.type === 'pointerdown' || e.pointerType === 'mouse') setTouch(e.pointerType !== 'mouse');
      if (e.type === 'pointerdown') setPadUsed(false);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    window.addEventListener('pointermove', point, { passive: true });
    window.addEventListener('pointerdown', point, { passive: true, capture: true });
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', blur);
      window.removeEventListener('pointermove', point);
      window.removeEventListener('pointerdown', point, true);
    };
  }, [actions, session]);

  const [hover, setHover] = useState<{ x: number; y: number; id: number } | null>(null);
  const hoverText = hover && live && !session.targeting ? actions.describe(hover.id) : '';

  /* ---------- Proben ---------- */
  const probe = useRef(match);
  probe.current = match;
  useEffect(() => {
    const win = window as unknown as { __ameisenbau?: unknown };
    win.__ameisenbau = {
      session,
      actions,
      get state() {
        return probe.current.stateRef.current;
      },
      command: (c: AntCommand) => probe.current.command(c),
      /** Lässt die Runde `seconds` vorlaufen; mit `bots` spielen beide Seiten von allein. */
      forward: (seconds: number, bots = false) => {
        const st = probe.current.stateRef.current;
        if (!st) return;
        if (bots) antGame.setRoster(st, []);
        for (let i = 0; i < seconds * antGame.tickHz && !antGame.isOver(st); i += 1) antGame.tick(st, 1 / antGame.tickHz);
      },
    };
    return () => {
      delete win.__ameisenbau;
    };
  }, [actions, session]);
  const tick = session.version;
  useEffect(() => {
    const cam = session.api.current?.camera() ?? { x: 0, z: 0 };
    (window as unknown as { __worldContext?: WorldContext }).__worldContext = {
      worldId: meta.id,
      camera: 'topdown',
      tick: Math.max(0, Math.round((session.frame?.t ?? 0) * antGame.tickHz)),
      player: { pos: [cam.x, 0, cam.z], vel: [0, 0, 0], grounded: true, clip: 'idle', score: session.frame?.s[0] ?? 0 },
      nearbyObjects: session.ownUnits().slice(0, 12).map((v) => ({ id: `${unitOf(v.kind)}-${v.id}`, kind: 'npc', pos: [v.x, 0, v.z], dist: Math.hypot(v.x - cam.x, v.z - cam.z) })),
    };
  }, [tick, session]);
  useEffect(
    () => () => {
      delete (window as unknown as { __worldContext?: WorldContext }).__worldContext;
    },
    [],
  );

  /* ---------- Menü und Ergebnis ---------- */
  const menuSections: WorldMenuSection[] = [
    {
      id: 'view',
      items: [
        {
          id: 'tipps',
          label: 'Anleitung von vorn',
          hint: 'Zeigt die ersten Schritte noch einmal',
          onSelect: () => {
            setDone([]);
            setTipsOff(false);
          },
        },
        { id: 'bedienung', label: 'Bedienung', content: <KeyHelp first={padUsed ? 'pad' : touch ? 'finger' : 'maus'} /> },
      ],
    },
    {
      id: 'restart',
      items: running
        ? [
            { id: 'neu', label: 'Neue Runde', hint: 'Neue Karte, gleiche Einstellungen', onSelect: match.start, attrs: { 'data-action': 'restart' } },
            { id: 'aufstellung', label: 'Zur Aufstellung', onSelect: match.toLobby, attrs: { 'data-action': 'lobby' } },
          ]
        : [],
    },
    { id: 'world', items: props.menuExtra ?? [] },
  ];
  const result = over && !closedResult && (
    <div className="abu-result bub-game-panel" data-abu-result={over.winner}>
      <ResultCard
        title={over.winner === 0 ? 'Gleichstand!' : over.winner === session.team ? 'Der Winter kann kommen!' : 'Das andere Volk war schneller.'}
        timeMs={null}
        rows={([1, 2] as const).map((t) => ({ label: `${TEAM_INFO[t].name}${t === session.team ? ' (du)' : ''}`, value: `${session.frame!.s[t - 1]} Krümel` }))}
        note={over.why === 'zeit' ? 'Die Zeit ist um, der größere Vorrat zählt.' : over.winner === session.team ? 'Eure Vorratskammern sind voll.' : 'Mehr Arbeiterinnen und eine Vorratskammer nah am Futter helfen beim nächsten Mal.'}
        onAgain={match.start}
        onBack={match.toLobby}
        againLabel="Nochmal"
        backLabel="Zur Aufstellung"
      />
    </div>
  );

  const myTeam = lobby.roster.find((r) => r.id === match.me)?.team ?? 1;
  const [hx, hz] = HOMES[myTeam];
  // Etwas zur Wiese hin, damit das erste Futter gleich im Bild ist.
  const start = { x: hx + (myTeam === 1 ? 3 : -3), z: hz + (myTeam === 1 ? -10 : 9), dist: form === 'phone-portrait' ? 30 : phone ? 25 : 29 };
  const setOption = (o: Partial<AntOptions>) => match.setOptions({ ...lobby.options, ...o });
  const shown = running ? session : demo!;

  return (
    <div ref={shell} className={`abu-shell abu-${form}`} data-ameisenbau={running ? 'run' : 'lobby'} data-touch={touch ? '' : undefined}>
      <div className="abu-stage">
        <StratStage
          key={running ? `runde-${lobby.round}` : 'aufstellung'}
          size={CELLS}
          cell={1}
          kinds={ANT_ACTOR_KINDS}
          book={shown.book}
          ground={shown.ground}
          live={shown.live}
          myTeam={myTeam}
          theme="bau"
          scenery={scenery}
          floor={FLOOR}
          start={running ? start : { x: -10, z: 8, dist: 26 }}
          minDist={11}
          maxDist={42}
          apiRef={apiRef}
          onTick={onTick}
        />
        {running && <InputLayer prefix="abu" actions={actions} lasso={lasso} onLassoDone={() => setLasso(false)} onHover={setHover} />}
        {hoverText && hover && (
          <div className="abu-hover" style={{ left: hover.x + 16, top: hover.y + 14 }} aria-hidden="true">
            {hoverText}
          </div>
        )}
        {padUsed && live && <div className="abu-reticle" aria-hidden="true" />}
      </div>
      {running ? (
        <>
          {live && <PadControls spec={AMEISENBAU_HUD} ids={ANT_ACTIONS} mode="befehlen" circle={ANT_CIRCLE} selector={PAD_BUTTONS} actions={actions} root={shell} enabled={!menuOpen && !overlayOpen} onMap={() => setBigMap((o) => !o)} onUse={() => setPadUsed(true)} />}
          <GameHud
            s={session}
            actions={actions}
            map={map}
            form={form}
            touch={touch}
            alerts={alerts}
            onDismiss={(id) => setAlerts((l) => dismissAlert(l, id))}
            tip={tip}
            onTipsOff={() => setTipsOff(true)}
            menuSections={menuSections}
            menuOpen={menuOpen}
            onMenu={setMenuOpen}
            onBack={onBack}
            people={props.people}
            lasso={lasso}
            onLasso={setLasso}
            bigMap={bigMap && live}
            onBigMap={setBigMap}
            shaking={shaking}
            keys={free && !paused}
            paused={paused}
            onPause={live ? setPaused : null}
            onBlocked={(c) => {
              if (c.reason) hooks.say(c.reason);
              if (c.reason?.startsWith('Es fehlen') || c.reason?.startsWith('Kein Platz')) shake();
              sound('kenney-hud-geht-nicht', 0.4);
            }}
            result={result || null}
          />
        </>
      ) : (
        <div className="abu-lobby">
          <MatchLobby
            title="Ameisenbau (Prototyp)"
            subtitle="Grabt, richtet Kammern ein und lagert mehr Krümel ein als das andere Volk. Wer nass wird, trocknet zu Hause und macht weiter."
            roster={lobby.roster}
            me={match.me}
            isHost={match.isHost}
            ready={match.ready}
            online={false}
            perTeam={antGame.perTeam}
            onTeam={(team) => match.wish({ team })}
            onStart={match.start}
          >
            <div className="abu-options">
              <LobbyOption label="Bot" value={lobby.options.bots} choices={BOT_LEVELS.map((v) => ({ value: v, label: BOT_LEVEL_NAMES[v], hint: LEVEL_HINTS[v] }))} onPick={(bots) => setOption({ bots })} />
              <LobbyOption label="Wintervorrat" value={lobby.options.goal} choices={[{ value: 500 as const, label: 'Kurz: 500 Krümel' }, { value: 1000 as const, label: 'Normal: 1000 Krümel' }]} onPick={(goal) => setOption({ goal })} />
            </div>
          </MatchLobby>
          <button type="button" className="abu-lobby-back bub-game-button" onClick={onBack}>
            Zurück
          </button>
        </div>
      )}
    </div>
  );
}

type Help = readonly (readonly [string, string])[];
const HELP: Readonly<Record<'maus' | 'finger' | 'pad', readonly [string, Help]>> = {
  maus: [
    'Maus und Tastatur',
    [
      ['Ziehen, Doppelklick', 'Rahmen, alle derselben Art'],
      ['Rechtsklick', 'Hingehen, sammeln, graben, einrichten'],
      ['Umschalt', 'Befehle anhängen, Auswahl ergänzen'],
      ['Q W E, A S D', 'Knöpfe unten rechts'],
      ['Pfeile, Mausrad', 'Kamera schieben, zoomen'],
      ['B, Punkt', 'Nächster Bauplatz, freie Arbeiterin'],
      ['Leertaste, H', 'Zur letzten Meldung, zur Königin'],
      ['M, P', 'Karte, Pause'],
    ],
  ],
  finger: [
    'Finger',
    [
      ['Antippen', 'Wählen, mit Auswahl: losschicken, sammeln, graben'],
      ['Ziehen, zwei Finger', 'Karte schieben, zoomen'],
      ['Lange drücken und ziehen', 'Ameisen umkreisen (oder „Umkreisen“)'],
      ['Freien Raum antippen', 'Kammer aussuchen'],
      ['„Abwählen“', 'Auswahl aufheben, Nachwuchs schlüpfen lassen'],
    ],
  ],
  pad: [
    'Controller',
    [
      ['Linker Stick, rechter Stick', 'Karte schieben, zoomen'],
      ['A, B', 'Wählen oder losschicken, abwählen'],
      ['X, Y', 'Ameisen im Umkreis, alle Wächterinnen'],
      ['RT, LT halten', 'Vorrücken, Befehle anhängen'],
      ['LB, RB', 'Freie Arbeiterin, nächster Bauplatz'],
      ['Steuerkreuz', 'Durch die Knöpfe unten, A drückt'],
    ],
  ],
};
function KeyHelp({ first }: { first: keyof typeof HELP }) {
  return (
    <div className="abu-keys">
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
