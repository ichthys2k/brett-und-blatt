/*
 * Handy-/Tablet-Steuerung (#1611, W1 #1613): maximal 3 große Aktionsknöpfe (>= 56x56 px),
 * links Bewegen-Stick, optional rechts Umsehen-Stick – nur bei Fingerbedienung sichtbar.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { clampStickVector } from '../light/inputMath';
import type { WorldInputManager } from './WorldInputManager';
import './touch-controls.css';

export const MAX_TOUCH_ACTIONS = 3;
export const TOUCH_STICK_RADIUS = 44;

export interface TouchActionSpec {
  id: 'jump' | 'primary' | 'secondary' | 'action' | 'sprint' | 'crouch';
  label: string;
}

export const DEFAULT_TOUCH_ACTIONS: readonly TouchActionSpec[] = [
  { id: 'jump', label: 'Sprung' },
  { id: 'primary', label: 'Aktion' },
];

export interface WorldTouchControlsProps {
  manager: WorldInputManager;
  showLookStick?: boolean;
  actions?: readonly TouchActionSpec[];
  /** Überschreibt `(pointer: coarse)` für Prüfstände oder Barrierefreiheit. */
  forceShow?: boolean;
}

function TouchStick({
  which,
  label,
  manager,
}: {
  which: 'move' | 'look';
  label: string;
  manager: WorldInputManager;
}) {
  const knobRef = useRef<HTMLSpanElement>(null);
  const centerRef = useRef<{ x: number; y: number } | null>(null);

  const applyValue = (x: number, y: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${x * TOUCH_STICK_RADIUS}px, ${y * TOUCH_STICK_RADIUS}px)`;
    }
    if (which === 'move') manager.setTouchMove(x, -y);
    else manager.setTouchLook(x, -y);
  };

  const release = () => {
    centerRef.current = null;
    applyValue(0, 0);
  };

  const update = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!centerRef.current) return;
    const v = clampStickVector(e.clientX - centerRef.current.x, e.clientY - centerRef.current.y, TOUCH_STICK_RADIUS);
    applyValue(v.x, v.y);
  };

  return (
    <div
      className={`w3d-touch-stick w3d-touch-stick-${which}`}
      role="application"
      aria-label={label}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        e.currentTarget.setPointerCapture?.(e.pointerId);
        update(e);
      }}
      onPointerMove={update}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span ref={knobRef} className="w3d-touch-knob" aria-hidden="true" />
    </div>
  );
}

export function WorldTouchControls({
  manager,
  showLookStick = true,
  actions = DEFAULT_TOUCH_ACTIONS,
  forceShow,
}: WorldTouchControlsProps) {
  const [coarse, setCoarse] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia('(pointer: coarse)');
    const update = () => setCoarse(q.matches);
    q.addEventListener?.('change', update);
    return () => q.removeEventListener?.('change', update);
  }, []);

  useEffect(
    () => () => {
      manager.setTouchMove(0, 0);
      manager.setTouchLook(0, 0);
      manager.setTouchButton('jump', false);
      manager.setTouchButton('primary', false);
      manager.setTouchButton('secondary', false);
      manager.setTouchButton('action', false);
      manager.setTouchButton('sprint', false);
      manager.setTouchButton('crouch', false);
    },
    [manager],
  );

  const visible = forceShow ?? coarse;
  if (!visible) return null;

  const limitedActions = actions.slice(0, MAX_TOUCH_ACTIONS);

  return (
    <div className="w3d-touch-layer" aria-label="Touch-Steuerung">
      <TouchStick which="move" label="Bewegen" manager={manager} />
      {showLookStick && <TouchStick which="look" label="Umsehen" manager={manager} />}
      <div className="w3d-touch-actions">
        {limitedActions.map((act) => (
          <button
            key={act.id}
            type="button"
            className={`w3d-touch-btn${act.id === 'jump' ? ' w3d-touch-btn-jump' : ''}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              e.currentTarget.classList.add('w3d-touch-btn-pressed');
              manager.setTouchButton(act.id, true);
            }}
            onPointerUp={(e) => {
              e.currentTarget.classList.remove('w3d-touch-btn-pressed');
              manager.setTouchButton(act.id, false);
            }}
            onPointerCancel={(e) => {
              e.currentTarget.classList.remove('w3d-touch-btn-pressed');
              manager.setTouchButton(act.id, false);
            }}
            onLostPointerCapture={(e) => {
              e.currentTarget.classList.remove('w3d-touch-btn-pressed');
              manager.setTouchButton(act.id, false);
            }}
          >
            {act.label}
          </button>
        ))}
      </div>
    </div>
  );
}
