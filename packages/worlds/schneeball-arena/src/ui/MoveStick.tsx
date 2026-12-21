import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

const RADIUS = 46;

/** Laufstick für den Daumen: Der Mittelpunkt springt unter den Finger, der Knopf folgt ohne React-Rendern. */
export function MoveStick({ onStick }: { onStick: (dx: number, dz: number) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const send = useRef(onStick);
  send.current = onStick;
  useEffect(() => () => send.current(0, 0), []);

  const show = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = base.current!.getBoundingClientRect();
    drag.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    move(e);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const x = e.clientX - d.x;
    const y = e.clientY - d.y;
    const len = Math.hypot(x, y) || 1;
    const k = Math.min(1, RADIUS / len);
    show(x * k, y * k);
    send.current((x * k) / RADIUS, (y * k) / RADIUS);
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    show(0, 0);
    send.current(0, 0);
  };
  return (
    <div ref={base} className="sba-stick" role="application" aria-label="Laufen: mit dem Daumen ziehen" data-arena-stick="" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
      <span className="sba-stick-arrows" aria-hidden="true" />
      <span ref={knob} className="sba-stick-knob" aria-hidden="true" />
    </div>
  );
}
