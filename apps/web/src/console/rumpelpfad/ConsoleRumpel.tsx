import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { AVATARS } from '@brett-und-blatt/online';
import { KnsEmpty, KnsPage, askAlert, askText } from '@brett-und-blatt/ui';
import type { WorldCameraMode, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { createWorldVrStore, vrLocomotionToggles } from '@brett-und-blatt/welt3d/light';
import { useVrLocomotionSettings } from '@brett-und-blatt/welt3d/vr-einstellungen';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { GAME_SERVER, createRoom, useRoomConnection } from '../../lib/online';
import { askRoomPublic } from '../../lib/dreiD';
import { HudRoot, PeopleBand, ResultCard, RunTrack, WorldMenu, technikOn, useBestTime, type HudPlacement, type WorldMenuSection } from '@brett-und-blatt/hud';
import { formatRunClock } from '@brett-und-blatt/hud/light';
import { starsForTime, teamTotal, type TeamMember } from '@brett-und-blatt/hud/light';
import { useRoomVoice } from '../../components/RoomVoice';
import { useWorldPeople } from '../welten/worldPeople';
import { useWorldVoice } from '../../lib/worldVoice';
import { navigate, pageAddress, paths } from '../../lib/router';
import { party } from '../../lib/party';
import { rememberInviteFromText, withInvite } from '../../lib/roomInvite';
import { KnockPage, KnockRequests, knockText } from '../../components/KnockParts';
import { useBringParty, wantBringParty } from '../../lib/partyBring';
import { storage, type Profile } from '../../lib/storage';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { parsePlaygroundRoomInput } from '../spielwiese/playgroundNet';
import { RUMPEL_HUD, RUMPEL_BEST_KEY, RUMPEL_OLD_BEST_KEY, RUMPEL_PAR_MS, RUMPEL_STARS } from './hud';
import { RUMPEL_CHECKPOINTS, RUMPEL_GOAL_X, RUMPEL_MAX_PLAYERS, RUMPEL_ROUND_PLAN, courseHeightAt } from './rumpelCourse';
import { addRoundReport, assignTeams, createRoundBoard, teamStageResults } from '@brett-und-blatt/welt3d/light';
import { useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import type { RumpelHud } from './RumpelStage';
import './rumpelpfad.css';

/*
 * Hindernisrennen „Rumpelpfad“ unter `#/rumpelpfad[/<code>]` für bis zu 64 Läufer.
 * Lädt `three`, `welt3d` und `physik3d` erst über `React.lazy`. Werkzeugtexte wie bei der Spielwiese.
 */

const LazyStage = lazy(() => import('./RumpelStage').then((m) => ({ default: m.RumpelStage })));
const LazyVrButton = lazy(() => import('../welten/WorldVrEntry').then((m) => ({ default: m.WorldVrEntry })));

const CAMERAS: readonly { mode: WorldCameraMode; label: string }[] = [
  { mode: 'third', label: 'Verfolger' },
  { mode: 'side25d', label: '2,5D' },
  { mode: 'topdown', label: 'Vogel' },
  { mode: 'first', label: 'Ich' },
];

/** Stufen der Testmenge (Geister, die den Weg ablaufen): so lassen sich 64 Läufer allein ausprobieren. */
const GHOST_STEPS = [0, 15, 31, RUMPEL_MAX_PLAYERS - 1] as const;

const INITIAL_HUD: RumpelHud = {
  physicsReady: false,
  phase: 'countdown',
  round: 0,
  remainingMs: 0,
  raceMs: 0,
  place: null,
  myMs: null,
  top: [],
  finished: 0,
  runners: 1,
  grounded: true,
  mode: '',
  toGoal: 0,
  section: '',
  rests: 0,
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  lights: 0,
};

function netModeLabel(mode: WorldNetChannelMode | undefined): string {
  if (mode === 'webrtc') return 'P2P';
  if (mode === 'fallback') return 'WS-Fallback';
  return 'Wartend';
}

/** Ansage über der Bühne: Start-Countdown, „Los!“ und Rundenende; Zeit und Meter stehen in der Laufleiste (G3 #1968). */
function bannerText(hud: RumpelHud, ansage: string): string {
  if (!hud.physicsReady) return 'Physik lädt …';
  if (hud.phase === 'countdown') {
    const s = Math.ceil(hud.remainingMs / 1000);
    return s <= 3 ? String(Math.max(1, s)) : `Start in ${s} s`;
  }
  if (hud.phase === 'race') return hud.raceMs < 1200 ? 'Los!' : ansage;
  return `Runde zu Ende · nächste in ${Math.ceil(hud.remainingMs / 1000)} s`;
}

/** Rastplätze unterwegs (ohne den Start). */
const REST_COUNT = RUMPEL_CHECKPOINTS.length - 1;
/** Strecke in ganzen Metern bis ins Ziel (VR-Tafel). */
const TRACK_METERS = Math.round(RUMPEL_GOAL_X);

export interface ConsoleRumpelProps {
  code?: string;
  forceFallback?: boolean;
}

export function ConsoleRumpel({ code, forceFallback = false }: ConsoleRumpelProps) {
  const playerFigure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('third');
  const [quality, setQuality] = useState<Figure3dQuality>(() => figure3dQuality());
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [restartNonce, setRestartNonce] = useState(0);
  const [ghostStep, setGhostStep] = useState(() => {
    const n = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('geister'));
    const i = GHOST_STEPS.findIndex((g) => g === n);
    return i >= 0 ? i : 0;
  });
  // Zum Ausprobieren einzelner Abschnitte: `?technik=1&ab=kugel` beginnt am Rastplatz „kugel“.
  const [startAt] = useState<[number, number, number] | null>(() => {
    const ab = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('ab');
    const cp = ab && technikOn() ? RUMPEL_CHECKPOINTS.find((c) => c.tag === ab) : undefined;
    return cp ? [cp.position[0], courseHeightAt(cp.position[0]) + 0.1, 0] : null;
  });
  const [hud, setHud] = useState<RumpelHud>(INITIAL_HUD);
  // VR (#2063): Laufen, Arme und Palette wie in den anderen Welten; die Einstellungen gelten für alle Welten gemeinsam.
  const vrStore = useMemo(() => createWorldVrStore(), []);
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const vrForearmsRef = useRef<{ left?: unknown; right?: unknown }>({});
  const [roomBusy, setRoomBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const profile = useMemo<Profile | null>(() => {
    if (!code) return null;
    const saved = storage.loadProfile();
    if (saved && saved.name.trim()) return saved;
    return { name: 'Gast', avatar: AVATARS[0]! };
  }, [code]);
  const [roomState, connection] = useRoomConnection(code ?? '', profile);
  useBringParty(code, roomState, 'rumpelpfad');
  const voiceControl = useWorldVoice(connection, roomState);
  // Leuteband oben rechts mit Party, Mitspielern und Sprachknopf (G1 #1966).
  const roomVoiceNode = useRoomVoice(code && GAME_SERVER ? connection : null, roomState, voiceControl);
  const people = useWorldPeople({ roomState, connection, voiceControl, tools: roomVoiceNode });

  const handleReset = useCallback(() => setResetNonce((n) => n + 1), []);

  // HUD (G3 #1968): Lage der Touch-Zonen, eigene Bestzeit und Ergebniskarte am Ende des Laufs.
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const touchShown = forceTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const { best, record } = useBestTime(RUMPEL_BEST_KEY);
  const { best: oldBest } = useBestTime(RUMPEL_OLD_BEST_KEY);
  const [lastRun, setLastRun] = useState<{ round: number; ms: number; stars: number; newBest: boolean } | null>(null);
  const [dismissedRound, setDismissedRound] = useState(-1);
  const recordedRound = useRef(-1);
  useEffect(() => {
    if (hud.myMs === null || recordedRound.current === hud.round) return;
    recordedRound.current = hud.round;
    const stars = starsForTime(hud.myMs, RUMPEL_PAR_MS);
    const update = record(hud.myMs, stars);
    setLastRun({ round: hud.round, ms: hud.myMs, stars, newBest: update.newBest });
  }, [hud.myMs, hud.round, record]);

  // Beim Betreten eines neuen Abschnitts steht kurz sein Name da.
  const [ansage, setAnsage] = useState('');
  useEffect(() => {
    if (!hud.section || hud.section === 'Start') return;
    setAnsage(hud.section);
    const timer = window.setTimeout(() => setAnsage(''), 1800);
    return () => window.clearTimeout(timer);
  }, [hud.section]);

  const handleCreateRoom = useCallback(async () => {
    if (!GAME_SERVER || roomBusy) return;
    setRoomBusy(true);
    try {
      const isPublic = await askRoomPublic();
      const nextCode = await createRoom({ isPublic, world: true, hub: 'rumpelpfad', voice: !isPublic, ...(isPublic ? {} : party.roomOption()) });
      // Die Party geht mit, aber nur in einen privaten Raum.
      if (!isPublic && party.leads()) party.announce(nextCode, 'rumpelpfad');
      navigate(paths.obstacleRaceRoom(nextCode, forceFallback ? { fallback: true } : undefined));
    } catch {
      await askAlert({ title: 'Online-Tisch nicht erreichbar', text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.' });
    } finally {
      setRoomBusy(false);
    }
  }, [forceFallback, roomBusy]);

  const handleJoinRoom = useCallback(async () => {
    const answer = await askText(
      { title: 'Rumpelpfad-Tisch beitreten', text: 'Gib den 4-Emoji-Tischcode oder den Einladungs-Link ein.', action: 'Beitreten' },
      '',
    );
    if (!answer) return;
    const parsed = parsePlaygroundRoomInput(answer);
    if (!parsed) {
      await askAlert({ title: 'Ungültiger Tischcode', text: 'Der Code besteht aus genau vier bekannten Tisch-Bildern oder einem gültigen Rumpelpfad-Link.' });
      return;
    }
    rememberInviteFromText(answer);
    wantBringParty(parsed);
    navigate(paths.obstacleRaceRoom(parsed, forceFallback ? { fallback: true } : undefined));
  }, [forceFallback]);

  const handleCopyLink = useCallback(() => {
    if (!code) return;
    const url = pageAddress(window.location, withInvite(paths.obstacleRaceRoom(code), code));
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  }, [code]);

  const handleLeaveRoom = useCallback(() => {
    connection?.leave();
    navigate(paths.obstacleRace);
  }, [connection]);

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Rumpelpfad" subtitle="Hindernisrennen für bis zu 64 Läufer">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const ghosts = GHOST_STEPS[ghostStep] ?? 0;
  // Teamsumme im Raum: alle Läufer aus dem Raum mit ihrer Zielzeit, nach Namen geordnet (nie nach Zeit, keine Rangliste).
  const team = (() => {
    if (!code || !roomState?.room) return null;
    const room = roomState.room;
    if (room.members.length < 2) return null;
    // Teamsumme über den Runden-Rahmen: ein Team, Zielzeiten dieser Runde als Meldungen (A1 #2108).
    const board = createRoundBoard();
    for (const f of hud.top) addRoundReport(RUMPEL_ROUND_PLAN, board, { by: f.by, ms: f.ms, points: 0, round: hud.round, stage: 'lauf' });
    const ids = room.members.map((m) => m.id);
    const [result] = teamStageResults(board, hud.round, 'lauf', ids, assignTeams(ids, 1));
    if (!result) return null;
    const names = new Map(room.members.map((m) => [m.id, m.id === roomState.you ? 'Du' : m.name]));
    // Namen alphabetisch (nie nach Zeit, keine Rangliste).
    const members: TeamMember[] = result.members
      .map((m) => ({ name: names.get(m.id) ?? m.id, timeMs: m.ms }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { total: teamTotal(members), members };
  })();
  const showResult = lastRun !== null && lastRun.round === hud.round && dismissedRound !== hud.round && hud.myMs !== null;
  const runPhase = hud.myMs !== null ? 'finished' : hud.phase === 'race' && hud.raceMs > 0 ? 'running' : 'ready';
  const roomStatus = code
    ? roomState?.status === 'open'
      ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Mitspieler: ${hud.peerCount ?? 0} · Kanal: ${netModeLabel(hud.netMode)}`
      : roomState?.status === 'gone'
        ? 'Tisch nicht gefunden'
        : 'Verbinde...'
    : null;
  // Weltmenü (G1 #1966): Kamera, Optionen, Raum und Messwerte aus der früheren Kopfzeile, gleiche Funktionen.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef, { fangErlaubt: cameraMode === 'third' || cameraMode === 'first' });
  const { menuItem: namenItem } = useNamensschilder();
  const bildschirm = immersionMenuItems(vm, 'Blick mit der Maus');
  const menuSections: WorldMenuSection[] = [
    ...(bildschirm.length > 0 ? [{ id: 'bildschirm', items: bildschirm }] : []),
    { id: 'view', items: [...CAMERAS.map((c) => ({ id: `cam-${c.mode}`, label: c.label, pressed: cameraMode === c.mode, onSelect: () => setCameraMode(c.mode), attrs: { 'data-camera': c.mode } })), namenItem] },
    {
      id: 'vr',
      title: 'VR',
      items: [
        { id: 'vr-brille', label: 'VR-Brille', content: <Suspense fallback={null}><LazyVrButton store={vrStore} className="rmp-btn" /></Suspense> },
        // Ohne Teleport: das Rennen zählt Zeiten.
        ...vrLocomotionToggles(vrLoco, setVrLoco, { noTeleport: true, palette: true }),
      ],
    },
    ...(oldBest ? [{ id: 'alt', items: [{ id: 'alter-bestwert', label: `Dein alter Bestwert: ${formatRunClock(oldBest.ms)}`, hint: 'Auf der früheren, kürzeren Strecke', onSelect: () => undefined }] }] : []),
    { id: 'figure', items: [{ id: 'figur', label: 'Figur rund', hint: 'Weiche Kanten statt Klötzchen', checked: quality === 'schoen', onToggle: (on) => setQuality(on ? 'schoen' : 'einfach') }] },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: !GAME_SERVER
        ? []
        : !code
          ? [
              { id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', disabled: roomBusy, onSelect: () => void handleCreateRoom(), attrs: { 'data-action': 'create-room' } },
              { id: 'join-room', label: 'Beitreten', onSelect: () => void handleJoinRoom(), attrs: { 'data-action': 'join-room' } },
            ]
          : [
              { id: 'room-code', label: 'Tischcode', value: code },
              ...(roomStatus ? [{ id: 'netz', label: roomStatus }] : []),
              { id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', stay: true, onSelect: handleCopyLink, attrs: { 'data-action': 'copy-room' } },
              { id: 'leave-room', label: 'Tisch verlassen', onSelect: handleLeaveRoom, attrs: { 'data-action': 'leave-room' } },
            ],
    },
    { id: 'restart', items: [{ id: 'reset', label: 'Neu starten', hint: 'Zurück an den Start', onSelect: handleReset }] },
    {
      id: 'world',
      title: technikOn() ? 'Lauf und Messwerte' : 'Lauf',
      items: [
        { id: 'ghosts', label: 'Testmenge', hint: 'Geister laufen den Weg mit', value: `${ghosts + 1} Läufer`, stay: true, onSelect: () => setGhostStep((i) => (i + 1) % GHOST_STEPS.length), attrs: { 'data-action': 'ghosts' } },
        { id: 'laeufer', label: 'Läufer', value: `${hud.runners} / ${RUMPEL_MAX_PLAYERS}` },
        { id: 'im-ziel', label: 'Im Ziel', value: String(hud.finished) },
        { id: 'boden', label: 'Figur', value: `${hud.grounded ? 'Boden' : 'Luft'}${hud.mode ? ` · ${hud.mode}` : ''}` },
        // Entwicklerwerte nur mit `?technik=1` (G3 #1968).
        ...(technikOn() ? [{ id: 'technik', label: 'Bilder je Sekunde, Aufrufe, Dreiecke, Lichter', value: `${hud.fps} · ${hud.drawCalls} · ${hud.triangles} · ${hud.lights}`, ...(hud.drawCalls > 100 ? { hint: 'Zeichenaufrufe über dem Budget (100)' } : {}) }] : []),
      ],
    },
  ];

  if (knockText(roomState?.status)) return <KnockPage title="Rumpelpfad" status={roomState?.status} onBack={handleLeaveRoom} />;

  return (
    <ConsoleFrame tab={null}>
      <KnockRequests room={roomState?.room} you={roomState?.you} connection={connection} />
      <div ref={shellRef} className="rmp-shell">

        <div className="rmp-viewport">
          <Suspense fallback={<div className="rmp-loading">Rumpelpfad wird geladen...</div>}>
            <LazyStage
              playerFigure={playerFigure}
              cameraMode={cameraMode}
              quality={quality}
              forceTouch={forceTouch}
              resetNonce={resetNonce}
              restartNonce={restartNonce}
              startAt={startAt}
              ghosts={ghosts}
              connection={connection}
              roomState={roomState}
              iceServerUrl={GAME_SERVER}
              forceFallback={forceFallback}
              onCameraChange={setCameraMode}
              onReset={handleReset}
              onHudUpdate={setHud}
              touchPlacement={placement}
              vrStore={vrStore}
              vrLoco={vrLoco}
              xrHud={{
                spec: RUMPEL_HUD,
                mode: 'laufen',
                view: vrLoco.view === 'ego' ? 'ego' : 'diorama',
                forearms: vrLoco.view === 'ego' && vrLoco.arms ? (vrForearmsRef as never) : null,
                info: {
                  goal: { title: 'Ziel: ins Ziel laufen', note: runPhase === 'ready' ? 'Die Zeit startet beim Rennen' : undefined },
                  bars: [{ id: 'meter', label: 'Meter', value: Math.max(0, Math.min(TRACK_METERS, TRACK_METERS - hud.toGoal)), max: TRACK_METERS, tone: 'good' }],
                },
                open: null,
                onOpen: () => {},
                onAction: () => {},
              }}
            />
          </Suspense>
          {bannerText(hud, ansage) && (
            <div className="rmp-banner" aria-live="polite" data-phase={hud.phase}>
              {bannerText(hud, ansage)}
            </div>
          )}
          <HudRoot
            spec={RUMPEL_HUD}
            mode="laufen"
            touch={touchShown}
            onPlaced={setPlacement}
            widgets={{
              menuButton: <WorldMenu title="Rumpelpfad" onBack={() => navigate(worldReturnOr(paths.menu))} sections={menuSections} />,
              people: <PeopleBand {...people} />,
              run: (
                <RunTrack
                  phase={runPhase}
                  timeMs={hud.myMs ?? (runPhase === 'running' ? hud.raceMs : null)}
                  label="Rumpelpfad"
                  progress={{ done: Math.min(REST_COUNT, hud.rests), total: REST_COUNT, noun: 'Rastplätze' }}
                  bestMs={best?.ms ?? null}
                  stars={{ have: lastRun && lastRun.round === hud.round ? lastRun.stars : 0, total: RUMPEL_STARS }}
                  note={hud.mode || (runPhase === 'running' ? `noch ${hud.toGoal} m` : null)}
                />
              ),
              result: showResult ? (
                <ResultCard
                  title="Im Ziel!"
                  timeMs={lastRun!.ms}
                  bestMs={best?.ms ?? lastRun!.ms}
                  newBest={lastRun!.newBest}
                  stars={{ have: lastRun!.stars, total: RUMPEL_STARS }}
                  rows={oldBest ? [{ label: 'Dein alter Bestwert', value: formatRunClock(oldBest.ms) }] : []}
                  note={`Richtzeit für drei Sterne: ${Math.round(RUMPEL_PAR_MS / 1000)} s`}
                  team={team}
                  againLabel={code ? 'Zurück zum Start' : 'Nochmal laufen'}
                  backLabel="Weiter umschauen"
                  onAgain={() => {
                    handleReset();
                    if (code) {
                      // Im Raum läuft die Runde für alle weiter.
                      setDismissedRound(hud.round);
                      return;
                    }
                    // Allein beginnt sofort ein neuer Lauf, statt bis zum Rundenende zu warten.
                    setRestartNonce((n) => n + 1);
                    setLastRun(null);
                    recordedRound.current = -1;
                  }}
                  onBack={() => setDismissedRound(hud.round)}
                />
              ) : null,
            }}
          />
        </div>
      </div>
    </ConsoleFrame>
  );
}
