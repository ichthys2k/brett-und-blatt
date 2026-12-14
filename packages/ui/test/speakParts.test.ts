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

import { answerPartKind, optionOfPart } from '../src/SpeakButton';

describe('Hervorheben des gesprochenen Elements', () => {
  it('ordnet Teile den Antworten zu', () => {
    expect([0, 1, 2, 3, 4, 5].map(optionOfPart)).toEqual([null, 0, 0, 1, 1, 2]);
    expect(optionOfPart(null)).toBeNull();
  });
  it('unterscheidet Urteil, richtige Antwort und Erklärung', () => {
    expect([0, 1, 2].map((p) => answerPartKind(p, true, true))).toEqual(['verdict', 'correct', 'info']);
    expect([0, 1, 2, 3].map((p) => answerPartKind(p, false, true))).toEqual(['verdict', 'verdict', 'correct', 'info']);
    expect(answerPartKind(2, true, false)).toBeNull();
  });
});
