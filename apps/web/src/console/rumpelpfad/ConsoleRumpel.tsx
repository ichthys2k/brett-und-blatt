import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { AVATARS } from '@brett-und-blatt/online';
import { KnsEmpty, KnsPage, askAlert, askText } from '@brett-und-blatt/ui';
import { formatRunTime } from '@brett-und-blatt/physik3d/run';
import type { WorldCameraMode, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { GAME_SERVER, createRoom, useRoomConnection } from '../../lib/online';
import { askRoomPublic } from '../../lib/dreiD';
import { RoomVoice } from '../../components/RoomVoice';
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

  return (
    <ConsoleFrame tab={null}>
      {code && GAME_SERVER && <RoomVoice connection={connection} state={roomState} control={voiceControl} />}
      <div className="rmp-shell">
        <header className="rmp-hud" aria-label="Rumpelpfad-Steuerung">
          <div className="rmp-row">
            <button type="button" className="rmp-btn" onClick={() => navigate(paths.menu)}>
              Zurück
            </button>
            <h1 className="rmp-title">Rumpelpfad</h1>
            <div className="rmp-group" role="group" aria-label="Kameramodus">
              {CAMERAS.map((c) => (
                <button key={c.mode} type="button" className="rmp-btn" data-camera={c.mode} aria-pressed={cameraMode === c.mode} onClick={() => setCameraMode(c.mode)}>
                  {c.label}
                </button>
              ))}
            </div>
            <div className="rmp-group" role="group" aria-label="Optionen">
              <button type="button" className="rmp-btn" aria-pressed={quality === 'schoen'} onClick={() => setQuality((q) => (q === 'einfach' ? 'schoen' : 'einfach'))}>
                {quality === 'schoen' ? 'Figur: Rund' : 'Figur: Hart'}
              </button>
              <button type="button" className="rmp-btn" aria-pressed={forceTouch} onClick={() => setForceTouch((v) => !v)}>
                Touch
              </button>
              <button type="button" className="rmp-btn" data-action="ghosts" aria-pressed={ghosts > 0} onClick={() => setGhostStep((i) => (i + 1) % GHOST_STEPS.length)}>
                Testmenge: {ghosts + 1} Läufer
              </button>
              <button type="button" className="rmp-btn rmp-btn-accent" onClick={handleReset}>
                Zurück zum Start
              </button>
            </div>
            {GAME_SERVER && (
              <div className="rmp-group" role="group" aria-label="Mehrspieler">
                {!code ? (
                  <>
                    <button type="button" className="rmp-btn" data-action="create-room" disabled={roomBusy} onClick={() => void handleCreateRoom()}>
                      {roomBusy ? 'Erstelle...' : 'Online-Raum'}
                    </button>
                    <button type="button" className="rmp-btn" data-action="join-room" onClick={() => void handleJoinRoom()}>
                      Beitreten
                    </button>
                  </>
                ) : (
                  <>
                    <span className="rmp-code" aria-label="Raumcode">
                      {code}
                    </span>
                    <button type="button" className="rmp-btn" data-action="copy-room" onClick={handleCopyLink}>
                      {copied ? 'Kopiert!' : 'Link kopieren'}
                    </button>
                    <button type="button" className="rmp-btn" data-action="leave-room" onClick={handleLeaveRoom}>
                      Raum verlassen
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="rmp-stats" aria-live="polite">
            <span className="rmp-stat rmp-stat-strong">Läufer: {hud.runners} / {RUMPEL_MAX_PLAYERS}</span>
            <span className="rmp-stat">Im Ziel: {hud.finished}</span>
            <span className="rmp-stat">{hud.grounded ? 'Boden' : 'Luft'}</span>
            {hud.mode && <span className="rmp-stat rmp-stat-strong">{hud.mode}</span>}
            {code && (
              <span className="rmp-stat rmp-stat-strong">
                {roomState?.status === 'open'
                  ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Mitspieler: ${hud.peerCount ?? 0} · Kanal: ${netModeLabel(hud.netMode)}`
                  : roomState?.status === 'gone'
                    ? 'Raum nicht gefunden'
                    : 'Verbinde...'}
              </span>
            )}
            <span className="rmp-stat">FPS: {hud.fps}</span>
            <span className="rmp-stat">Aufrufe: {hud.drawCalls}</span>
            <span className="rmp-stat">Dreiecke: {hud.triangles}</span>
            <span className="rmp-stat">Lichter: {hud.lights}</span>
            {hud.drawCalls > 100 && <span className="rmp-stat rmp-stat-warn">Zeichenaufrufe über dem Budget (100)</span>}
          </div>
        </header>

        <div className="rmp-viewport">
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
