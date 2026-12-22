import { beforeAll, describe, expect, it } from 'vitest';
import { contentPackCollection, deriveItems, fieldList, fieldText, learnItemsOf, loadAllMaps, MAP_BOARDS, mapName, readContentPack, Rng, zoneBoard } from '../packages/engine/src';
import { geoBoards } from '../packages/engine/src/geo/store';
import { MAP_VIEWS } from '../packages/engine/src/geo/catalog';

/* Karten-Bildzonen (#2006): Die von `scripts/karten/erzeugen.mjs` geschriebenen Pakete passen zu den eingebauten Karten-Tafeln. */

const TEXTS = Object.entries(import.meta.glob<string>('../content/erdkunde/bildzonen/*.txt', { eager: true, import: 'default' })).filter(
  ([path]) => /\/(deutschland|europa|welt-[a-z]+)\.txt$/.test(path), // Schemata (Vulkan, Klimazonen …) prüft bildzonen-schemata.test.ts
);

describe('Karten-Bildzonen', () => {
  beforeAll(loadAllMaps);
  const packs = TEXTS.map(([path, source]) => ({ path, pack: readContentPack(source, path) }));
  const boardOf = (fields: readonly string[]) => /src="figur-([a-z]+)\.svg"/.exec(fields[1]!)![1]!;

  it('jede Karten-Tafel hat genau eine Notiz', () => {
    expect(packs.flatMap(({ pack }) => pack.notes.map((n) => boardOf(n.fields))).sort()).toEqual(Object.keys(MAP_BOARDS).sort());
  });

  for (const { pack } of packs)
    for (const note of pack.notes)
      it(`${note.guid}: Zonen und Beschriftungen gleich der Tafel`, () => {
        const name = boardOf(note.fields);
        const info = MAP_BOARDS[name]!;
        expect(note.guid).toMatch(/^bub:erdkunde:zonen-[a-z]+-[a-z]+$/);
        expect(note.fields[0]).toBe(zoneBoard(name)!.occlusion);
        const zones = geoBoards(MAP_VIEWS[info.view]!.base)![name]!.zones;
        expect(fieldList(note.fields[4]!)).toEqual(zones.map((id) => mapName(info.view, id)));
        expect(fieldText(note.fields[2]!)).toBe(info.label);
        expect(note.tags).toEqual(expect.arrayContaining(['fach::erdkunde', 'niveau::g', 'niveau::m', 'niveau::e']));
        expect(note.tags.filter((t) => /^klasse::[5-7]$/.test(t))).toHaveLength(1);
      });

  it('die Lernschicht macht aus jeder Zone zwei Fragen', () => {
    for (const { pack } of packs) {
      const items = learnItemsOf(contentPackCollection(pack));
      expect(items.every((i) => i.kind === 'hotspot')).toBe(true);
      const zones = pack.notes.reduce((n, note) => n + MAP_BOARDS[boardOf(note.fields)]!.count, 0);
      expect(deriveItems(items, 'choice', Rng.fromSeed('karten'))).toHaveLength(2 * zones);
    }
  });
});
