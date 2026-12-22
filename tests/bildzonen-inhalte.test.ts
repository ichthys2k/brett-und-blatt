import { describe, expect, it } from 'vitest';
import { contentPackCollection, deriveItems, fieldList, fieldText, learnItemsOf, parseOcclusion, readContentPack, Rng, zoneCount, ZONE_BOARDS, type HotspotItem } from '../packages/engine/src';
import { BIO_ZONE_BOARDS } from '../packages/engine/src/math/zoneBoardsBio';

/*
 * Bildzonen-Pakete (#2012, Lernart „Bild-Hotspot“): Jede Datei unter `content/biologie/bildzonen/` trägt das Feld „Occlusion“ genau wie die
 * eingebaute Bildtafel (Anki zeigt sie damit selbst), je Zone eine Beschriftung und eine guid `bub:biologie:…`. Den Rundweg Lesen und Schreiben
 * prüft `tests/inhalte-anki.test.ts` für jede Datei.
 */

const TEXTS = Object.entries(import.meta.glob<string>('../content/biologie/bildzonen/*.txt', { eager: true, import: 'default' }));

describe('Bildzonen-Pakete', () => {
  it('es gibt mindestens das Beispielpaket Zellen', () => {
    expect(TEXTS.map(([path]) => path.split('/').pop())).toContain('zellen.txt');
  });

  it('jede Biologie-Tafel hat genau eine Notiz (#2006)', () => {
    const boards = TEXTS.flatMap(([path, source]) => [...readContentPack(source, path).notes].map((n) => /figur-([a-z]+)\.svg/.exec(n.fields.join(' '))![1]!));
    expect([...boards].sort()).toEqual([...Object.keys(BIO_ZONE_BOARDS), 'pflanzenzelle', 'tierzelle'].sort());
  });

  it('Erklärung je Teil: jede abgeleitete Frage zeigt nur den Satz zu ihrem Teil (#2006)', () => {
    const [, source] = TEXTS.find(([path]) => path.endsWith('/herz.txt'))!;
    const choices = deriveItems(learnItemsOf(contentPackCollection(readContentPack(source, 'herz.txt'))), 'choice', Rng.fromSeed('schemata'));
    expect(choices).toHaveLength(22);
    for (const c of choices) expect(c.info, c.question).not.toContain('\n');
    expect(choices.find((c) => c.id.endsWith('#was-8'))).toMatchObject({ correct: 'Aorta (Körperschlagader)', info: expect.stringContaining('größte Schlagader') });
    expect(choices.find((c) => c.id.endsWith('#wo-8'))).toMatchObject({ correct: '8', info: expect.stringContaining('größte Schlagader') });
  });

  for (const [path, source] of TEXTS) {
    describe(path.split('/').pop()!, () => {
      const pack = readContentPack(source, path);
      const names = pack.notetype.flds.map((f) => f.name);
      const field = (note: (typeof pack.notes)[number], name: string): string => note.fields[names.indexOf(name)] ?? '';

      it('hat den Notiztyp Bildzonen und Stapel unter Brett & Blatt', () => {
        expect(pack.notetype.name).toBe('Brett & Blatt: Bildzonen');
        expect(pack.deck).toMatch(/^Brett & Blatt::/);
      });

      for (const note of pack.notes) {
        it(`${note.guid}: Occlusion gleich der Tafel, Beschriftungen passen zu den Zonen`, () => {
          expect(note.guid).toMatch(/^bub:biologie:[a-z0-9-]+$/);
          const image = /src="figur-([a-z]+)\.svg"/.exec(field(note, 'Bild'));
          expect(image, 'Bild ist eine eingebaute Tafel').not.toBeNull();
          const board = image![1]!;
          expect(ZONE_BOARDS[board], `Tafel ${board}`).toBeDefined();
          expect(field(note, 'Occlusion')).toBe(ZONE_BOARDS[board]!.occlusion);
          const zones = parseOcclusion(field(note, 'Occlusion'));
          expect(zones).toHaveLength(zoneCount(board));
          const labels = fieldList(field(note, 'Beschriftungen'));
          expect(labels).toHaveLength(zones.length);
          expect(new Set(labels.map((l) => l.toLowerCase())).size, 'Beschriftungen sind verschieden').toBe(labels.length);
          if (!path.endsWith('/zellen.txt')) {
            expect(note.guid).toBe(`bub:biologie:zonen-${board}`);
            expect(fieldText(field(note, 'Erklärung')).split('\n'), 'ein Satz je Teil').toHaveLength(labels.length);
            for (const tag of ['fach::biologie', 'klasse::', 'niveau::']) expect(note.tags.some((t) => t.startsWith(tag)), tag).toBe(true);
          }
          expect(fieldText(field(note, 'Titel')).length).toBeGreaterThan(0);
          const level = Number(fieldText(field(note, 'Stufe')));
          expect(Number.isInteger(level) && level >= 1 && level <= 5).toBe(true);
        });
      }

      it('die Lernschicht liest jede Notiz als Bild mit Zonen', () => {
        const items = learnItemsOf(contentPackCollection(pack));
        expect(items).toHaveLength(pack.notes.length);
        for (const item of items) expect(item.kind).toBe('hotspot');
        expect((items as HotspotItem[]).every((i) => i.labels.length >= 4)).toBe(true);
      });
    });
  }
});
