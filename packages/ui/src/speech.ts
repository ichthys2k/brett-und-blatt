/*
 * Kleiner globaler Haken für den Vorleser (#1444): Die Web-App meldet ihre Sprechfunktion an,
 * damit auch UI-Bausteine (z. B. Quiz-Hülle) vorlesen können, ohne die App direkt zu kennen.
 */

export type SpeakFn = (text: string, opts?: { force?: boolean }) => boolean;
export type SpeakSequenceFn = (texts: string[], opts?: { force?: boolean }) => void;

let handler: SpeakFn | null = null;
let sequenceHandler: SpeakSequenceFn | null = null;
let modeGetter: (() => 'off' | 'button' | 'auto') | null = null;

export function registerSpeech(fn: SpeakFn, getMode: () => 'off' | 'button' | 'auto'): void {
  handler = fn;
  modeGetter = getMode;
}

/** Meldet eine Sprechfunktion für mehrere Teile nacheinander an (Reihenfolge bleibt erhalten). */
export function registerSpeechSequence(fn: SpeakSequenceFn): void {
  sequenceHandler = fn;
}

export function speakUiText(text: string, opts?: { force?: boolean }): boolean {
  return handler?.(text, opts) ?? false;
}

/**
 * Spricht mehrere Texte nacheinander, z. B. Frage, Antwortbuchstabe und Antworttext.
 * Ohne Sequenz-Funktion (oder außerhalb der Web-App) werden die Teile zu einem Text verbunden.
 */
export function speakUiSequence(texts: string[], opts?: { force?: boolean }): boolean {
  const parts = texts.map((text) => text.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  if (sequenceHandler) {
    sequenceHandler(parts, opts);
    return true;
  }
  const joined = parts.map((text) => (/[.!?]$/.test(text) ? text : `${text}.`)).join(' ');
  return speakUiText(joined, opts);
}

export function speechMode(): 'off' | 'button' | 'auto' {
  return modeGetter?.() ?? 'off';
}
