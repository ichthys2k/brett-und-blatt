import { QuizPanel, math } from '@brett-und-blatt/ui';
import type { DrachenspielMove, DrachenspielView } from '../types';

/*
 * Aufgabenphase des Lernmodus (#2075): Über dem Tisch steht die Frage. Jede richtige Antwort bringt einen Knappen; „Genug, ich spiele“
 * beendet die Phase sofort. Nach der Antwort zeigt ein Band, ob sie stimmte (mit Erklärung). Die Fragen kommen ohne Lösung aus der Sicht.
 */

export function LearnPanel({ view, mySeat, canAnswer, onMove }: { view: DrachenspielView; mySeat: number; canAnswer: boolean; onMove: (move: DrachenspielMove) => void }) {
  const learn = view.learn;
  if (!learn) return null;
  const mine = view.activeSeat === mySeat;
  const question = learn.earning && mine ? learn.current : null;
  const last = learn.last;
  const me = view.players[mySeat as 0 | 1];
  return (
    <div className="ds-learn" data-earning={question ? 'true' : undefined}>
      {last && (
        <p className={`ds-learn-last ${last.right ? 'ds-learn-right' : 'ds-learn-wrong'}`} role="status">
          {last.right ? '✓ Richtig: ein Knappe mehr.' : <>✗ Falsch – richtig war „{math(last.question.options[last.question.correct] ?? '?')}“.</>}
          {last.question.info ? <> {math(last.question.info)}</> : null}
        </p>
      )}
      {question && (
        <QuizPanel
          question={question}
          disabled={!canAnswer}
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
