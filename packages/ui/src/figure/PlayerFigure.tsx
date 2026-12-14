import { FIGURE_CLIPS, type FigureClip, type FigureKey, type FigureSpec } from '@brett-und-blatt/engine';
import { useEffect, useMemo, useRef } from 'react';
import { FIGURE_VIEWS, figureSvg, type FigureView } from './figureSvg';

/*
 * Spielfigur als Bild (#1579): Kind und Tierbegleiter aus der Beschreibung der Engine, mit Bewegungen (Clips) über die
 * Web Animations API. Jedes Spiel nutzt diese Komponente und sagt nur, welcher Clip laufen soll; dieselben Clips gelten
 * für Kind und Tier. Bei „Bewegung reduzieren“ stehen beide still, außer `force` ist gesetzt.
 */

export interface PlayerFigureProps {
  spec: FigureSpec;
  /** Ausschnitt, Vorgabe Kind und Tier. */
  view?: FigureView;
  /** Breite in px oder CSS-Wert; die Höhe folgt dem Ausschnitt. */
  size?: number | string;
  /** Clip, z. B. `jubeln`; `stehen` läuft als ruhige Schleife. Ein neuer Wert spielt neu ab. */
  clip?: string;
  /** Zählt hoch, um denselben Clip noch einmal abzuspielen. */
  play?: number;
  /** Wer sich bewegt: beide (Vorgabe), nur das Kind oder nur das Tier. */
  who?: 'both' | 'person' | 'pet';
  /** Kind bzw. Tier zeichnen (Vorgabe beide). */
  person?: boolean;
  pet?: boolean;
  /** Auch bei „Bewegung reduzieren“ abspielen (nur auf ausdrücklichen Knopfdruck). */
  force?: boolean;
  label?: string;
  className?: string;
  /** Meldet das Ende eines nicht endlosen Clips. */
  onDone?: () => void;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Schlüsselbilder eines Gelenks für `Element.animate`. */
export function clipKeyframes(keys: readonly FigureKey[]): Keyframe[] {
  return keys.map((key) => ({
    offset: key.at,
    transform: `translate(${key.x ?? 0}px, ${key.y ?? 0}px) rotate(${key.rot ?? 0}deg) scale(${key.sx ?? 1}, ${key.sy ?? 1})`,
  }));
}

/** Spielt einen Clip auf allen Gelenk-Gruppen unter `root`; gibt die laufenden Animationen zurück. */
export function playFigureClip(root: Element, clip: FigureClip, who: 'both' | 'person' | 'pet' = 'both'): Animation[] {
  const running: Animation[] = [];
  for (const [bone, keys] of Object.entries(clip.tracks)) {
    if (!keys) continue;
    const selector = who === 'both' ? `[data-bone="${bone}"]` : `[data-who="${who}"][data-bone="${bone}"]`;
    for (const element of root.querySelectorAll(selector)) {
      if (typeof (element as Element & { animate?: unknown }).animate !== 'function') continue;
      running.push(element.animate(clipKeyframes(keys), { duration: clip.ms, iterations: clip.loops, easing: 'ease-in-out' }));
    }
  }
  return running;
}

export function PlayerFigure({ spec, view = 'all', size = 160, clip = 'stehen', play = 0, who = 'both', person, pet, force, label, className, onDone }: PlayerFigureProps) {
  const ref = useRef<SVGSVGElement>(null);
  const markup = useMemo(() => figureSvg(spec, { person, pet }), [spec, person, pet]);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const root = ref.current;
    const found = FIGURE_CLIPS.find((item) => item.id === clip);
    if (!root || !found || (reduced() && !force)) return;
    const running = playFigureClip(root, found, who);
    let cancelled = false;
    if (Number.isFinite(found.loops) && running[0]) running[0].finished.then(() => !cancelled && done.current?.(), () => undefined);
    return () => {
      cancelled = true;
      for (const animation of running) animation.cancel();
    };
  }, [markup, clip, play, who, force]);
  const box = FIGURE_VIEWS[view];
  const [, , w, h] = box.split(' ').map(Number);
  return (
    <svg
      ref={ref}
      className={className}
      viewBox={box}
      width={size}
      style={{ aspectRatio: `${w} / ${h}`, height: 'auto', overflow: 'visible' }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // Nur aus der geprüften Beschreibung erzeugt (Formen aus Positivlisten, Farben aus festen Paletten).
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
