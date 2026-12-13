import { describe, expect, it } from 'vitest';
import { answerSpeechParts, questionSpeechParts } from '../src/SpeakButton';

describe('Sprechteile für Spiele mit eigener Fragekarte (#1508)', () => {
  it('Frage, dann Buchstabe und Text jeder Antwort', () => {
    expect(questionSpeechParts('Wer?', ['Ich', 'Du'])).toEqual(['Wer?', 'A', 'Ich', 'B', 'Du']);
  });
  it('Auflösung richtig und falsch', () => {
    expect(answerSpeechParts(true, 'Ich', 'Weil.')).toEqual(['Richtig.', 'Ich', 'Weil.']);
    expect(answerSpeechParts(false, 'Ich')).toEqual(['Falsch.', 'Richtig war:', 'Ich']);
  });
});
