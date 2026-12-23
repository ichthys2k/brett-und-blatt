import { mathToPlain, orderSubmit, type OrderAnswerTool } from '@brett-und-blatt/engine';
import { useEffect, useRef, useState } from 'react';
import { math } from '../../math/MathText';
import type { AnswerToolProps } from '../types';
import './order.css';

/*
 * „Reihenfolge legen“ (#2297): das Antwort-Werkzeug `reihenfolge(…)`. Die Teile antippen, erst das erste, dann das zweite …; nochmal
 * antippen nimmt einen Teil wieder heraus. Kein Ziehen: Jeder Teil ist ein Knopf, der an seinem Platz bleibt (Fokus bleibt stehen),
 * also auch mit Steuerkreuz und A oder Tab und Enter. Die Lösung kommt hier nicht vor.
 */

export interface OrderToolProps extends AnswerToolProps {
  /** Beim Einbau den Fokus auf den ersten Teil setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function OrderTool(props: OrderToolProps) {
  return props.tool.kind === 'reihenfolge' ? <Order {...props} tool={props.tool} /> : null;
}

function Order({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<OrderToolProps, 'tool'> & { tool: OrderAnswerTool }) {
  const { parts } = tool.task;
  const [chosen, setChosen] = useState<number[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const complete = chosen.length === parts.length;

  useEffect(() => {
    if (autoFocus) root.current?.querySelector('button')?.focus({ preventScroll: true });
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

  const submit = () => {
    if (disabled || sent.current || !complete) return;
    sent.current = true;
    onSubmit(orderSubmit(chosen.map((i) => parts[i]!)));
  };

  return (
    <div ref={root} className="bub-ord" role="group" aria-label="Reihenfolge legen">
      <p className="bub-ord-message" role="status" aria-live="polite">
        {complete ? 'Passt so? Dann abgeben.' : chosen.length === 0 ? 'Tippe an, was zuerst kommt.' : `Was kommt an ${chosen.length + 1}. Stelle?`}
      </p>
      <ul className="bub-ord-parts">
        {parts.map((part, i) => {
          const place = chosen.indexOf(i);
          return (
            <li key={part}>
              <button
                type="button"
                className="bub-ord-part"
                aria-pressed={place >= 0}
                aria-label={`${mathToPlain(part)}${place >= 0 ? `, an Stelle ${place + 1}` : ''}`}
                disabled={disabled}
                onClick={() => !sent.current && setChosen((now) => (now.includes(i) ? now.filter((c) => c !== i) : [...now, i]))}
              >
                <span className="bub-ord-place" aria-hidden="true">
                  {place >= 0 ? place + 1 : ''}
                </span>
                <span>{math(part)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="bub-ord-actions">
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !complete} onClick={submit}>
          Abgeben
        </button>
        <button type="button" className="bub-game-button" disabled={disabled || chosen.length === 0} onClick={() => !sent.current && setChosen([])}>
          Zurücksetzen
        </button>
      </div>
    </div>
  );
}
