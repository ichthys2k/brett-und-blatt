import { ERROR_RULES, errorRuleLabel, quizLearningReport, questionFor, toolDrawsImage, type QuizMove, type QuizQuestion, type QuizView, type SeatId } from '@brett-und-blatt/engine';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BoardProps, GameUi } from '../types';
import { math } from '../math/MathText';
import { QuestionStem } from '../QuestionStem';
import { LearnPicker } from './LearnPicker';
import { AnswerPad } from '../QuestionAnswer';
import { SentenceReview } from '../answerTools/satz/SentenceReview';
import { speakUiSequence, speakUiTask, speechMode } from '../speech';

/*
 * Oberfläche der Quiz-Hülle (Lernen-Hub #796; Etappe 4 von #2216): Das Spielfeld bleibt das des Spiels, nur mit eingepackten Zügen.
 * Darunter (im Querformat ab 900 px daneben) liegt eine einklappbare Fläche mit der eigenen Frage – auch während andere ziehen. Sie
 * zeigt, ob ein Zug frei ist, wer schon bereit ist und nach jeder Antwort, ob sie richtig war (mit Lösung und Erklärung).
 * Stapelwahl über `LearnPicker`, Lernstand über `quizLearningReport`.
 */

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
        <QuestionStem
          question={question.question}
          image={toolDrawsImage(question.tool) ? undefined : question.image}
          figureClassName="bub-quiz-figure"
          emojiClassName="bub-quiz-image"
          textClassName="bub-quiz-question"
          speaking={asking}
        />
        <AnswerPad questionKey={question.id} tool={question.tool} form={question.form} hint={question.hint} signs={question.signs} numeric={question.numeric} words={question.words} image={question.image} question={question.question} disabled={disabled} onSubmit={onType} />
        {footer}
      </section>
    );
  return (
    <section className="bub-quiz-panel bub-game-panel" aria-label="Frage vor dem Zug">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
        <p className="bub-quiz-kicker">{kicker ?? 'Erst die Frage, dann der Zug'}</p>
        {mode !== 'off' && <button type="button" className="bub-game-button bub-game-button-icon" aria-label="Frage vorlesen" title="Frage vorlesen" onClick={() => speakQuestion(true)}>🔊</button>}
      </div>
      <QuestionStem question={question.question} image={question.image} figureClassName="bub-quiz-figure" emojiClassName="bub-quiz-image" textClassName="bub-quiz-question" speaking={asking} />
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

export interface QuizDockProps<V, M> {
  view: QuizView<V>;
  /** Wessen Frage gezeigt wird (null: niemand, etwa Zuschauen oder Tisch-Bildschirm). */
  seat: SeatId | null;
  activeSeat: number | null;
  seatNames: readonly string[];
  onMove: (move: QuizMove<M>) => unknown;
}

/** Die einklappbare Fragefläche der Quiz-Hülle: unter bzw. neben dem Spielfeld und über dem 3D-Tisch (#2216). */
export function QuizDock<V, M>({ view, seat, activeSeat, seatNames, onMove }: QuizDockProps<V, M>) {
  const question = seat !== null ? questionFor(view.quiz, seat) : null;
  const stored = seat !== null && view.quiz.cleared[seat] === true;
  const last = view.quiz.last;
    // Nach dem Absenden sperren, bis die neue Sicht da ist (online dauert das einen Moment).
    const [sent, setSent] = useState(false);
    useEffect(() => setSent(false), [view]);
    const [open, setOpen] = useState(true);
    // Bin ich dran und brauche die Frage, klappt die Fläche auf.
    const due = question !== null && !view.quiz.free && activeSeat === seat;
    useEffect(() => {
      if (due) setOpen(true);
    }, [due]);
    const answer = (move: QuizMove<M>) => {
      if ((onMove(move) as unknown) !== false) setSent(true);
    };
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
      if (question && open) return;
      const correct = last.question.options[last.question.correct] ?? '';
      speakUiSequence(feedbackTexts(last.right, correct, last.question.info), { force: false, onPart: (part) => setFeedbackSpeaking(part !== null) });
    }, [last?.question.id, last?.right]);
  const title = stored ? 'Zug frei' : question ? (view.quiz.free && activeSeat === seat ? 'Zug ohne Frage möglich' : 'Frage') : 'Fragen';
  return (
    <aside className="bub-quiz-dock" data-open={open || undefined} aria-label="Fragen">
      <div className="bub-quiz-bar">
        <button type="button" className="bub-game-button bub-quiz-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span aria-hidden="true">{open ? '▾' : '▴'}</span> {stored ? <span className="bub-quiz-badge">✓ {title}</span> : title}
        </button>
        <ul className="bub-quiz-ready" aria-label="Wer hat einen Zug frei?">
          {seatNames.map((name, s) => (
            <li key={s} className={view.quiz.cleared[s] ? 'bub-quiz-ready-yes' : undefined} aria-label={`${name}: ${view.quiz.cleared[s] ? 'Zug frei' : 'noch keiner'}`} title={name}>
              <span aria-hidden="true">{view.quiz.cleared[s] ? '✓' : '…'} </span>
              <span className="bub-quiz-ready-name">{name}</span>
            </li>
          ))}
        </ul>
      </div>
      {open && (
        <div className="bub-quiz-body">
          <p className="bub-quiz-own">📚 {view.quiz.own}</p>
          {last && (
            <p className={`bub-quiz-last bub-speaking-target ${last.right ? 'bub-quiz-right' : 'bub-quiz-wrong'}`} data-speaking={feedbackSpeaking || undefined} role="status">
              {last.right ? (
                '✓ Richtig.'
              ) : last.led ? (
                <>Die Leitung hat aufgelöst – richtig ist „{math(last.question.options[last.question.correct] ?? '?')}“.</>
              ) : (
                <>
                  ✗ Falsch – richtig war „{math(last.question.options[last.question.correct] ?? '?')}“.
                  {quizTrapOf(last) ? <> Das sieht nach diesem Fehler aus: {errorRuleLabel(quizTrapOf(last)!)}.</> : null}
                </>
              )}
              {(view.quiz.typed || last.question.typed) && <SentenceReview spec={last.question.tool} correct={last.question.options[last.question.correct] ?? ''} />}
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
              kicker={view.quiz.free && activeSeat === seat ? 'Dieser Zug geht ohne Frage – oder du antwortest schon für den nächsten' : activeSeat === seat ? undefined : 'Schon mal für deinen Zug'}
              question={question}
              disabled={sent}
              takeLead={takeLead}
              onFeedbackSpeaking={setFeedbackSpeaking}
              onAnswer={(option) => answer({ type: 'quizAnswer', option })}
              {...(view.quiz.typed || question.typed ? { onType: (text: string) => answer({ type: 'quizTyped', text }) } : {})}
            />
          )}
          {!question && stored && <p className="bub-quiz-stored">✓ Dein nächster Zug ist frei.</p>}
        </div>
      )}
    </aside>
  );
}

