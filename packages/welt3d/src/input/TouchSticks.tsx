/*
 * Handy-/Tablet-Steuerung (#1611, W1 #1613): maximal 3 große Aktionsknöpfe (>= 56x56 px),
 * links Bewegen-Stick, optional rechts Umsehen-Stick – nur bei Fingerbedienung sichtbar.
 * H2 (#1805): Eine Welt mit HUD gibt die Zonen aus der HUD-Aufstellung vor (`zones`, nie überlappend), ersetzt die Knöpfe
 * durch ihre Daumengruppe (`cluster`, Baustein `TouchCluster` aus `@brett-und-blatt/hud`), spiegelt für Linkshänder
 * (`mirrored`) und setzt die Stick-Größe (`stickSize`). Ohne Blick-Stick kann auf der freien Fläche gewischt werden
 * (`swipeLook`). Ohne Zonen liegt der Blick-Stick über den Knöpfen statt daneben (überdeckte sie früher).
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { clampStickVector } from '../light/inputMath';
import { PinchTracker } from './pinch';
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

/** Rechteck in px innerhalb der Bühne (wie `PlacedWidget` der HUD-Aufstellung). */
export interface TouchZone {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorldTouchControlsProps {
  manager: WorldInputManager;
  showLookStick?: boolean;
  actions?: readonly TouchActionSpec[];
  /** Überschreibt `(pointer: coarse)` für Prüfstände oder Barrierefreiheit. */
  forceShow?: boolean;
  /** Lage der Sticks und der Knopfgruppe aus der HUD-Aufstellung; fehlt `look`, gibt es keinen Blick-Stick. */
  zones?: { move?: TouchZone; look?: TouchZone; actions?: TouchZone };
  /** Ersetzt die eingebauten Knöpfe (z. B. `TouchCluster`); liegt in `zones.actions`. */
  cluster?: ReactNode;
  /** Linkshänder: Bewegen rechts, Knöpfe links (nur ohne `zones`, sonst spiegeln die Zonen selbst). */
  mirrored?: boolean;
  /** Durchmesser der Sticks in px (Standard 112, bis 540 px Breite 98). */
  stickSize?: number;
  /** Umsehen durch Wischen auf der freien Fläche, wenn kein Blick-Stick da ist (Handy hoch). */
  swipeLook?: boolean;
}

function zoneStyle(zone: TouchZone | undefined, size?: number): CSSProperties | undefined {
  if (!zone) return size ? { width: size, height: size } : undefined;
  const d = size ?? Math.min(zone.width, zone.height) - 4;
  return { left: zone.x + (zone.width - d) / 2, top: zone.y + (zone.height - d) / 2, right: 'auto', bottom: 'auto', width: d, height: d };
}

function TouchStick({
  which,
  label,
  manager,
  style,
}: {
  which: 'move' | 'look';
  label: string;
  manager: WorldInputManager;
  style?: CSSProperties | undefined;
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
      style={style}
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

/** Wischen = Umsehen: Wo der Finger aufsetzt, entsteht ein unsichtbarer Stick (Rate wie beim Blick-Stick). Zwei Finger zoomen. */
function SwipeLook({ manager }: { manager: WorldInputManager }) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const pinch = useRef(new PinchTracker());
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    pinch.current.up(e.pointerId);
    if (start.current && start.current.id !== e.pointerId) return;
    start.current = null;
    manager.setTouchLook(0, 0);
  };
  return (
    <div
      className="w3d-touch-swipe"
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        pinch.current.down(e.pointerId, e.clientX, e.clientY);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (pinch.current.active) {
          manager.setTouchLook(0, 0);
          return;
        }
        if (start.current) return;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const steps = pinch.current.move(e.pointerId, e.clientX, e.clientY);
        if (pinch.current.active) {
          manager.zoom(steps);
          return;
        }
        const s0 = start.current;
        if (!s0 || s0.id !== e.pointerId) return;
        const v = clampStickVector(e.clientX - s0.x, e.clientY - s0.y, TOUCH_STICK_RADIUS * 1.5);
        manager.setTouchLook(v.x, -v.y);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}

export function WorldTouchControls({
  manager,
  showLookStick = true,
  actions = DEFAULT_TOUCH_ACTIONS,
  forceShow,
  zones,
  cluster,
  mirrored = false,
  stickSize,
  swipeLook = false,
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
  // Mit Zonen bestimmt die Aufstellung, ob es einen Blick-Stick gibt.
  const lookStick = zones ? Boolean(zones.look) && showLookStick : showLookStick;
  const actionsStyle: CSSProperties | undefined = zones?.actions
    ? { left: zones.actions.x, top: zones.actions.y, right: 'auto', bottom: 'auto', width: zones.actions.width, height: zones.actions.height }
    : undefined;

  return (
    <>
      {swipeLook && !lookStick && <SwipeLook manager={manager} />}
      <div className="w3d-touch-layer" aria-label="Touch-Steuerung" data-mirrored={mirrored && !zones ? '1' : undefined} data-zoned={zones ? '1' : undefined}>
        <TouchStick which="move" label="Bewegen" manager={manager} style={zoneStyle(zones?.move, stickSize)} />
        {lookStick && <TouchStick which="look" label="Umsehen" manager={manager} style={zoneStyle(zones?.look, stickSize)} />}
        {cluster ? (
          <div className="w3d-touch-cluster" style={actionsStyle}>
            {cluster}
          </div>
        ) : (
          <div className="w3d-touch-actions" style={actionsStyle}>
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
        )}
      </div>
    </>
  );
}
