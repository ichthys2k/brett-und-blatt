import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { PeopleBand, WorldMenu, type WorldMenuSection } from '@brett-und-blatt/hud';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { Suspense, lazy, useCallback, useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { useWorldPeople } from '../welten/worldPeople';
import '../spielwiese/spielwiese.css';
import './minigolf.css';
import { GOLF_LEVELS, loadBestTotal, saveBestTotal, scoreWord } from './golfCourse';
import type { GolfHud } from './GolfStage';

/*
 * Minigolf `#/minigolf` (#2112, B1): sechs Bahnen allein, Ziehen und Loslassen wie eine Schleuder, auf Handy,
 * Maus und Controller-Zeiger gleich. Gewaltfrei und ohne Rangliste: gezählt wird nur gegen den eigenen Bestwert
 * auf diesem Gerät. Mehrspieler (B1b) und Klänge folgen. `three` lädt erst über `React.lazy`.
 */

const LazyStage = lazy(() => import('./GolfStage').then((m) => ({ default: m.GolfStage })));

const INITIAL_HUD: GolfHud = { strokes: 0, phase: 'aim', splashed: false, power: 0 };

export function ConsoleGolf() {
  const [webgl] = useState(() => canUseWebGL());
  const [index, setIndex] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [hud, setHud] = useState<GolfHud>(INITIAL_HUD);
  const [resetNonce, setResetNonce] = useState(0);
  const [holeDone, setHoleDone] = useState<number | null>(null);
  const [best, setBest] = useState<number | null>(() => loadBestTotal());
  const people = useWorldPeople({ roomState: null, connection: null });

  const level = GOLF_LEVELS[index]!;
  const finished = scores.length === GOLF_LEVELS.length;
  const total = scores.reduce((a, b) => a + b, 0);

  const goTo = useCallback((i: number) => {
    setIndex(i);
    setHoleDone(null);
    setHud(INITIAL_HUD);
    setResetNonce((n) => n + 1);
  }, []);

  const restartAll = useCallback(() => {
    setScores([]);
    goTo(0);
  }, [goTo]);

  const handleSunk = useCallback(
    (strokes: number) => {
      setHoleDone(strokes);
      setScores((prev) => {
        const next = [...prev.slice(0, index), strokes];
        if (next.length === GOLF_LEVELS.length) setBest(saveBestTotal(next.reduce((a, b) => a + b, 0)));
        return next;
      });
    },
    [index],
  );

  const next = () => {
    if (index + 1 < GOLF_LEVELS.length) goTo(index + 1);
    else setHoleDone(null);
  };

  const menuSections: WorldMenuSection[] = [
    {
      id: 'levels',
      title: 'Bahnen',
      items: GOLF_LEVELS.map((l, i) => ({ id: `bahn-${l.id}`, label: `${i + 1}. ${l.name}`, pressed: i === index, onSelect: () => goTo(i), attrs: { 'data-level': l.id } })),
    },
    {
      id: 'restart',
      items: [
        { id: 'bahn-neu', label: 'Bahn neu beginnen', onSelect: () => goTo(index) },
        { id: 'alles-neu', label: 'Alles von vorn', onSelect: restartAll },
      ],
    },
  ];

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Minigolf" subtitle="Sechs Bahnen allein">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const hintText = hud.splashed ? 'Ins Wasser gerollt: zurück an den letzten Platz, ohne Strafe.' : hud.strokes === 0 ? level.hint : '';

  return (
    <ConsoleFrame tab={null}>
      <div className="spw-shell" data-minigolf>
        <div className="spw-viewport">
          <WorldMenu title="Minigolf" onBack={() => navigate(paths.menu)} sections={menuSections} fixed />
          <PeopleBand {...people} fixed />
          <div className="mgf-board" aria-live="polite">
            <strong>
              Bahn {index + 1}/{GOLF_LEVELS.length} · {level.name}
            </strong>
            <span>
              Schläge: <strong data-strokes>{hud.strokes}</strong> · Par {level.par}
            </span>
            {hintText && <span className="mgf-hint">{hintText}</span>}
          </div>
          <Suspense fallback={<div className="spw-loading">Minigolf wird geladen...</div>}>
            <LazyStage level={level} resetNonce={resetNonce} onHud={setHud} onSunk={handleSunk} />
          </Suspense>
          {holeDone !== null && !finished && (
            <div className="mgf-card" role="dialog" aria-label="Bahn geschafft">
              <h2>{scoreWord(holeDone, level.par)}</h2>
              <p>
                {holeDone} {holeDone === 1 ? 'Schlag' : 'Schläge'} auf „{level.name}“ (Par {level.par}).
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={next} data-action="weiter">
                Nächste Bahn
              </button>
            </div>
          )}
          {finished && holeDone !== null && (
            <div className="mgf-card" role="dialog" aria-label="Alle Bahnen geschafft">
              <h2>Alle sechs Bahnen geschafft!</h2>
              <p>
                Zusammen {total} Schläge{best !== null && ` · dein Bestwert auf diesem Gerät: ${best}`}.
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={restartAll} data-action="nochmal">
                Noch einmal spielen
              </button>
            </div>
          )}
        </div>
      </div>
    </ConsoleFrame>
  );
}
