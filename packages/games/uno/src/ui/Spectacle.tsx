import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BoardProps } from '@brett-und-blatt/ui';
import type { GameEvent } from '@brett-und-blatt/engine';
import { LAUNCHER_ANIMATION_MS, SPIN_ANIMATION_MS } from '../rules';
import type { UnoMove, UnoState } from '../types';
import { LauncherShow, type LauncherShot } from './Launcher';
import { WheelShow, type WheelSpin } from './Wheel';

/*
 * Spannungs-Hülle (#1038, #1039): Drückt jemand auf den Kartenwerfer oder dreht am Glücksrad, zeigt das Brett
 * noch den Stand davor, während groß die Animation läuft. Erst danach kommen neuer Stand und Ereignisse an
 * (die Karten fliegen dann in die Hand) – so bleibt offen, was herauskommt, bis es herauskommt.
 */

type Spectacle = { kind: 'launcher'; shots: LauncherShot[] } | { kind: 'spin'; spin: WheelSpin };

function findSpectacle(events: GameEvent[]): Spectacle | null {
  const spin = events.find((e) => e.type === 'spinResult');
  if (spin) return { kind: 'spin', spin: spin as unknown as WheelSpin };
  const shots = events
    .filter((e) => e.type === 'launcher')
    .map((e) => e as unknown as LauncherShot);
  return shots.length > 0 ? { kind: 'launcher', shots } : null;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Dauer der Animation; ohne Bewegung deutlich kürzer. */
export function spectacleDuration(kind: Spectacle['kind'], reduced: boolean): number {
  if (reduced) return 900;
  return kind === 'spin' ? SPIN_ANIMATION_MS - 200 : LAUNCHER_ANIMATION_MS - 200;
}

interface Active {
  spectacle: Spectacle;
  view: UnoState;
  events: GameEvent[];
  key: number;
}

const NO_MOVES: UnoMove[] = [];

export function withSpectacle(Board: React.FC<BoardProps<UnoState, UnoMove>>): React.FC<BoardProps<UnoState, UnoMove>> {
  const Wrapped: React.FC<BoardProps<UnoState, UnoMove>> = (props) => {
    const shown = useRef<{ view: UnoState; events: GameEvent[] }>({ view: props.view, events: props.events });
    const lastEvents = useRef(props.events);
    const counter = useRef(0);
    const timer = useRef<number | null>(null);
    const [active, setActive] = useState<Active | null>(null);

    // Schon beim ersten Zeichnen mit neuen Ereignissen einfrieren, damit der neue Stand nicht kurz aufblitzt.
    const fresh = props.events !== lastEvents.current ? findSpectacle(props.events) : null;
    const current: Active | null =
      active ?? (fresh ? { spectacle: fresh, view: shown.current.view, events: shown.current.events, key: counter.current + 1 } : null);

    useLayoutEffect(() => {
      if (props.events === lastEvents.current) return;
      lastEvents.current = props.events;
      const spectacle = findSpectacle(props.events);
      if (!spectacle) return;
      counter.current += 1;
      setActive({ spectacle, view: shown.current.view, events: shown.current.events, key: counter.current });
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        setActive(null);
      }, spectacleDuration(spectacle.kind, prefersReducedMotion()));
    }, [props.events]);

    useEffect(() => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    }, []);

    if (!current) shown.current = { view: props.view, events: props.events };

    return (
      <>
        <Board
          {...props}
          view={current ? current.view : props.view}
          events={current ? current.events : props.events}
          legalMoves={current ? NO_MOVES : props.legalMoves}
        />
        {current?.spectacle.kind === 'launcher' && (
          <LauncherShow key={current.key} shots={current.spectacle.shots} seatNames={props.seatNames} viewer={props.viewer} reduced={prefersReducedMotion()} />
        )}
        {current?.spectacle.kind === 'spin' && (
          <WheelShow key={current.key} spin={current.spectacle.spin} seatNames={props.seatNames} viewer={props.viewer} reduced={prefersReducedMotion()} />
        )}
      </>
    );
  };
  return Wrapped;
}
