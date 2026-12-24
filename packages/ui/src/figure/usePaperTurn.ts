import { useEffect, useRef, useState, type RefObject } from 'react';
import { figureReduced } from './calm';

/*
 * Umklappen der Papierfigur: Wechselt sie die Richtung oder dreht sich um, wird sie erst schmal wie ein Blatt von der
 * Seite, dann erscheint das neue Bild und klappt mit kleinem Überschwung auf.
 */

/** Dauer einer Hälfte des Umklappens in ms. */
export const TURN_MS = 110;

export interface PaperSide {
  back: boolean;
  facing: -1 | 1;
}

/** Liefert die Seite, die gerade zu sehen ist; sie folgt `back` und `facing` in der Mitte des Umklappens. */
export function usePaperTurn(ref: RefObject<SVGSVGElement | null>, back: boolean, facing: -1 | 1, force?: boolean): PaperSide {
  const [shown, setShown] = useState<PaperSide>({ back, facing });
  const opening = useRef(false);
  const animates = () => typeof ref.current?.animate === 'function' && (force || !figureReduced());
  useEffect(() => {
    if (shown.back === back && shown.facing === facing) return;
    if (!animates()) {
      setShown({ back, facing });
      return;
    }
    const close = ref.current!.animate([{ transform: `scaleX(${shown.facing})` }, { transform: `scaleX(${shown.facing * 0.06})` }], { duration: TURN_MS, easing: 'ease-in', fill: 'forwards' });
    let cancelled = false;
    close.finished.then(
      () => {
        if (cancelled) return;
        opening.current = true;
        setShown({ back, facing });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
      close.cancel();
    };
  }, [back, facing, shown]);
  useEffect(() => {
    if (!opening.current || !animates()) return;
    opening.current = false;
    ref.current!.animate([{ transform: `scaleX(${shown.facing * 0.06})` }, { transform: `scaleX(${shown.facing * 1.08})`, offset: 0.7 }, { transform: `scaleX(${shown.facing})` }], { duration: TURN_MS * 1.6, easing: 'ease-out' });
  }, [shown]);
  return shown;
}
