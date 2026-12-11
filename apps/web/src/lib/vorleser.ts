import { mathToSpeech } from '@brett-und-blatt/engine';
import { registerSpeech, registerSpeechSequence } from '@brett-und-blatt/ui';
import manifest from './vorleser-manifest.json';
import { GAME_SERVER } from './server';
import { getSoundSettings } from './sound';

/*
 * Vorleser für Lernstoff (#1444): spielt eine vorgerenderte Kinderstimme ab (MP3 aus dem Klang-Repo,
 * Schlüssel = mathToSpeech-Text). Fehlt eine Datei, fällt er auf die Browserstimme zurück – aber immer
 * mit dem gesprochenen Text aus mathToSpeech, nie mit dem Rohtext.
 */

const VOICE: string = (manifest as { voice?: string }).voice ?? 'vorleser-kind';
const FILES: Record<string, string> = (manifest as { files?: Record<string, string> }).files ?? {};
// Die MP3s liegen nicht im Browser-Bundle, sondern in R2 (#1444) – sonst würde jeder Deploy mit jedem
// neuen Sprechtext größer. Ausgeliefert über den Spieleserver, Dateiname = Hash des Sprechtexts.
// Ohne Server (GAME_SERVER null) bleibt nur die Browserstimme.
const BASE = GAME_SERVER ? `${GAME_SERVER}/vorleser/` : null;

/** Sprechtext wie ihn Manifest und Render-Skript verwenden. */
export function speechText(text: string): string {
  return mathToSpeech(text).replace(/\s+/g, ' ').trim();
}

/** FNV-1a 64-bit als Hex – stabiler Dateischlüssel (muss zum Render-Skript passen). */
function fnv1a64(input: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

export function speechHashFromSpoken(spoken: string, voice = VOICE): string {
  return fnv1a64(`${voice}\n${spoken}`);
}

export function speechHash(text: string, voice = VOICE): string {
  return speechHashFromSpoken(speechText(text), voice);
}

/** Dateiname (ohne Pfad) für einen Sprechtext, oder null wenn nicht vorgerendert. */
export function vorleserFile(text: string): string | null {
  const spoken = speechText(text);
  const hash = speechHashFromSpoken(spoken);
  const id = FILES[hash] ?? FILES[spoken];
  return id ? `${id}.mp3` : null;
}

let currentAudio: HTMLAudioElement | null = null;
let currentUtterance: SpeechSynthesisUtterance | null = null;

export function stopSpeech(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  try {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  } catch {
    // ohne Sprachausgabe nichts zu stoppen
  }
  currentUtterance = null;
}

function speakWithBrowser(spoken: string, volume: number): void {
  try {
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = 'de-DE';
    u.volume = Math.max(0, Math.min(1, volume));
    currentUtterance = u;
    u.onend = () => {
      if (currentUtterance === u) currentUtterance = null;
    };
    speechSynthesis.speak(u);
  } catch {
    // ohne Sprachausgabe bleibt es still
  }
}

function playSpoken(spoken: string, opts: { volume?: number; force?: boolean } = {}): boolean {
  const settings = getSoundSettings();
  const mode = settings.speechMode ?? 'button';
  if (!opts.force && mode === 'off') return false;
  const volume = opts.volume ?? settings.speechVolume ?? 0.9;
  if (!spoken) return false;
  stopSpeech();
  const hash = speechHashFromSpoken(spoken);
  const id = FILES[hash] ?? FILES[spoken];
  const file = id && BASE ? `${BASE}${id}.mp3` : null;
  if (file) {
    const audio = new Audio(file);
    audio.volume = Math.max(0, Math.min(1, volume));
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
    };
    void audio.play().catch(() => {
      if (currentAudio === audio) currentAudio = null;
      speakWithBrowser(spoken, volume);
    });
    return true;
  }
  speakWithBrowser(spoken, volume);
  return true;
}

/** Liest den (Roh-)Text vor (Kinderstimme-Datei oder Browser-Fallback). */
export function speakMathText(text: string, opts: { volume?: number; force?: boolean } = {}): boolean {
  return playSpoken(speechText(text), opts);
}

