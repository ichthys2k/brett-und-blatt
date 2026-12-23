import { sameValue, type PremoveSpec } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';

/*
 * Vorwahl und Automatik (#2358): reiner Komfort dieses Geräts, beides standardmäßig aus und ohne Wirkung auf die
 * Spielregeln. Hier stehen die Einstellungen und die reinen Entscheidungen; die Oberfläche ist `components/AutoMoves.tsx`.
 */

function deviceSwitch(key: string) {
  const listeners = new Set<() => void>();
  const load = (): boolean => {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  };
  const save = (on: boolean): void => {
    try {
      if (on) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch {
      // Ohne Speicher bleibt es aus.
    }
    for (const listener of listeners) listener();
  };
  const use = (): boolean =>
    useSyncExternalStore(
      (onChange) => {
        listeners.add(onChange);
        window.addEventListener('storage', onChange);
        return () => {
          listeners.delete(onChange);
          window.removeEventListener('storage', onChange);
        };
      },
      load,
      () => false,
    );
  return { load, save, use };
}

export const autoMoveSetting = deviceSwitch('brett-und-blatt:einziger-zug');
export const premoveSetting = deviceSwitch('brett-und-blatt:vormerken');

export function moveKind(move: unknown): string | null {
  if (typeof move !== 'object' || move === null) return null;
  const { type, t } = move as { type?: unknown; t?: unknown };
  return typeof type === 'string' ? type : typeof t === 'string' ? t : null;
}

/** Der einzige erlaubte Zug, falls das Spiel seine Art zum Selbstausführen freigibt (`GameInfo.autoMoves`), sonst null. */
export function onlyMove(kinds: readonly string[] | undefined, legal: readonly unknown[]): { move: unknown } | null {
  if (!kinds || legal.length !== 1) return null;
  const kind = moveKind(legal[0]);
  return kind !== null && kinds.includes(kind) ? { move: legal[0] } : null;
}

export interface Premove {
  move: unknown;
  label: string;
  stamp: string;
}

export interface PremoveNow {
  /** Was sich jetzt noch vormerken ließe (`GameModule.premoves`). */
  spec: PremoveSpec<unknown> | null;
  /** Der Platz ist am Zug. */
  myTurn: boolean;
  /** Er war seit dem Vormerken schon einmal am Zug. */
  armed: boolean;
  /** Erlaubte Züge des Platzes. */
  legal: readonly unknown[];
}

/**
 * Was mit dem vorgemerkten Zug geschieht: `run` = jetzt abschicken (das Regelwerk prüft ihn noch), `drop` = verwerfen,
 * `wait` = behalten. Er verfällt, sobald Figur oder Karte fehlt, eine neue Runde beginnt oder die Gelegenheit vorbei ist.
 */
export function premoveStep(premove: Premove, { spec, myTurn, armed, legal }: PremoveNow): 'run' | 'drop' | 'wait' {
  if (!spec || spec.stamp !== premove.stamp || !spec.choices.some((c) => c.label === premove.label && sameValue(c.move, premove.move))) return 'drop';
  if (!myTurn) return armed ? 'drop' : 'wait';
  if (legal.some((move) => moveKind(move) === moveKind(premove.move))) return 'run';
  // Passen ist möglich, die vorgemerkte Zugart nicht: Daran ändert sich in diesem Zug nichts mehr.
  // Sonst (etwa vor dem Würfeln) kommt die Gelegenheit noch.
  return legal.some((move) => moveKind(move) === 'pass') ? 'drop' : 'wait';
}
