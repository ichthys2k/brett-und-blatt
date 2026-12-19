import { useSyncExternalStore } from 'react';

/*
 * „Sprache erlaubt“ (#1873, Elternschalter): Sprache in Welt-Räumen gibt es auf einem Gerät erst, wenn Eltern oder die Lehrkraft sie dort
 * ausdrücklich erlauben (Standard: aus). Wir kennen das Alter nicht und prüfen es nicht; der Schalter gilt darum für alle auf diesem
 * Gerät, auch für Erwachsene (einmal einschalten). Bewusst nur lokal und nicht im Pass-Abgleich: Ein anderes Gerät mit demselben Pass
 * darf Sprache nicht von selbst bekommen. Gesetzt wird er unter „Pass → Geräte & Sicherheit“, nicht in der Welt.
 */

export const VOICE_ALLOWED_KEY = 'brett-und-blatt:sprache-erlaubt';

const listeners = new Set<() => void>();
let version = 0;

export function voiceAllowed(): boolean {
  try {
    return localStorage.getItem(VOICE_ALLOWED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveVoiceAllowed(on: boolean): void {
  try {
    if (on) localStorage.setItem(VOICE_ALLOWED_KEY, '1');
    else localStorage.removeItem(VOICE_ALLOWED_KEY);
  } catch {
    // Ohne Speicher bleibt Sprache aus.
  }
  version++;
  for (const listener of listeners) listener();
}

export function useVoiceAllowed(): boolean {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return voiceAllowed();
}
