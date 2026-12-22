import { describe, expect, it } from 'vitest';
import { contentPackCollection, deriveItems, fieldList, fieldText, GROUP_BOARD_LABELS, learnItemsOf, METAL_BOARD_ELEMENTS, readContentPack, Rng, SHORT_BOARD_ELEMENTS, ZONE_BOARDS, zoneCount } from '../packages/engine/src';

/* Bildzonen „Periodensystem“ (#2006): Feld „Occlusion“ gleich der Tafel, Beschriftungen gleich der Elementtabelle, Fragetexte der Tafel. */

const TEXTS = Object.entries(import.meta.glob<string>('../content/chemie/bildzonen/*.txt', { eager: true, import: 'default' }));
const LABELS: Record<string, string[]> = {
  psekurz: SHORT_BOARD_ELEMENTS.map((e) => `${e.name} (${e.symbol})`),
  psemetalle: METAL_BOARD_ELEMENTS.map((e) => `${e.name} (${e.symbol})`),
  psegruppen: [...GROUP_BOARD_LABELS],
};

describe('Bildzonen Chemie', () => {
  const [path, source] = TEXTS.find(([p]) => p.endsWith('/periodensystem.txt'))!;
  const pack = readContentPack(source, path);
  const names = pack.notetype.flds.map((f) => f.name);

  it('je Tafel eine Notiz, Zonen und Beschriftungen wie im Code', () => {
    expect(pack.notes.map((n) => n.guid)).toEqual(['bub:chemie:zonen-psegruppen', 'bub:chemie:zonen-psekurz', 'bub:chemie:zonen-psemetalle']);
    for (const note of pack.notes) {
      const field = (name: string) => note.fields[names.indexOf(name)] ?? '';
      const board = /figur-([a-z]+)\.svg/.exec(field('Bild'))![1]!;
      expect(field('Occlusion'), board).toBe(ZONE_BOARDS[board]!.occlusion);
      expect(fieldList(field('Beschriftungen')), board).toEqual(LABELS[board]);
      expect(fieldText(field('Erklärung')).split('\n'), board).toHaveLength(zoneCount(board));
      for (const tag of ['fach::chemie', 'klasse::', 'niveau::']) expect(note.tags.some((t) => t.startsWith(tag)), tag).toBe(true);
    }
  });

  it('fragt „Wo steht Natrium?“ und „Welches Element ist markiert?“, ohne das Symbol zu verraten', () => {
    const choices = deriveItems(learnItemsOf(contentPackCollection(pack)), 'choice', Rng.fromSeed('pse'), { wrongCount: 3 } as never);
    expect(choices).toHaveLength(2 * (26 + 13 + 9));
    const na = choices.filter((c) => c.kind === 'choice' && c.id.includes('psekurz') && /-11$/.test(c.id));
    expect(na.map((c) => c.kind === 'choice' && [c.question, c.correct])).toEqual([
      ['Hauptgruppen: Welches Element ist markiert?', 'Natrium (Na)'],
      ['Hauptgruppen: Wo steht Natrium?', '11'],
    ]);
    expect(na[0]).toMatchObject({ info: expect.stringContaining('Ordnungszahl 11') });
  });
});
