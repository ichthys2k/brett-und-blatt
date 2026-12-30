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
