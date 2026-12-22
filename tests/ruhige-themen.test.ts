import { describe, expect, it } from 'vitest';
import { CALM_ONLY_TAG, calmOnly, contentPackCollection, readContentPack, Rng, type LearnMappings } from '../packages/engine/src';
import { learnTopics, topicChoiceItems } from '../packages/ui/src/packs/learnTopics';

/** Ernste Themen (Entscheidung Cornelius 22.12.2026): nur ruhige Lernformen, nie Wettspiele mit Punkten. */
const CALM_PACKS = ['geschichte/kl9/03-ns-ideologie-und-macht', 'geschichte/kl9/04-alltag-verfolgung-widerstand', 'geschichte/kl9/05-weltkrieg-und-shoah', 'geschichte/kl10/02-nahost-konflikt'];

const files = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/geschichte/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);

const sourcesOf = (prefix: string) =>
  Object.entries(files)
    .filter(([pfad]) => pfad.startsWith(`${prefix}/`))
    .map(([pfad, text]) => ({ key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, pfad)) }));

describe('Ernste Themen nur in ruhigen Lernformen', () => {
  it('erkennt das Schlagwort', () => {
    expect(calmOnly({ tags: ['klasse::9', CALM_ONLY_TAG] })).toBe(true);
    expect(calmOnly({ tags: ['klasse::9'] })).toBe(false);
    expect(calmOnly({})).toBe(false);
  });

  for (const pack of CALM_PACKS) {
    it(`${pack}: jede Notiz trägt das Schlagwort, kein Spiel bekommt Stoff`, () => {
      const sources = sourcesOf(pack);
      expect(sources.length).toBeGreaterThan(0);
      const topics = learnTopics(sources, {} as LearnMappings);
      expect(topics.length).toBeGreaterThan(0);
      for (const topic of topics) {
        expect(topic.calm, topic.topic).toBe(true);
        expect(Object.values(topic.derived).every((n) => n === 0)).toBe(true);
        for (const kind of ['choice', 'term', 'pair', 'event', 'cloze'] as const) expect(topicChoiceItems(topic, kind, Rng.fromSeed('ruhig'))).toEqual([]);
      }
    });
  }

  it('lässt andere Geschichtspakete in Spielen zu', () => {
    const topics = learnTopics(sourcesOf('geschichte/kl9/01-erster-weltkrieg'), {} as LearnMappings);
    expect(topics.some((t) => !t.calm && t.derived.choice > 0)).toBe(true);
  });
});
