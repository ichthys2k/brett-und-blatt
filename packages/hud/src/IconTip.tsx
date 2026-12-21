import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/*
 * Tipp für Symbolknöpfe (Strategie-UI S1 #2127): Name, Taste, Zusatz, Kosten und Sperrgrund erscheinen beim Schweben,
 * beim Fokussieren und nach langem Drücken (Finger, 450 ms). Der Tipp ist nur Beigabe: Der Knopf selbst trägt dasselbe
 * als `aria-label`, damit Vorleser nichts verpassen.
 */
export const ICON_TIP_LONG_PRESS_MS = 450;

export interface IconTipProps {
  name: string;
  keyLabel?: string;
  hint?: string;
  cost?: string;
  /** Grund einer Sperre; wird hervorgehoben. */
  why?: string;
  children: ReactNode;
}

const visibleFocus = (el: Element): boolean => {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
};

export function IconTip({ name, keyLabel, hint, cost, why, children }: IconTipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const show = () => setOpen(true);
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setOpen(false);
  };
  return (
    <span
      className="hud-tip-host"
      aria-describedby={open ? id : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
      onPointerLeave={hide}
      // Antippen setzt auch den Fokus; dann bliebe der Tipp über dem Spielfeld stehen. Nur sichtbarer Fokus (Taste, Controller) zählt.
      onFocus={(e) => visibleFocus(e.target) && show()}
      onBlur={hide}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        timer.current = setTimeout(show, ICON_TIP_LONG_PRESS_MS);
      }}
      onPointerUp={() => timer.current && (clearTimeout(timer.current), (timer.current = null))}
      onKeyDown={(e) => e.key === 'Escape' && hide()}
    >
      {children}
      {open && (
        <span className="hud-tip" role="tooltip" id={id} data-hud-tip="">
          <b className="hud-tip-name">{name}</b>
          {keyLabel && <kbd className="hud-tip-key">{keyLabel}</kbd>}
          {hint && <span className="hud-tip-line">{hint}</span>}
          {cost && <span className="hud-tip-line">Kosten: {cost}</span>}
          {why && <span className="hud-tip-why">{why}</span>}
        </span>
      )}
    </span>
  );
}
