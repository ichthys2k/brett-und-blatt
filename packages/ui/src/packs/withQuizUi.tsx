import { ERROR_RULES, errorRuleLabel, quizLearningReport, questionFor, toolDrawsImage, type QuizMove, type QuizQuestion, type QuizView, type SeatId } from '@brett-und-blatt/engine';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BoardProps, GameUi } from '../types';
import { math } from '../math/MathText';
import { isMathFigure, LearnFigure } from '../math/LearnFigure';
import { LearnPicker } from './LearnPicker';
import { AnswerInput } from '../answerTools/AnswerInput';
import { SentenceReview } from '../answerTools/satz/SentenceReview';
import { speakUiSequence, speakUiTask, speechMode } from '../speech';

/*
 * Oberfläche der Quiz-Hülle (Lernen-Hub #796): Ist der Platz am Zug gefragt, steht über dem Spielfeld die Frage mit ihren Antworten;
 * das Spielfeld darunter bleibt sichtbar, aber ohne Züge. Nach der Antwort zeigt ein Band, ob sie richtig war (mit Erklärung). Sonst ist
 * es das Spielfeld des Spiels selbst, nur mit eingepackten Zügen. Stapelwahl über `LearnPicker`, Lernstand über `quizLearningReport`.
 */

/** Bild der Frage: erzeugte Zeichnung (#1190) oder Emojis. */
function QuestionImage({ image }: { image: string }) {
  return isMathFigure(image) ? <LearnFigure code={image} className="bub-quiz-figure" /> : <p className="bub-quiz-image">{image}</p>;
}

/**
 * Rückmeldung als Einzelteile. Getrennt gesprochen bleibt „A“ ein Buchstabe; zusammengesetzt
 * läse die Stimme „A: 0“ als Rechnung („A geteilt durch null“).
 */
function feedbackTexts(right: boolean, correct: string, info?: string): string[] {
  const parts = right ? ['Richtig.', correct] : ['Falsch.', 'Richtig war:', correct];
  if (info) parts.push(info);
  return parts;
}

/** Das Fragefeld; auch der Lernmodus des Drachenspiels (#2075) nutzt es (`kicker` ersetzt die Überschrift, `footer` kommt darunter). */
export function QuizPanel({ question, onAnswer, onType, disabled, takeLead, onFeedbackSpeaking, kicker, footer }: { kicker?: string; footer?: ReactNode; question: QuizQuestion; onAnswer?: (option: number) => void; onType?: (text: string) => void; disabled: boolean; takeLead?: () => string[]; onFeedbackSpeaking?: (speaking: boolean) => void }) {
  const mode = speechMode();
  // Antwort, die der Vorleser gerade spricht (Buchstabe und Text bilden zusammen ein Paar), damit man mitlesen kann.
  const [speaking, setSpeaking] = useState<number | null>(null);
  // Die Frage selbst wird gesprochen (nicht der Vorspann mit der Rückmeldung): hervorheben.
  const [asking, setAsking] = useState(false);
  const speakQuestion = (force = true, lead: string[] = []) => {
    const parts = question.options.flatMap((text, i) => [String.fromCharCode(65 + i), text]);
    speakUiTask(question.speech, question.question, parts, {
      force,
      lead,
      onTail: (tail) => setSpeaking(tail === null ? null : Math.floor(tail / 2)),
      onHead: (head) => {
        setAsking(head !== null && head >= lead.length);
        onFeedbackSpeaking?.(head !== null && head < lead.length);
      },
    });
  };
  useEffect(() => {
    // Die Rückmeldung zur vorigen Frage und die neue Frage laufen als eine Folge – sonst überstimmt eine die andere.
    if (speechMode() === 'auto') speakQuestion(false, takeLead?.() ?? []);
  }, [question.question, question.options.join('|'), question.speech?.join('|')]);

  if (onType)
    return (
      <section className="bub-quiz-panel bub-game-panel" aria-label="Frage vor dem Zug">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <p className="bub-quiz-kicker">{kicker ?? 'Erst die Frage, dann der Zug – Antwort tippen'}</p>
          {mode !== 'off' && <button type="button" className="bub-game-button bub-game-button-icon" aria-label="Frage vorlesen" title="Frage vorlesen" onClick={() => speakQuestion(true)}>🔊</button>}
        </div>
        {question.image && !toolDrawsImage(question.tool) && <QuestionImage image={question.image} />}
        <p className="bub-quiz-question bub-speaking-target" data-speaking={asking || undefined}>{math(question.question)}</p>
        <AnswerInput key={question.id} disabled={disabled} onSubmit={onType} signs={question.signs} numeric={question.numeric} tool={question.tool} form={question.form} hint={question.hint} giveUp />
        {footer}
      </section>
    );
  return (
    <section className="bub-quiz-panel bub-game-panel" aria-label="Frage vor dem Zug">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
        <p className="bub-quiz-kicker">{kicker ?? 'Erst die Frage, dann der Zug'}</p>
        {mode !== 'off' && <button type="button" className="bub-game-button bub-game-button-icon" aria-label="Frage vorlesen" title="Frage vorlesen" onClick={() => speakQuestion(true)}>🔊</button>}
      </div>
      {question.image && <QuestionImage image={question.image} />}
      <p className="bub-quiz-question bub-speaking-target" data-speaking={asking || undefined}>{math(question.question)}</p>
      <div className="bub-quiz-options">
        {question.options.map((text, i) => (
          <button key={i} type="button" className={`bub-game-button bub-quiz-option${speaking === i ? ' bub-quiz-option-speaking' : ''}`} aria-current={speaking === i ? 'true' : undefined} disabled={disabled} onClick={() => onAnswer?.(i)}>
            <span className="bub-quiz-letter">{String.fromCharCode(65 + i)}</span> {math(text)}
          </button>
        ))}
      </div>
      {footer}
    </section>
  );
}

