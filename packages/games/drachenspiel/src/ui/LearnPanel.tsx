import { useEffect, useRef, useState } from 'react';
import { QuizPanel, SpeakButton, answerSpeechParts, math, speakUiSequence, speechMode } from '@brett-und-blatt/ui';
import type { DrachenspielMove, DrachenspielView } from '../types';

/*
 * Aufgabenphase des Lernmodus (#2075): Über dem Tisch steht die Frage. Jede richtige Antwort bringt einen Knappen; „Genug, ich spiele“
 * beendet die Phase sofort. Nach der Antwort zeigt ein Band, ob sie stimmte (mit Erklärung). Die Fragen kommen ohne Lösung aus der Sicht.
 */

export function LearnPanel({ view, mySeat, canAnswer, onMove }: { view: DrachenspielView; mySeat: number; canAnswer: boolean; onMove: (move: DrachenspielMove) => void }) {
  const learn = view.learn;
  const mine = view.activeSeat === mySeat;
  const question = learn && learn.earning && mine ? learn.current : null;
  const last = learn?.last ?? null;
  const me = view.players[mySeat as 0 | 1];
  // Vorlesen (#1508): Die Rückmeldung läuft zusammen mit der nächsten Frage (QuizPanel) bzw. allein, wenn keine Frage mehr folgt.
  const leadSpoken = useRef('');
  const [feedbackSpeaking, setFeedbackSpeaking] = useState(false);
  const feedbackParts = last ? answerSpeechParts(last.right, last.question.options[last.question.correct] ?? '', last.question.info) : [];
  const takeLead = (): string[] => {
    if (!last) return [];
    const key = `${last.question.id}|${last.right}`;
    if (leadSpoken.current === key) return [];
    leadSpoken.current = key;
    return feedbackParts;
  };
  useEffect(() => {
    if (!last || speechMode() !== 'auto' || question) return;
    speakUiSequence(feedbackParts, { force: false, onPart: (part) => setFeedbackSpeaking(part !== null) });
  }, [last?.question.id, last?.right]);
  if (!learn) return null;
  return (
    <div className="ds-learn" data-earning={question ? 'true' : undefined}>
      {last && (
        <p className={`ds-learn-last bub-speaking-target ${last.right ? 'ds-learn-right' : 'ds-learn-wrong'}`} data-speaking={feedbackSpeaking || undefined} role="status">
          {last.right ? '✓ Richtig: ein Knappe mehr.' : <>✗ Falsch – richtig war „{math(last.question.options[last.question.correct] ?? '?')}“.</>}
          {last.question.info ? <> {math(last.question.info)}</> : null}
          <SpeakButton speak={() => speakUiSequence(feedbackParts, { force: true, onPart: (part) => setFeedbackSpeaking(part !== null) })} label="Lösung vorlesen" />
        </p>
      )}
      {question && (
        <QuizPanel
          question={question}
          disabled={!canAnswer}
          takeLead={takeLead}
          onFeedbackSpeaking={setFeedbackSpeaking}
          kicker={`📚 ${learn.own} · Knappen verdienen: ${me.mana} 🏇, noch bis zu ${learn.left} Aufgaben`}
          onAnswer={(option) => onMove({ type: 'learnAnswer', option })}
          {...(learn.typed ? { onType: (text: string) => onMove({ type: 'learnTyped', text }) } : {})}
          footer={
            <button type="button" className="bub-game-button ds-learn-stop" disabled={!canAnswer} onClick={() => onMove({ type: 'learnStop' })}>
              Genug, ich spiele
            </button>
          }
        />
      )}
      {learn.earning && !mine && <p className="ds-learn-wait" role="status">Der andere Platz löst Aufgaben für seine Knappen …</p>}
    </div>
  );
}
