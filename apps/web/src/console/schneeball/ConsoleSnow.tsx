import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { PeopleBand, WorldMenu, type WorldMenuSection } from '@brett-und-blatt/hud';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { Suspense, lazy, useCallback, useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { useWorldPeople } from '../welten/worldPeople';
import '../spielwiese/spielwiese.css';
import '../minigolf/minigolf.css';
import './schneeball.css';
import { SNOW_BALLS, SNOW_MAX_POINTS, SNOW_STAR_POINTS, loadSnowBest, newSnowState, saveSnowBest, snowStars, snowThrown, snowWord, type SnowState } from './snowCourse';

/*
 * Schneeballwiese `#/schneeball` (#2107, A2): zehn Schneebälle auf Schneemänner, Zielscheiben und einen goldenen
 * Schneemann. Gewaltfrei (Ziele sind Dinge, ein Treffer lässt sie nur wackeln) und ohne Rangliste: gezählt wird gegen
 * den eigenen Bestwert auf diesem Gerät. `three` lädt erst über `React.lazy`.
 */

const LazyStage = lazy(() => import('./SnowStage').then((m) => ({ default: m.SnowStage })));

export function ConsoleSnow() {
  const [webgl] = useState(() => canUseWebGL());
  const [state, setState] = useState<SnowState>(newSnowState);
  const [last, setLast] = useState<{ text: string; key: number } | null>(null);
  const [best, setBest] = useState<number | null>(() => loadSnowBest());
  const [power, setPower] = useState(0);
  const [round, setRound] = useState(0);
  const people = useWorldPeople({ roomState: null, connection: null });

  const finished = state.ballsLeft === 0;

  const onResult = useCallback((hitId: string | null) => {
    setState((prev) => {
      const r = snowThrown(prev, hitId);
      setLast({ key: Date.now(), text: r.fresh ? `Treffer! +${r.gained}` : hitId ? 'Schon getroffen' : 'Daneben, nochmal!' });
      if (r.state.ballsLeft === 0) setBest(saveSnowBest(r.state.points));
      return r.state;
    });
  }, []);

  const again = useCallback(() => {
    setState(newSnowState());
    setLast(null);
    setRound((n) => n + 1);
  }, []);

  const menuSections: WorldMenuSection[] = [{ id: 'restart', items: [{ id: 'neu', label: 'Von vorn beginnen', onSelect: again }] }];

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Schneeballwiese" subtitle="Zehn Bälle, viele Ziele">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const stars = snowStars(state.points);
  return (
    <ConsoleFrame tab={null}>
      <div className="spw-shell" data-schneeball>
        <div className="spw-viewport">
          <WorldMenu title="Schneeballwiese" onBack={() => navigate(worldReturnOr(paths.menu))} sections={menuSections} fixed />
          <PeopleBand {...people} fixed />
          <div className="mgf-board" aria-live="polite">
            <strong>Schneeballwiese</strong>
            <span>
              Punkte: <strong data-points>{state.points}</strong> / {SNOW_MAX_POINTS} · Bälle: <strong data-balls>{state.ballsLeft}</strong> / {SNOW_BALLS}
            </span>
            <span>{'★'.repeat(stars)}{'☆'.repeat(SNOW_STAR_POINTS.length - stars)}</span>
            {state.ballsLeft === SNOW_BALLS && !last ? <span className="mgf-hint">Nach unten ziehen und loslassen: je weiter, desto weiter fliegt der Ball. Zur Seite ziehen lenkt.</span> : null}
          </div>
          {last && !finished && (
            <div key={last.key} className="snw-pop" aria-live="polite">
              {last.text}
            </div>
          )}
          {power > 0 && <div className="snw-power" style={{ width: `${Math.round(power * 100)}%` }} aria-hidden="true" />}
          <Suspense fallback={<div className="spw-loading">Schneeballwiese wird geladen...</div>}>
            <LazyStage key={round} ballsLeft={state.ballsLeft} hit={state.hit} onResult={onResult} onPower={setPower} />
          </Suspense>
          {finished && (
            <div className="mgf-card" role="dialog" aria-label="Runde geschafft">
              <h2>{snowWord(state.points)}</h2>
              <p>
                {state.points} von {SNOW_MAX_POINTS} Punkten · {'★'.repeat(stars)}
                {best !== null && ` · dein Bestwert auf diesem Gerät: ${best}`}
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={again} data-action="nochmal">
                Noch einmal werfen
              </button>
            </div>
          )}
        </div>
      </div>
    </ConsoleFrame>
  );
}
