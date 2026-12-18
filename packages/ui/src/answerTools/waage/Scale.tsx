import { useEffect, useRef, useState } from 'react';
import { formatScale, formatScaleSide, MAX_SCALE_STEPS, scaleOpLabel, scaleOpSentence, scaleStart, type ScaleAnswerTool, type ScaleOpKind } from '@brett-und-blatt/engine';
import type { AnswerToolProps } from '../types';
import { currentState, isSolved, makeOp, MAX_STEP, MIN_STEP, opAllowed, popOp, pushOp, scaleMessage, submitText, type ScaleLines } from './scaleModel';

/*
 * Waage (#1779): das Antwort-Werkzeug `waage`. Oben liegt die Gleichung als Waage (links und rechts je eine Schale), darunter stehen die
 * Gleichungszeilen mit den bisherigen Umformungen. Das Kind stellt mit „−“ und „+“ eine Zahl ein und tippt dann eine Umformung, die auf BEIDEN
 * Seiten ausgeführt wird (+ Zahl, − Zahl, mal, geteilt, + und − x-Vielfaches, mal −1, Seiten tauschen). Steht x = Zahl da, gibt „Abgeben“ die Lösung ab.
 */

export interface ScaleProps extends AnswerToolProps {
  /** Beim Einbau den Fokus aufs Werkzeug setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function Scale(props: ScaleProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'waage' ? <Balance {...props} tool={props.tool} /> : null;
}

interface OpButton {
  kind: ScaleOpKind;
}
const OP_BUTTONS: readonly OpButton[] = (['expand', 'add', 'sub', 'mul', 'div', 'addx', 'subx', 'neg', 'swap'] as const).map((kind) => ({ kind }));

function Balance({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<ScaleProps, 'tool'> & { tool: ScaleAnswerTool }) {
  const task = tool.task;
  const [lines, setLines] = useState<ScaleLines>(() => [{ state: scaleStart(task) }]);
  const [n, setN] = useState(2);
  const [note, setNote] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const state = currentState(lines);
  const solved = isSolved(lines);
  const full = lines.length > MAX_SCALE_STEPS;

  useEffect(() => {
    if (autoFocus) rootRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const run = (kind: ScaleOpKind) => {
    if (disabled || solved) return;
    const next = pushOp(lines, makeOp(kind, n));
    if (!next) {
      setNote(full ? 'Das sind schon viele Schritte. Gehe mit „Zurück“ einen Schritt zurück.' : 'Die Zahlen würden zu groß. Wähle einen anderen Schritt.');
      return;
    }
    setNote('');
    setLines(next);
  };
  const back = () => {
    if (disabled) return;
    setNote('');
    setLines(popOp);
  };
  const submit = () => {
    if (disabled || sent.current || !solved) return;
    sent.current = true;
    onSubmit(submitText(lines));
  };

  return (
    <div ref={rootRef} className="bub-wg" tabIndex={-1} aria-label="Waage">
      <div className="bub-wg-scale" role="img" aria-label={`Waage: links ${formatScaleSide(state.left)}, rechts ${formatScaleSide(state.right)}`}>
        <div className="bub-wg-pan">
          <span className="bub-wg-pan-text">{formatScaleSide(state.left)}</span>
        </div>
        <div className="bub-wg-beam" aria-hidden="true">
          =
        </div>
        <div className="bub-wg-pan">
          <span className="bub-wg-pan-text">{formatScaleSide(state.right)}</span>
        </div>
      </div>
      <ol className="bub-wg-lines" aria-label="Umformungen">
        {lines.map((line, i) => (
          <li key={i} className="bub-wg-line" data-current={i === lines.length - 1 || undefined} aria-label={line.op ? `${scaleOpSentence(line.op)}: ${formatScale(line.state)}` : `Ausgangsgleichung: ${formatScale(line.state)}`}>
            <span className="bub-wg-eq">{formatScale(line.state)}</span>
            <span className="bub-wg-op" aria-hidden="true">
              {/* Schulschreibweise: die Umformung steht hinter der Gleichung, auf die sie angewendet wird. */}
              {lines[i + 1]?.op ? scaleOpLabel(lines[i + 1]!.op!) : ''}
            </span>
          </li>
        ))}
      </ol>
      <div className="bub-wg-stepper" role="group" aria-label="Zahl für die Umformung">
        <button type="button" className="bub-game-button bub-wg-step" disabled={disabled || n <= MIN_STEP} onClick={() => setN((v) => Math.max(MIN_STEP, v - 1))} aria-label="Zahl um 1 verkleinern">
          −
        </button>
        <span className="bub-wg-n" aria-live="polite" aria-label={`Gewählte Zahl: ${n}`}>
          {n}
        </span>
        <button type="button" className="bub-game-button bub-wg-step" disabled={disabled || n >= MAX_STEP} onClick={() => setN((v) => Math.min(MAX_STEP, v + 1))} aria-label="Zahl um 1 vergrößern">
          +
        </button>
      </div>
      <div className="bub-wg-ops" role="group" aria-label="Umformung auf beiden Seiten">
        {OP_BUTTONS.filter(({ kind }) => kind !== 'expand' || task.paren).map(({ kind }) => {
          const op = makeOp(kind, n);
          return (
            <button key={kind} type="button" className="bub-game-button bub-wg-op-btn" data-kind={kind} disabled={disabled || solved || !opAllowed(kind, n, state)} onClick={() => run(kind)} aria-label={scaleOpSentence(op)}>
              {scaleOpLabel(op)}
            </button>
          );
        })}
      </div>
      <p className="bub-wg-message" role="status" aria-live="polite" data-kind={solved ? 'info' : 'hint'}>
        {scaleMessage(lines, note)}
      </p>
      <div className="bub-wg-actions">
        <button type="button" className="bub-game-button" disabled={disabled || lines.length < 2} onClick={back} aria-label="Letzte Umformung zurücknehmen">
          Zurück
        </button>
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !solved} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
