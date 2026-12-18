import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { CharacterProfileId } from '@brett-und-blatt/physik3d/character';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import type { WorldCameraMode } from '@brett-und-blatt/welt3d/light';
import { Suspense, lazy, useCallback, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { PLAYGROUND_CAMERA_LABELS, PLAYGROUND_CAMERA_MODES } from '../spielwiese/playgroundCourse';
import '../spielwiese/spielwiese.css';
import './bewegungslabor.css';
import { LABOR_DEFAULT_PROFILE } from './laborCourse';
import type { LaborHudSnapshot } from './LaborStage';

/*
 * Bewegungslabor `#/bewegungslabor` (#1759 M0): Parcours mit Messlatten (Stufen, Treppe, Schrägen,
 * Lücken, bewegte Plattform, Oberflächen, Wind, Wände, Hecht-Lücke, Kanten und Leiter) zum Abstimmen von Sprung und Lauf, mit umschaltbarem Bewegungsprofil
 * und Bodenkreis als Tiefenhilfe. Werkzeugseite für Entwurf und Abnahme (wie `#/spielwiese`),
 * daher unverlinkt, ohne i18n-Schlüssel. `three` und `physik3d` laden erst über `React.lazy`.
 */

const LazyStage = lazy(() => import('./LaborStage').then((m) => ({ default: m.LaborStage })));

const INITIAL_HUD: LaborHudSnapshot = {
  physicsReady: false,
  grounded: true,
  speed: 0,
  x: 0,
  y: 0,
  lastJump: null,
  goalReached: false,
  mode: '',
  dummy: 'steht',
};

const PROFILE_LABELS: Readonly<Record<CharacterProfileId, string>> = {
  precise: 'Präzise',
  soft: 'Weich',
};

export function ConsoleLabor() {
  const playerFigure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('third');
  const [quality, setQuality] = useState<Figure3dQuality>(() => figure3dQuality());
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [profile, setProfile] = useState<CharacterProfileId>(LABOR_DEFAULT_PROFILE);
  const [groundMarker, setGroundMarker] = useState(true);
  const [plumb, setPlumb] = useState(false);
  const [pushNonce, setPushNonce] = useState(0);
  const [dummyNonce, setDummyNonce] = useState(0);
  const [hud, setHud] = useState<LaborHudSnapshot>(INITIAL_HUD);

  const handleReset = useCallback(() => {
    setResetNonce((n) => n + 1);
    setHud(INITIAL_HUD);
  }, []);

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Bewegungslabor" subtitle="Messlatten für Sprung und Lauf (#1759)">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  return (
    <ConsoleFrame tab={null}>
      <div className="spw-shell">
        <header className="spw-hud" aria-label="Bewegungslabor-Steuerung">
          <div className="spw-hud-row">
            <button type="button" className="spw-btn" onClick={() => navigate(paths.menu)}>
              Zurück
            </button>
            <h1 className="spw-title">Bewegungslabor</h1>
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
            <div className="spw-group" role="group" aria-label="Bewegungsprofil">
              {(Object.keys(PROFILE_LABELS) as CharacterProfileId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className="spw-btn"
                  data-profile={id}
                  aria-pressed={profile === id}
                  onClick={() => setProfile(id)}
                >
                  {PROFILE_LABELS[id]}
                </button>
              ))}
            </div>
            <div className="spw-group" role="group" aria-label="Optionen">
              <button type="button" className="spw-btn" data-action="ground-marker" aria-pressed={groundMarker} onClick={() => setGroundMarker((v) => !v)}>
                Bodenkreis
              </button>
              <button type="button" className="spw-btn" data-action="plumb" aria-pressed={plumb} disabled={!groundMarker} onClick={() => setPlumb((v) => !v)}>
                Lotlinie
              </button>
              <button
                type="button"
                className="spw-btn"
                aria-pressed={quality === 'schoen'}
                onClick={() => setQuality((q) => (q === 'einfach' ? 'schoen' : 'einfach'))}
              >
                {quality === 'schoen' ? 'Figur: Rund' : 'Figur: Hart'}
              </button>
              <button type="button" className="spw-btn" aria-pressed={forceTouch} onClick={() => setForceTouch((v) => !v)}>
                Touch
              </button>
              <button type="button" className="spw-btn" data-action="push-test" onClick={() => setPushNonce((n) => n + 1)}>
                Stoß auslösen
              </button>
              <button type="button" className="spw-btn" data-action="dummy-reset" onClick={() => setDummyNonce((n) => n + 1)}>
                Dummy zurück
              </button>
              <button type="button" className="spw-btn spw-btn-accent" onClick={handleReset}>
                Neu starten
              </button>
            </div>
          </div>

          <div className="spw-stats bwl-measure" aria-live="off">
            <span className="spw-stat">{hud.grounded ? 'Boden' : 'Luft'}</span>
            <span className="spw-stat">
              Tempo: <strong>{hud.speed.toFixed(1)}</strong> m/s
            </span>
            <span className="spw-stat">
              Position: <strong>{hud.x.toFixed(1)}</strong> / <strong>{hud.y.toFixed(2)}</strong> m
            </span>
            <span className="spw-stat">
              Letzter Sprung:{' '}
              {hud.lastJump ? (
                <>
                  <strong>{hud.lastJump.height.toFixed(2)}</strong> m hoch, <strong>{hud.lastJump.distance.toFixed(2)}</strong> m weit
                </>
              ) : (
                'noch keiner'
              )}
            </span>
            {hud.mode && <span className="spw-stat">{hud.mode}</span>}
            <span className="spw-stat">
              Dummy: <strong>{hud.dummy}</strong>
            </span>
            {hud.goalReached && <span className="spw-stat spw-stat-goal">Ziel erreicht</span>}
            {!hud.physicsReady && <span className="spw-stat">Physik lädt...</span>}
          </div>
        </header>

        <div className="spw-viewport">
          <Suspense fallback={<div className="spw-loading">Bewegungslabor wird geladen...</div>}>
            <LazyStage
              playerFigure={playerFigure}
              cameraMode={cameraMode}
              quality={quality}
              forceTouch={forceTouch}
              resetNonce={resetNonce}
              profile={profile}
              groundMarker={groundMarker}
              plumb={plumb}
              pushNonce={pushNonce}
              dummyNonce={dummyNonce}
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
