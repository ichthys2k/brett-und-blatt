/**
 * Bildschirm-Sticks fürs Handy und Tablet (VR-Taverne T2, #909): links gehen, rechts umsehen. Liegen
 * als Kreise über den unteren Ecken der Szene; was dazwischen angetippt wird (Spielbrett, Boden),
 * erreicht wie bisher die Szene. Nur bei Fingerbedienung (`pointer: coarse`) sichtbar.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { stickValue, virtualInput } from './virtual-input';

const RADIUS = 44;

function Stick({ which, label }: { which: 'move' | 'look'; label: string }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const center = useRef<{ x: number; y: number } | null>(null);
  const release = () => {
    center.current = null;
    virtualInput[which] = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
  };
  const update = (e: ReactPointerEvent) => {
    if (!center.current) return;
    const v = stickValue(e.clientX - center.current.x, e.clientY - center.current.y, RADIUS);
    virtualInput[which] = v;
    setKnob({ x: v.x * RADIUS, y: v.y * RADIUS });
  };
  return (
    <div
      className={`xr-stick xr-stick-${which}`}
      role="application"
      aria-label={label}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={update}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="xr-stick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} aria-hidden="true" />
    </div>
  );
}

export function TouchSticks() {
  const [coarse, setCoarse] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const q = matchMedia('(pointer: coarse)');
    const on = () => setCoarse(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  useEffect(() => () => {
    virtualInput.move = { x: 0, y: 0 };
    virtualInput.look = { x: 0, y: 0 };
  }, []);
  if (!coarse) return null;
  return (
    <>
      <Stick which="move" label="Gehen" />
      <Stick which="look" label="Umsehen" />
    </>
  );
}
