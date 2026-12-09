/*
 * Kleiner globaler Haken für den Vorleser (#1444): Die Web-App meldet ihre Sprechfunktion an,
 * damit auch UI-Bausteine (z. B. Quiz-Hülle) vorlesen können, ohne die App direkt zu kennen.
 */

export type SpeakFn = (text: string, opts?: { force?: boolean }) => boolean;

let handler: SpeakFn | null = null;
let modeGetter: (() => 'off' | 'button' | 'auto') | null = null;

export function registerSpeech(fn: SpeakFn, getMode: () => 'off' | 'button' | 'auto'): void {
  handler = fn;
  modeGetter = getMode;
}

export function speakUiText(text: string, opts?: { force?: boolean }): boolean {
  return handler?.(text, opts) ?? false;
}

export function speechMode(): 'off' | 'button' | 'auto' {
  return modeGetter?.() ?? 'off';
}
