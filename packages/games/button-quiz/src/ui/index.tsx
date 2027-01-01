import type { CompanionReaction } from '@brett-und-blatt/engine';
import { intoViewOnMount, SharedGoalBar, answerPartKind, answerSpeechParts, type BoardProps, type GameUi, LearnPicker, math, optionOfPart, QuestionBody, questionSpeechParts, RoundWall, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { answerMsOf, BUTTON_LEARN_MIN, buttonLearningReport, type ButtonMove, type ButtonState } from '../rules';
import './styles.css';

const nameOf = (names: string[], seat: number) => names[seat] ?? `Platz ${seat + 1}`;

/** Punktestand, nach Punkten geordnet. */
function Scores({ view, names, mine }: { view: ButtonState; names: string[]; mine?: number[] }) {
  const rows = view.scores.map((score, seat) => ({ score, seat })).sort((a, b) => b.score - a.score || a.seat - b.seat);
  return (
    <ol className="bqz-scores" aria-label="Punktestand">
      {rows.map(({ score, seat }) => (
        <li key={seat} data-mine={mine?.includes(seat) || undefined} data-buzzer={view.buzzer === seat || undefined} data-locked={(view.phase === 'ask' && view.locked.includes(seat)) || undefined}>
          <span className="bqz-name">{nameOf(names, seat)}</span>
          <strong>{score}</strong>
          {view.phase === 'reveal' && view.gained[seat] ? <span className="bqz-gain" data-minus={view.gained[seat]! < 0 || undefined}>{view.gained[seat]! > 0 ? `+${view.gained[seat]}` : view.gained[seat]}</span> : null}
        </li>
      ))}
    </ol>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, humanSeats, invite }: BoardProps<ButtonState, ButtonMove>) {
  const [showWall, setShowWall] = useState(false);
  // Am gemeinsamen Gerät gibt es je Mensch einen Buzzer, sonst nur den eigenen.
  const controls = humanSeats ?? (typeof viewer === 'number' ? [{ seat: viewer, legalMoves, onMove }] : []);
  const question = view.questions[view.round] ?? null;
  const revealed = view.phase === 'reveal';
  const buzzerControl = controls.find((c) => c.seat === view.buzzer);
  const canPick = view.phase === 'answer' && buzzerControl !== undefined && buzzerControl.legalMoves.some((m) => m.type === 'pick' || m.type === 'typed');
  const next = controls.find((c) => c.legalMoves.some((m) => m.type === 'next'));
  const mine = controls.map((c) => c.seat);
  // Vorlesen (#1508): Frage mit Antworten, nach dem Aufdecken die Auflösung (die richtige Antwort erst dann).
  const speechParts = !question ? null : revealed ? answerSpeechParts(view.solver !== null, question.options[question.correct] ?? '', question.info) : questionSpeechParts(question.text, question.options);
  const speech = useSpokenParts(speechParts, `${revealed ? 'a' : 'q'}:${view.round}`);
  const speakingOption = revealed ? null : optionOfPart(speech.part);
  const revealKind = revealed && question ? answerPartKind(speech.part, view.solver !== null, Boolean(question.info)) : null;
  const timerMs = view.phase === 'ask' ? view.askMs : view.phase === 'answer' ? answerMsOf(view) : 0;

  const goal = (over: boolean) => (view.shared === undefined ? null : <SharedGoalBar done={view.solvedCount ?? 0} max={view.askedCount ?? 0} target={view.shared} label="Gelöste Fragen" over={over} />);

  if (view.phase === 'finished' || !question) {
    const best = Math.max(...view.scores);
    return (
      <div className="bqz" data-phase="finished">
        <div className="bqz-over" role="status">
          <h2>{view.shared === undefined ? `${view.scores.flatMap((s, i) => (s === best ? [nameOf(seatNames, i)] : [])).join(' und ')} gewinnt!` : 'Alle Fragen sind durch.'}</h2>
          {goal(true)}
        </div>
        <Scores view={view} names={seatNames} mine={mine} />
      </div>
    );
  }

  return (
    <div className="bqz" data-phase={view.phase}>
      {goal(false)}
      <div className="bqz-top">
        <span>
          Frage {view.round + 1} von {view.questions.length}
        </span>
        <button type="button" className="bub-game-button" onClick={() => setShowWall(true)}>
          📺 Tafel
        </button>
      </div>
      {timerMs > 0 && (
        <div className="bqz-time" aria-hidden="true">
          {/* Neu einhängen je Abschnitt, sonst läuft die Animation nicht von vorn. */}
          <span key={`${view.phase}-${view.round}-${view.locked.length}`} style={{ animationDuration: `${timerMs}ms` }} />
        </div>
      )}

      <QuestionBody
        question={question.text}
        image={question.image}
        compact
        textClassName="bqz-question"
        speaking={!revealed && speech.part === 0}
        speakButton={speechParts && <SpeakButton speak={speech.speak} label={revealed ? 'Auflösung vorlesen' : 'Frage vorlesen'} />}
        typed={
          view.typed && canPick && !revealed
            ? { questionKey: question.id, tool: question.tool, form: question.form, hint: question.hint, signs: question.signs, numeric: question.numeric, words: question.words, onSubmit: (text) => buzzerControl?.onMove({ type: 'typed', text }) }
            : null
        }
      >
        <ul className="bqz-options" aria-label="Antworten">
          {question.options.map((option, i) => {
            const out = view.ruledOut.includes(i);
            const right = revealed && i === question.correct;
            const choosable = canPick && !out;
            return (
              <li key={i}>
                <button
                  type="button"
                  className="bqz-option bub-speaking-target"
                  data-speaking={speakingOption === i || (right && revealKind === 'correct') || undefined}
                  data-out={out || undefined}
                  data-correct={right || undefined}
                  disabled={!choosable}
                  onClick={() => buzzerControl?.onMove({ type: 'pick', option: i })}
                >
                  <span className="bqz-letter">{'ABCD'[i]}</span>
                  <span>{math(option)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </QuestionBody>

      {view.phase === 'ask' && (
        <>
          {view.last && !view.last.ok && (
            <p className="bqz-note" role="status">
              {nameOf(seatNames, view.last.seat)} lag falsch. Wer weiß es?
            </p>
          )}
          <div className="bqz-buzzers" role="group" aria-label="Buzzer">
            {controls.map((c) => {
              const can = c.legalMoves.some((m) => m.type === 'buzz');
              return (
                <button key={c.seat} type="button" className="bqz-buzzer" disabled={!can} onClick={() => c.onMove({ type: 'buzz' })}>
                  <span aria-hidden="true">🔔</span>
                  <span>{controls.length > 1 ? nameOf(seatNames, c.seat) : can ? 'Buzzer!' : 'Du bist raus'}</span>
                </button>
              );
            })}
            {controls.length === 0 && <p className="bqz-note">Du schaust zu.</p>}
          </div>
        </>
      )}

      {view.phase === 'answer' && view.buzzer !== null && (
        <p className="bqz-note" role="status">
          {canPick ? `${nameOf(seatNames, view.buzzer)}, ${view.typed ? 'tippe' : 'wähle'} deine Antwort!` : `${nameOf(seatNames, view.buzzer)} antwortet …`}
        </p>
      )}

      {revealed && (
        <>
          <p className="bqz-verdict bub-speaking-target" data-speaking={revealKind === 'verdict' || undefined} role="status" data-ok={view.solver !== null || undefined}>
            {view.solver !== null ? `Richtig, ${nameOf(seatNames, view.solver)}! +${view.gained[view.solver]}` : 'Niemand wusste es.'}
          </p>
          {question.info && <p className="bqz-info bub-speaking-target" data-speaking={revealKind === 'info' || undefined}>{math(question.info)}</p>}
          {next && (
            <button ref={intoViewOnMount} type="button" className="bqz-next bub-game-button bub-game-primary" onClick={() => next.onMove({ type: 'next' })}>
              Weiter ▸
            </button>
          )}
        </>
      )}

      <Scores view={view} names={seatNames} mine={mine} />
      {showWall && (
        <RoundWall title="🔔 Button Quiz" link={invite?.link} onClose={() => setShowWall(false)}>
          <Scores view={view} names={seatNames} />
        </RoundWall>
      )}
    </div>
  );
}

/** Was ein Platz zwischen zwei Sichten erlebt hat (Begleiter am Tisch, #1600): nur aus öffentlichen Angaben. */
export function companionReaction(prev: ButtonState, view: ButtonState, seat: number): CompanionReaction | undefined {
  if (view.phase === 'finished') return prev.phase === 'finished' ? undefined : view.scores[seat] === Math.max(...view.scores) ? 'win' : 'lose';
  if (view.round !== prev.round && view.phase === 'ask') return 'look';
  if (view.buzzer === seat && prev.buzzer !== seat) return 'buzz';
  if (view.phase === 'reveal' && prev.phase !== 'reveal' && view.solver === seat) return 'right';
  if (view.last && view.last.seat === seat && view.last.ok === false && JSON.stringify(view.last) !== JSON.stringify(prev.last)) return 'wrong';
  return undefined;
}

export const gameUi: GameUi<ButtonState, ButtonMove> = {
  Board,
  companionReaction,
  SetupExtra: ({ options, setOption }) => <LearnPicker classRiddles="auto" options={options} setOption={setOption} kind="choice" min={BUTTON_LEARN_MIN} images="files" />,
  SeatSymbol: ({ className = '' }) => <span className={className}>🔔</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.scores[seat] ?? 0,
  learning: { report: buttonLearningReport },
  sounds: {
    buzzed: 'los-pfiff',
    timeUp: 'countdown-tick',
    picked: (event) => (event.ok ? 'quiz-richtig' : 'quiz-falsch'),
    gameOver: 'quiz-aufloesung',
  },
};
