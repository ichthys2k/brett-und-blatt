import { describe, expect, it } from 'vitest';
import { contentPackCollection, deriveItems, fieldList, fieldText, learnItemsOf, readContentPack, Rng, zoneBoard, zoneCount } from '../packages/engine/src';
import { CHEMISTRY_ZONE_BOARDS } from '../packages/engine/src/math/zoneBoardsChemie';
import { GEOGRAPHY_ZONE_BOARDS } from '../packages/engine/src/math/zoneBoardsErdkunde';
import { HISTORY_ZONE_BOARDS } from '../packages/engine/src/math/zoneBoardsGeschichte';
import { MUSIC_ZONE_BOARDS } from '../packages/engine/src/math/zoneBoardsMusik';

/*
 * Schemata als Bildzonen in Geschichte, Erdkunde, Chemie und Musik (#2006): je Tafel genau eine Notiz, deren Zonen, Beschriftungen und
 * Erklärungen zur eingebauten Tafel passen. Biologie prüft `bildzonen-inhalte`, Karten `karten-inhalte`, das Periodensystem `chemie-bildzonen`.
 */

const TEXTS = Object.entries(
  import.meta.glob<string>('../content/{geschichte,erdkunde,chemie,musik}/bildzonen/*.txt', { eager: true, import: 'default' }),
);
const BOARDS = { geschichte: HISTORY_ZONE_BOARDS, erdkunde: GEOGRAPHY_ZONE_BOARDS, chemie: CHEMISTRY_ZONE_BOARDS, musik: MUSIC_ZONE_BOARDS };

for (const [subject, boards] of Object.entries(BOARDS)) {
  describe(`Schemata ${subject}`, () => {
    const notes = TEXTS.filter(([path]) => path.includes(`/${subject}/`)).flatMap(([path, source]) => {
      const pack = readContentPack(source, path);
      return pack.notes.map((note) => ({ pack, note, board: /src="figur-([a-z]+)\.svg"/.exec(note.fields[1]!)![1]! }));
    });
    const own = notes.filter((n) => n.board in boards);

    it('jede Tafel hat genau eine Notiz', () => {
      expect(own.map((n) => n.board).sort()).toEqual(Object.keys(boards).sort());
    });

    for (const { pack, note, board } of own)
      it(`${note.guid}: Zonen, Beschriftungen und Erklärungen passen zur Tafel`, () => {
        const { occlusion } = zoneBoard(board)!;
        const count = zoneCount(board);
        expect(note.guid).toBe(`bub:${subject}:zonen-${board}`);
        expect(note.fields[0]).toBe(occlusion);
        const labels = fieldList(note.fields[4]!);
        expect(labels).toHaveLength(count);
        expect(new Set(labels.map((l) => l.toLowerCase())).size, 'Beschriftungen sind verschieden').toBe(count);
        expect(fieldText(note.fields[3]!).split('\n'), 'ein Satz je Teil').toHaveLength(count);
        expect(note.tags).toContain(`fach::${subject}`);
        expect(note.tags.filter((t) => /^klasse::\d+$/.test(t))).toHaveLength(1);
        expect(note.tags.some((t) => /^niveau::[gme]$/.test(t))).toBe(true);
        const choices = deriveItems(learnItemsOf(contentPackCollection(pack)), 'choice', Rng.fromSeed('schemata'));
        expect(choices).toHaveLength(2 * count);
        for (const c of choices) expect(c.info, c.question).not.toContain('\n');
      });
  });
}
