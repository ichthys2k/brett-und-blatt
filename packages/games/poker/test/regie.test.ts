import { describe, expect, it } from 'vitest';
import { GESTURES, MOODS } from '@brett-und-blatt/figur3d/gaeste';
import { CONVERSATIONS } from '@brett-und-blatt/ui';
import { GESPRAECH_REGIE } from '../src/ui/buehne/regie-gespraeche';
import { liesRegie, regieFuer } from '../src/ui/buehne/regie';

const words: ReadonlySet<string> = new Set([...GESTURES, ...MOODS]);

describe('Regie der Poker-Bühne', () => {
  it('hat für jede Gesprächszeile genau eine Anweisung', () => {
    expect(Object.keys(GESPRAECH_REGIE).sort()).toEqual(CONVERSATIONS.map((c) => c.id).sort());
    for (const c of CONVERSATIONS) expect([c.id, GESPRAECH_REGIE[c.id]!.length]).toEqual([c.id, c.lines.length]);
  });

  it('benutzt nur bekannte Gesten, Mienen und Blickziele', () => {
    for (const c of CONVERSATIONS) {
      const targets = new Set(['du', 'karten', ...c.figures]);
      for (const kurz of GESPRAECH_REGIE[c.id]!) {
        const [own = '', others = ''] = kurz.split('|');
        for (const word of own.trim().split(/\s+/)) expect([c.id, word, word.startsWith('@') ? targets.has(word.slice(1)) : words.has(word)]).toEqual([c.id, word, true]);
        for (const pair of others.trim().split(/\s+/).filter(Boolean)) expect([c.id, pair, words.has(pair.split(':')[1] ?? '')]).toEqual([c.id, pair, true]);
      }
    }
  });

  it('liest die Kurzschrift und errät sie für andere Sätze', () => {
    expect(liesRegie('kinn skeptisch @wolf | wolf:unschuldig wolf:staunen')).toEqual({ gesture: 'kinn', mood: 'skeptisch', blick: 'wolf', reaktionen: { wolf: { mood: 'staunen', gesture: 'staunen' } } });
    expect(regieFuer('Haha, sehr gut.').mood).toBe('lachen');
  });
});
