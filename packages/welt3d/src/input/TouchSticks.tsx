/*
 * Handy-/Tablet-Steuerung (#1611, W1 #1613): maximal 3 große Aktionsknöpfe (>= 56x56 px),
 * links Bewegen-Stick, optional rechts Umsehen-Stick – nur bei Fingerbedienung sichtbar.
 * H2 (#1805): Eine Welt mit HUD gibt die Zonen aus der HUD-Aufstellung vor (`zones`, nie überlappend), ersetzt die Knöpfe
 * durch ihre Daumengruppe (`cluster`, Baustein `TouchCluster` aus `@brett-und-blatt/hud`), spiegelt für Linkshänder
 * (`mirrored`) und setzt die Stick-Größe (`stickSize`). Ohne Blick-Stick kann auf der freien Fläche gewischt werden
 * (`swipeLook`, die Kamera folgt dem Finger). Dann erscheint der Bewegen-Stick dort, wo der Daumen aufsetzt (linke
 * Bildseite, untere zwei Drittel), und gezoomt wird nur mit zwei Fingern auf der anderen Seite. Gibt es einen Blick-Stick
 * (Tablet, Handy quer), dreht Wischen auf der Spielfläche die Kamera zusätzlich; Tippen kommt weiter in der Welt an. Ohne Zonen liegt der Blick-Stick über den Knöpfen statt daneben (überdeckte sie früher).
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { clampStickVector } from '../light/inputMath';
import { PinchTracker } from './pinch';
import { installSecondFingerTaps } from './secondFinger';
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
  /** Umsehen durch Ziehen auf der freien Fläche, mit oder ohne Blick-Stick. */
  swipeLook?: boolean;
  /** Ein ruhig liegender Finger handelt in der Welt (Halten zum Abbauen) und dreht danach die Kamera nicht mehr. */
  swipeHold?: boolean;
  /** Stick erscheint am Daumen (Standard: wenn gewischt oder mit Blick-Stick umgesehen wird). */
  floating?: boolean;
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
  area,
  zoned,
}: {
  which: 'move' | 'look';
  label: string;
  manager: WorldInputManager;
  style?: CSSProperties | undefined;
  /** Seite, auf der der Stick am Finger erscheint; ohne Angabe bleibt er fest. */
  area?: 'left' | 'right' | undefined;
  zoned?: boolean;
}) {
  const stickRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const centerRef = useRef<{ x: number; y: number } | null>(null);
  const fingerRef = useRef<number | null>(null);

  const applyValue = (x: number, y: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${x * TOUCH_STICK_RADIUS}px, ${y * TOUCH_STICK_RADIUS}px)`;
    }
    if (which === 'move') manager.setTouchMove(x, -y);
    else manager.setTouchLook(x, -y);
  };

  const release = () => {
    centerRef.current = null;
    fingerRef.current = null;
    if (stickRef.current) stickRef.current.style.translate = '';
    applyValue(0, 0);
  };
  useAllFingersUp(release);

  const update = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!centerRef.current) return;
    const v = clampStickVector(e.clientX - centerRef.current.x, e.clientY - centerRef.current.y, TOUCH_STICK_RADIUS);
    applyValue(v.x, v.y);
  };

  const stick = (
    <div
      ref={stickRef}
      className={`w3d-touch-stick w3d-touch-stick-${which}`}
      role="application"
      aria-label={label}
      data-floating={area ? '1' : undefined}
      style={style}
      {...(area
        ? {}
        : {
            onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
              const rect = e.currentTarget.getBoundingClientRect();
              centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
              e.currentTarget.setPointerCapture?.(e.pointerId);
              update(e);
            },
            onPointerMove: update,
            onPointerUp: release,
            onPointerCancel: release,
            onLostPointerCapture: release,
          })}
    >
      <span ref={knobRef} className="w3d-touch-knob" aria-hidden="true" />
    </div>
  );
  if (!area) return stick;

  const lift = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (fingerRef.current === e.pointerId) release();
  };
  return (
    <>
      <div
        className="w3d-touch-zone"
        data-side={area}
        aria-hidden="true"
        onPointerDown={(e) => {
          if (fingerRef.current !== null || !stickRef.current) return;
          fingerRef.current = e.pointerId;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          // Der Stick rückt unter den Daumen; ausgelenkt wird erst durch Ziehen.
          const rect = stickRef.current.getBoundingClientRect();
          stickRef.current.style.translate = `${e.clientX - (rect.left + rect.width / 2)}px ${e.clientY - (rect.top + rect.height / 2)}px`;
          centerRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (fingerRef.current === e.pointerId) update(e);
        }}
        onPointerUp={lift}
        onPointerCancel={lift}
        onLostPointerCapture={lift}
      />
      {/* Eigene Ebene: die Fläche oben liegt unter dem HUD, der Stick selbst wie bisher darüber. */}
      <div className="w3d-touch-layer" data-mirrored={area === 'right' && !zoned ? '1' : undefined} data-zoned={zoned ? '1' : undefined}>
        {stick}
      </div>
    </>
  );
}

/**
 * Liegt kein Finger mehr auf dem Schirm, gilt alles als losgelassen. Nach Systemgesten (Randwischen) fehlt manchmal das
 * `pointerup`, und die Figur liefe sonst weiter.
 */
function useAllFingersUp(release: () => void): void {
  const latest = useRef(release);
  latest.current = release;
  useEffect(() => {
    const check = (e: TouchEvent) => {
      if (e.touches.length === 0) window.setTimeout(() => latest.current(), 0);
    };
    window.addEventListener('touchend', check, true);
    window.addEventListener('touchcancel', check, true);
    return () => {
      window.removeEventListener('touchend', check, true);
      window.removeEventListener('touchcancel', check, true);
    };
  }, []);
}

/** Wie `FINGER_HOLD_MS` und `FINGER_HOLD_PX` in Klötzchenland: so lange ruhig ist Halten, nicht Wischen. */
const HOLD_MS = 250;
const HOLD_PX = 12;

interface LookFinger {
  id: number;
  x: number;
  y: number;
  x0: number;
  y0: number;
  at: number;
  /** `true`: gewischt, `false`: gehalten (dreht nicht mehr), `null`: noch offen. */
  swiped: boolean | null;
}

// Zeit des Ereignisses, nicht der Verarbeitung: Auf langsamen Geräten kommt das Wischen sonst zu spät an und gälte als Halten.
const lookFinger = (e: { pointerId: number; clientX: number; clientY: number; timeStamp: number }): LookFinger => ({ id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: e.timeStamp, swiped: null });

/** Führt den Finger nach und dreht die Kamera, außer er hat vorher ruhig gehalten. */
function lookStep(manager: WorldInputManager, f: LookFinger, { clientX: x, clientY: y, timeStamp }: { clientX: number; clientY: number; timeStamp: number }, hold: boolean): void {
  if (hold && f.swiped === null) {
    const moved = Math.hypot(x - f.x0, y - f.y0) > HOLD_PX;
    if (timeStamp - f.at >= HOLD_MS) f.swiped = false;
    else if (moved) f.swiped = true;
  }
  if (f.swiped !== false) manager.dragLook(x - f.x, y - f.y);
  f.x = x;
  f.y = y;
}

/**
 * Wischen neben einem Blick-Stick: Es lauscht auf Finger direkt auf der Spielfläche, statt eine Ebene darüberzulegen, damit
 * Antippen und Zoomen weiter bei der Welt ankommen.
 */
function CanvasLook({ manager, hold }: { manager: WorldInputManager; hold: boolean }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const down = new Set<number>();
    let finger: LookFinger | null = null;
    const start = (e: PointerEvent) => {
      const stage = marker.current?.parentElement;
      if (e.pointerType === 'mouse' || !(e.target instanceof HTMLCanvasElement) || !stage?.contains(e.target)) return;
      down.add(e.pointerId);
      // Zwei Finger zoomen: dann dreht keiner.
      finger = down.size === 1 ? lookFinger(e) : null;
    };
    const move = (e: PointerEvent) => {
      if (finger?.id === e.pointerId) lookStep(manager, finger, e, hold);
    };
    const end = (e: PointerEvent) => {
      down.delete(e.pointerId);
      if (finger?.id === e.pointerId) finger = null;
    };
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    return () => {
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
    };
  }, [manager, hold]);
  return <span ref={marker} className="w3d-canvas-look" hidden />;
}

/** Ziehen = Umsehen (wie in Roblox): Die Kamera dreht so weit, wie der Finger wandert, im Stehen wie im Laufen. Zwei Finger zoomen. */
function SwipeLook({ manager, moveSide, hold }: { manager: WorldInputManager; moveSide: 'left' | 'right'; hold: boolean }) {
  const finger = useRef<(LookFinger & { aside: boolean }) | null>(null);
  const pinch = useRef(new PinchTracker());
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    pinch.current.up(e.pointerId);
    if (finger.current?.id === e.pointerId) finger.current = null;
  };
  return (
    <div
      className="w3d-touch-swipe"
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        // Ein Finger auf der Lauf-Seite (Daumen über der Stickfläche) zoomt nie mit und weicht dem Finger auf der Kameraseite.
        const box = e.currentTarget.getBoundingClientRect();
        const aside = (e.clientX < box.left + box.width / 2) === (moveSide === 'left');
        if (!aside) pinch.current.down(e.pointerId, e.clientX, e.clientY);
        if (!pinch.current.active && (!finger.current || (finger.current.aside && !aside))) finger.current = { ...lookFinger(e), aside };
      }}
      onPointerMove={(e) => {
        const steps = pinch.current.move(e.pointerId, e.clientX, e.clientY);
        const f = finger.current;
        const own = f !== null && f.id === e.pointerId;
        if (pinch.current.active) manager.zoom(steps);
        else if (own) lookStep(manager, f, e, hold);
        // Auch beim Zoomen mitführen, sonst springt die Kamera danach.
        if (own) {
          f.x = e.clientX;
          f.y = e.clientY;
        }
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
  swipeHold = false,
  floating,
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
  useEffect(() => (visible ? installSecondFingerTaps() : undefined), [visible]);
  useAllFingersUp(() => {
    for (const id of ['jump', 'primary', 'secondary', 'action', 'sprint', 'crouch'] as const) manager.setTouchButton(id, false);
  });
  if (!visible) return null;

  const limitedActions = actions.slice(0, MAX_TOUCH_ACTIONS);
  // Mit Zonen bestimmt die Aufstellung, ob es einen Blick-Stick gibt.
  const lookStick = zones ? Boolean(zones.look) && showLookStick : showLookStick;
  const actionsStyle: CSSProperties | undefined = zones?.actions
    ? { left: zones.actions.x, top: zones.actions.y, right: 'auto', bottom: 'auto', width: zones.actions.width, height: zones.actions.height }
    : undefined;

  const moveSide = mirrored ? 'right' : 'left';
  const float = floating ?? (swipeLook || lookStick);

  return (
    <>
      {swipeLook && !lookStick && <SwipeLook manager={manager} moveSide={moveSide} hold={swipeHold} />}
      {swipeLook && lookStick && <CanvasLook manager={manager} hold={swipeHold} />}
      {float && <TouchStick which="move" label="Bewegen" manager={manager} style={zoneStyle(zones?.move, stickSize)} area={moveSide} zoned={Boolean(zones)} />}
      <div className="w3d-touch-layer" aria-label="Touch-Steuerung" data-mirrored={mirrored && !zones ? '1' : undefined} data-zoned={zones ? '1' : undefined}>
        {!float && <TouchStick which="move" label="Bewegen" manager={manager} style={zoneStyle(zones?.move, stickSize)} />}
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
