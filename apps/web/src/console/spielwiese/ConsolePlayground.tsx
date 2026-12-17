import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { AVATARS } from '@brett-und-blatt/online';
import { KnsEmpty, KnsPage, askAlert, askText } from '@brett-und-blatt/ui';
import type { WorldCameraMode, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { GAME_SERVER, createRoom, useRoomConnection } from '../../lib/online';
import { navigate, pageAddress, paths } from '../../lib/router';
import { storage, type Profile } from '../../lib/storage';
import { ConsoleFrame } from '../ConsoleFrame';
import {
  PLAYGROUND_CAMERA_LABELS,
  PLAYGROUND_CAMERA_MODES,
  PLAYGROUND_STARS,
} from './playgroundCourse';
import { parsePlaygroundRoomInput } from './playgroundNet';
import type { PlaygroundHudSnapshot } from './PlaygroundStage';
import './spielwiese.css';

/*
 * Schau- und Test-Spielwiese unter `#/spielwiese[/<code>]` (#1615, #1616):
 * lädt `three`, `welt3d` (inkl. `MeshHostTransport`) und `physik3d` erst über `React.lazy`,
 * sodass das Hauptpaket schlank bleibt.
 * Werkzeugtexte für Entwurf und Abnahme (wie `#/kulissen`), daher ohne i18n-Schlüssel und ohne Emoji.
 */

const LazyStage = lazy(() => import('./PlaygroundStage').then((m) => ({ default: m.PlaygroundStage })));

export interface ConsolePlaygroundProps {
  code?: string;
  forceFallback?: boolean;
}

const INITIAL_HUD: PlaygroundHudSnapshot = {
  score: 0,
  totalStars: PLAYGROUND_STARS.length,
  clip: 'stehen',
  grounded: true,
  goalReached: false,
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  lights: 0,
  warnings: [],
  physicsReady: false,
};

function netModeLabel(mode: WorldNetChannelMode | undefined): string {
  if (mode === 'webrtc') return 'P2P';
  if (mode === 'fallback') return 'WS-Fallback';
  return 'Wartend';
}

export function ConsolePlayground({ code, forceFallback = false }: ConsolePlaygroundProps) {
  const playerFigure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('third');
  const [quality, setQuality] = useState<Figure3dQuality>(() => figure3dQuality());
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [hud, setHud] = useState<PlaygroundHudSnapshot>(INITIAL_HUD);
  const [roomBusy, setRoomBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const profile = useMemo<Profile | null>(() => {
    if (!code) return null;
    const saved = storage.loadProfile();
    if (saved && saved.name.trim()) return saved;
    return { name: 'Gast', avatar: AVATARS[0]! };
  }, [code]);

  const [roomState, connection] = useRoomConnection(code ?? '', profile);

  const handleReset = useCallback(() => {
    setResetNonce((n) => n + 1);
    setHud((prev) => ({
      ...INITIAL_HUD,
      ...(code ? { isHost: prev.isHost, peerCount: prev.peerCount, netMode: prev.netMode } : {}),
    }));
  }, [code]);

  const handleCreateRoom = useCallback(async () => {
    if (!GAME_SERVER || roomBusy) return;
    setRoomBusy(true);
    try {
      const nextCode = await createRoom({ isPublic: false });
      navigate(paths.playgroundRoom(nextCode, forceFallback ? { fallback: true } : undefined));
    } catch {
      await askAlert({
        title: 'Online-Raum nicht erreichbar',
        text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.',
      });
    } finally {
      setRoomBusy(false);
    }
  }, [forceFallback, roomBusy]);

  const handleJoinRoom = useCallback(async () => {
    const answer = await askText(
      {
        title: 'Spielwiese-Raum beitreten',
        text: 'Gib den 4-Emoji-Raumcode oder den Einladungs-Link ein.',
        action: 'Beitreten',
      },
      '',
    );
    if (!answer) return;
    const parsed = parsePlaygroundRoomInput(answer);
    if (!parsed) {
      await askAlert({
        title: 'Ungültiger Raumcode',
        text: 'Der Code besteht aus genau vier bekannten Raum-Bildern oder einem gültigen Spielwiese-Link.',
      });
      return;
    }
    navigate(paths.playgroundRoom(parsed, forceFallback ? { fallback: true } : undefined));
  }, [forceFallback]);

  const handleCopyLink = useCallback(() => {
    if (!code) return;
    const url = pageAddress(window.location, paths.playgroundRoom(code));
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  }, [code]);

  const handleLeaveRoom = useCallback(() => {
    connection?.leave();
    navigate(paths.playground);
  }, [connection]);

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Spielwiese" subtitle="3D-Testparcours (#1615)">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  return (
    <ConsoleFrame tab={null}>
      <div className="spw-shell">
        <header className="spw-hud" aria-label="Spielwiese-Steuerung">
          <div className="spw-hud-row">
            <button type="button" className="spw-btn" onClick={() => navigate(paths.menu)}>
              Zurück
            </button>
            <h1 className="spw-title">Spielwiese</h1>
            <div className="spw-group" role="group" aria-label="Kameramodus">
              {PLAYGROUND_CAMERA_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="spw-btn"
                  data-camera={mode}
                  aria-pressed={cameraMode === mode}
                  onClick={() => setCameraMode(mode)}
                >
                  {PLAYGROUND_CAMERA_LABELS[mode]}
                </button>
              ))}
            </div>
            <div className="spw-group" role="group" aria-label="Optionen">
              <button
                type="button"
                className="spw-btn"
                aria-pressed={quality === 'schoen'}
                onClick={() => setQuality((q) => (q === 'einfach' ? 'schoen' : 'einfach'))}
              >
                {quality === 'schoen' ? 'Figur: Rund' : 'Figur: Hart'}
              </button>
              <button
                type="button"
                className="spw-btn"
                aria-pressed={forceTouch}
                onClick={() => setForceTouch((v) => !v)}
              >
                Touch
              </button>
              <button type="button" className="spw-btn spw-btn-accent" onClick={handleReset}>
                Neu starten
              </button>
            </div>
            {GAME_SERVER && (
              <div className="spw-group" role="group" aria-label="Mehrspieler">
                {!code ? (
                  <>
                    <button
                      type="button"
                      className="spw-btn"
                      data-action="create-room"
                      disabled={roomBusy}
                      onClick={() => void handleCreateRoom()}
                    >
                      {roomBusy ? 'Erstelle...' : 'Online-Raum'}
                    </button>
                    <button
                      type="button"
                      className="spw-btn"
                      data-action="join-room"
                      onClick={() => void handleJoinRoom()}
                    >
                      Beitreten
                    </button>
                  </>
                ) : (
                  <>
                    <span className="spw-room-code" aria-label="Raumcode">
                      {code}
                    </span>
                    <button
                      type="button"
                      className="spw-btn"
                      data-action="copy-room"
                      onClick={handleCopyLink}
                    >
                      {copied ? 'Kopiert!' : 'Link kopieren'}
                    </button>
                    <button
                      type="button"
                      className="spw-btn"
                      data-action="leave-room"
                      onClick={handleLeaveRoom}
                    >
                      Raum verlassen
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="spw-stats" aria-live="polite">
            <span className="spw-stat">
              Sterne: {hud.score} / {hud.totalStars}
            </span>
            <span className="spw-stat">Clip: {hud.clip}</span>
            <span className="spw-stat">{hud.grounded ? 'Boden' : 'Luft'}</span>
            {hud.goalReached && <span className="spw-stat spw-stat-goal">Ziel erreicht</span>}
            {code && (
              <span className="spw-stat spw-stat-net">
                {roomState?.status === 'open'
                  ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Mitspieler: ${hud.peerCount ?? 0} · Kanal: ${netModeLabel(hud.netMode)}`
                  : roomState?.status === 'gone'
                    ? 'Raum nicht gefunden'
                    : 'Verbinde...'}
              </span>
            )}
            <span className="spw-stat">FPS: {hud.fps}</span>
            <span className="spw-stat">Aufrufe: {hud.drawCalls}</span>
            <span className="spw-stat">Dreiecke: {hud.triangles}</span>
            <span className="spw-stat">Lichter: {hud.lights}</span>
            {!hud.physicsReady && <span className="spw-stat">Physik lädt...</span>}
            {hud.warnings.length > 0 && <span className="spw-stat spw-stat-warn">{hud.warnings[0]}</span>}
          </div>
        </header>

        <div className="spw-viewport">
          <Suspense fallback={<div className="spw-loading">3D-Spielwiese wird geladen...</div>}>
            <LazyStage
              playerFigure={playerFigure}
              cameraMode={cameraMode}
              quality={quality}
              forceTouch={forceTouch}
              resetNonce={resetNonce}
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