export function withQuizUi<V, M>(inner: GameUi<V, M>, { optionId = 'lern' }: { optionId?: string } = {}): GameUi<QuizView<V>, QuizMove<M>> {
  function Board(props: BoardProps<QuizView<V>, QuizMove<M>>) {
    const { view, legalMoves, onMove, hint, humanSeats, ...rest } = props;
    // Gefragt wird, wer hier schaut – auch wenn gerade jemand anderes zieht. Am gemeinsamen Gerät schaut nur, wer dran ist.
    const seat = typeof props.viewer === 'number' && !props.display ? props.viewer : null;
    const playMoves = legalMoves.flatMap((m) => (m.type === 'play' ? [m.move] : []));
    const board = (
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
    );
    // Ohne Stoff spielt sich alles wie das Spiel selbst.
    if (!view.quiz.own) return board;
    return (
      <div className="bub-quiz-root">
        <div className="bub-quiz-board">{board}</div>
        <QuizDock view={view} seat={seat} activeSeat={props.activeSeat} seatNames={props.seatNames} onMove={onMove} />
      </div>
    );
  }
  /** Funktionen über der Sicht des Spiels bekommen die innere Sicht. */
  const onView = <A extends unknown[], R>(fn: ((view: V, ...args: A) => R) | undefined) => (fn ? (view: QuizView<V>, ...args: A) => fn(view.inner, ...args) : undefined);
  const InnerExtra = inner.SetupExtra;
  const { Board: _Board, Hud3D: _Hud3D, HandCard3D: _HandCard3D, figureInspect: _figureInspect, album: _album, SetupExtra: _SetupExtra, learning, sounds, seatDetail, seatScore, concealTurns, companionReaction, seriesRoundsDone, seatPlace, musicVariant, figureStrength, endAction, ceremony, startCountdown, resultNote, lessons: _lessons, ...same } = inner;
  return {
    ...(same as Omit<typeof same, never>),
    Board,
    ...(seatDetail ? { seatDetail: onView(seatDetail) } : {}),
    ...(seatScore ? { seatScore: onView(seatScore) } : {}),
    ...(concealTurns ? { concealTurns: onView(concealTurns) } : {}),
    ...(companionReaction ? { companionReaction: (prev: QuizView<V>, view: QuizView<V>, seat: SeatId) => companionReaction(prev.inner, view.inner, seat) } : {}),
    ...(seriesRoundsDone ? { seriesRoundsDone: onView(seriesRoundsDone) } : {}),
    ...(seatPlace ? { seatPlace: onView(seatPlace) } : {}),
    ...(musicVariant ? { musicVariant: onView(musicVariant) } : {}),
    ...(startCountdown ? { startCountdown: onView(startCountdown) } : {}),
    ...(figureStrength ? { figureStrength: onView(figureStrength) } : {}),
    ...(endAction ? { endAction: onView(endAction) } : {}),
    ...(ceremony ? { ceremony: onView(ceremony) } : {}),
    ...(resultNote ? { resultNote: onView(resultNote) } : {}),
    sounds: { ...sounds, quizRight: 'quiz-richtig', quizWrong: 'quiz-falsch' } as GameUi<QuizView<V>, QuizMove<M>>['sounds'],
    SetupExtra: (props) => (
      <>
        {InnerExtra && <InnerExtra {...props} />}
        {/* Bringt das Spiel eigenen Lernstoff mit, stehen zwei Auswahlen untereinander: sagen, welche für die Fragen ist. */}
        {optionId !== 'lern' && <p className="bub-quiz-picker-label">Lernstoff für die Fragen</p>}
        <LearnPicker classRiddles="auto" options={props.options} setOption={props.setOption} optionId={optionId} kind="choice" min={4} images="files" />
      </>
    ),
    // Neben den Fragen zählt, was das Spiel selbst lernen lässt (etwa Domino mit Paaren).
    learning: { report: (view: QuizView<V>, seat: SeatId) => [...quizLearningReport(view, seat), ...(learning?.report(view.inner, seat) ?? [])] },
  };
}
