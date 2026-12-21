import { frequencyOfKey, keyName, keyPlace, WHITE_KEYS, type KeyAnswerTool } from '@brett-und-blatt/engine';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { playTones, stopTones } from '../../audio/tones';
import { useInputIntent } from '../../input/InputContext';
import type { AnswerToolProps } from '../types';

/*
 * Taste antippen (#2006): eine Oktave von c bis c. Ein Tippen wählt die Taste und lässt sie klingen, ein zweites auf dieselbe Taste oder
 * „Abgeben“ gibt sie ab. Pfeiltasten und Steuerkreuz gehen links und rechts von Taste zu Taste (auch über die schwarzen). Die Knöpfe nennen
 * nur die Lage, nie den Tonnamen.
 */
export interface PianoKeysProps extends AnswerToolProps {
  /** Beim Einbau den Fokus auf die erste Taste setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function PianoKeys(props: PianoKeysProps) {
  return props.tool.kind === 'taste' ? <Keys {...props} tool={props.tool} /> : null;
}

const KEYS = Array.from({ length: 13 }, (_, i) => i);
const isWhite = (k: number) => WHITE_KEYS.includes(k);
/** Linker Rand in Achteln der Breite: weiße Tasten der Reihe nach, schwarze mittig auf der Fuge. */
const whiteBefore = (k: number) => WHITE_KEYS.filter((w) => w < k).length;

function Keys({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<PianoKeysProps, 'tool'> & { tool: KeyAnswerTool }) {
  const [selected, setSelected] = useState<number | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const sent = useRef(false);

  useEffect(() => {
    if (autoFocus) buttons.current.get(0)?.focus({ preventScroll: true });
    return stopTones;
    // Nur beim Einbau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gesperrt und wieder frei (nächste Frage ohne Neueinbau): von vorn.
  const wasDisabled = useRef(disabled);
  useEffect(() => {
    if (wasDisabled.current && !disabled) {
      sent.current = false;
      setSelected(null);
    }
    wasDisabled.current = disabled;
  }, [disabled]);

  const submit = (k: number) => {
    if (disabled || sent.current) return;
    sent.current = true;
    onSubmit(keyName(tool.task, k));
  };
  const choose = (k: number) => {
    if (disabled || sent.current) return;
    if (selected === k) {
      submit(k);
      return;
    }
    setSelected(k);
    void playTones([{ frequency: frequencyOfKey(k), start: 0, duration: 0.8, strength: 0.8 }]);
  };
  const move = (from: number, by: 1 | -1): boolean => {
    const target = buttons.current.get(from + by);
    target?.focus({ preventScroll: true });
    return target !== undefined;
  };
  const onKey = (k: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || disabled || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    if (move(k, e.key === 'ArrowRight' ? 1 : -1)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  // Steuerkreuz links/rechts; am Rand und nach unten zieht der Fokus weiter (zu „Abgeben“). A klickt die Taste.
  useInputIntent((intent) => {
    if (disabled || (intent !== 'left' && intent !== 'right')) return false;
    const from = KEYS.find((k) => buttons.current.get(k) === document.activeElement);
    return from !== undefined && move(from, intent === 'right' ? 1 : -1);
  });

  return (
    <div className="bub-kt" role="group" aria-label="Klaviertasten zum Antippen">
      <p className="bub-kt-message" role="status" aria-live="polite">
        {selected === null ? 'Tippe die gesuchte Taste an.' : `Gewählt: ${keyPlace(selected)}. Noch einmal tippen oder abgeben.`}
      </p>
      <div className="bub-kt-board">
        {KEYS.map((k) => (
          <button
            key={k}
            ref={(el) => {
              if (el) buttons.current.set(k, el);
              else buttons.current.delete(k);
            }}
            type="button"
            className={`bub-kt-key ${isWhite(k) ? 'bub-kt-white' : 'bub-kt-black'}`}
            style={{ left: `${whiteBefore(k) * 12.5}%` }}
            aria-label={keyPlace(k)}
            aria-pressed={selected === k}
            disabled={disabled}
            onClick={() => choose(k)}
            onKeyDown={onKey(k)}
          >
            {selected === k && <span className="bub-kt-dot" aria-hidden="true" />}
          </button>
        ))}
      </div>
      <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || selected === null} onClick={() => selected !== null && submit(selected)}>
        Abgeben
      </button>
    </div>
  );
}
