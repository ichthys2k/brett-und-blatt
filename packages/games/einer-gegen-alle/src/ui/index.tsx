import { intoViewOnMount, answerPartKind, answerSpeechParts, type BoardProps, type GameUi, LearnPicker, math, optionOfPart, QuestionBody, QuestionStem, questionSpeechParts, RoundWall, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { answerMsOf, CLASS_LEARN_MIN, challengerOf, classLearningReport, classSize, type ClassMove, type ClassQuestion, type ClassState } from '../rules';
import './styles.css';

const LETTERS = 'ABCD';
const nameOf = (names: string[], seat: number) => names[seat] ?? `Platz ${seat + 1}`;

/** Klasse gegen Herausforderer: der gemeinsame Topf und die Punkte des Herausforderers. */
function ScoreBoard({ view, names }: { view: ClassState; names: string[] }) {
  const challenger = nameOf(names, challengerOf(view));
  return (
    <div className="egk-score" role="status" aria-label={`Klasse ${view.classScore}, Herausforderer ${view.challengerScore}`}>
      <div className="egk-score-side" data-side="class" data-lead={view.classScore > view.challengerScore || undefined}>
        <span className="egk-score-name">👥 Klasse</span>
        <strong>{view.classScore}</strong>
      </div>
      <span className="egk-score-vs" aria-hidden="true">
        :
      </span>
      <div className="egk-score-side" data-side="challenger" data-lead={view.challengerScore > view.classScore || undefined}>
        <span className="egk-score-name">🎯 {challenger}</span>
        <strong>{view.challengerScore}</strong>
      </div>
    </div>
  );
}

/** Die Antworten: Buchstabe und Text; mit Verteilung der Klasse als Balken (nur Zahlen, keine Namen). */
function Options({
  view,
  question,
  mine,
  chosen,
  onPick,
  showDist,
  speakingOption = null,
  speakingCorrect = false,
}: {
  view: ClassState;
  question: ClassQuestion;
  mine: number | null;
  chosen: number | null;
  onPick: ((option: number) => void) | null;
  showDist: boolean;
  /** Gerade vorgelesene Antwort bzw. die vorgelesene richtige Antwort (Hervorhebung). */
  speakingOption?: number | null;
  speakingCorrect?: boolean;
}) {
  const revealed = view.phase === 'reveal';
  const total = view.classDist ? view.classDist.reduce((a, b) => a + b, 0) : 0;
  return (
    <ul className="egk-options" aria-label="Antworten">
      {question.options.map((option, i) => {
        const out = view.removed.includes(i);
        const right = revealed && i === question.correct;
        const count = showDist && view.classDist ? view.classDist[i]! : null;
        return (
          <li key={i}>
            <button
              type="button"
              className="egk-option bub-speaking-target"
              data-speaking={speakingOption === i || (right && speakingCorrect) || undefined}
              data-out={out || undefined}
              data-correct={right || undefined}
              data-mine={mine === i || undefined}
              data-chosen={(revealed && chosen === i) || undefined}
              data-wrong={(revealed && chosen === i && i !== question.correct) || undefined}
              disabled={onPick === null || out}
              aria-pressed={mine === i}
              onClick={() => onPick?.(i)}
            >
              {count !== null && <span className="egk-fill" style={{ width: `${total ? (count / total) * 100 : 0}%` }} aria-hidden="true" />}
              <span className="egk-letter">{LETTERS[i]}</span>
              <span className="egk-text">{math(option)}</span>
              {count !== null && (
                <strong className="egk-count" aria-label={`${count} von ${total}`}>
                  {count}
                </strong>
              )}
              {revealed && right && <span className="egk-tag" aria-label="richtig">✓</span>}
              {revealed && chosen === i && (
                <span className="egk-tag" aria-label={right ? 'Antwort des Herausforderers, richtig' : 'Antwort des Herausforderers, falsch'}>
                  🎯{right ? '' : '✗'}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Ergebnis der Runde: nur Zahlen für die Klasse, nichts über einzelne Kinder. */
function Outcome({ view, me, question, speakingKind = null }: { view: ClassState; me: number | null; question: ClassQuestion; speakingKind?: 'verdict' | 'correct' | 'info' | null }) {
  const outcome = view.outcome;
  if (!outcome) return null;
  const size = classSize(view);
  const mineAnswer = me === null ? null : view.answers[me];
  return (
    <div className="egk-outcome" role="status">
      <p className="egk-outcome-line bub-speaking-target" data-speaking={speakingKind === 'verdict' || undefined} data-ok={outcome.challengerRight || undefined}>
        🎯 Herausforderer: {outcome.challengerRight ? 'richtig' : 'falsch'} <strong>+{outcome.challengerGain}</strong>
      </p>
      <p className="egk-outcome-line">
        👥 Klasse: {outcome.classRight} von {size} richtig <strong>+{outcome.classGain}</strong>
      </p>
      {me !== null && me !== challengerOf(view) && (
        <p className="egk-me" data-ok={mineAnswer === question.correct || undefined}>
          {mineAnswer === null ? 'Du hast nicht geantwortet.' : mineAnswer === question.correct ? '✅ Deine Antwort war richtig.' : '❌ Deine Antwort war falsch – nächste Runde zählt deine richtige Antwort doppelt.'}
        </p>
      )}
      {question.info && <p className="egk-info bub-speaking-target" data-speaking={speakingKind === 'info' || undefined}>{math(question.info)}</p>}
    </div>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<ClassState, ClassMove>) {
  const [showWall, setShowWall] = useState(false);
  const me = typeof viewer === 'number' ? viewer : null;
  const challenger = challengerOf(view);
  const question = view.questions[view.round] ?? null;
  const size = classSize(view);
  // Vorlesen (#1508): Frage mit Antworten, nach dem Aufdecken die Auflösung (Urteil über den Herausforderer).
  const isReveal = view.phase === 'reveal';
  const challengerRight = view.outcome?.challengerRight === true;
  const speechParts = !question ? null : isReveal ? answerSpeechParts(challengerRight, question.options[question.correct] ?? '', question.info) : questionSpeechParts(question.text, question.options);
  const speech = useSpokenParts(speechParts, `${isReveal ? 'a' : 'q'}:${view.round}`);
  const speakingOption = isReveal ? null : optionOfPart(speech.part);
  const revealKind = isReveal && question ? answerPartKind(speech.part, challengerRight, Boolean(question.info)) : null;

  if (view.phase === 'finished' || !question) {
    const challengerWon = view.challengerScore > view.classScore;
    const draw = view.challengerScore === view.classScore;
    return (
      <div className="egk" data-phase="finished">
        <div className="egk-over" role="status">
          <h2>{draw ? 'Unentschieden!' : challengerWon ? 'Der Herausforderer gewinnt!' : 'Die Klasse gewinnt!'}</h2>
        </div>
        <ScoreBoard view={view} names={seatNames} />
      </div>
    );
  }

  const isChallenger = me === challenger;
  const canAnswer = legalMoves.some((m) => m.type === 'answer' || m.type === 'typed');
  const canNext = legalMoves.some((m) => m.type === 'next');
  const jokerAsk = legalMoves.some((m) => m.type === 'joker' && m.kind === 'ask');
  const jokerFifty = legalMoves.some((m) => m.type === 'joker' && m.kind === 'fifty');
  const doneCount = view.answered.filter((done, seat) => done && seat !== challenger).length;
  const timed = (view.phase === 'class' || view.phase === 'challenger') && view.answerMs !== null;
  const myAnswer = me === null ? null : view.answers[me];
  const revealed = view.phase === 'reveal';
  const distShown = revealed || view.used.ask;
  const note =
    view.phase === 'class'
      ? isChallenger
        ? `Die Klasse antwortet … ${doneCount} von ${size}`
        : myAnswer !== null
          ? `Antwort abgegeben. Warte auf die anderen … ${doneCount} von ${size}`
          : null
      : view.phase === 'challenger'
        ? isChallenger
          ? canAnswer
            ? view.typed
              ? 'Du bist dran: Tippe deine Antwort.'
              : 'Du bist dran: Antworte oder nutze einen Joker.'
            : null
          : `${nameOf(seatNames, challenger)} antwortet …`
        : null;
  const actingAs = me === null ? 'Zuschauer' : isChallenger ? '🎯 Du bist der Herausforderer' : '👥 Du bist in der Klasse';

  return (
    <div className="egk" data-phase={view.phase} data-role={isChallenger ? 'challenger' : 'class'}>
      <div className="egk-top">
        <span>
          Frage {view.round + 1} von {view.questions.length}
        </span>
        <span className="egk-role">{actingAs}</span>
        <button type="button" className="bub-game-button" onClick={() => setShowWall(true)}>
          📺 Tafel
        </button>
      </div>
      {timed && (
        <div className="egk-time" aria-hidden="true">
          {/* Neu einhängen je Abschnitt, sonst läuft die Animation nicht von vorn. */}
          <span key={`${view.phase}-${view.round}`} style={{ animationDuration: `${answerMsOf(view)}ms` }} />
        </div>
      )}
      <ScoreBoard view={view} names={seatNames} />

      <QuestionBody
        question={question.text}
        image={question.image}
        compact
        textClassName="egk-question"
        speaking={!isReveal && speech.part === 0}
        speakButton={speechParts && <SpeakButton speak={speech.speak} label={isReveal ? 'Auflösung vorlesen' : 'Frage vorlesen'} />}
        typed={
          view.typed && canAnswer && !isReveal
            ? { questionKey: question.id, tool: question.tool, form: question.form, hint: question.hint, signs: question.signs, numeric: question.numeric, words: question.words, onSubmit: (text) => onMove({ type: 'typed', text }) }
            : null
        }
      />
      {me !== null && view.behind[me] && view.phase !== 'reveal' && (
        <p className="egk-catchup" role="status">
          🔥 Aufholrunde: Deine richtige Antwort zählt diese Runde doppelt!
        </p>
      )}

      <Options
        view={view}
        question={question}
        mine={myAnswer}
        chosen={view.chosen}
        onPick={canAnswer ? (option) => onMove({ type: 'answer', option }) : null}
        showDist={distShown}
        speakingOption={speakingOption}
        speakingCorrect={revealKind === 'correct'}
      />

      {isChallenger && view.phase === 'challenger' && !view.typed && (
        <div className="egk-jokers" role="group" aria-label="Joker">
          <button type="button" className="egk-joker bub-game-button" disabled={!jokerAsk} onClick={() => onMove({ type: 'joker', kind: 'ask' })}>
            <span aria-hidden="true">👥</span> Klasse fragen
          </button>
          <button type="button" className="egk-joker bub-game-button" disabled={!jokerFifty} onClick={() => onMove({ type: 'joker', kind: 'fifty' })}>
            <span aria-hidden="true">✂️</span> 50:50
          </button>
        </div>
      )}
      {view.used.ask && view.phase === 'challenger' && (
        <p className="egk-note" role="status">
          Die Balken zeigen, wie die Klasse geantwortet hat.
        </p>
      )}
      {note && (
        <p className="egk-note" role="status">
          {note}
        </p>
      )}
      {revealed && (
        <>
          <Outcome view={view} me={me} question={question} speakingKind={revealKind} />
          {canNext && (
            <button ref={intoViewOnMount} type="button" className="egk-next bub-game-button bub-game-primary" onClick={() => onMove({ type: 'next' })}>
              Weiter ▸
            </button>
          )}
        </>
      )}

      {showWall && (
        <RoundWall title="🎯 Einer gegen die Klasse" link={invite?.link} onClose={() => setShowWall(false)}>
          <div className="egk egk-wall" data-phase={view.phase}>
            <ScoreBoard view={view} names={seatNames} />
            {/* Beamer: groß zeigen, niemand tippt hier auf das Bild. */}
            <QuestionStem question={question.text} image={question.image} enlarge={false} wrapClassName="egk-wall-media" textClassName="egk-question" />
            <Options view={view} question={question} mine={null} chosen={view.chosen} onPick={null} showDist={distShown} />
            {view.phase === 'class' && (
              <p className="egk-note" role="status">
                Die Klasse antwortet … {doneCount} von {size}
              </p>
            )}
            {view.phase === 'challenger' && <p className="egk-note">{nameOf(seatNames, challenger)} antwortet …</p>}
            {revealed && <Outcome view={view} me={null} question={question} />}
          </div>
        </RoundWall>
      )}
    </div>
  );
}

export const gameUi: GameUi<ClassState, ClassMove> = {
  Board,
  SetupExtra: ({ options, setOption }) => <LearnPicker classRiddles="auto" options={options} setOption={setOption} kind="choice" min={CLASS_LEARN_MIN} images="files" />,
  SeatSymbol: ({ className = '' }) => <span className={className}>🎯</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    if (view.phase === 'finished') return null;
    if (seat === challengerOf(view)) return '🎯 Herausforderer';
    return view.phase === 'class' && view.answered[seat] ? 'fertig' : null;
  },
  learning: { report: classLearningReport },
  sounds: {
    answered: 'quiz-seite',
    joker: 'ansage-glocke',
    timeUp: 'countdown-tick',
    revealed: (event) => (event.ok ? 'quiz-richtig' : 'quiz-falsch'),
    gameOver: 'quiz-aufloesung',
  },
};
