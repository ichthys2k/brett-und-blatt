import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { CharacterProfileId } from '@brett-und-blatt/physik3d/character';
import { formatRunDelta, formatRunTime, type StoredRun } from '@brett-und-blatt/physik3d/run';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { createWorldVrStore, vrLocomotionToggles, type WorldCameraMode } from '@brett-und-blatt/welt3d/light';
import { useVrLocomotionSettings } from '@brett-und-blatt/welt3d/vr-einstellungen';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { navigate, paths } from '../../lib/router';
import { PeopleBand, WorldMenu, type WorldMenuSection } from '@brett-und-blatt/hud';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { useWorldPeople } from '../welten/worldPeople';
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
const LazyVrButton = lazy(() => import('../welten/WorldVrEntry').then((m) => ({ default: m.WorldVrEntry })));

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
  // VR (#2063): Laufen und Arme wie in den anderen Welten; die Einstellungen gelten für alle Welten gemeinsam.
  const vrStore = useMemo(() => createWorldVrStore(), []);
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const level = laborLevelId(profile);
  const [bestRun, setBestRun] = useState<StoredRun | null>(() => loadBestRun(laborLevelId(LABOR_DEFAULT_PROFILE)));
  const [ghostOn, setGhostOn] = useState(true);
  const [lastRun, setLastRun] = useState<{ ms: number; best: boolean } | null>(null);
  const handleRunFinish = useCallback(
    (result: LaborRunResult) => {
      const better = !bestRun || result.ms < bestRun.ms;
      setLastRun({ ms: result.ms, best: better });
      if (better) {
        const stored: StoredRun = { v: 1, ms: result.ms, at: Date.now(), replay: result.replay, ghost: result.ghost, respawns: result.respawns };
        saveBestRun(result.level, stored);
        setBestRun(stored);
      }
    },
    [bestRun],
  );

  const handleReset = useCallback(() => {
    setResetNonce((n) => n + 1);
    setHud(INITIAL_HUD);
  }, []);

  // Leuteband oben rechts (G1 #1966): im Labor läuft man allein, die Party steht trotzdem dort.
  const people = useWorldPeople({ roomState: null, connection: null });
  // Weltmenü (G1 #1966): Kamera, Bewegungsprofil, Optionen und Proben aus der früheren Kopfzeile, gleiche Funktionen.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef, { fangErlaubt: cameraMode !== 'topdown' && cameraMode !== 'vrDiorama' });
  const bildschirm = immersionMenuItems(vm, 'Blick mit der Maus');
  const menuSections: WorldMenuSection[] = [
    ...(bildschirm.length > 0 ? [{ id: 'bildschirm', items: bildschirm }] : []),
    { id: 'view', items: PLAYGROUND_CAMERA_MODES.map((mode) => ({ id: `cam-${mode}`, label: PLAYGROUND_CAMERA_LABELS[mode], pressed: cameraMode === mode, onSelect: () => setCameraMode(mode), attrs: { 'data-camera': mode } })) },
    {
      id: 'figure',
      items: [
        ...(Object.keys(PROFILE_LABELS) as CharacterProfileId[]).map((id) => ({ id: `profil-${id}`, label: `Bewegung: ${PROFILE_LABELS[id]}`, pressed: profile === id, onSelect: () => setProfile(id), attrs: { 'data-profile': id } })),
        { id: 'figur', label: 'Figur rund', hint: 'Weiche Kanten statt Klötzchen', checked: quality === 'schoen', onToggle: (on: boolean) => setQuality(on ? 'schoen' : 'einfach') },
      ],
    },
    {
      id: 'vr',
      title: 'VR',
      items: [
        { id: 'vr-brille', label: 'VR-Brille', content: <Suspense fallback={null}><LazyVrButton store={vrStore} className="spw-btn" /></Suspense> },
        // Nur Ich-Ansicht, ohne Teleport (Läufe mit Geist werden aufgezeichnet) und ohne Palette (kein HUD zum Anzeigen).
        ...vrLocomotionToggles(vrLoco, setVrLoco, { noView: true, noTeleport: true, palette: false }),
      ],
    },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    { id: 'restart', items: [{ id: 'reset', label: 'Neu starten', onSelect: handleReset }] },
    {
      id: 'world',
      title: 'Messen und Proben',
      items: [
        { id: 'ground-marker', label: 'Bodenkreis', checked: groundMarker, onToggle: setGroundMarker, attrs: { 'data-action': 'ground-marker' } },
        { id: 'plumb', label: 'Lotlinie', checked: plumb, disabled: !groundMarker, onToggle: setPlumb, attrs: { 'data-action': 'plumb' } },
        { id: 'double-jump', label: 'Doppelsprung', hint: 'Ohne Zeitnahme', checked: doubleJump, onToggle: setDoubleJump, attrs: { 'data-action': 'double-jump' } },
        { id: 'ghost', label: 'Geist', checked: ghostOn, disabled: !bestRun, onToggle: setGhostOn, attrs: { 'data-action': 'ghost' } },
        { id: 'push-test', label: 'Stoß auslösen', onSelect: () => setPushNonce((n) => n + 1), attrs: { 'data-action': 'push-test' } },
        { id: 'dummy-reset', label: 'Dummy zurück', onSelect: () => setDummyNonce((n) => n + 1), attrs: { 'data-action': 'dummy-reset' } },
        {
          id: 'ducken',
          label: 'Ducken',
          hint: 'Bonus hinter dem Ziel, nicht in der Zeitnahme: Z (Taste links unten, auf deutscher Tastatur Y), Gamepad B, Handy „Ducken“. Halten = Ducken und Kriechen; im Sprint oder kurz vor der Landung = Rolle.',
          attrs: { 'data-hint': 'ducken' },
        },
      ],
    },
  ];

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
      <div ref={shellRef} className="spw-shell">

        <div className="spw-viewport">
          <WorldMenu title="Bewegungslabor" onBack={() => navigate(worldReturnOr(paths.menu))} sections={menuSections} fixed />
          <PeopleBand {...people} fixed />
          {/* Messwerte bleiben sichtbar (das Labor misst), jetzt als Tafel unter dem Weltmenü statt in der Kopfzeile (G1 #1966). */}
            <div className="spw-stats bwl-measure bwl-overlay" aria-live="off">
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
            </div>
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
              onRunStart={() => undefined}
              onRunFinish={handleRunFinish}
              onCameraChange={setCameraMode}
              onReset={handleReset}
              onHudUpdate={setHud}
              vrStore={vrStore}
              vrLoco={vrLoco}
            />
          </Suspense>
        </div>
      </div>
    </ConsoleFrame>
  );
}
