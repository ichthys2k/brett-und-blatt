/*
 * Ratsche gegen Emoji ohne eigenes Bild im Quellcode (Vorhaben Emoji-Unabhängigkeit, #1520, #1512): Die Zahl je Bereich darf nur sinken.
 * Neues Emoji, das keine unserer Schriften zeichnet? Stattdessen `<Icon>` oder ein gemaltes Bild nehmen (Katalog `packages/ui/src/icons/`).
 * Weniger Emoji? `node scripts/emoji-zaehlen.mjs --schreiben` und die Baseline mit einchecken.
 */
import { describe, expect, it } from 'vitest';
import baseline from './emoji-baseline.json';
// @ts-expect-error Skript ohne Typen
import { countEmoji } from '../scripts/emoji-zaehlen.mjs';

describe('Emoji im Quellcode', () => {
  const counts = countEmoji() as Record<string, number>;
  const base = baseline as Record<string, number>;

  it('kein Bereich hat mehr Emoji als in der Baseline', () => {
    const more = Object.entries(counts).filter(([bereich, n]) => n > (base[bereich] ?? 0));
    expect(more.map(([bereich, n]) => `${bereich}: ${n} statt ${base[bereich] ?? 0}`)).toEqual([]);
  });

  it('die Baseline ist so niedrig wie die Zählung (Fortschritt festhalten)', () => {
    const less = Object.entries(base).filter(([bereich, n]) => (counts[bereich] ?? 0) < n);
    expect(
      less.map(([bereich, n]) => `${bereich}: ${counts[bereich] ?? 0} statt ${n}`),
      'Baseline senken: node scripts/emoji-zaehlen.mjs --schreiben',
    ).toEqual([]);
  });
});
