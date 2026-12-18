import { effectiveSubtractionMethod, SUBTRACTION_METHODS, type SubtractionMethod } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import type { AnswerToolSettings } from './types';

/*
 * Persönliche Einstellungen der Antwort-Werkzeuge (#1777), nur auf diesem Gerät: Welches Subtraktionsverfahren will das Kind beim
 * schriftlichen Rechnen sehen? `AnswerInput` liest sie selbst, deshalb kommt sie ohne Änderung der Spiele in jedem Lernspiel an.
 * Vorrang: ausdrücklich Übergebenes (z. B. das Verfahren aus dem Link einer Übung) vor der persönlichen Wahl vor dem Standard.
 */

export const ANSWER_TOOL_SETTINGS_KEY = 'brett-und-blatt:antwortwerkzeug';

const listeners = new Set<() => void>();
let cache: AnswerToolSettings | null = null;

const isMethod = (m: unknown): m is SubtractionMethod => (SUBTRACTION_METHODS as readonly unknown[]).includes(m);

/** Liest die gespeicherten Einstellungen (leer, wenn nichts oder Unbrauchbares gespeichert ist). */
export function loadAnswerToolSettings(): AnswerToolSettings {
  if (cache) return cache;
  let next: AnswerToolSettings = {};
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(ANSWER_TOOL_SETTINGS_KEY) : null;
    const value = raw ? (JSON.parse(raw) as { subtractionMethod?: unknown } | null) : null;
    if (value && isMethod(value.subtractionMethod)) next = { subtractionMethod: value.subtractionMethod };
  } catch {
    // Ohne Speicher oder bei kaputtem Eintrag gilt der Standard.
  }
  cache = next;
  return next;
}

/** Speichert die persönliche Wahl; `undefined` stellt den Standard wieder her. */
export function saveSubtractionMethod(method: SubtractionMethod | undefined): void {
  cache = method && isMethod(method) ? { subtractionMethod: method } : {};
  try {
    if (method) window.localStorage.setItem(ANSWER_TOOL_SETTINGS_KEY, JSON.stringify(cache));
    else window.localStorage.removeItem(ANSWER_TOOL_SETTINGS_KEY);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

/** Nur für Tests: vergisst den Zwischenspeicher. */
export function resetAnswerToolSettingsCache(): void {
  cache = null;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const EMPTY: AnswerToolSettings = {};

/** Die persönlichen Einstellungen, aktualisiert sich bei Änderung (auch mitten in einer Partie). */
export function useAnswerToolSettings(): AnswerToolSettings {
  return useSyncExternalStore(subscribe, loadAnswerToolSettings, () => EMPTY);
}

/** Ausdrücklich Übergebenes vor der persönlichen Einstellung; was fehlt, bleibt leer (das Werkzeug nimmt dann seinen Standard). */
export function mergeToolSettings(personal: AnswerToolSettings | undefined, explicit: AnswerToolSettings | undefined): AnswerToolSettings {
  const method = explicit?.subtractionMethod ?? personal?.subtractionMethod;
  return method ? { subtractionMethod: method } : {};
}

/** Das Subtraktionsverfahren, das tatsächlich gilt (Vorrang wie oben, sonst der Standard). */
export function effectiveMethod(personal: AnswerToolSettings | undefined, explicit: AnswerToolSettings | undefined): SubtractionMethod {
  return effectiveSubtractionMethod(explicit?.subtractionMethod, personal?.subtractionMethod);
}
