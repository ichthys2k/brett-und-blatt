import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { RunBoard } from '@brett-und-blatt/online';
import type { CharacterProfileId } from '@brett-und-blatt/physik3d/character';
import { formatRunDelta, formatRunTime, type StoredRun } from '@brett-und-blatt/physik3d/run';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import type { WorldCameraMode } from '@brett-und-blatt/welt3d/light';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { classData, loadClasses } from '../../lib/classes';
import { useFeature } from '../../lib/features';
import { useFigure } from '../../lib/figureStore';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { PLAYGROUND_CAMERA_LABELS, PLAYGROUND_CAMERA_MODES } from '../spielwiese/playgroundCourse';
import '../spielwiese/spielwiese.css';
import './bewegungslabor.css';
import { LABOR_DEFAULT_PROFILE } from './laborCourse';
import { laborLevelId, loadBestRun, saveBestRun, type LaborRunResult } from './lauf';
import type { LaborHudSnapshot } from './LaborStage';

/*
 * Bewegungslabor `#/bewegungslabor` (#1759 M0): Parcours mit Messlatten (Stufen, Treppe, Schrägen,
 * Lücken, bewegte Plattform, Oberflächen, Wind, Wände, Hecht-Lücke, Kanten, Leiter, Becken, Gleiter-Lücke, Auftriebssäule, Kriech-Tunnel, Doppelsprung-Block und Hangel-Kante) zum Abstimmen von Sprung und Lauf, mit umschaltbarem Bewegungsprofil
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
  runPhase: 'ready',
  runMs: 0,
  runCheckpoints: 0,
  runRespawns: 0,
  ghostMs: null,
  ghostDeltaMs: null,
  goalBlocked: false,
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
  const [doubleJump, setDoubleJump] = useState(false);
  const [groundMarker, setGroundMarker] = useState(true);
  const [plumb, setPlumb] = useState(false);
  const [pushNonce, setPushNonce] = useState(0);
  const [dummyNonce, setDummyNonce] = useState(0);
  const [hud, setHud] = useState<LaborHudSnapshot>(INITIAL_HUD);
  const level = laborLevelId(profile);
  const [bestRun, setBestRun] = useState<StoredRun | null>(() => loadBestRun(laborLevelId(LABOR_DEFAULT_PROFILE)));
  const [ghostOn, setGhostOn] = useState(true);
  const [lastRun, setLastRun] = useState<{ ms: number; best: boolean } | null>(null);
  // Klassen-Bestenliste (#1765): nur mit Schalter `speedrun-liste`, nur in einer Klasse; der Server prüft Mitgliedschaft und Vorgabe der Leitung.
  const classes = useMemo(() => loadClasses(), []);
  const [classCode, setClassCode] = useState<string | null>(classes[0]?.code ?? null);
  const listOn = useFeature('speedrun-liste', classCode);
  const [board, setBoard] = useState<RunBoard | null>(null);
  const [boardNote, setBoardNote] = useState('');
  const listActive = listOn && classCode !== null;

  useEffect(() => {
    setBestRun(loadBestRun(level));
    setLastRun(null);
  }, [level]);

  const loadBoard = useCallback(async () => {
    if (!listActive || !classCode) return;
    const reply = await classData<{ board?: RunBoard; error?: string }>(classCode, 'runBoard', { level });
    if (reply?.board) {
      setBoard(reply.board);
      setBoardNote('');
    } else {
      setBoard(null);
      setBoardNote(reply?.error ?? 'Die Liste ist gerade nicht erreichbar (oder die Leitung hat Ranglisten ausgeschaltet).');
    }
  }, [listActive, classCode, level]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const handleRunStart = useCallback(() => {
    // Die Serverzeit des Starts melden; ohne Verbindung läuft der Lauf trotzdem, nur die Klassenliste bekommt ihn dann nicht.
    if (listActive && classCode) void classData(classCode, 'runStart', { level });
  }, [listActive, classCode, level]);

  const handleRunFinish = useCallback(
    (result: LaborRunResult) => {
      const better = !bestRun || result.ms < bestRun.ms;
      setLastRun({ ms: result.ms, best: better });
      if (better) {
        const stored: StoredRun = { v: 1, ms: result.ms, at: Date.now(), replay: result.replay, ghost: result.ghost, respawns: result.respawns };
        saveBestRun(result.level, stored);
        setBestRun(stored);
      }
      if (listActive && classCode && (better || !board?.mine || result.ms < board.mine.ms)) {
        void classData<{ board?: RunBoard; error?: string }>(classCode, 'runSubmit', {
          level: result.level,
          ms: result.ms,
          respawns: result.respawns,
          replay: result.replay,
          checkpoints: result.checkpoints,
        }).then((reply) => {
          if (reply?.board) {
            setBoard(reply.board);
            setBoardNote('');
          } else setBoardNote(reply?.error ?? 'Die Zeit konnte der Klasse nicht gemeldet werden.');
        });
      }
    },
    [bestRun, listActive, classCode, board],
  );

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
              <button type="button" className="spw-btn" data-action="double-jump" aria-pressed={doubleJump} onClick={() => setDoubleJump((v) => !v)}>
                Doppelsprung
              </button>
              <button type="button" className="spw-btn" data-action="ghost" aria-pressed={ghostOn} disabled={!bestRun} onClick={() => setGhostOn((v) => !v)}>
                Geist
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
            <span className="spw-stat" data-run={hud.runPhase}>
              Zeit: <strong>{hud.runPhase === 'ready' ? 'bereit' : formatRunTime(hud.runMs)}</strong>
              {hud.runPhase === 'finished' && ' (Ziel)'}
            </span>
            <span className="spw-stat">
              Bestzeit: <strong>{bestRun ? formatRunTime(bestRun.ms) : '–'}</strong>
              {lastRun?.best && hud.runPhase === 'finished' && ' (neu!)'}
            </span>
            {ghostOn && hud.ghostDeltaMs !== null && (
              <span className="spw-stat">
                Geist: <strong>{formatRunDelta(hud.ghostDeltaMs)}</strong> s
              </span>
            )}
            <span className="spw-stat">
              Checkpoints: <strong>{hud.runCheckpoints}</strong>
              {hud.runRespawns > 0 && ` · Rücksprünge: ${hud.runRespawns}`}
            </span>
            {hud.goalBlocked && hud.runPhase === 'running' && <span className="spw-stat">Ziel zählt erst nach allen Checkpoints</span>}
            {doubleJump && <span className="spw-stat">Doppelsprung an: keine Zeitnahme</span>}
            {!hud.physicsReady && <span className="spw-stat">Physik lädt...</span>}
            <span className="spw-stat" data-hint="ducken">
              Ducken (Bonus hinter dem Ziel, nicht in der Zeitnahme): <strong>Z</strong> (Taste links unten, auf deutscher Tastatur Y), Gamepad <strong>B</strong> oder <strong>R3</strong>, Handy „Ducken“. Halten = Ducken und Kriechen; im Sprint oder kurz vor der Landung = Rolle.
            </span>
          </div>
        </header>

        {listActive && (
          <section className="spw-stats bwl-board" aria-label="Bestenliste der Klasse" data-board>
            <span className="spw-stat">
              <strong>Klassenliste</strong>
              {classes.length > 1 && (
                <select aria-label="Klasse" value={classCode ?? ''} onChange={(e) => setClassCode(e.target.value)}>
                  {classes.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </span>
            {board && board.entries.length > 0 ? (
              board.entries.map((e) => (
                <span key={e.id} className="spw-stat" data-me={e.me || undefined}>
                  {e.rank}. {e.avatar} {e.name}: <strong>{formatRunTime(e.ms)}</strong>
                  {e.suspicious && ' (wird geprüft)'}
                </span>
              ))
            ) : (
              <span className="spw-stat">{boardNote || 'Noch keine Zeit in der Klasse.'}</span>
            )}
            {board?.mine && board.mine.rank > board.entries.length && (
              <span className="spw-stat">
                Du: Platz {board.mine.rank}, <strong>{formatRunTime(board.mine.ms)}</strong>
              </span>
            )}
          </section>
        )}

        <div className="spw-viewport">
          <Suspense fallback={<div className="spw-loading">Bewegungslabor wird geladen...</div>}>
            <LazyStage
              playerFigure={playerFigure}
              cameraMode={cameraMode}
              quality={quality}
              forceTouch={forceTouch}
              resetNonce={resetNonce}
              profile={profile}
              doubleJump={doubleJump}
              groundMarker={groundMarker}
              plumb={plumb}
              pushNonce={pushNonce}
              dummyNonce={dummyNonce}
              bestRun={bestRun}
              ghostOn={ghostOn}
              onRunStart={handleRunStart}
              onRunFinish={handleRunFinish}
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