export { feedbackTexts };

/** Die Fehlerart der letzten falschen Antwort, wenn sie zu einer bekannten Falschantwort mit Fehlerregel passt (nur nach der Antwort sichtbar). */
export function quizTrapOf(last: { right: boolean; chosen: number; question: { traps?: string[] } }): string | null {
  if (last.right || last.chosen < 0) return null;
  const rule = last.question.traps?.[last.chosen];
  return rule && ERROR_RULES[rule] ? rule : null;
}

export function withQuizUi<V, M>(inner: GameUi<V, M>): GameUi<QuizView<V>, QuizMove<M>> {
  function Board(props: BoardProps<QuizView<V>, QuizMove<M>>) {
    const { view, legalMoves, onMove, hint, humanSeats, ...rest } = props;
    const seat = props.activeSeat ?? (typeof props.viewer === 'number' ? props.viewer : null);
    const question = seat !== null ? questionFor(view.quiz, seat) : null;
    const canAnswer = legalMoves.some((m) => m.type === 'quizAnswer' || m.type === 'quizTyped');
    const playMoves = legalMoves.flatMap((m) => (m.type === 'play' ? [m.move] : []));
    const last = view.quiz.last;
    const leadSpoken = useRef('');
    // Die Rückmeldung wird gerade vorgelesen: hervorheben.
    const [feedbackSpeaking, setFeedbackSpeaking] = useState(false);
    const takeLead = (): string[] => {
      if (!last) return [];
      const key = `${last.question.id}|${last.right}`;
      if (leadSpoken.current === key) return [];
      leadSpoken.current = key;
      return feedbackTexts(last.right, last.question.options[last.question.correct] ?? '', last.question.info);
    };
    useEffect(() => {
      if (!last || speechMode() !== 'auto') return;
      // Ist eine neue Frage sichtbar, spricht das Fragefeld die Rückmeldung zusammen mit der Frage.
      if (question) return;
      const correct = last.question.options[last.question.correct] ?? '';
      speakUiSequence(feedbackTexts(last.right, correct, last.question.info), { force: false, onPart: (part) => setFeedbackSpeaking(part !== null) });
    }, [last?.question.id, last?.right]);
    return (
      <div className="bub-quiz-root">
        {view.quiz.own && <p className="bub-quiz-own">📚 {view.quiz.own}</p>}
        {last && (
          <p className={`bub-quiz-last bub-speaking-target ${last.right ? 'bub-quiz-right' : 'bub-quiz-wrong'}`} data-speaking={feedbackSpeaking || undefined} role="status">
            {`${props.seatNames[last.seat] ?? `Platz ${last.seat + 1}`}: `}
            {last.right ? (
              '✓ richtig.'
            ) : (
              <>
                ✗ falsch – richtig war „{math(last.question.options[last.question.correct] ?? '?')}“. Dafür gab es einen Zufallszug.
                {quizTrapOf(last) ? <> Das sieht nach diesem Fehler aus: {errorRuleLabel(quizTrapOf(last)!)}.</> : null}
              </>
            )}
            {view.quiz.typed && <SentenceReview spec={last.question.tool} correct={last.question.options[last.question.correct] ?? ''} />}
            {last.question.info ? <> {math(last.question.info)}</> : null}
            {speechMode() !== 'off' && (
              <button
                type="button"
                className="bub-game-button bub-game-button-icon"
                style={{ marginLeft: 8 }}
                aria-label="Lösung vorlesen"
                title="Lösung vorlesen"
                onClick={() => {
                  const correct = last.question.options[last.question.correct] ?? '';
                  speakUiSequence(feedbackTexts(last.right, correct, last.question.info), { force: true, onPart: (part) => setFeedbackSpeaking(part !== null) });
                }}
              >
                🔊
              </button>
            )}
          </p>
        )}
        {question && (
          <QuizPanel
            question={question}
            disabled={!canAnswer}
            takeLead={takeLead}
            onFeedbackSpeaking={setFeedbackSpeaking}
            onAnswer={(option) => onMove({ type: 'quizAnswer', option })}
            {...(view.quiz.typed ? { onType: (text: string) => onMove({ type: 'quizTyped', text }) } : {})}
          />
        )}
        <inner.Board
          {...rest}
          view={view.inner}
          legalMoves={playMoves}
          onMove={(move: M) => onMove({ type: 'play', move })}
          hint={hint && hint.type === 'play' ? hint.move : null}
          events={props.events}
          {...(humanSeats
            ? { humanSeats: humanSeats.map((h) => ({ seat: h.seat, legalMoves: h.legalMoves.flatMap((m) => (m.type === 'play' ? [m.move] : [])), onMove: (move: M) => h.onMove({ type: 'play', move }) })) }
            : {})}
        />
      </div>
    );
  }
  const ui: GameUi<QuizView<V>, QuizMove<M>> = {
    Board,
    SeatSymbol: inner.SeatSymbol,
    seatLabel: inner.seatLabel,
    ...(inner.seatDetail ? { seatDetail: (view: QuizView<V>, seat: SeatId) => inner.seatDetail!(view.inner, seat) } : {}),
    ...(inner.seatScore ? { seatScore: (view: QuizView<V>, seat: SeatId) => inner.seatScore!(view.inner, seat) } : {}),
    ...(inner.concealTurns ? { concealTurns: (view: QuizView<V>) => inner.concealTurns!(view.inner) } : {}),
    ...(inner.sounds ? { sounds: { ...inner.sounds, quizRight: 'quiz-richtig', quizWrong: 'quiz-falsch' } as GameUi<QuizView<V>, QuizMove<M>>['sounds'] } : {}),
    ...(inner.haptics ? { haptics: inner.haptics } : {}),
    ...(inner.seatsAround ? { seatsAround: inner.seatsAround } : {}),
    ...(inner.fullBleed ? { fullBleed: inner.fullBleed } : {}),
    ...(inner.phrases ? { phrases: inner.phrases } : {}),
    SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={4} images />,
    learning: { report: quizLearningReport },
  };
  return ui;
}
