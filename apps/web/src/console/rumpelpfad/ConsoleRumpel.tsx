import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { AVATARS } from '@brett-und-blatt/online';
import { KnsEmpty, KnsPage, askAlert, askText } from '@brett-und-blatt/ui';
import { formatRunTime } from '@brett-und-blatt/physik3d/run';
import type { WorldCameraMode, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { GAME_SERVER, createRoom, useRoomConnection } from '../../lib/online';
import { askRoomPublic } from '../../lib/dreiD';
import { PeopleBand, WorldMenu, type WorldMenuSection } from '@brett-und-blatt/hud';
import { useRoomVoice } from '../../components/RoomVoice';
import { useWorldPeople } from '../welten/worldPeople';
import { useWorldVoice } from '../../lib/worldVoice';
import { navigate, pageAddress, paths } from '../../lib/router';
import { storage, type Profile } from '../../lib/storage';
import { ConsoleFrame } from '../ConsoleFrame';
import { parsePlaygroundRoomInput } from '../spielwiese/playgroundNet';
import { RUMPEL_MAX_PLAYERS } from './rumpelCourse';
import type { RumpelHud } from './RumpelStage';
import './rumpelpfad.css';

/*
 * Hindernisrennen „Rumpelpfad“ unter `#/rumpelpfad[/<code>]`: Testlevel für die 3D-Bausteine mit bis zu 64 Läufern.
 * Lädt `three`, `welt3d` und `physik3d` erst über `React.lazy`. Werkzeugtexte wie bei der Spielwiese.
 */

const LazyStage = lazy(() => import('./RumpelStage').then((m) => ({ default: m.RumpelStage })));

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

function bannerText(hud: RumpelHud): string {
  if (!hud.physicsReady) return 'Physik lädt …';
  if (hud.myMs !== null) return `Im Ziel: Platz ${hud.place ?? '–'} in ${formatRunTime(hud.myMs)}`;
  if (hud.phase === 'countdown') {
    const s = Math.ceil(hud.remainingMs / 1000);
    return s <= 3 ? String(Math.max(1, s)) : `Start in ${s} s`;
  }
  if (hud.phase === 'race') return hud.raceMs < 1200 ? 'Los!' : `${formatRunTime(hud.raceMs)} · noch ${hud.toGoal} m`;
  return `Runde zu Ende · nächste in ${Math.ceil(hud.remainingMs / 1000)} s`;
}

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
  const [ghostStep, setGhostStep] = useState(() => {
    const n = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('geister'));
    const i = GHOST_STEPS.findIndex((g) => g === n);
    return i >= 0 ? i : 0;
  });
  const [hud, setHud] = useState<RumpelHud>(INITIAL_HUD);
  const [roomBusy, setRoomBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const profile = useMemo<Profile | null>(() => {
    if (!code) return null;
    const saved = storage.loadProfile();
    if (saved && saved.name.trim()) return saved;
    return { name: 'Gast', avatar: AVATARS[0]! };
  }, [code]);
  const [roomState, connection] = useRoomConnection(code ?? '', profile);
  const voiceControl = useWorldVoice(connection, roomState);
  // Leuteband oben rechts mit Party, Mitspielern und Sprachknopf (G1 #1966).
  const roomVoiceNode = useRoomVoice(code && GAME_SERVER ? connection : null, roomState, voiceControl);
  const people = useWorldPeople({ roomState, connection, voiceControl, tools: roomVoiceNode });

  const handleReset = useCallback(() => setResetNonce((n) => n + 1), []);

  const nameOf = useCallback(
    (id: string): string => {
      if (id === 'ich' || id === roomState?.you) return 'Du';
      if (id.startsWith('geist-')) return `Geist ${Number(id.slice(6)) + 1}`;
      return roomState?.room?.members.find((m) => m.id === id)?.name ?? 'Läufer';
    },
    [roomState],
  );

  const handleCreateRoom = useCallback(async () => {
    if (!GAME_SERVER || roomBusy) return;
    setRoomBusy(true);
    try {
      const isPublic = await askRoomPublic();
      const nextCode = await createRoom({ isPublic, world: true, hub: 'rumpelpfad', voice: !isPublic });
      navigate(paths.obstacleRaceRoom(nextCode, forceFallback ? { fallback: true } : undefined));
    } catch {
      await askAlert({ title: 'Online-Raum nicht erreichbar', text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.' });
    } finally {
      setRoomBusy(false);
    }
  }, [forceFallback, roomBusy]);

  const handleJoinRoom = useCallback(async () => {
    const answer = await askText(
      { title: 'Rumpelpfad-Raum beitreten', text: 'Gib den 4-Emoji-Raumcode oder den Einladungs-Link ein.', action: 'Beitreten' },
      '',
    );
    if (!answer) return;
    const parsed = parsePlaygroundRoomInput(answer);
    if (!parsed) {
      await askAlert({ title: 'Ungültiger Raumcode', text: 'Der Code besteht aus genau vier bekannten Raum-Bildern oder einem gültigen Rumpelpfad-Link.' });
      return;
    }
    navigate(paths.obstacleRaceRoom(parsed, forceFallback ? { fallback: true } : undefined));
  }, [forceFallback]);

  const handleCopyLink = useCallback(() => {
    if (!code) return;
    const url = pageAddress(window.location, paths.obstacleRaceRoom(code));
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
  const roomStatus = code
    ? roomState?.status === 'open'
      ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Mitspieler: ${hud.peerCount ?? 0} · Kanal: ${netModeLabel(hud.netMode)}`
      : roomState?.status === 'gone'
        ? 'Raum nicht gefunden'
        : 'Verbinde...'
    : null;
  // Weltmenü (G1 #1966): Kamera, Optionen, Raum und Messwerte aus der früheren Kopfzeile, gleiche Funktionen.
  const menuSections: WorldMenuSection[] = [
    { id: 'view', items: CAMERAS.map((c) => ({ id: `cam-${c.mode}`, label: c.label, pressed: cameraMode === c.mode, onSelect: () => setCameraMode(c.mode), attrs: { 'data-camera': c.mode } })) },
    { id: 'figure', items: [{ id: 'figur', label: 'Figur rund', hint: 'Weiche Kanten statt Klötzchen', checked: quality === 'schoen', onToggle: (on) => setQuality(on ? 'schoen' : 'einfach') }] },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: !GAME_SERVER
        ? []
        : !code
          ? [
              { id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Raum', disabled: roomBusy, onSelect: () => void handleCreateRoom(), attrs: { 'data-action': 'create-room' } },
              { id: 'join-room', label: 'Beitreten', onSelect: () => void handleJoinRoom(), attrs: { 'data-action': 'join-room' } },
            ]
          : [
              { id: 'room-code', label: 'Raumcode', value: code },
              ...(roomStatus ? [{ id: 'netz', label: roomStatus }] : []),
              { id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', stay: true, onSelect: handleCopyLink, attrs: { 'data-action': 'copy-room' } },
              { id: 'leave-room', label: 'Raum verlassen', onSelect: handleLeaveRoom, attrs: { 'data-action': 'leave-room' } },
            ],
    },
    { id: 'restart', items: [{ id: 'reset', label: 'Zurück zum Start', onSelect: handleReset }] },
    {
      id: 'world',
      title: 'Lauf und Messwerte',
      items: [
        { id: 'ghosts', label: 'Testmenge', hint: 'Geister laufen den Weg mit', value: `${ghosts + 1} Läufer`, stay: true, onSelect: () => setGhostStep((i) => (i + 1) % GHOST_STEPS.length), attrs: { 'data-action': 'ghosts' } },
        { id: 'laeufer', label: 'Läufer', value: `${hud.runners} / ${RUMPEL_MAX_PLAYERS}` },
        { id: 'im-ziel', label: 'Im Ziel', value: String(hud.finished) },
        { id: 'boden', label: 'Figur', value: `${hud.grounded ? 'Boden' : 'Luft'}${hud.mode ? ` · ${hud.mode}` : ''}` },
        { id: 'technik', label: 'Bilder je Sekunde, Aufrufe, Dreiecke, Lichter', value: `${hud.fps} · ${hud.drawCalls} · ${hud.triangles} · ${hud.lights}`, ...(hud.drawCalls > 100 ? { hint: 'Zeichenaufrufe über dem Budget (100)' } : {}) },
      ],
    },
  ];

  return (
    <ConsoleFrame tab={null}>
      <div className="rmp-shell">

        <div className="rmp-viewport">
          <WorldMenu title="Rumpelpfad" onBack={() => navigate(paths.menu)} sections={menuSections} fixed />
          <PeopleBand {...people} fixed />
          <div className="rmp-banner" aria-live="polite" data-phase={hud.phase}>
            {bannerText(hud)}
          </div>
          {hud.top.length > 0 && (
            <aside className="rmp-board" aria-label="Rangliste dieser Runde">
              <h2>Im Ziel</h2>
              <ol>
                {hud.top.map((f) => (
                  <li key={f.by} data-me={nameOf(f.by) === 'Du'}>
                    <span>{nameOf(f.by)}</span>
                    <span>{formatRunTime(f.ms)}</span>
                  </li>
                ))}
              </ol>
            </aside>
          )}
          <Suspense fallback={<div className="rmp-loading">Rumpelpfad wird geladen...</div>}>
            <LazyStage
              playerFigure={playerFigure}
              cameraMode={cameraMode}
              quality={quality}
              forceTouch={forceTouch}
              resetNonce={resetNonce}
              ghosts={ghosts}
              connection={connection}
              roomState={roomState}
              iceServerUrl={GAME_SERVER}
              forceFallback={forceFallback}
              onCameraChange={setCameraMode}
              onReset={handleReset}
              onHudUpdate={setHud}
            />
          </Suspense>
        </div>
      </div>
    </ConsoleFrame>
  );
}
