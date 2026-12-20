import { describe, expect, it } from 'vitest';
import { quizTrapOf } from '../src/packs/withQuizUi';

/* Fehlerart je Antwort (#1902): nach einer falschen Antwort nennt die Rückmeldung die Fehlerart, wenn die Falschantwort eine Fehlerregel trägt. */

describe('quizTrapOf', () => {
  const question = { traps: ['-', 'vorzeichen', '-', 'gibt-es-nicht'] };
  it('nennt die Fehlerregel der gewählten Falschantwort', () => {
    expect(quizTrapOf({ right: false, chosen: 1, question })).toBe('vorzeichen');
  });
  it('schweigt bei richtiger Antwort, unbekannter Eingabe, Platzhalter und unbekannter Regel', () => {
    expect(quizTrapOf({ right: true, chosen: 1, question })).toBeNull();
    expect(quizTrapOf({ right: false, chosen: -1, question })).toBeNull();
    expect(quizTrapOf({ right: false, chosen: 2, question })).toBeNull();
    expect(quizTrapOf({ right: false, chosen: 3, question })).toBeNull();
    expect(quizTrapOf({ right: false, chosen: 1, question: {} })).toBeNull();
  });
});
