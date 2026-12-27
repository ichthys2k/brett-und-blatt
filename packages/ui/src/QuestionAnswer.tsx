import { characterToolLanguage, toolDrawsImage } from '@brett-und-blatt/engine';
import { useEffect, useState, type ReactNode } from 'react';
import { AnswerInput } from './answerTools/AnswerInput';
import { KnsSheet } from './konsole';
import { math } from './math/MathText';
import { SpeakButton } from './SpeakButton';
import { speakUiSequence } from './speech';
import { QuestionMedia, QuestionStem, type QuestionStemProps } from './QuestionStem';

/*
 * Frage beantworten in Quizspielen (#2216): beim Wählen die Antwortknöpfe des Spiels (`children`), beim Tippen die gemeinsame
 * Eingabe mit allen Werkzeugen. Auf engen Flächen (Handy, Cockpit, geteilter Bildschirm) öffnet sich ein Werkzeug in einer
 * großen Schublade (`KnsSheet`), die mit Finger, Tastatur und Controller bedienbar ist.
 */

/** Was die Eingabe von einer Frage braucht (aus der Sicht, ohne Lösung). */
export interface AnswerQuestion {
  /** Wechselt mit jeder Frage (leert die Eingabe). */
  questionKey: string;
  question: string;
  image?: string;
  tool?: string;
  form?: string;
  hint?: string;
  signs?: boolean;
  numeric?: boolean;
  words?: boolean;
}

export interface AnswerPadProps extends AnswerQuestion {
  onSubmit: (text: string) => void;
  disabled?: boolean;
  /** Enge Fläche (Cockpit, geteilter Bildschirm): Werkzeuge immer in die Schublade, ohne sie von selbst zu öffnen. */
  compact?: boolean;
  giveUp?: boolean;
}

const TIGHT = '(max-width: 640px), (max-height: 700px)';

function useTight(): boolean {
  const query = () => typeof window !== 'undefined' && (window.matchMedia?.(TIGHT).matches ?? false);
  const [tight, setTight] = useState(query);
  useEffect(() => {
    const media = window.matchMedia?.(TIGHT);
    if (!media) return;
    const change = () => setTight(media.matches);
    media.addEventListener?.('change', change);
    return () => media.removeEventListener?.('change', change);
  }, []);
  return tight;
}

/** Braucht diese Eingabe viel Platz? Ein einfaches Feld und die Sonderzeichen-Leiste passen überall. */
export const toolNeedsRoom = (tool: string | undefined): boolean => tool !== undefined && !characterToolLanguage(tool);

export function AnswerPad({ compact = false, giveUp = true, disabled = false, onSubmit, ...question }: AnswerPadProps) {
  const tight = useTight();
  const inSheet = toolNeedsRoom(question.tool) && (compact || tight);
  const [open, setOpen] = useState(false);
  // Neue Frage oder die Eingabe wird frei: Die Schublade geht von selbst auf (im geteilten Bildschirm nicht).
  useEffect(() => setOpen(inSheet && !compact && !disabled), [question.questionKey, inSheet, compact, disabled]);
  const submit = (text: string) => {
    setOpen(false);
    onSubmit(text);
  };
  const input = <AnswerInput key={question.questionKey} disabled={disabled} onSubmit={submit} signs={question.signs} numeric={question.numeric} words={question.words} tool={question.tool} form={question.form} hint={question.hint} giveUp={giveUp} />;
  if (!inSheet) return <div className="bub-answer-pad">{input}</div>;
  return (
    <div className="bub-answer-pad">
      <button type="button" className="bub-game-button bub-game-primary bub-answer-open" disabled={disabled} onClick={() => setOpen(true)}>
        ✏️ Antwort eingeben
      </button>
      {open && !disabled && (
        <KnsSheet title="Deine Antwort" onClose={() => setOpen(false)} className="bub-answer-sheet">
          {question.question && (
            <p className="bub-answer-sheet-question">
              {math(question.question)} <SpeakButton speak={() => speakUiSequence([question.question], { force: true })} label="Frage vorlesen" />
            </p>
          )}
          {!toolDrawsImage(question.tool) && <QuestionMedia image={question.image} alt={question.question} compact enlarge={false} />}
          {input}
        </KnsSheet>
      )}
    </div>
  );
}

export interface QuestionBodyProps extends QuestionStemProps {
  /** Beim Tippen: die Eingabe statt der Antwortknöpfe; sonst null. */
  typed?: Omit<AnswerPadProps, 'question' | 'image'> | null;
  /** Antwortknöpfe des Spiels (beim Wählen und in der Auflösung). */
  children?: ReactNode;
}

/** Fragenkopf samt Antwort: entweder die Knöpfe des Spiels oder die gemeinsame Eingabe. */
export function QuestionBody({ typed, children, image, ...stem }: QuestionBodyProps) {
  const shown = typed && toolDrawsImage(typed.tool) ? undefined : image;
  return (
    <QuestionStem {...stem} image={shown}>
      {typed ? <AnswerPad {...typed} question={stem.question} image={image} /> : children}
    </QuestionStem>
  );
}
