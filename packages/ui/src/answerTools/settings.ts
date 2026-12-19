import { effectiveSubtractionMethod, SUBTRACTION_METHODS, type SubtractionMethod } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import type { AnswerToolSettings, ClassToolDefault } from './types';

/*
 * Persönliche Einstellungen der Antwort-Werkzeuge (#1777), nur auf diesem Gerät: Welches Subtraktionsverfahren will das Kind beim
 * schriftlichen Rechnen sehen? `AnswerInput` liest sie selbst, deshalb kommt sie ohne Änderung der Spiele in jedem Lernspiel an.
 * Vorrang (#1839): ausdrücklich Übergebenes (z. B. das Verfahren aus dem Link einer Übung) vor der Vorgabe der Klasse bzw. des
 * Familienrats vor der persönlichen Wahl vor dem Standard. Die Vorgabe der Klasse legt die Web-App hier ab (`saveClassToolDefault`),
 * je Pass, damit `AnswerInput` sie ohne Netz und ohne Kenntnis der Klassen findet; offline gilt die zuletzt bekannte.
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

export const CLASS_TOOL_DEFAULT_KEY = 'brett-und-blatt:antwortwerkzeug-klasse';
let classCache: ClassToolDefault | null | undefined;

/** Die Vorgabe der Klasse bzw. des Familienrats (Verfahren und Name der Klasse), `null`, wenn keine gilt. */
export function loadClassToolDefault(): ClassToolDefault | null {
  if (classCache !== undefined) return classCache;
  let next: ClassToolDefault | null = null;
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(CLASS_TOOL_DEFAULT_KEY) : null;
    const value = raw ? (JSON.parse(raw) as { subtractionMethod?: unknown; from?: unknown } | null) : null;
    if (value && isMethod(value.subtractionMethod)) next = { subtractionMethod: value.subtractionMethod, from: typeof value.from === 'string' ? value.from.slice(0, 60) : '' };
  } catch {
    // Bei kaputtem Eintrag gilt keine Vorgabe.
  }
  classCache = next;
  return next;
}

/** Merkt die Vorgabe der Klasse (die Web-App ruft das nach jedem Abgleich mit den Klassen); `null` löscht sie. */
export function saveClassToolDefault(value: ClassToolDefault | null): void {
  const next = value && isMethod(value.subtractionMethod) ? { subtractionMethod: value.subtractionMethod, from: value.from.slice(0, 60) } : null;
  const before = loadClassToolDefault();
  if (before?.subtractionMethod === next?.subtractionMethod && before?.from === next?.from) return;
  classCache = next;
  try {
    if (next) window.localStorage.setItem(CLASS_TOOL_DEFAULT_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(CLASS_TOOL_DEFAULT_KEY);
  } catch {
    // Ohne Speicher gilt die Vorgabe nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

/** Nur für Tests und beim Wechsel des Passes: vergisst den Zwischenspeicher der Vorgabe. */
export function resetClassToolDefaultCache(): void {
  classCache = undefined;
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

/** Die Vorgabe der Klasse, aktualisiert sich bei Änderung. */
export function useClassToolDefault(): ClassToolDefault | null {
  return useSyncExternalStore(subscribe, loadClassToolDefault, () => null);
}

/**
 * Ausdrücklich Übergebenes vor der Vorgabe der Klasse vor der persönlichen Einstellung; was fehlt, bleibt leer (das Werkzeug nimmt
 * dann seinen Standard). Ohne dritten Wert gilt die gespeicherte Vorgabe der Klasse.
 */
export function mergeToolSettings(personal: AnswerToolSettings | undefined, explicit: AnswerToolSettings | undefined, fromClass: ClassToolDefault | null = loadClassToolDefault()): AnswerToolSettings {
  const method = explicit?.subtractionMethod ?? fromClass?.subtractionMethod ?? personal?.subtractionMethod;
  return method ? { subtractionMethod: method } : {};
}

/** Das Subtraktionsverfahren, das tatsächlich gilt (Vorrang wie oben, sonst der Standard). */
export function effectiveMethod(personal: AnswerToolSettings | undefined, explicit: AnswerToolSettings | undefined, fromClass: ClassToolDefault | null = loadClassToolDefault()): SubtractionMethod {
  return effectiveSubtractionMethod(explicit?.subtractionMethod, personal?.subtractionMethod, fromClass?.subtractionMethod);
}
