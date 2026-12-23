import { useEffect, useRef } from 'react';

/**
 * Zwei alte Seiten teilen sich jetzt eine (`#/brett` auf „Jetzt“, `#/freunde` bei „Meine Leute“): Meint die Adresse
 * den Abschnitt (`active`), rollt die Seite dorthin und setzt den Fokus auf sein erstes Ziel – einmal, sobald `ready`.
 */
export function useSectionFocus(active: boolean, ready: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (!active || !ready || done.current) return undefined;
    const frame = requestAnimationFrame(() => {
      const root = ref.current;
      if (!root) return;
      done.current = true;
      root.querySelector<HTMLElement>('button:not([disabled]), a[href], input')?.focus({ preventScroll: true });
      root.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, ready]);
  return ref;
}
