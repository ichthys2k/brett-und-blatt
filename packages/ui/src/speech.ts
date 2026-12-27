/*
 * Kleiner globaler Haken für den Vorleser (#1444): Die Web-App meldet ihre Sprechfunktion an,
 * damit auch UI-Bausteine (z. B. Quiz-Hülle) vorlesen können, ohne die App direkt zu kennen.
 */

export type SpeakFn = (text: string, opts?: { force?: boolean }) => boolean;
/** `onPart` meldet, welcher Teil (Index in `texts`) gerade gesprochen wird, und `null` am Ende der Folge. */
export interface SpeakSequenceOptions {
  force?: boolean;
  onPart?: (index: number | null) => void;
}
export type SpeakSequenceFn = (texts: string[], opts?: SpeakSequenceOptions) => void;
/** Spricht eine Aufgabe aus Vorlagen (#1505): ihre Bausteine, dann den Anschluss (z. B. A–D); ohne Bausteine den ganzen Text. */
/**
 * Optionen beim Sprechen einer Aufgabe. `onTail` meldet, welches Teil des Anschlusses (z. B. Buchstabe und Text
 * einer Antwort) gerade gesprochen wird (0 = erstes Teil), und `null`, wenn die Folge zu Ende ist.
 */
export interface SpeakTaskOptions {
  force?: boolean;
  lead?: string[];
  onTail?: (index: number | null) => void;
  /** Wie `onTail` für den Kopf (Vorspann `lead`, dann die Aufgabe): Index im Kopf, `null` sonst. */
  onHead?: (index: number | null) => void;
}
export type SpeakTaskFn = (parts: string[] | null, fallback: string, tail: string[], opts?: SpeakTaskOptions) => void;

let handler: SpeakFn | null = null;
let sequenceHandler: SpeakSequenceFn | null = null;
let taskHandler: SpeakTaskFn | null = null;
let modeGetter: (() => 'off' | 'button' | 'auto') | null = null;

const activeListeners = new Set<(active: boolean) => void>();

/** Meldet, ob gerade vorgelesen wird – für Spiele mit eigenem Ton, die dann leiser werden (Enten-Rallye). */
export function onSpeechActive(listener: (active: boolean) => void): () => void {
  activeListeners.add(listener);
  return () => {
    activeListeners.delete(listener);
  };
}

/** Vom Vorleser der App aufgerufen, wenn er zu sprechen beginnt bzw. fertig ist. */
export function reportSpeechActive(active: boolean): void {
  for (const listener of activeListeners) listener(active);
}

export function registerSpeech(fn: SpeakFn, getMode: () => 'off' | 'button' | 'auto'): void {
  handler = fn;
  modeGetter = getMode;
}

/** Meldet eine Sprechfunktion für mehrere Teile nacheinander an (Reihenfolge bleibt erhalten). */
export function registerSpeechSequence(fn: SpeakSequenceFn): void {
  sequenceHandler = fn;
}

/** Meldet eine Sprechfunktion für Aufgaben aus Vorlagen an (#1505). */
export function registerSpeechTask(fn: SpeakTaskFn): void {
  taskHandler = fn;
}

export function speakUiText(text: string, opts?: { force?: boolean }): boolean {
  return handler?.(text, opts) ?? false;
}

/**
 * Spricht mehrere Texte nacheinander, z. B. Frage, Antwortbuchstabe und Antworttext.
 * Ohne Sequenz-Funktion (oder außerhalb der Web-App) werden die Teile zu einem Text verbunden.
 */
export function speakUiSequence(texts: string[], opts?: SpeakSequenceOptions): boolean {
  const trimmed = texts.map((text) => text.trim());
  const parts = trimmed.filter(Boolean);
  if (parts.length === 0) return false;
  // Leere Teile bleiben an ihrer Stelle, damit `onPart` den Index des übergebenen Textes meldet.
  if (sequenceHandler) {
    sequenceHandler(trimmed, opts);
    return true;
  }
  const joined = parts.map((text) => (/[.!?]$/.test(text) ? text : `${text}.`)).join(' ');
  return speakUiText(joined, opts);
}

/**
 * Spricht eine Aufgabe aus Vorlagen (#1505): erst ihre vorgerenderten Bausteine, dann den Anschluss
 * (z. B. die Antwortbuchstaben). Fehlt ein Baustein, spricht die App die ganze Aufgabe mit der
 * Browserstimme – nie halb vorgerendert, halb Browser (das entscheidet die Web-App).
 */
export function speakUiTask(parts: string[] | null | undefined, fallback: string, tail: string[], opts?: SpeakTaskOptions): boolean {
  const rest = tail.map((text) => text.trim()).filter(Boolean);
  const usable = parts && parts.length > 1 ? parts : null;
  if (taskHandler) {
    taskHandler(usable, fallback, rest, opts);
    return true;
  }
  const head = [...(opts?.lead ?? []), ...(usable ?? [fallback])];
  const onTail = opts?.onTail;
  if (!onTail) return speakUiSequence([...head, ...rest], opts);
  // Ohne Web-App-Sprecher gibt es keine Teilmeldungen; dann bleibt es beim zusammengesetzten Text.
  onTail(null);
  return speakUiSequence([...head, ...rest], opts);
}

export function speechMode(): 'off' | 'button' | 'auto' {
  return modeGetter?.() ?? 'off';
}
