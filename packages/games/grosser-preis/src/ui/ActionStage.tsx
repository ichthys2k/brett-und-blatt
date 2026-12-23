/*
 * Das offene Aktionsfeld: Titel, Material und Regeln groß, Countdown bzw. Stoppuhr, Strichliste je Team und am Ende die Punkte.
 * Die Uhr zählt jedes Gerät selbst ab dem letzten Start oder Anhalten; nur die Leitung bedient sie. Begriffe und Lösungen
 * stehen zugeklappt und nur auf dem Gerät der Leitung.
 */
import { math } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { actionInfo, MATH_LEVELS, MATH_TASKS } from '../actions';
import { ACTION_WORDS } from '../actionWords';
import { durationMs, openCell, share, TEAM_SYMBOLS, teamName, type PrizeMove, type PrizeState } from '../rules';
import { Fit } from './Fit';

type Send = (move: PrizeMove) => void;

/** `m:ss`; der Countdown rundet auf, die Stoppuhr zeigt Zehntel. */
export function clockText(ms: number, watch: boolean): string {
  const tenths = watch ? Math.floor(ms / 100) : Math.ceil(ms / 1000) * 10;
  const seconds = Math.floor(tenths / 10);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}${watch ? `,${tenths % 10}` : ''}`;
}

/**
 * Die Uhr. Sie zählt in einer eigenen Komponente, damit nicht zehnmal je Sekunde die ganze Fläche neu eingepasst wird.
 * `read` liefert die angezeigte Zeit im Augenblick eines Knopfdrucks; `onExpire` meldet das Ende des Countdowns.
 */
function Timer({ running, base, watch, read, onExpire }: { running: boolean; base: number; watch: boolean; read: RefObject<() => number>; onExpire: (() => void) | null }) {
  const [elapsed, setElapsed] = useState(0);
  const from = useRef(0);
  const at = (passed: number) => Math.round(watch ? base + passed : Math.max(0, base - passed));
  useEffect(() => {
    if (!running) return;
    from.current = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - from.current), 100);
    return () => {
      window.clearInterval(timer);
      setElapsed(0);
    };
  }, [running, base]);
  const ms = running ? at(elapsed) : base;
  read.current = () => (running ? at(performance.now() - from.current) : base);
  const expired = !watch && running && ms === 0;
  useEffect(() => {
    if (expired) onExpire?.();
    // Nur beim Ablaufen, nicht bei jeder neuen Sende-Funktion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired]);
  return (
    <p className="gp-timer" role="timer" data-over={(!watch && ms === 0) || undefined} data-running={running || undefined} aria-label={watch ? 'Stoppuhr' : 'Restzeit'}>
      {clockText(ms, watch)}
    </p>
  );
}

const shuffled = <T,>(list: readonly T[]): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/** Begriffe für die Leitung: zugeklappt, eine Zeile nach der anderen. */
function Words({ id }: { id: number }) {
  const entry = ACTION_WORDS[id]!;
  const [words] = useState(() => shuffled(entry.words));
  const [at, setAt] = useState(0);
  return (
    <details className="gp-peek" onToggle={(event) => event.currentTarget.open && event.currentTarget.scrollIntoView({ block: 'nearest' })}>
      <summary>{entry.label} – nur für die Leitung</summary>
      <p className="gp-info">Nicht an die Wand! Am Beamer-Gerät vorher das Bild dunkel schalten oder einfrieren.</p>
      <p className="gp-word" role="status">
        {words[at % words.length]}
      </p>
      <button type="button" className="bub-game-button" onClick={() => setAt((n) => n + 1)}>
        Nächstes
      </button>
    </details>
  );
}

export function ActionStage({ view, leader, legalMoves, onMove }: { view: PrizeState; leader: boolean; legalMoves: PrizeMove[]; onMove: Send }) {
  const [picked, setPicked] = useState<number[]>([]);
  const cell = openCell(view)!;
  const activity = view.activity!;
  const info = actionInfo(cell.action!);
  const watch = durationMs(view) === 0;
  const { running } = activity.clock;
  const read = useRef(() => activity.clock.ms);
  const over = !watch && !running && activity.clock.ms === 0;
  // Ob schon etwas zu stoppen ist: die Uhr läuft oder steht nicht bei null.
  const started = running || activity.clock.ms > 0;
  const task = cell.tasks?.[activity.level]?.[activity.task];
  const points = share(cell.value, picked.length);
  const toggle = (team: number) => setPicked((list) => (list.includes(team) ? list.filter((t) => t !== team) : [...list, team].sort((a, b) => a - b)));
  const main = () => {
    if (running) onMove({ type: 'clock', act: 'pause', ms: read.current() });
    else onMove({ type: 'clock', act: over ? 'reset' : 'start' });
  };
  const canReset = legalMoves.some((m) => m.type === 'clock' && m.act === 'reset');

  return (
    <div className="gp-stage">
      <p className="gp-head">
        {view.categories[view.open!.column]!.name} · {cell.value} Punkte · Aktion für alle Teams
      </p>
      <Fit>
        <h2 className="gp-action-title">{math(info.title)}</h2>
        {info.material && <p className="gp-material">Material: {info.material}</p>}
        {info.text && <p className="gp-rules">{math(info.text)}</p>}
        <Timer running={running} base={activity.clock.ms} watch={watch} read={read} onExpire={leader ? () => onMove({ type: 'timeUp' }) : null} />
        {over && (
          <p className="gp-verdict" role="status">
            ⏰ Die Zeit ist um!
          </p>
        )}
        {task && (
          <div className="gp-task">
            <p className="gp-info">
              Aufgabe {activity.task + 1} · {MATH_LEVELS[activity.level]}
            </p>
            <p className="gp-question">{math(task.prompt)}</p>
            {leader && (
              <>
                <details className="gp-peek" key={`${activity.level}:${activity.task}`}>
                  <summary>Lösung (für die Leitung)</summary>
                  <p className="gp-word">{math(task.answer)}</p>
                </details>
                <div className="gp-pick" role="group" aria-label="Rechenaufgaben">
                  <button type="button" className="bub-game-button" aria-disabled={activity.task === 0} onClick={() => activity.task > 0 && onMove({ type: 'task', level: activity.level, task: activity.task - 1 })}>
                    ‹ Zurück
                  </button>
                  <button type="button" className="bub-game-button" aria-disabled={activity.task + 1 >= MATH_TASKS} onClick={() => activity.task + 1 < MATH_TASKS && onMove({ type: 'task', level: activity.level, task: activity.task + 1 })}>
                    Nächste Aufgabe ›
                  </button>
                  {MATH_LEVELS.map((name, level) => (
                    <button key={name} type="button" className="bub-game-button" aria-pressed={level === activity.level} onClick={() => level !== activity.level && onMove({ type: 'task', level, task: 0 })}>
                      {name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {leader && info.id !== undefined && ACTION_WORDS[info.id] && <Words id={info.id} />}
      </Fit>
      <ul className="gp-tally" aria-label="Strichliste">
        {view.scores.map((_, team) => {
          const count = activity.tally[team]!;
          const time = activity.times[team];
          return (
            <li key={team} className="gp-chip gp-score-chip" data-team={team}>
              <span>
                <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span> {teamName(team)}
              </span>
              <span className="gp-points">
                {leader && (
                  <button type="button" className="bub-game-button" aria-disabled={count === 0} aria-label={`${teamName(team)}: Strich weg`} onClick={() => count > 0 && onMove({ type: 'tally', team, delta: -1 })}>
                    −
                  </button>
                )}
                <strong aria-label={`${count} Striche`}>{count}</strong>
                {leader && (
                  <button type="button" className="bub-game-button" aria-label={`${teamName(team)}: Strich dazu`} onClick={() => onMove({ type: 'tally', team, delta: 1 })}>
                    +
                  </button>
                )}
              </span>
              {count > 0 && (
                <span className="gp-strokes" aria-hidden="true">
                  {Array.from({ length: Math.ceil(count / 5) }, (_, i) => (
                    <span key={i} data-full={count >= (i + 1) * 5 || undefined}>
                      {'|'.repeat(count >= (i + 1) * 5 ? 4 : count % 5)}
                    </span>
                  ))}
                </span>
              )}
              {watch && time !== null && time !== undefined && <span className="gp-time">⏱ {clockText(time, true)}</span>}
              {watch && leader && (
                <button type="button" className="bub-game-button" aria-label={`${teamName(team)}: Zeit stoppen`} onClick={() => started && onMove({ type: 'time', team, ms: read.current() })}>
                  Zeit stoppen
                </button>
              )}
              {leader && (
                <button type="button" className="bub-game-button gp-toggle" data-team={team} aria-pressed={picked.includes(team)} aria-label={`${teamName(team)} bekommt Punkte`} onClick={() => toggle(team)}>
                  {picked.includes(team) ? '✓ Punkte' : 'Punkte?'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {leader && (
        <div className="gp-actions">
          <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={main}>
            {running ? '⏸ Pause' : over ? '↺ Neu' : '▶ Start'}
          </button>
          <button type="button" className="bub-game-button" aria-disabled={!canReset} onClick={() => canReset && onMove({ type: 'clock', act: 'reset' })}>
            ↺ Uhr neu
          </button>
          <button type="button" className="bub-game-button" disabled={picked.length === 0} onClick={() => onMove({ type: 'award', teams: picked })}>
            {picked.length === 0 ? 'Punkte geben' : picked.length === 1 ? `${points} Punkte geben` : `Je ${points} Punkte geben`}
          </button>
          <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'award', teams: [] })}>
            Niemand
          </button>
          <button type="button" className="bub-game-button gp-cancel" onClick={() => onMove({ type: 'cancel' })}>
            Abbrechen
          </button>
        </div>
      )}
    </div>
  );
}
