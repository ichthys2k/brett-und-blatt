import { orderAnswer, orderOfSubmission } from '@brett-und-blatt/engine';
import { askConfirm, type BoardProps, type GameUi, LearnPicker, math, QuestionBody, QuestionStem } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { arrangeForBoard, LEARN_MIN } from '../questions';
import { cellSuffix, currentQuestion, LEADER, leadingTeams, modeName, numberOf, openCell, orderPartsOf, playerSeats, REVEAL_MS, royaleOver, royaleWinners, share, survivors, TEAM_SYMBOLS, teamName, type AskMode, type PrizeMove, type PrizeState } from '../rules';
import { BoardMedia } from './BoardMedia';
import { BoardPicker } from './BoardPicker';
import './styles.css';

type Send = (move: PrizeMove) => void;

const MODE_ICONS: Record<AskMode, string> = { choice: '🔤', typed: '⌨️', estimate: '🎯', buzz: '🔔' };

/** Punktestand je Team; beim Korrigieren mit ±10 und „An die Reihe“. */
function Teams({ view, mine, fix, onMove }: { view: PrizeState; mine: number | null; fix: boolean; onMove: Send }) {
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

function Grid({ view, canPick, onMove }: { view: PrizeState; canPick: boolean; onMove: Send }) {
  // Eigene Tafeln haben unterschiedlich volle Spalten: Platzhalter halten die Felder gleich hoch.
  const rows = Math.max(...view.categories.map((category) => category.cells.length));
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
              aria-label={`${category.name} für ${cell.value} Punkte${cellSuffix(category, row)}${cell.done ? ', gespielt' : ''}`}
              onClick={() => onMove({ type: 'pick', column, row })}
            >
              {cell.done ? <span className="gp-taken">{cell.awarded.length ? cell.awarded.map((t) => TEAM_SYMBOLS[t]).join('') : '–'}</span> : cell.value}
            </button>
          ))}
          {Array.from({ length: rows - category.cells.length }, (_, i) => (
            <span key={`leer-${i}`} className="gp-blank" aria-hidden="true" />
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
    box.addEventListener('loadedmetadata', fit, true);
    return () => {
      observer.disconnect();
      box.removeEventListener('load', fit, true);
      box.removeEventListener('loadedmetadata', fit, true);
    };
  }, []);
  return (
    <div ref={ref} className="gp-content">
      {children}
    </div>
  );
}

/** Restzeit in Sekunden bis zur Frist der Spielleitung; null ohne Frist. */
function useCountdown(ms: number, dueAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (ms <= 0 || dueAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    setNow(Date.now());
    return () => window.clearInterval(timer);
  }, [ms, dueAt]);
  return ms > 0 && dueAt !== null ? Math.max(0, Math.ceil(Math.min(ms, dueAt - now) / 1000)) : null;
}

/** Wie viele je Team schon geantwortet haben. */
function Progress({ view }: { view: PrizeState }) {
  return (
    <ul className="gp-progress" aria-label="Antworten je Team">
      {view.scores.map((_, team) => {
        const seats = view.seatTeams.flatMap((t, seat) => (t === team ? [seat] : []));
        if (seats.length === 0) return null;
        const done = seats.filter((seat) => view.ask!.answers[seat] !== null).length;
        return (
          <li key={team} className="gp-chip" data-team={team}>
            <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span> {done}/{seats.length}
          </li>
        );
      })}
    </ul>
  );
}

/** Buzzer: wer in welcher Reihenfolge gedrückt hat und wer schon falsch lag. */
function Queue({ view, names }: { view: PrizeState; names: string[] | null }) {
  const ask = view.ask!;
  if (ask.queue.length === 0 && ask.locked.length === 0) return <p className="gp-info">Buzzer frei – wer weiß es?</p>;
  return (
    <ol className="gp-queue" aria-label="Reihenfolge am Buzzer">
      {ask.queue.map((seat, i) => (
        <li key={seat} className="gp-chip" data-team={view.seatTeams[seat]} data-first={i === 0 || undefined}>
          {i + 1}. {TEAM_SYMBOLS[view.seatTeams[seat]!]} {teamName(view.seatTeams[seat]!)}
          {names && ` (${names[seat]})`}
        </li>
      ))}
      {ask.locked.map((team) => (
        <li key={`l${team}`} className="gp-chip" data-team={team} data-locked>
          ✗ {teamName(team)}
        </li>
      ))}
    </ol>
  );
}

