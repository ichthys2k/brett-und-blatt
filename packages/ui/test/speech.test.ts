import { describe, expect, it } from 'vitest';
import { registerSpeech, registerSpeechSequence, speakUiSequence, speakUiText, speechMode } from '../src/speech';

/*
 * Sprech-Registry (#1444): Die Web-App meldet ihre Sprechfunktionen an; UI-Bausteine (Quiz-Hülle)
 * sprechen darüber. Sequenzen müssen die Reihenfolge halten, damit „A“ nicht als Rechnung endet.
 */

describe('Sprech-Registry', () => {
  it('reicht Text, Modus und Kraft-Schalter an die angemeldete Funktion weiter', () => {
    const calls: Array<{ text: string; force?: boolean }> = [];
    registerSpeech((text, opts) => {
      calls.push({ text, ...opts });
      return true;
    }, () => 'auto');
    expect(speechMode()).toBe('auto');
    expect(speakUiText('Hallo', { force: true })).toBe(true);
    expect(calls).toEqual([{ text: 'Hallo', force: true }]);
  });

  it('verbindet Teile ohne Sequenz-Funktion mit Satzpunkten', () => {
    const spoken: string[] = [];
    registerSpeech((text) => {
      spoken.push(text);
      return true;
    }, () => 'button');
    expect(speakUiSequence(['Richtig.', '5', ' '])).toBe(true);
    expect(spoken).toEqual(['Richtig. 5.']);
  });

  it('gibt die Teile in Reihenfolge und unverändert an die Sequenz-Funktion', () => {
    const calls: Array<{ texts: string[]; force?: boolean }> = [];
    registerSpeechSequence((texts, opts) => calls.push({ texts, ...opts }));
    expect(speakUiSequence(['Wie viel ist 1 + 1?', 'A', '0', 'B', '2'], { force: true })).toBe(true);
    expect(calls).toEqual([{ texts: ['Wie viel ist 1 + 1?', 'A', '0', 'B', '2'], force: true }]);
  });

  it('spricht nichts, wenn nur leere Teile ankommen', () => {
    const calls: string[][] = [];
    registerSpeechSequence((texts) => calls.push(texts));
    expect(speakUiSequence(['', '   '])).toBe(false);
    expect(calls).toEqual([]);
  });
});
