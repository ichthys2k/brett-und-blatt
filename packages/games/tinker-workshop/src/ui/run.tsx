/** Lauf und Ergebnis: Uhr zum Abspielen, Waren auf den Bahnen und die Ergebniskarte. */
import { WARES } from '@brett-und-blatt/fabrik';
import { useEffect, useMemo, useRef, useState } from 'react';
import { advancePlayback, createPlayback, wareDots, type Playback } from '../playback';
import { stepText } from '../course';
import { needOf, PUZZLES, puzzleOf } from '../puzzles';
import { solutionMarks, usedCells, type TinkerState } from '../rules';
import { WareIcon } from './icons';
import { spotOf, type Geometry } from './Scene';
import { courseDone } from './course';
import { readTries, type Try } from './tries';

export type Speed = 1 | 4;

const reducedMotion = (): boolean => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Ein laufendes Abspielen. `frame` zählt nur die gezeichneten Bilder. */
export interface Running {
  play: Playback;
  speed: Speed;
  /** Takt mit Zwischenschritt. */
  time: number;
  setSpeed: (speed: Speed) => void;
  skip: () => void;
  stop: () => void;
}

/** Spielt den Lauf von `state` ab, solange `on`; `onEnd` kommt genau einmal am Ende. */
export function useRunning(state: TinkerState, on: boolean, onEnd: () => void, stop: () => void): Running | null {
  const [speed, setSpeed] = useState<Speed>(1);
  const [time, setTime] = useState(0);
  const play = useMemo(() => (on && state.run ? createPlayback(state) : null), [on, state]);
  const clock = useRef(0);
  const end = useRef(onEnd);
  end.current = onEnd;
  const pace = useRef(speed);
  pace.current = speed;

  useEffect(() => {
    if (!play) return undefined;
    clock.current = 0;
    setTime(0);
    let frame = 0;
    let last: number | null = null;
    const step = (now: number): void => {
      // Nach einer Pause (Reiter im Hintergrund) nicht in einem Sprung nachholen.
      const passed = last === null ? 0 : Math.min(250, now - last);
      last = now;
      clock.current = Math.min(play.end, clock.current + (passed / 50) * pace.current);
      advancePlayback(play, clock.current);
      setTime(clock.current);
      if (clock.current >= play.end) end.current();
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [play]);

  if (!play) return null;
  return {
    play, speed, time, setSpeed, stop,
    skip: () => {
      clock.current = play.end;
      advancePlayback(play, play.end);
      setTime(play.end);
      end.current();
    },
  };
}

/** Die Waren über dem Brett. Mit „Bewegung verringern“ stehen sie auf ihren Feldern. */
export function Wares({ g, running }: { g: Geometry; running: Running }) {
  const dots = wareDots(running.play.site, running.time, reducedMotion());
  return (
    <svg className="tuw-wares" viewBox={`0 0 ${g.cols * 10} ${g.rows * 10}`} aria-hidden="true">
      {dots.map((dot, i) => {
        const [x, y] = g.turned ? [dot.y, dot.x] : [dot.x, dot.y];
        return (
          <g key={i} transform={`translate(${x * 10} ${y * 10})`}>
            <circle r={2.7} />
            <WareIcon ware={dot.ware} x={0} y={0} size={4.4} />
          </g>
        );
      })}
    </svg>
  );
}

/** Was in der laufenden Minute je Ziel angekommen ist. */
export function countText(state: TinkerState, counts: readonly number[]): string {
  return puzzleOf(state.puzzle).goals.map((goal, i) => `${WARES[goal.ware]!.name} ${counts[i]} von ${needOf(goal)}${goal.wagon ? ' im Wagen' : ''}`).join(', ');
}

const MARKS = ['Muster einfach', 'Muster gut', 'Muster knapp'] as const;

interface ResultProps {
  state: TinkerState;
  /** Satz zur engsten Stelle, null wenn geschafft. */
  problem: string | null;
  canFinish: boolean;
  onFinish: () => void;
  onClose: () => void;
  onReplay: () => void;
  onShow?: () => void;
  /** Erst nach mehreren erfolglosen Läufen. */
  onSkip?: () => void;
}

export function ResultCard({ state, problem, canFinish, onFinish, onClose, onReplay, onShow, onSkip }: ResultProps) {
  const run = state.run!;
  const solved = run.solved;
  const cells = usedCells(state);
  const marks = useMemo(() => solutionMarks(state.puzzle), [state.puzzle]);
  const [tries] = useState<Try[]>(() => readTries(state.puzzle));
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus({ preventScroll: true }), []);
  const goals = puzzleOf(state.puzzle).goals;
  const last = run.minutes[run.minutes.length - 1]!;
  // Die eigene Lösung ist hier schon gemerkt.
  const all = solved && PUZZLES.every((p) => courseDone().has(p.id));

  return (
    <div className="tuw-result" role="dialog" aria-label="Ergebnis">
      <div className="tuw-card">
        <h2>{solved ? 'Geschafft!' : 'Noch nicht geschafft'}</h2>
        <p>{all ? `Alle ${PUZZLES.length} Aufträge geschafft. Du bist jetzt Werkmeister!` : stepText(state.puzzle)}</p>
        {solved ? (
          <table>
            <thead>
              <tr><th scope="col" /><th scope="col">Felder</th><th scope="col">Minuten</th></tr>
            </thead>
            <tbody>
              <tr className="tuw-own"><th scope="row">Dein Lauf</th><td>{cells}</td><td>{run.minutes.length}</td></tr>
              {marks.map((mark, i) => (
                <tr key={i}><th scope="row">{MARKS[i]}</th><td>{mark.cells}</td><td>{mark.minutes}</td></tr>
              ))}
              {tries.filter((t) => t.cells !== cells || t.minutes !== run.minutes.length).slice(0, 2).map((t, i) => (
                <tr key={`t${i}`} className="tuw-old"><th scope="row">Früher</th><td>{t.cells}</td><td>{t.minutes}</td></tr>
              ))}
            </tbody>
          </table>
        ) : (
          <>
            <ul>
              {goals.map((goal, i) => (
                <li key={i}>{WARES[goal.ware]!.name}: {last[i]} von {needOf(goal)} {goal.wagon ? `im letzten Wagen (alle ${goal.wagon.every} Minuten)` : 'je Minute'}</li>
              ))}
            </ul>
            <p>{problem ?? 'Alles kommt an, aber noch nicht drei Minuten hintereinander.'}</p>
          </>
        )}
        <div className="tuw-card-buttons">
          {solved && canFinish && <button ref={primary} type="button" className="bub-game-button bub-game-button-primary tuw-next" onClick={onFinish}>Weiter</button>}
          {!solved && onShow && <button type="button" className="bub-game-button" onClick={onShow}>Wo ist es eng?</button>}
          <button ref={solved && canFinish ? undefined : primary} type="button" className="bub-game-button" onClick={onClose}>{solved ? 'Sparsamer bauen' : 'Weiter bauen'}</button>
          <button type="button" className="bub-game-button" onClick={onReplay}>Nochmal ansehen</button>
          {!solved && onSkip && <button type="button" className="bub-game-button" onClick={onSkip}>Auftrag überspringen</button>}
        </div>
      </div>
    </div>
  );
}