/** Die Auswahlantworten für alle: nur zum Lesen, in der Auflösung mit der richtigen. */
function Choices({ view }: { view: PrizeState }) {
  const question = currentQuestion(view)!;
  return (
    <ul className="gp-options" aria-label="Antworten">
      {question.options!.map((option, i) => (
        <li key={i} className="gp-option" data-correct={(view.phase === 'solution' && question.correct === i) || undefined}>
          <span className="gp-letter">{'ABCD'[i]}</span> {math(option)}
        </li>
      ))}
    </ul>
  );
}

/** Stand je Team in der Auflösung; die Leitung ändert hier die Punkte. */
function Tally({ view, leader, onMove }: { view: PrizeState; leader: boolean; onMove: Send }) {
  const ask = view.ask!;
  const value = openCell(view)!.value;
  return (
    <ul className="gp-tally" aria-label="Punkte für diese Frage">
      {view.scores.map((_, team) => {
        const tally = ask.tally[team]!;
        const points = ask.points[team]!;
        return (
          <li key={team} className="gp-chip" data-team={team} data-none={points === 0 || undefined}>
            <span>
              <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span> {teamName(team)}
              {(ask.mode === 'choice' || ask.mode === 'typed') && ` · ${tally.right}/${tally.of} richtig`}
              {ask.mode === 'estimate' && ` · ${tally.guess === undefined ? 'keine Schätzung' : tally.guess.toLocaleString('de-DE')}`}
            </span>
            <span className="gp-points">
              {leader && (
                <button type="button" className="bub-game-button" disabled={points === 0} aria-label={`${teamName(team)}: Vorschlag 10 weniger`} onClick={() => onMove({ type: 'points', team, delta: -10 })}>
                  −
                </button>
              )}
              <strong>+{points}</strong>
              {leader && (
                <button type="button" className="bub-game-button" disabled={points >= value} aria-label={`${teamName(team)}: Vorschlag 10 mehr`} onClick={() => onMove({ type: 'points', team, delta: 10 })}>
                  +
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Antworttext eines Platzes, wie ihn diese Sicht kennt. */
function answerText(view: PrizeState, value: string): ReactNode {
  const question = currentQuestion(view)!;
  if (view.ask!.mode === 'choice') return math(question.options?.[Number(value)] ?? '');
  // Gelegte Reihenfolge: ganz ausgeschrieben statt gekürzt mit Prüfsumme.
  const parts = view.ask!.mode === 'typed' ? orderPartsOf(question) : null;
  const order = parts && orderOfSubmission(parts, value);
  return order ? math(orderAnswer(order)) : value;
}

/** Die gemischten Teile einer Reihenfolge-Frage für alle: am Beamer und beim mündlichen Antworten. */
function Parts({ parts }: { parts: string[] }) {
  return (
    <ul className="gp-parts" aria-label="Diese Teile in die richtige Reihenfolge bringen">
      {parts.map((part) => (
        <li key={part}>{math(part)}</li>
      ))}
    </ul>
  );
}

/** Nur für die Leitung: alle Antworten, umwerten und für die Wand freigeben. */
function Answers({ view, legalMoves, names, onMove }: { view: PrizeState; legalMoves: PrizeMove[]; names: string[]; onMove: Send }) {
  const ask = view.ask!;
  const solved = view.phase === 'solution';
  const rows = ask.answers.flatMap((answer, seat) => (answer && answer.value !== null ? [{ answer, seat }] : []));
  if (rows.length === 0) return null;
  return (
    <ul className="gp-answers" aria-label="Antworten der Kinder">
      {rows.map(({ answer, seat }) => (
        <li key={seat} data-team={view.seatTeams[seat]}>
          <span className="gp-who">
            {view.royale ? '' : TEAM_SYMBOLS[view.seatTeams[seat]!]} {names[seat]}:
          </span>
          <span className="gp-what">{answerText(view, answer.value!)}</span>
          {solved && legalMoves.some((m) => m.type === 'mark' && m.seat === seat) && (
            <button type="button" className="bub-game-button" aria-pressed={!!answer.ok} aria-label={`${names[seat]}: ${answer.ok ? 'richtig' : 'falsch'}, anders werten`} onClick={() => onMove({ type: 'mark', seat })}>
              {answer.ok ? '✓' : '✗'}
            </button>
          )}
          {solved && legalMoves.some((m) => m.type === 'release' && m.seat === seat) && (
            <button type="button" className="bub-game-button" aria-pressed={!!answer.released} aria-label={`Antwort von ${names[seat]} ${answer.released ? 'verbergen' : 'an die Wand'}`} onClick={() => onMove({ type: 'release', seat })}>
              📺
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Freigegebene Antworten an der Wand und auf den Handys, ohne Namen. */
function Released({ view }: { view: PrizeState }) {
  const rows = view.ask!.answers.flatMap((answer, seat) => (answer?.released && answer.value !== null ? [{ value: answer.value, seat }] : []));
  if (rows.length === 0) return null;
  return (
    <ul className="gp-released" aria-label="Gezeigte Antworten">
      {rows.map(({ value, seat }) => (
        <li key={seat} className="gp-chip" data-team={view.seatTeams[seat]}>
          {TEAM_SYMBOLS[view.seatTeams[seat]!]} {value}
        </li>
      ))}
    </ul>
  );
}

/** Frage, Lösung oder Joker – der gemeinsame Teil aller Ansichten. */
function Question({ view, sorting = false, leader = false }: { view: PrizeState; sorting?: boolean; leader?: boolean }) {
  const q = currentQuestion(view);
  if (view.phase === 'joker' || !q) {
    const cell = openCell(view)!;
    return (
      <p className="gp-joker" role="status">
        <span aria-hidden="true">🃏</span> Joker!
        <small>
          {cell.value} Punkte für {teamName(view.turn)} – ohne Frage.
        </small>
      </p>
    );
  }
  const parts = orderPartsOf(q);
  return (
    <>
      <QuestionStem question={q.question} image={q.image} textClassName="gp-question" wrapClassName="gp-media" />
      {q.media && <BoardMedia key={q.media} id={q.media} solved={view.phase === 'solution'} leader={leader} />}
      {parts && !sorting && view.phase !== 'solution' && <Parts parts={parts} />}
      {view.phase === 'solution' && (
        <div className="gp-solution" role="status">
          {parts ? (
            <ol className="gp-answer gp-order" aria-label="Richtige Reihenfolge">
              {q.answer.split(' → ').map((part) => (
                <li key={part}>{math(part)}</li>
              ))}
            </ol>
          ) : (
            <p className="gp-answer">{math(q.answer)}</p>
          )}
          {q.aliases && <p className="gp-info">Auch richtig: {math(q.aliases.join(', '))}</p>}
          {q.info && <p className="gp-info">{math(q.info)}</p>}
        </div>
      )}
    </>
  );
}

const headline = (view: PrizeState): string => `${view.categories[view.open!.column]!.name} · ${openCell(view)!.value} Punkte · ${teamName(view.turn)} ist dran`;

/** Das offene Feld für die Leitung. */
function LeaderStage({ view, legalMoves, names, seconds, onMove }: { view: PrizeState; legalMoves: PrizeMove[]; names: string[]; seconds: number | null; onMove: Send }) {
  const [picked, setPicked] = useState<number[]>([]);
  const cell = openCell(view)!;
  const ask = view.ask;
  const points = share(cell.value, picked.length);
  const modes = legalMoves.flatMap((m) => (m.type === 'ask' ? [m.mode] : []));
  const toggle = (team: number) => setPicked((list) => (list.includes(team) ? list.filter((t) => t !== team) : [...list, team].sort((a, b) => a - b)));
  return (
    <div className="gp-stage">
      <p className="gp-head">
        {headline(view)}
        {view.phase === 'collect' && seconds !== null && <span className="gp-clock"> · ⏱ {seconds} s</span>}
      </p>
      <Fit>
        <Question view={view} leader />
        {view.phase === 'collect' && ask!.mode === 'choice' && <Choices view={view} />}
      </Fit>
      {view.phase === 'collect' && <Progress view={view} />}
      {view.phase === 'buzz' && <Queue view={view} names={names} />}
      {view.phase === 'solution' && ask && <Tally view={view} leader onMove={onMove} />}
      {(view.phase === 'collect' || view.phase === 'solution') && ask && ask.mode !== 'buzz' && <Answers view={view} legalMoves={legalMoves} names={names} onMove={onMove} />}
      <div className="gp-actions">
        {view.phase === 'question' && (
          <>
            <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: 'reveal' })}>
              Lösung zeigen
            </button>
            {modes.map((mode) => (
              <button key={mode} type="button" className="bub-game-button" onClick={() => onMove({ type: 'ask', mode })}>
                <span aria-hidden="true">{mode === 'typed' && orderPartsOf(currentQuestion(view)!) ? '🔢' : MODE_ICONS[mode]}</span> {modeName(mode, currentQuestion(view))}
              </button>
            ))}
          </>
        )}
        {view.phase === 'collect' && (
          <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: 'reveal' })}>
            Auswerten
          </button>
        )}
        {view.phase === 'buzz' && (
          <>
            <button type="button" className="bub-game-button bub-game-primary" data-gp-main disabled={ask!.queue.length === 0} onClick={() => onMove({ type: 'judge', ok: true })}>
              ✓ Richtig
            </button>
            <button type="button" className="bub-game-button" disabled={ask!.queue.length === 0} onClick={() => onMove({ type: 'judge', ok: false })}>
              ✗ Falsch
            </button>
            <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'reveal' })}>
              Lösung zeigen
            </button>
          </>
        )}
        {view.phase === 'joker' && (
          <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: 'award', teams: [view.turn] })}>
            +{cell.value} für {teamName(view.turn)}
          </button>
        )}
        {view.phase === 'solution' && ask && (
          <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: 'apply' })}>
            Punkte übernehmen
          </button>
        )}
        {view.phase === 'solution' && !ask && (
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
    </div>
  );
}

const hearts = (lives: number): string => '♥'.repeat(lives);

/** Battle Royale: alle Mitspieler mit ihren Leben; wer eben eines verloren hat, ist markiert. */
function Lives({ view, names, mine }: { view: PrizeState; names: string[]; mine: number | null }) {
  const royale = view.royale!;
  return (
    <ul className="gp-lives" aria-label="Leben">
      {playerSeats(view).map((seat) => {
        const lives = royale.lives[seat]!;
        return (
          <li key={seat} className="gp-life" data-out={lives === 0 || undefined} data-lost={royale.lost.includes(seat) || undefined} data-mine={mine === seat || undefined}>
            <span className="gp-life-name">{names[seat]}</span>
            <span className="gp-hearts" role="img" aria-label={lives === 0 ? 'ausgeschieden' : `${lives} Leben`}>
              {lives === 0 ? '✗' : hearts(lives)}
              {lives > 0 && lives < royale.maxLives && (
                <span className="gp-gone" aria-hidden="true">
                  {hearts(royale.maxLives - lives)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Eigenes Ergebnis nach der Auflösung einer Battle-Royale-Frage. */
function Verdict({ view, seat }: { view: PrizeState; seat: number }) {
  const royale = view.royale!;
  const lost = royale.lost.includes(seat);
  if (!lost && royale.lives[seat] === 0) return null;
  const text = lost ? (royale.lives[seat] === 0 ? '✗ Du bist raus – schau weiter zu.' : '✗ Ein Leben weg.') : royale.spared ? 'Diesmal verliert keiner.' : '✓ Du bleibst im Spiel!';
  return (
    <p className="gp-verdict" role="status" data-ok={!lost || undefined}>
      {text}
    </p>
  );
}

/** Battle Royale: die laufende Frage für Leitung, Handys und Wand. */
function RoyaleStage({ view, seat, leader, legalMoves, names, seconds, onMove }: { view: PrizeState; seat: number | null; leader: boolean; legalMoves: PrizeMove[]; names: string[]; seconds: number | null; onMove: Send }) {
  const royale = view.royale!;
  const q = royale.question;
  const collecting = view.phase === 'collect';
  const playing = seat !== null && (royale.lives[seat] ?? 0) > 0;
  return (
    <div className="gp-stage">
      <p className="gp-head">
        {q ? `Frage ${royale.number} von ${royale.total} · ` : ''}
        {survivors(view).length} im Spiel
        {seconds !== null && <span className="gp-clock"> · {collecting ? `⏱ ${seconds} s` : `weiter in ${seconds} s`}</span>}
      </p>
      {q && (
        <Fit>
          <Question view={view} sorting={collecting && playing && view.ask!.mode === 'typed'} />
          {view.ask!.mode === 'choice' && !(collecting && playing) && <Choices view={view} />}
          {collecting && playing && <Reply view={view} seat={seat} legalMoves={legalMoves} onMove={onMove} />}
          {view.phase === 'solution' && seat !== null && <Verdict view={view} seat={seat} />}
          {view.phase === 'solution' && royale.spared && seat === null && <p className="gp-info">Alle Übrigen hätten ihr letztes Leben verloren – diesmal verliert keiner.</p>}
          {collecting && seat !== null && !playing && <p className="gp-info">Du bist ausgeschieden und schaust zu.</p>}
          {collecting && leader && (
            <details className="gp-peek">
              <summary>Lösung vorab (nicht an die Wand!)</summary>
              <p>{math(q.answer)}</p>
            </details>
          )}
        </Fit>
      )}
      {!q && <p className="gp-joker">{view.phase === 'finished' ? '🏆' : leader ? 'Sind alle bereit?' : 'Gleich geht’s los!'}</p>}
      <Lives view={view} names={names} mine={seat} />
      {leader && q && <Answers view={view} legalMoves={legalMoves} names={names} onMove={onMove} />}
      {leader && view.phase !== 'finished' && (
        <div className="gp-actions">
          <button type="button" className="bub-game-button bub-game-primary" data-gp-main onClick={() => onMove({ type: view.phase === 'ready' ? 'start' : collecting ? 'reveal' : 'next' })}>
            {view.phase === 'ready' ? 'Start' : collecting ? 'Auswerten' : royaleOver(view) ? 'Zur Siegerehrung' : 'Nächste Frage'}
          </button>
        </div>
      )}
    </div>
  );
}

/** Die Antwort am eigenen Handy. */
function Reply({ view, legalMoves, seat, onMove }: { view: PrizeState; legalMoves: PrizeMove[]; seat: number; onMove: Send }) {
  const [bad, setBad] = useState(false);
  const ask = view.ask!;
  const question = currentQuestion(view)!;
  const own = ask.answers[seat];
  if (view.phase === 'buzz') {
    const can = legalMoves.some((m) => m.type === 'buzz');
    const team = view.seatTeams[seat]!;
    return (
      <>
        <button type="button" className="gp-buzzer" data-gp-main disabled={!can} onClick={() => onMove({ type: 'buzz' })}>
          <span aria-hidden="true">🔔</span> {can ? 'Buzzer!' : ask.locked.includes(team) ? 'Dein Team ist raus' : 'Dein Team hat gedrückt'}
        </button>
        <Queue view={view} names={null} />
      </>
    );
  }
  if (own) {
    return (
      <p className="gp-sent" role="status">
        ✓ Abgeschickt{own.value !== null && <>: {answerText(view, own.value)}</>}
      </p>
    );
  }
  if (ask.mode === 'choice') {
    return (
      <div className="gp-choose" role="group" aria-label="Deine Antwort">
        {question.options!.map((option, i) => (
          <button key={i} type="button" className="gp-option" disabled={legalMoves.length === 0} onClick={() => onMove({ type: 'choose', option: i })}>
            <span className="gp-letter">{'ABCD'[i]}</span> <span>{math(option)}</span>
          </button>
        ))}
      </div>
    );
  }
  const estimate = ask.mode === 'estimate';
  // Schätzen geht immer mit dem Zahlenfeld, Tippen mit dem Werkzeug der Aufgabe.
  const tool = estimate ? undefined : question.tool;
  return (
    <>
      <QuestionBody
        question=""
        typed={{
          questionKey: question.id,
          ...(tool ? { tool } : {}),
          ...(estimate ? { numeric: true } : { ...question.input, form: question.form, hint: question.hint }),
          giveUp: false,
          onSubmit: (text) => {
            if (estimate && numberOf(text) === null) return setBad(true);
            setBad(false);
            onMove({ type: 'text', text });
          },
        }}
      />
      {bad && (
        <p className="gp-info" role="alert">
          Bitte gib eine Zahl ein.
        </p>
      )}
    </>
  );
}

/** Das offene Feld an den Handys und an der Wand. */
function AudienceStage({ view, seat, legalMoves, seconds, onMove }: { view: PrizeState; seat: number | null; legalMoves: PrizeMove[]; seconds: number | null; onMove: Send }) {
  const ask = view.ask;
  const own = seat !== null ? ask?.answers[seat] : null;
  return (
    <div className="gp-stage">
      <p className="gp-head">
        {headline(view)}
        {view.phase === 'collect' && seconds !== null && <span className="gp-clock"> · ⏱ {seconds} s</span>}
      </p>
      <Fit>
        <Question view={view} sorting={view.phase === 'collect' && seat !== null && !own && ask?.mode === 'typed'} />
        {ask?.mode === 'choice' && openCell(view)!.question?.options && (view.phase === 'solution' || seat === null) && <Choices view={view} />}
        {view.phase === 'solution' && ask && (
          <>
            {own && ask.mode !== 'estimate' && (
              <p className="gp-verdict" role="status" data-ok={own.ok || undefined}>
                {own.ok ? '✓ Du lagst richtig!' : '✗ Diesmal nicht.'}
              </p>
            )}
            <Released view={view} />
          </>
        )}
        {(view.phase === 'collect' || view.phase === 'buzz') && seat !== null && <Reply view={view} seat={seat} legalMoves={legalMoves} onMove={onMove} />}
      </Fit>
      {view.phase === 'collect' && <Progress view={view} />}
      {view.phase === 'buzz' && seat === null && <Queue view={view} names={null} />}
      {view.phase === 'solution' && ask && <Tally view={view} leader={false} onMove={onMove} />}
    </div>
  );
}

/** Überschrift am Ende der Battle Royale: nur die Gewinner, keine Reihenfolge der anderen. */
function royaleTitle(view: PrizeState, names: string[]): string {
  const winners = royaleWinners(view);
  if (winners.length === playerSeats(view).length) return 'Unentschieden!';
  return `${winners.map((seat) => names[seat]).join(', ')} ${winners.length > 1 ? 'gewinnen' : 'gewinnt'}!`;
}

function Board({ view, legalMoves, onMove, viewer, display, seatNames, systemDueAt }: BoardProps<PrizeState, PrizeMove>) {
  const [fix, setFix] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const leader = !display && viewer === LEADER;
  const seat = !display && typeof viewer === 'number' && viewer !== LEADER ? viewer : null;
  const mine = seat !== null ? (view.seatTeams[seat] ?? null) : null;
  const seconds = useCountdown(view.phase === 'collect' ? view.ask!.ms : view.royale && view.phase === 'solution' ? REVEAL_MS : 0, systemDueAt ?? null);
  const step = `${view.phase}:${view.royale?.number ?? ''}:${view.open?.column ?? ''}:${view.open?.row ?? ''}`;
  const lastStep = useRef(step);

  // Controller und Tastatur: Beim Wechsel zwischen Tafel und Frage den Fokus auf den nächsten Knopf setzen.
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const active = document.activeElement;
    if (active && active !== document.body && !root.current?.contains(active)) return;
    root.current?.querySelector<HTMLElement>('[data-gp-main]:not(:disabled), .gp-option:not(:disabled), .gp-cell:not(:disabled)')?.focus({ preventScroll: true });
  }, [step]);

  const finish = async () => {
    if (await askConfirm({ title: 'Spiel beenden?', text: 'Danach folgt die Siegerehrung mit dem jetzigen Punktestand.', action: 'Beenden' })) onMove({ type: 'finish' });
  };
  const winners = leadingTeams(view);
  const stageKey = step.split(':').slice(1).join(':');

  return (
    <div ref={root} className="gp" data-phase={view.phase} data-mode={view.royale ? 'royale' : 'show'} data-role={leader ? 'leader' : seat !== null ? 'player' : 'display'}>
      {!view.royale && <Teams view={view} mine={mine} fix={fix && leader && view.phase === 'board'} onMove={onMove} />}
      {view.royale ? (
        <RoyaleStage key={stageKey} view={view} seat={seat} leader={leader} legalMoves={legalMoves} names={seatNames} seconds={seconds} onMove={onMove} />
      ) : !view.open ? (
        <Grid view={view} canPick={leader} onMove={onMove} />
      ) : leader ? (
        <LeaderStage key={stageKey} view={view} legalMoves={legalMoves} names={seatNames} seconds={seconds} onMove={onMove} />
      ) : (
        <AudienceStage key={stageKey} view={view} seat={seat} legalMoves={legalMoves} seconds={seconds} onMove={onMove} />
      )}
      {(view.phase === 'finished' || leader || (seat !== null && view.phase === 'board')) && (
        <div className="gp-foot">
          {view.phase === 'finished' ? (
            <p role="status">
              {view.royale ? royaleTitle(view, seatNames) : winners.length === view.teamCount ? 'Unentschieden!' : `${winners.map(teamName).join(' und ')} ${winners.length > 1 ? 'gewinnen' : 'gewinnt'}!`}
            </p>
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
          ) : view.royale ? null : (
            <p>
              Du spielst für {teamName(mine ?? 0)}. {teamName(view.turn)} wählt ein Feld.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export const gameUi: GameUi<PrizeState, PrizeMove> = {
  Board,
  SetupExtra: ({ options, setOption }) => (
    <>
      <BoardPicker value={options.tafel} setOption={setOption} />
      {!options.tafel && (
        <>
          <LearnPicker options={options} setOption={setOption} kind="choice" min={LEARN_MIN} images="files" arrange={arrangeForBoard} />
          <p className="text-sm text-muted">Ohne eigene Tafel oder eigenen Stoff kommen die Fragen aus dem Allgemeinwissen.</p>
        </>
      )}
    </>
  ),
  SeatSymbol: ({ seat, className = '' }) => <span className={className}>{seat === LEADER ? '🎓' : '🙂'}</span>,
  seatLabel: (seat) => (seat === LEADER ? 'Leitung' : `Platz ${seat + 1}`),
  seatDetail: (view, seat) => {
    if (seat === LEADER) return 'Leitung';
    if (!view.royale) return teamName(view.seatTeams[seat] ?? 0);
    const lives = view.royale.lives[seat] ?? 0;
    return lives === 0 ? 'ausgeschieden' : hearts(lives);
  },
  fullBleed: true,
  // Die Siegerehrung ehrt Teams, nicht Plätze; in der Battle Royale nur die Gewinner, ohne Reihenfolge der Ausgeschiedenen.
  ceremony: (view, seatNames) => {
    if (view.phase !== 'finished') return null;
    if (view.royale) {
      const winners = royaleWinners(view);
      return {
        title: royaleTitle(view, seatNames),
        result: winners.length === playerSeats(view).length ? { kind: 'draw' } : { kind: 'win', winners: winners.map((_, i) => i) },
        entries: winners.map((seat) => ({ name: seatNames[seat]!, score: view.royale!.lives[seat]!, symbol: <span aria-hidden="true">🏆</span> })),
      };
    }
    const winners = leadingTeams(view);
    const names = winners.map(teamName).join(' und ');
    return {
      title: winners.length === view.teamCount ? 'Unentschieden!' : winners.length > 1 ? `${names} gewinnen!` : `${names} gewinnt!`,
      // Liegen alle gleichauf, gibt es kein Treppchen, nur die Liste.
      result: winners.length === view.teamCount ? { kind: 'draw' } : { kind: 'win', winners },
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
    buzzed: 'los-pfiff',
    judged: (event) => (event.ok ? 'quiz-richtig' : 'quiz-falsch'),
    revealed: 'quiz-aufloesung',
    awarded: (event) => (event.ok ? 'quiz-richtig' : 'quiz-falsch'),
  },
};
