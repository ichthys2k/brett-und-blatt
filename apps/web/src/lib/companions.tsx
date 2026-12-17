import { figureFromSeed, parsePlayerFigure, withPassPet, type CompanionReaction, type FigureSpec, type SeatId } from '@brett-und-blatt/engine';
import { SeatCompanion } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { currentFigure } from './figureStore';
import { motionAllowed } from './motionAllowed';

/*
 * Begleiter am Tisch (#1600): Das Passtier neben dem Spielerchip reagiert auf die Partie. Schalter unter
 * `brett-und-blatt:begleiter-am-tisch` (Vorgabe an, ruhig bei „Bewegung reduzieren“ und Datensparmodus).
 */

export const COMPANION_KEY = 'brett-und-blatt:begleiter-am-tisch';

const listeners = new Set<() => void>();
let version = 0;

export const companionsOn = (): boolean => {
  try {
    return localStorage.getItem(COMPANION_KEY) !== '0';
  } catch {
    return true;
  }
};

export function setCompanionsOn(on: boolean): void {
  try {
    localStorage.setItem(COMPANION_KEY, on ? '1' : '0');
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen nicht.
  }
  version++;
  for (const listener of listeners) listener();
}

export function useCompanionsOn(): boolean {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return companionsOn();
}

/** Figur eines Platzes: die eigene aus dem Pass, die eines Mitspielers aus dem Raum, sonst fest aus dem Namen; das Tier folgt dem Passbild. */
export function seatFigureSpec(opts: { name: string; avatar: string | null | undefined; own: boolean; roomFigure?: string | null }): FigureSpec {
  const base = opts.own ? currentFigure() : ((opts.roomFigure ? parsePlayerFigure(opts.roomFigure) : null) ?? figureFromSeed(opts.name));
  return withPassPet(base, opts.avatar);
}

export interface SeatReaction {
  reaction: CompanionReaction;
  n: number;
}

/** Leitet aus aufeinanderfolgenden Sichten je Platz die Reaktion ab; `n` zählt jede neue Reaktion hoch. */
export function useSeatReactions<V>(view: V, seatCount: number, derive: ((prev: V, view: V, seat: SeatId) => CompanionReaction | undefined) | undefined, on: boolean): Map<SeatId, SeatReaction> {
  const prev = useRef<V>(view);
  const counter = useRef(0);
  const [reactions, setReactions] = useState<Map<SeatId, SeatReaction>>(new Map());
  useEffect(() => {
    const before = prev.current;
    prev.current = view;
    if (!on || !derive || before === view || !motionAllowed()) return;
    const found = new Map<SeatId, SeatReaction>();
    for (let seat = 0; seat < seatCount; seat++) {
      const reaction = derive(before, view, seat);
      if (reaction) found.set(seat, { reaction, n: ++counter.current });
    }
    if (found.size > 0) setReactions((old) => new Map([...old, ...found]));
  }, [view, seatCount, derive, on]);
  return reactions;
}

export function companionNode(spec: FigureSpec, reaction: SeatReaction | undefined, label: string): ReactNode {
  return <SeatCompanion spec={spec} reaction={reaction?.reaction} n={reaction?.n ?? 0} size={44} label={label} />;
}
