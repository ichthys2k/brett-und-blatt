import { sound } from './sound';

/*
 * Der Ton für eine richtige Antwort in Quests: derselbe wie im Quiz. Die vorgelesene nächste Zeile wartet so lange, damit
 * man ihn hört (`questVoice.ts`).
 */
const DAUER = 800;
let bis = 0;

export function richtigTon(): void {
  sound.play('quiz-richtig');
  bis = Date.now() + DAUER;
}

/** Wie lange die Stimme noch warten soll (ms). */
export const tonPause = (): number => Math.max(0, bis - Date.now());

/** Ein englisches Wort mit der Stimme des Geräts vorlesen; ohne Sprachausgabe bleibt es still. */
export function sprichEnglisch(text: string): void {
  if (typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  u.rate = 0.85;
  speechSynthesis.speak(u);
}
