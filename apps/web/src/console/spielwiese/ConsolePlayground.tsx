import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import type { WorldCameraMode } from '@brett-und-blatt/welt3d/light';
import { Suspense, lazy, useCallback, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import {
  PLAYGROUND_CAMERA_LABELS,
  PLAYGROUND_CAMERA_MODES,
  PLAYGROUND_STARS,
} from './playgroundCourse';
import type { PlaygroundHudSnapshot } from './PlaygroundStage';
import './spielwiese.css';

/*
 * Schau- und Test-Spielwiese unter `#/spielwiese` (#1615, #1587 Phase 6):
 * lädt `three`, `welt3d` und `physik3d` erst über `React.lazy`, sodass das Hauptpaket schlank bleibt.
 * Werkzeugtexte für Entwurf und Abnahme (wie `#/kulissen`), daher ohne i18n-Schlüssel und ohne Emoji.
 */

const LazyStage = lazy(() => import('./PlaygroundStage').then((m) => ({ default: m.PlaygroundStage })));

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

export function ConsolePlayground() {
  const playerFigure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('third');
  const [quality, setQuality] = useState<Figure3dQuality>(() => figure3dQuality());
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [hud, setHud] = useState<PlaygroundHudSnapshot>(INITIAL_HUD);

  const handleReset = useCallback(() => {
    setResetNonce((n) => n + 1);
    setHud(INITIAL_HUD);
  }, []);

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
          </div>

          <div className="spw-stats" aria-live="polite">
            <span className="spw-stat">
              Sterne: {hud.score} / {hud.totalStars}
            </span>
            <span className="spw-stat">Clip: {hud.clip}</span>
            <span className="spw-stat">{hud.grounded ? 'Boden' : 'Luft'}</span>
            {hud.goalReached && <span className="spw-stat spw-stat-goal">Ziel erreicht</span>}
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
