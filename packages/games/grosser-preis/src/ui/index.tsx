import { askConfirm, type BoardProps, type GameUi, LearnPicker, math, QuestionStem } from '@brett-und-blatt/ui';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { arrangeForBoard, LEARN_MIN } from '../questions';
import { LEADER, leadingTeams, openCell, share, TEAM_SYMBOLS, teamName, type PrizeMove, type PrizeState } from '../rules';
import './styles.css';

/** Punktestand je Team; beim Korrigieren mit ±10 und „An die Reihe“. */
function Teams({ view, mine, fix, onMove }: { view: PrizeState; mine: number | null; fix: boolean; onMove: (move: PrizeMove) => void }) {
  return (
    <ul className="gp-teams" aria-label="Punktestand">
      {view.scores.map((score, team) => {
        const turn = view.phase !== 'finished' && view.turn === team;
        return (
          <li key={team} className="gp-team" data-team={team} data-turn={turn || undefined}>
            <span className="gp-team-name">
              <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span> {teamName(team)}
              {mine === team && <span className="gp-mine"> (du)</span>}
            </span>
            <strong className="gp-score">{score}</strong>
            {turn && <span className="gp-turn">ist dran</span>}
            {fix && (
              <span className="gp-fix">
                <button type="button" className="bub-game-button" aria-label={`${teamName(team)}: 10 Punkte abziehen`} onClick={() => onMove({ type: 'adjust', team, delta: -10 })}>
                  −10
                </button>
                <button type="button" className="bub-game-button" aria-label={`${teamName(team)}: 10 Punkte dazu`} onClick={() => onMove({ type: 'adjust', team, delta: 10 })}>
                  +10
                </button>
                <button type="button" className="bub-game-button" disabled={turn} aria-label={`${teamName(team)} ist an der Reihe`} onClick={() => onMove({ type: 'turn', team })}>
                  ▶
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Grid({ view, canPick, onMove }: { view: PrizeState; canPick: boolean; onMove: (move: PrizeMove) => void }) {
  return (
    <div className="gp-grid" style={{ gridTemplateColumns: `repeat(${view.categories.length}, minmax(0, 1fr))` }}>
      {view.categories.map((category, column) => (
        <div key={column} className="gp-column" role="group" aria-label={category.name}>
          <h3 className="gp-category">
            <span lang="de">{math(category.name)}</span>
          </h3>
          {category.cells.map((cell, row) => (
            <button
              key={row}
              type="button"
              className="gp-cell"
              data-done={cell.done || undefined}
              disabled={cell.done || !canPick}
              aria-label={`${category.name} für ${cell.value} Punkte${cell.done ? ', gespielt' : ''}`}
              onClick={() => onMove({ type: 'pick', column, row })}
            >
              {cell.done ? <span className="gp-taken">{cell.awarded.length ? cell.awarded.map((t) => TEAM_SYMBOLS[t]).join('') : '–'}</span> : cell.value}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Verkleinert Schrift und Bild (`--gp-fit`), bis alles in die Fläche passt – am Beamer mit 720 Zeilen wäre sonst die Lösung
 * hinter der Knopfleiste abgeschnitten. Passt es auch dann nicht, lässt sich scrollen.
 */
function Fit({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fit = () => {
    const box = ref.current;
    if (!box) return;
    let scale = 1;
    box.style.setProperty('--gp-fit', '1');
    while (scale > 0.45 && box.scrollHeight > box.clientHeight + 1) {
      scale -= 0.05;
      box.style.setProperty('--gp-fit', scale.toFixed(2));
    }
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    // Bilder sind erst nach dem Laden so hoch wie sie sind.
    box.addEventListener('load', fit, true);
    return () => {
      observer.disconnect();
      box.removeEventListener('load', fit, true);
    };
  }, []);
  return (
    <div ref={ref} className="gp-content">
      {children}
    </div>
  );
}

/** Das offene Feld: Frage, nach dem Aufdecken die Lösung und die Vergabe der Punkte. */
function Stage({ view, leader, onMove }: { view: PrizeState; leader: boolean; onMove: (move: PrizeMove) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const cell = openCell(view)!;
  const q = cell.question;
  const solved = view.phase === 'solution';
  const points = share(cell.value, picked.length);
  const toggle = (team: number) => setPicked((list) => (list.includes(team) ? list.filter((t) => t !== team) : [...list, team].sort((a, b) => a - b)));
  return (
    <div className="gp-stage">
      <p className="gp-head">
        {view.categories[view.open!.column]!.name} · {cell.value} Punkte · {teamName(view.turn)} ist dran
      </p>
      <Fit>
        {view.phase === 'joker' || !q ? (
          <p className="gp-joker" role="status">
            <span aria-hidden="true">🃏</span> Joker!
            <small>
              {cell.value} Punkte für {teamName(view.turn)} – ohne Frage.
            </small>
          </p>
        ) : (
          <>
            <QuestionStem question={q.question} image={q.image} textClassName="gp-question" wrapClassName="gp-media" />
            {solved && (
              <div className="gp-solution" role="status">
                <p className="gp-answer">{math(q.answer)}</p>
                {q.aliases && <p className="gp-info">Auch richtig: {math(q.aliases.join(', '))}</p>}
                {q.info && <p className="gp-info">{math(q.info)}</p>}
              </div>
            )}
          </>
        )}
      </Fit>
      {leader && (
        <div className="gp-actions">
          {view.phase === 'question' && (
            <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: 'reveal' })}>
              Lösung zeigen
            </button>
          )}
          {view.phase === 'joker' && (
            <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: 'award', teams: [view.turn] })}>
              +{cell.value} für {teamName(view.turn)}
            </button>
          )}
          {solved && (
            <>
              <div className="gp-pick" role="group" aria-label="Wer bekommt Punkte?">
                {view.scores.map((_, team) => (
                  <button key={team} type="button" className="bub-game-button gp-toggle" data-team={team} data-gp-main={team === view.turn || undefined} aria-pressed={picked.includes(team)} onClick={() => toggle(team)}>
                    <span aria-hidden="true">{picked.includes(team) ? '✓' : TEAM_SYMBOLS[team]}</span> {teamName(team)}
                  </button>
                ))}
              </div>
              <button type="button" className="bub-game-button bub-game-primary" disabled={picked.length === 0} onClick={() => onMove({ type: 'award', teams: picked })}>
                {picked.length === 0 ? 'Teams antippen' : picked.length === 1 ? `${points} Punkte geben` : `Je ${points} Punkte geben`}
              </button>
              <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'award', teams: [] })}>
                Niemand
              </button>
            </>
          )}
          <button type="button" className="bub-game-button gp-cancel" onClick={() => onMove({ type: 'cancel' })}>
            Abbrechen
          </button>
        </div>
      )}
    </div>
  );
}

function Board({ view, legalMoves, onMove, viewer }: BoardProps<PrizeState, PrizeMove>) {
  const [fix, setFix] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const leader = legalMoves.length > 0;
  const mine = typeof viewer === 'number' ? (view.seatTeams[viewer] ?? null) : null;
  const step = `${view.phase}:${view.open?.column ?? ''}:${view.open?.row ?? ''}`;
  const lastStep = useRef(step);

  // Controller und Tastatur: Beim Wechsel zwischen Tafel und Frage den Fokus auf den nächsten Knopf setzen.
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const active = document.activeElement;
    if (active && active !== document.body && !root.current?.contains(active)) return;
    root.current?.querySelector<HTMLElement>('[data-gp-main]:not(:disabled), .gp-cell:not(:disabled)')?.focus({ preventScroll: true });
  }, [step]);

  const finish = async () => {
    if (await askConfirm({ title: 'Spiel beenden?', text: 'Danach folgt die Siegerehrung mit dem jetzigen Punktestand.', action: 'Beenden' })) onMove({ type: 'finish' });
  };
  const winners = leadingTeams(view);

  return (
    <div ref={root} className="gp" data-phase={view.phase}>
      <Teams view={view} mine={mine} fix={fix && leader && view.phase === 'board'} onMove={onMove} />
      {view.open ? (
        <Stage key={step.split(':').slice(1).join(':')} view={view} leader={leader} onMove={onMove} />
      ) : (
        <Grid view={view} canPick={leader} onMove={onMove} />
      )}
      <div className="gp-foot">
        {view.phase === 'finished' ? (
          <p role="status">{winners.length === view.teamCount ? 'Unentschieden!' : `${winners.map(teamName).join(' und ')} ${winners.length > 1 ? 'gewinnen' : 'gewinnt'}!`}</p>
        ) : leader ? (
          <>
            {view.phase === 'board' && (
              <button type="button" className="bub-game-button" aria-pressed={fix} onClick={() => setFix((on) => !on)}>
                ✎ Korrigieren
              </button>
            )}
            <button type="button" className="bub-game-button" onClick={finish}>
              🏁 Beenden
            </button>
          </>
        ) : (
          <p>{typeof viewer === 'number' && viewer !== LEADER ? 'Antworte mit deinem Team. Die Leitung bedient das Spiel.' : 'Die Leitung bedient das Spiel.'}</p>
        )}
      </div>
    </div>
  );
}

export const gameUi: GameUi<PrizeState, PrizeMove> = {
  Board,
  SetupExtra: ({ options, setOption }) => (
    <>
      <LearnPicker options={options} setOption={setOption} kind="choice" min={LEARN_MIN} images="files" arrange={arrangeForBoard} />
      <p className="text-sm text-muted">Ohne eigenen Stoff kommen die Fragen aus dem Allgemeinwissen.</p>
    </>
  ),
  SeatSymbol: ({ seat, className = '' }) => <span className={className}>{seat === LEADER ? '🎓' : '🙂'}</span>,
  seatLabel: (seat) => (seat === LEADER ? 'Leitung' : `Platz ${seat + 1}`),
  seatDetail: (view, seat) => (seat === LEADER ? 'Leitung' : teamName(view.seatTeams[seat] ?? 0)),
  fullBleed: true,
  // Die Siegerehrung ehrt Teams, nicht Plätze.
  ceremony: (view) => {
    if (view.phase !== 'finished') return null;
    const winners = leadingTeams(view);
    const names = winners.map(teamName).join(' und ');
    return {
      title: winners.length === view.teamCount ? 'Unentschieden!' : winners.length > 1 ? `${names} gewinnen!` : `${names} gewinnt!`,
      result: { kind: 'win', winners },
      entries: view.scores.map((score, team) => ({
        name: teamName(team),
        score,
        symbol: (
          <span className="gp-badge" data-team={team}>
            {teamName(team).replace('Team ', '').slice(0, 2)}
          </span>
        ),
      })),
    };
  },
  sounds: {
    picked: 'quiz-seite',
    joker: 'ansage-glocke',
    revealed: 'quiz-aufloesung',
    awarded: (event) => (event.ok ? 'quiz-richtig' : 'quiz-falsch'),
  },
};
