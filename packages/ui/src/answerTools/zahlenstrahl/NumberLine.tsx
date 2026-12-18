import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { NumberLineAnswerTool } from '@brett-und-blatt/engine';
import { useInputIntent } from '../../input/InputContext';
import type { AnswerToolProps } from '../types';
import { fraction, labelEvery, lineMessage, marks, moveMarker, valueAt } from './lineModel';

/*
 * Zahlenstrahl (#1778): das Antwort-Werkzeug `zahlenstrahl`. Ein Marker wird an eine Stelle gesetzt (Zahl einordnen) oder zur nächsten
 * Marke gezogen (Runden). Bedienung: Ziehen oder Tippen auf den Strahl, Pfeilknöpfe unter dem Strahl, Pfeiltasten und Steuerkreuz,
 * wenn der Strahl den Fokus hat. Der Strahl ist ein Schieberegler (`role="slider"`). Die Antwort ist die gewählte Zahl.
 */

export interface NumberLineProps extends AnswerToolProps {
  /** Beim Einbau den Fokus auf den Strahl setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function NumberLine(props: NumberLineProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'zahlenstrahl' ? <Strip {...props} tool={props.tool} /> : null;
}

function Strip({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<NumberLineProps, 'tool'> & { tool: NumberLineAnswerTool }) {
  const task = tool.task;
  const [value, setValue] = useState(task.from);
  const [moved, setMoved] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const sent = useRef(false);
  const fine = task.raster !== task.step;
  const every = labelEvery(task);

  useEffect(() => {
    if (autoFocus) trackRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const set = (next: number) => {
    if (disabled) return;
    setValue(next);
    setMoved(true);
  };
  const move = (steps: number, unit?: number) => set(moveMarker(task, value, steps, unit));
  const submit = () => {
    if (disabled || sent.current || !moved) return;
    sent.current = true;
    onSubmit(String(value));
  };

  const fromPointer = (e: PointerEvent<HTMLElement>) => {
    const rect = scaleRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    set(valueAt(task, (e.clientX - rect.left) / rect.width));
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    trackRef.current?.focus({ preventScroll: true });
    fromPointer(e);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) fromPointer(e);
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || disabled) return;
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') (handled(), move(-1));
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') (handled(), move(1));
    else if (e.key === 'PageDown') (handled(), move(-1, task.step));
    else if (e.key === 'PageUp') (handled(), move(1, task.step));
    else if (e.key === 'Home') (handled(), set(task.from));
    else if (e.key === 'End') (handled(), set(task.to));
    else if (e.key === 'Enter' && moved) (handled(), submit());
  };

  // Steuerkreuz: links und rechts bewegen den Marker, solange der Strahl den Fokus hat; sonst zieht der Fokus weiter.
  useInputIntent((intent) => {
    if ((intent !== 'left' && intent !== 'right') || document.activeElement !== trackRef.current || disabled) return false;
    move(intent === 'left' ? -1 : 1);
    return true;
  });

  const pos = (v: number) => `${fraction(task, v) * 100}%`;
  const nearest = task.mode === 'runden' ? task.number : null;
  return (
    <div className="bub-nl" data-mode={task.mode} aria-label="Zahlenstrahl">
      <div
        ref={trackRef}
        className="bub-nl-track"
        role="slider"
        tabIndex={0}
        aria-label={task.mode === 'runden' ? `Marker für die Zahl ${task.number}` : 'Marker auf dem Zahlenstrahl'}
        aria-valuemin={task.from}
        aria-valuemax={task.to}
        aria-valuenow={value}
        aria-valuetext={`${value}`}
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div ref={scaleRef} className="bub-nl-scale">
          <div className="bub-nl-line" aria-hidden="true" />
          {marks(task).map((m, k) => (
            <div key={m} className="bub-nl-mark" style={{ left: pos(m) }} aria-hidden="true">
              <span className="bub-nl-tick" />
              {k % every === 0 && <span className="bub-nl-label">{m}</span>}
            </div>
          ))}
          {nearest !== null && (
            <div className="bub-nl-given" style={{ left: pos(nearest) }} aria-label={`Zu runden: ${nearest}`}>
              <span className="bub-nl-given-label">{nearest}</span>
              <span className="bub-nl-given-dot" />
            </div>
          )}
          <div className="bub-nl-marker" style={{ left: pos(value) }} aria-hidden="true" data-moved={moved || undefined}>
            <span className="bub-nl-marker-value">{value}</span>
            <span className="bub-nl-marker-arrow" />
          </div>
        </div>
      </div>
      <div className="bub-nl-controls" role="group" aria-label="Marker verschieben">
        {fine && (
          <button type="button" className="bub-game-button bub-nl-btn" disabled={disabled || value <= task.from} onClick={() => move(-1, task.step)} aria-label={`Marker um ${task.step} nach links`}>
            ◀◀ {task.step}
          </button>
        )}
        <button type="button" className="bub-game-button bub-nl-btn" disabled={disabled || value <= task.from} onClick={() => move(-1)} aria-label={`Marker um ${task.raster} nach links`}>
          ◀ {task.raster}
        </button>
        <button type="button" className="bub-game-button bub-nl-btn" disabled={disabled || value >= task.to} onClick={() => move(1)} aria-label={`Marker um ${task.raster} nach rechts`}>
          {task.raster} ▶
        </button>
        {fine && (
          <button type="button" className="bub-game-button bub-nl-btn" disabled={disabled || value >= task.to} onClick={() => move(1, task.step)} aria-label={`Marker um ${task.step} nach rechts`}>
            {task.step} ▶▶
          </button>
        )}
      </div>
      <p className="bub-nl-message" role="status" aria-live="polite" data-kind={moved ? 'info' : 'hint'}>
        {lineMessage(task, value, moved)}
      </p>
      <div className="bub-nl-actions">
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !moved} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
