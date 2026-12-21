import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { orderSentence, sentenceSubmit, sentenceTargets, type SentenceAnswerTool, type SentenceTask } from '@brett-und-blatt/engine';
import { useInputIntent } from '../../input/InputContext';
import type { AnswerToolProps } from '../types';
import { canSubmit, isChosen, nextTarget, rememberSentence, sentenceMessage, singleChoice, tapSentence, targetInRow, targetLabel } from './sentenceModel';

/*
 * Im Satz markieren (#2006): das Antwort-Werkzeug `satz(…)`. Je nach Modus tippt man ein Wort, mehrere Wörter oder Anfang und Ende eines Teils an,
 * setzt Kommas in die Lücken oder bringt Bausteine in eine Reihenfolge. Jedes Ziel ist ein Knopf (mindestens 44 px hoch) in der Reihenfolge des
 * Satzes: Maus, Finger, Tab, Pfeiltasten und Steuerkreuz; A bzw. Enter tippt an. Die Lösung kommt hier nicht vor.
 */

export interface SentenceToolProps extends AnswerToolProps {
  /** Beim Einbau den Fokus auf das erste Ziel setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function SentenceTool(props: SentenceToolProps) {
  return props.tool.kind === 'satz' ? <Sentence {...props} tool={props.tool} /> : null;
}

function Sentence({ spec, tool, onSubmit, disabled = false, autoFocus = true }: Omit<SentenceToolProps, 'tool'> & { tool: SentenceAnswerTool }) {
  const task = tool.task;
  const { mode, tokens } = task;
  const [chosen, setChosen] = useState<number[]>([]);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const sent = useRef(false);
  const targets = sentenceTargets(task);

  useEffect(() => {
    if (autoFocus) buttons.current.get(targets[0]!)?.focus({ preventScroll: true });
    // Nur beim Einbau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gesperrt und wieder frei (nächste Frage ohne neuen Einbau): von vorn.
  const wasDisabled = useRef(disabled);
  useEffect(() => {
    if (wasDisabled.current && !disabled) {
      sent.current = false;
      setChosen([]);
    }
    wasDisabled.current = disabled;
  }, [disabled]);

  const submit = (selection: readonly number[]) => {
    if (disabled || sent.current || !canSubmit(mode, selection)) return;
    sent.current = true;
    rememberSentence(spec, selection);
    onSubmit(sentenceSubmit(task, selection));
  };
  const tap = (i: number) => {
    if (disabled || sent.current) return;
    if (singleChoice(mode) && chosen[0] === i) submit(chosen);
    else setChosen((now) => tapSentence(mode, now, i));
  };

  const move = (from: number, dir: 'left' | 'right' | 'up' | 'down'): boolean => {
    let to: number | null;
    if (dir === 'left' || dir === 'right') to = nextTarget(task, from, dir === 'right' ? 1 : -1);
    else to = targetInRow(new Map([...buttons.current].map(([i, el]) => [i, el.getBoundingClientRect()])), from, dir === 'down' ? 1 : -1);
    if (to === null) return false;
    buttons.current.get(to)?.focus();
    return true;
  };
  const onKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const dir = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[e.key as 'ArrowLeft'];
    if (!dir || e.ctrlKey || e.metaKey || e.altKey || disabled) return;
    if (move(i, dir)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  // Steuerkreuz: durch die Ziele; am Rand zieht der Fokus weiter (etwa zu „Abgeben“). A klickt das Ziel über die allgemeine Steuerung.
  useInputIntent((intent) => {
    if (disabled || (intent !== 'left' && intent !== 'right' && intent !== 'up' && intent !== 'down')) return false;
    const active = document.activeElement;
    const from = targets.find((i) => buttons.current.get(i) === active);
    return from !== undefined && move(from, intent);
  });

  const button = (i: number, className: string, text: string) => (
    <button
      ref={(el) => {
        if (el) buttons.current.set(i, el);
        else buttons.current.delete(i);
      }}
      type="button"
      className={className}
      aria-label={targetLabel(task, i, chosen)}
      aria-pressed={isChosen(mode, chosen, i)}
      data-selected={isChosen(mode, chosen, i) || undefined}
      disabled={disabled}
      onClick={() => tap(i)}
      onKeyDown={onKey(i)}
    >
      <span aria-hidden="true">{text}</span>
      {mode === 'ordnen' && chosen.includes(i) && (
        <span className="bub-sz-place" aria-hidden="true">
          {chosen.indexOf(i) + 1}
        </span>
      )}
    </button>
  );

  const isGap = mode === 'komma' || mode === 'stelle';
  return (
    <div className="bub-sz" data-mode={mode} role="group" aria-label="Satz zum Antippen">
      <p className="bub-sz-message" role="status" aria-live="polite">
        {sentenceMessage(task, chosen)}
      </p>
      {mode === 'ordnen' && (
        <p className="bub-sz-line" aria-label="Dein Satz" data-empty={chosen.length === 0 || undefined}>
          {chosen.length ? orderSentence(task, chosen) : '…'}
        </p>
      )}
      <div className="bub-sz-words">
        {tokens.map((t, i) => (
          <Fragment key={i}>
            {isGap || !targets.includes(i) ? <span className="bub-sz-text">{t.text}</span> : button(i, 'bub-sz-word', t.text)}
            {isGap && targets.includes(i) && button(i, 'bub-sz-gap', isChosen(mode, chosen, i) ? ',' : '␣')}
          </Fragment>
        ))}
      </div>
      <div className="bub-sz-actions">
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !canSubmit(mode, chosen)} onClick={() => submit(chosen)}>
          {mode === 'komma' && chosen.length === 0 ? 'Ohne Komma abgeben' : 'Abgeben'}
        </button>
        {!singleChoice(mode) && (
          <button type="button" className="bub-game-button" disabled={disabled || chosen.length === 0} onClick={() => setChosen([])}>
            Zurücksetzen
          </button>
        )}
      </div>
    </div>
  );
}

export type { SentenceTask };
