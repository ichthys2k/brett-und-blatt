import { contentPackCollection, readContentPack, type GameLearn } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import orteText from '../../../content/kompendium/orte.txt';
import einmaleinsText from '../../../content/paare/einmaleins.txt';
import { deckEntries, fitText, gameFit, kindBadges } from '../src/lib/learnHub';

const source = (key: string, text: string) => ({ key, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, key)) });

describe('Lernen-Hub (#794)', () => {
  it('zeigt je Stapel die Lernarten, direkt und abgeleitet', () => {
    const orteCount = readContentPack(orteText, 'kompendium/orte').notes.length;
    const entries = deckEntries([source('bub:kompendium/orte', orteText), source('bub:paare/einmaleins', einmaleinsText)], {});
    const orte = entries.find((e) => e.label === 'Kompendium › Länder & Orte')!;
    expect(orteCount).toBeGreaterThanOrEqual(20);
    expect(kindBadges(orte.direct)).toBe(`${orteCount} Auswahlfragen`);
    expect(orte.derived.choice).toBe(orteCount);
    expect(orte.derived.pair).toBe(orteCount);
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
