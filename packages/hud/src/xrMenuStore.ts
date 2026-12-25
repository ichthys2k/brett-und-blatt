/*
 * Brücke vom Bildschirm-HUD zum VR-Menü (`XrHud`): Weltmenü, Leuteband und Ergebniskarte sind in der Brille unsichtbar
 * (DOM). Sie legen hier ab, was das VR-Menü braucht; `XrHud` zeigt daraus Tafeln. So muss keine Welt etwas verdrahten.
 * Ohne three; die Rechnung zu den Tafeln steht in `light/xrMenu.ts`.
 */
import { useEffect, useRef } from 'react';
import type { PeoplePerson } from './light';

export interface XrComfortItem {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  toggle: () => void;
}

export interface XrPeople {
  people: readonly PeoplePerson[];
  mute?: (id: string, mute: boolean) => void;
  hide?: (id: string, hide: boolean) => void;
  /** Meldet ohne Rückfrage am Bildschirm; die Rückfrage stellt die VR-Tafel. */
  report?: (id: string) => void;
}

export interface XrResult {
  title: string;
  lines: readonly string[];
  actions: readonly { id: string; label: string; primary?: boolean; run: () => void }[];
}

export interface XrSlot<T> {
  get: () => { value: T; serial: number } | null;
  subscribe: (fn: () => void) => () => void;
  publish: (value: T, serial: number) => void;
  remove: (serial: number) => void;
}

let serials = 0;

/** Ablage für genau einen Inhalt; die jüngste Meldung gewinnt. */
export function createXrSlot<T>(): XrSlot<T> {
  let current: { value: T; serial: number } | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const fn of listeners) fn();
  };
  return {
    get: () => current,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    publish: (value, serial) => {
      current = { value, serial };
      emit();
    },
    remove: (serial) => {
      if (current?.serial !== serial) return;
      current = null;
      emit();
    },
  };
}

export const xrComfortSlot = createXrSlot<readonly XrComfortItem[]>();
export const xrPeopleSlot = createXrSlot<XrPeople>();
export const xrResultSlot = createXrSlot<XrResult>();

/**
 * Meldet `build()` an `slot`, solange der Baustein hängt. Neu gemeldet wird nur, wenn sich `key` (der sichtbare Inhalt)
 * ändert; Rückrufe gehören deshalb über eine Ref, die stets den neuesten Stand liest.
 */
export function useXrPublish<T>(slot: XrSlot<T>, key: string, build: () => T): void {
  const serial = useRef(0);
  if (serial.current === 0) serial.current = ++serials;
  const latest = useRef(build);
  latest.current = build;
  useEffect(() => {
    slot.publish(latest.current(), serial.current);
  }, [slot, key]);
  useEffect(() => {
    const own = serial.current;
    return () => slot.remove(own);
  }, [slot]);
}
