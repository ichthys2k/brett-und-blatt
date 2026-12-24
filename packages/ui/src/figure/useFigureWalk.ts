import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/*
 * Spielfigur läuft statt zu gleiten (#1583): Ändert sich der Platz einer Figur auf dem Brett, läuft sie den Weg ab,
 * Feld für Feld, in gleichmäßigem Tempo. Währenddessen meldet der Haken `walking`, damit die Figur den Lauf-Clip
 * spielt, und `facing`, in welche Richtung sie sich lehnt. Bewegt wird das Element über die Web Animations API; der
 * Zielplatz steht wie bisher im Stil des Elements (ohne CSS-Übergang), damit nach dem Lauf alles stimmt.
 */

export interface WalkPoint {
  x: number;
  y: number;
}

export interface FigureWalkOptions {
  /** Bildpunkte des Bretts je Sekunde (Vorgabe 260). */
  speed?: number;
  /** Kürzester und längster Lauf in ms. */
  minMs?: number;
  maxMs?: number;
  /** Zwischenpunkte vom alten zum neuen Platz (ohne beide), z. B. die übersprungenen Felder. */
  route?: (from: WalkPoint, to: WalkPoint) => readonly WalkPoint[];
}

export interface FigureWalkState {
  walking: boolean;
  /** −1 = nach links, 1 = nach rechts (Richtung des Laufs, bleibt nach dem Lauf stehen). */
  facing: -1 | 1;
  /** Läuft gerade vor allem nach oben, also vom Betrachter weg (für die Rückansicht). */
  away: boolean;
}

export interface WalkPlan {
  keyframes: Keyframe[];
  ms: number;
  facing: -1 | 1;
  away: boolean;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Schlüsselbilder für den Lauf durch `points`; die Zeitanteile folgen der Strecke, damit das Tempo gleich bleibt. */
export function walkPlan(points: readonly WalkPoint[], { speed = 260, minMs = 320, maxMs = 4000 }: FigureWalkOptions = {}): WalkPlan | null {
  const route = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y) > 0.5);
  if (route.length < 2) return null;
  const legs = route.slice(1).map((p, i) => Math.hypot(p.x - route[i]!.x, p.y - route[i]!.y));
  const total = legs.reduce((sum, leg) => sum + leg, 0);
  let run = 0;
  const keyframes: Keyframe[] = route.map((p, i) => {
    if (i > 0) run += legs[i - 1]!;
    return { offset: i === route.length - 1 ? 1 : run / total, transform: `translate(${p.x}px, ${p.y}px)` };
  });
  const dx = route[route.length - 1]!.x - route[0]!.x;
  const dy = route[route.length - 1]!.y - route[0]!.y;
  return { keyframes, ms: Math.round(Math.min(maxMs, Math.max(minMs, (total / speed) * 1000))), facing: dx < 0 ? -1 : 1, away: -dy > Math.abs(dx) };
}

/**
 * Lässt `ref` (eine SVG-Gruppe oder ein Element mit `transform: translate(x, y)` im Stil) zum neuen Platz laufen.
 * Der erste Platz wird ohne Lauf eingenommen; bei „Bewegung reduzieren“ springt die Figur wie bisher.
 */
export function useFigureWalk(ref: RefObject<Element | null>, to: WalkPoint, options: FigureWalkOptions = {}): FigureWalkState {
  const [state, setState] = useState<FigureWalkState>({ walking: false, facing: 1, away: false });
  const last = useRef<WalkPoint | null>(null);
  const opts = useRef(options);
  opts.current = options;
  useLayoutEffect(() => {
    const from = last.current;
    last.current = { x: to.x, y: to.y };
    const element = ref.current as (Element & { animate?: Element['animate'] }) | null;
    if (!from || !element || typeof element.animate !== 'function' || reduced()) return;
    const plan = walkPlan([from, ...(opts.current.route?.(from, to) ?? []), to], opts.current);
    if (!plan) return;
    const animation = element.animate(plan.keyframes, { duration: plan.ms, easing: 'linear' });
    setState({ walking: true, facing: plan.facing, away: plan.away });
    let stopped = false;
    animation.finished.then(
      () => !stopped && setState((s) => ({ ...s, walking: false, away: false })),
      () => undefined,
    );
    return () => {
      stopped = true;
      animation.cancel();
      setState((s) => ({ ...s, walking: false, away: false }));
    };
  }, [ref, to.x, to.y]);
  return state;
}