/** Liest mehrere Texte nacheinander vor (z. B. Frage + Antwortmöglichkeiten). */
export async function speakMathSequence(texts: string[], opts: { volume?: number; force?: boolean } = {}): Promise<boolean> {
  const parts = texts.map((t) => speechText(t)).filter(Boolean);
  if (parts.length === 0) return false;
  const settings = getSoundSettings();
  const mode = settings.speechMode ?? 'button';
  if (!opts.force && mode === 'off') return false;
  const volume = opts.volume ?? settings.speechVolume ?? 0.9;
  stopSpeech();
  // Sequenz-Token, damit ein neuer Aufruf eine alte Sequenz stoppt.
  const token = Symbol('speech');
  (speakMathSequence as any)._token = token;
  for (const spoken of parts) {
    if ((speakMathSequence as any)._token !== token) return false;
    const ok = await playSpokenAsync(spoken, volume);
    if (!ok && (speakMathSequence as any)._token !== token) return false;
  }
  return true;
}

function playSpokenAsync(spoken: string, volume: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (!spoken) return resolve(false);
    const hash = speechHashFromSpoken(spoken);
    const id = FILES[hash] ?? FILES[spoken];
    const file = id && BASE ? `${BASE}${id}.mp3` : null;
    if (file) {
      const audio = new Audio(file);
      audio.volume = Math.max(0, Math.min(1, volume));
      currentAudio = audio;
      audio.onended = () => { if (currentAudio === audio) currentAudio = null; resolve(true); };
      audio.onerror = () => { if (currentAudio === audio) currentAudio = null; speakWithBrowserAsync(spoken, volume).then(resolve); };
      void audio.play().catch(() => { if (currentAudio === audio) currentAudio = null; speakWithBrowserAsync(spoken, volume).then(resolve); });
      return;
    }
    speakWithBrowserAsync(spoken, volume).then(resolve);
  });
}

function speakWithBrowserAsync(spoken: string, volume: number): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      if (typeof speechSynthesis === 'undefined') return resolve(false);
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(spoken);
      u.lang = 'de-DE';
      u.volume = Math.max(0, Math.min(1, volume));
      currentUtterance = u;
      u.onend = () => { if (currentUtterance === u) currentUtterance = null; resolve(true); };
      u.onerror = () => { if (currentUtterance === u) currentUtterance = null; resolve(false); };
      speechSynthesis.speak(u);
    } catch {
      resolve(false);
    }
  });
}

/** Macht aus Karten-HTML (mit \(...\)-Formeln) den Vorlesetext. */
export function htmlToSpeechText(html: string): string {
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return speechText(text);
}

/** Liest Karten-HTML vor (für Frage/Antwort/Lösung). */
export function speakMathHtml(html: string, opts: { volume?: number; force?: boolean } = {}): boolean {
  return playSpoken(htmlToSpeechText(html), opts);
}

export function speechAvailable(): boolean {
  return true;
}

export function vorleserVoice(): string {
  return VOICE;
}

/** Spricht Template-Aufgabenteile nacheinander: die zerteilten Teile (fixed + values) mit Fallback auf Browserstimme (#1505). */
export async function speakTaskParts(
  speechPartsList: Array<{ kind: 'fixed' | 'value'; text: string }> | null,
  fallbackText: string,
  opts: { volume?: number; force?: boolean } = {}
): Promise<boolean> {
  if (!speechPartsList) return speakMathText(fallbackText, opts);
  const settings = getSoundSettings();
  const mode = settings.speechMode ?? 'button';
  if (!opts.force && mode === 'off') return false;
  const volume = opts.volume ?? settings.speechVolume ?? 0.9;
  stopSpeech();
  const token = Symbol('speech');
  (speakTaskParts as any)._token = token;
  for (const part of speechPartsList) {
    if ((speakTaskParts as any)._token !== token) return false;
    const spoken = speechText(part.text);
    const ok = await playSpokenAsync(spoken, volume);
    if (!ok && (speakTaskParts as any)._token !== token) return false;
  }
  return true;
}

// Web-App meldet den Vorleser bei der UI an (für Quiz-Hülle usw.).
registerSpeech(
  (text, opts) => speakMathText(text, opts),
  () => (getSoundSettings().speechMode ?? 'button'),
);
registerSpeechSequence((texts, opts) => {
  void speakMathSequence(texts, opts);
});
