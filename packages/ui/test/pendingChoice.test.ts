import { describe, expect, it } from 'vitest';
import { pendingChoice } from '../src/packs/LearnPicker';

const c = (key: string, n: number) => ({ key, items: Array.from({ length: n }, () => 0) });

describe('Vorgemerkter Stapel (#1178)', () => {
  const choices = [c('own:2', 5), c('apkg:abc:2', 3), c('apkg:abc:7', 9), c('apkg:abcd:2', 20)];
  it('genauer Schlüssel gewinnt', () => {
    expect(pendingChoice(choices, 'apkg:abc:2')?.items).toHaveLength(3);
  });
  it('nur Quelle: der größte Stapel dieser Quelle, nicht einer ähnlich benannten Quelle', () => {
    expect(pendingChoice(choices, 'apkg:abc')?.key).toBe('apkg:abc:7');
  });
  it('unbekannt gibt nichts', () => {
    expect(pendingChoice(choices, 'apkg:zzz')).toBeUndefined();
  });
});

import { learnSampleNote } from '../src/packs/LearnPicker';

describe('Hinweis auf zufällige Auswahl (#1177)', () => {
  it('nur wenn der Stapel größer ist als die Auswahl', () => {
    expect(learnSampleNote(500, 143)).toBe('Zufällige Auswahl: 143 von 500. Für eine bestimmte Auswahl einen Unterstapel wählen.');
    expect(learnSampleNote(100, 100)).toBeNull();
    expect(learnSampleNote(null, 100)).toBeNull();
  });
});
