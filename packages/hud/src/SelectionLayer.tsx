import { useEffect, useRef, useState } from 'react';
import { SELECT_DRAG_MIN, boxFromDrag, type ScreenPoint } from './light';

/*
 * Auswahl-Ebene über der Welt (H5 #1808, Abschnitt 4 und 6): im Modus mit freiem Zeiger (`pointer: 'free'`, z. B. „befehlen“)
 * zieht die Maus einen Rahmen, Finger und Stift zeichnen ein Lasso (ein kurzer Wisch wählt im Kreis um seine Mitte).
 * Klick bzw. Antippen ohne Zug meldet den Punkt (`onTap`: Einheit wählen oder Befehl am Ziel), der Rechtsklick den Befehl am
 * Ziel (`onTarget`). Umschalt nimmt dazu. Die Ebene hört mit eigenen (nativen) Ereignissen und gibt sie nicht an die Bühne
 * weiter, damit ein Auswahlklick nicht zugleich in der Welt wirkt. Sie liest keinen Weltzustand; Koordinaten sind px
 * relativ zur Ebene (gleich der Bühne). Wer weder Maus noch Finger hat, wählt am Controller im Kreis (Welt, `circleRadius`).
 */

export interface SelectionLayerProps {
  /** Rahmen mit der Maus; `add` bei gehaltener Umschalttaste. */
  onRect: (rect: { x: number; y: number; width: number; height: number }, add: boolean) => void;
  /** Lasso oder Kreis mit Finger bzw. Stift. */
  onLasso: (points: readonly ScreenPoint[], add: boolean) => void;
  /** Klick oder Antippen ohne Zug; `pointer` sagt, ob Maus oder Finger (bzw. Stift) – Finger schicken auf leerem Boden. */
  onTap: (x: number, y: number, add: boolean, pointer: 'mouse' | 'touch') => void;
  /** Rechtsklick: Befehl am Ziel. */
  onTarget?: (x: number, y: number) => void;
  /** Zeiger schwebt (Maus) – für den Zielnamen; `null` beim Verlassen. */
  onHover?: (point: ScreenPoint | null) => void;
  /** Vorleser-Name der Ebene. */
  label: string;
}

type Drag = { kind: 'rect' | 'lasso'; id: number; start: ScreenPoint; points: ScreenPoint[]; add: boolean; moved: boolean };

export function SelectionLayer({ onRect, onLasso, onTap, onTarget, onHover, label }: SelectionLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<{ kind: 'rect' | 'lasso'; points: ScreenPoint[] } | null>(null);
  const latest = useRef({ onRect, onLasso, onTap, onTarget, onHover });
  latest.current = { onRect, onLasso, onTap, onTarget, onHover };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let drag: Drag | null = null;
    let frame = 0;
    const at = (e: PointerEvent): ScreenPoint => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const show = () => {
      frame = 0;
      setShape(drag && drag.moved ? { kind: drag.kind, points: drag.kind === 'rect' ? [drag.start, drag.points[drag.points.length - 1]!] : [...drag.points] } : null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(show);
    };
    const down = (e: PointerEvent) => {
      e.stopPropagation();
      if (e.button === 2) {
        e.preventDefault();
        const p = at(e);
        latest.current.onTarget?.(p.x, p.y);
        return;
      }
      if (e.button !== 0) return;
      const p = at(e);
      drag = { kind: e.pointerType === 'mouse' ? 'rect' : 'lasso', id: e.pointerId, start: p, points: [p], add: e.shiftKey, moved: false };
      el.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      e.stopPropagation();
      const p = at(e);
      if (!drag || drag.id !== e.pointerId) {
        if (e.pointerType === 'mouse') latest.current.onHover?.(p);
        return;
      }
      const last = drag.points[drag.points.length - 1]!;
      if (Math.hypot(p.x - last.x, p.y - last.y) >= 3) drag.points.push(p);
      if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) >= SELECT_DRAG_MIN) drag.moved = true;
      if (drag.moved) schedule();
    };
    const up = (e: PointerEvent) => {
      e.stopPropagation();
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag;
      drag = null;
      el.releasePointerCapture?.(e.pointerId);
      schedule();
      const p = at(e);
      if (!d.moved) latest.current.onTap(p.x, p.y, d.add || e.shiftKey, d.kind === 'rect' ? 'mouse' : 'touch');
      else if (d.kind === 'rect') latest.current.onRect(boxFromDrag(d.start, p), d.add || e.shiftKey);
      else latest.current.onLasso([...d.points, p], d.add);
    };
    const cancel = (e: PointerEvent) => {
      if (drag && drag.id === e.pointerId) drag = null;
      schedule();
    };
    const leave = () => latest.current.onHover?.(null);
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('contextmenu', stop);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('contextmenu', stop);
    };
  }, []);

  const box = shape?.kind === 'rect' && shape.points.length === 2 ? boxFromDrag(shape.points[0]!, shape.points[1]!) : null;
  return (
    <div ref={ref} className="hud-select-layer" role="application" aria-label={label} data-hud-select-layer="">
      {shape && (
        <svg className="hud-select-shape" aria-hidden="true">
          {box ? (
            <rect x={box.x} y={box.y} width={box.width} height={box.height} />
          ) : (
            <polygon points={shape.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ')} />
          )}
        </svg>
      )}
    </div>
  );
}

/** Name des Ziels am Ziel (H5 #1808, wie `TargetMarker` in VR): kleines Schild an einem Bildschirmpunkt, nur Anzeige. */
export function TargetTag({ x, y, label, tone = 'info' }: { x: number; y: number; label: string; tone?: 'info' | 'selected' | 'command' }) {
  return (
    <div className={`hud-target-tag hud-target-tag-${tone}`} style={{ left: Math.round(x), top: Math.round(y) }} aria-hidden="true" data-hud-target-tag="">
      {label}
    </div>
  );
}
