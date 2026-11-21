import { describe, expect, it } from 'vitest';
import { koMatchName, outcomeNote, resultText, roundName, type Match } from '../src/lib/tournamentText';

const match = (outcome: Match['outcome']): Match => ({ outcome }) as Match;

describe('Texte der Turnierseite (#646)', () => {
  it('Rundennamen und K.-o.-Partien', () => {
    expect(roundName(1)).toBe('Finale');
    expect(roundName(2)).toBe('Halbfinale');
    expect(koMatchName('k2-1')).toBe('Halbfinale 2');
    expect(koMatchName('k1-0')).toBe('Finale');
  });
  it('Ergebnis als Text', () => {
    expect(resultText(match(null))).toBe('');
    expect(resultText(match({ winner: 0 } as Match['outcome']))).toBe('1:0');
    expect(resultText(match({ winner: 1 } as Match['outcome']))).toBe('0:1');
    expect(resultText(match({ winner: 0, score: [3, 1] } as Match['outcome']))).toBe('3:1');
  });
  it('Hinweis zum Ausgang', () => {
    expect(outcomeNote(match(null))).toBeNull();
    expect(outcomeNote(match({ winner: 0, bye: true } as Match['outcome']))).not.toBeNull();
    expect(outcomeNote(match({ winner: 0 } as Match['outcome']))).toBeNull();
  });
});
