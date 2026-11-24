import { contentPackCollection, readContentPack, type GameLearn } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import wissensradText from '../../../content/wissensrad/fragen.txt';
import einmaleinsText from '../../../content/paare/einmaleins.txt';
import { deckEntries, fitText, gameFit, kindBadges } from '../src/lib/learnHub';

const source = (key: string, text: string) => ({ key, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, key)) });

describe('Lernen-Hub (#794)', () => {
  it('zeigt je Stapel die Lernarten, direkt und abgeleitet', () => {
    const entries = deckEntries([source('bub:wissensrad/fragen', wissensradText), source('bub:paare/einmaleins', einmaleinsText)], {});
    const wheel = entries.find((e) => e.label === 'Wissensrad')!;
    expect(kindBadges(wheel.direct)).toBe('120 Auswahlfragen');
    expect(wheel.derived.choice).toBe(120);
    expect(wheel.derived.pair).toBe(120);
    const times = entries.find((e) => e.label === 'Paare › Kleines Einmaleins')!;
    expect(kindBadges(times.direct)).toBe('30 Paare');
    expect(times.derived.choice).toBe(30);
  });

  it('sagt, ob ein Stapel zu einem Spiel passt und was fehlt', () => {
    const ladder: GameLearn = { kinds: ['choice'], min: 15 };
    const derived = { pair: 8, choice: 8, cloze: 0, estimate: 0, event: 0, term: 0, profile: 0, poll: 0 };
    expect(fitText(gameFit(ladder, derived))).toBe('braucht 15 Auswahlfragen, hat 8');
    expect(gameFit({ kinds: ['choice'], min: 5 }, derived)).toEqual({ fits: true, kind: 'choice', count: 8 });
    expect(fitText(gameFit({ kinds: ['choice'], min: 5 }, derived))).toBe('passt: 8 Auswahlfragen');
  });
});
