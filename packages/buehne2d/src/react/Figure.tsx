/** Eine Figur auf der Bühne, als Papiertheater (SVG) oder 3D. Bis 3D geladen ist, steht die 2D-Figur da. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { figureSvg } from '../svg';
import type { Action, FigureId, Mood } from '../types';
import { useFigureStyle, type StageDimension } from './preferences';

export interface FigureProps {
  figure: FigureId;
  mood: Mood;
  action: Action;
  /** Ändert sich der Wert, beginnt die Bewegung neu. */
  actionKey: number;
  dimension: StageDimension;
  still?: boolean;
  /** 3D geht auf diesem Gerät nicht. */
  onUnavailable?: () => void;
}

export function Figure({ figure, mood, action, actionKey, dimension, still = false, onUnavailable }: FigureProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const style = useFigureStyle();
  const slot = useRef({ figure, mood, action, style, since: 0, still });
  const lastKey = useRef(actionKey);
  if (lastKey.current !== actionKey || slot.current.action !== action) {
    lastKey.current = actionKey;
    slot.current.since = performance.now();
  }
  Object.assign(slot.current, { figure, mood, action, style, still });

  // Dasselbe Objekt, solange sich nichts ändert: Sonst setzt React das SVG neu ein und die Bewegungen beginnen von vorn.
  const paper = useMemo(() => ({ __html: figureSvg(figure, mood, action, style) }), [figure, mood, action, style]);

  useEffect(() => {
    const target = canvas.current;
    if (dimension !== '3d' || !target) return undefined;
    let detach: (() => void) | undefined;
    let gone = false;
    let drawn = false;
    import('./renderer3d')
      .then(({ figureRenderer }) => {
        if (gone) return;
        detach = figureRenderer(onUnavailable).attach(target, () => slot.current, () => {
          if (!drawn) {
            drawn = true;
            setReady(true);
          }
        });
      })
      .catch(() => {
        if (!gone) onUnavailable?.();
      });
    return () => {
      gone = true;
      detach?.();
      setReady(false);
    };
    // Die Fläche meldet sich je Darstellung einmal an; Figur und Bewegung liest der Zeichner aus `slot`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dimension]);

  return (
    <span className="bn2-figure" data-dimension={dimension === '3d' && ready ? '3d' : '2d'} data-figure={figure}>
      {!(dimension === '3d' && ready) && <span key={action === 'idle' ? 'idle' : actionKey} className="bn2-paper" dangerouslySetInnerHTML={paper} />}
      {dimension === '3d' && <canvas ref={canvas} className="bn2-canvas" width={360} height={414} aria-hidden="true" hidden={!ready} />}
    </span>
  );
}
