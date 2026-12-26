import { contentPackCollection, readContentPack } from '@brett-und-blatt/engine';
import { buildTopicCatalog } from '@brett-und-blatt/ui';
import { describe, expect, it } from 'vitest';
import { topicEntries } from '../src/lib/learnHub';
import { officialPaths, topicList } from '../src/lib/topicList';
import { sheetsOfSummary, sheetUsage } from '../src/lib/worksheetOverview';

const source = (pfad: string, text: string) => ({ key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, pfad)) });

const PACKS = Object.entries(import.meta.glob<string>('../../../content/mathe/sek6/0{1,2}-*/*.txt', { eager: true, import: 'default' })).map(([path, text]) =>
  source(path.replace('../../../content/', '').replace(/\.txt$/, ''), text),
);

describe('Themenliste ohne Pakete', () => {
  const catalog = buildTopicCatalog(PACKS);

  it.each([null, 'g', 'm'] as const)('zeigt dieselben Themen und Zahlen wie die geladenen Pakete (Niveau %s)', (level) => {
    const summaries = topicList(catalog, [], {}, level);
    const full = topicEntries(PACKS, {}, level);
    expect(full.length).toBeGreaterThan(1);
    const stats = (t: (typeof summaries)[number]) => ({ key: t.key, subject: t.subject, grade: t.grade, topic: t.topic, nr: t.nr, levels: t.levels, direct: t.direct, notes: t.notes, calm: t.calm, packs: officialPaths(t).sort() });
    expect(summaries.map(stats)).toEqual(full.map(stats));
  });

  it('legt Stoff auf dem Gerät zum offiziellen Thema', () => {
    // Eigene Karten (nicht aus einem mitgelieferten Paket) im selben Thema.
    const col = PACKS[0]!.col;
    const own = { ...PACKS[0]!, key: 'apkg:1', group: 'Anki-Paket: Probe', col: { ...col, notes: col.notes.map((n) => ({ ...n, guid: `x${n.guid}` })) } };
    const [mine] = topicList([], [own], {});
    const first = topicList(catalog, [], {}).find((t) => t.key === mine!.key)!;
    const merged = topicList(catalog, [own], {}).find((t) => t.key === mine!.key)!;
    expect(merged.notes).toBeGreaterThan(first.notes);
    expect(merged.parts.map((p) => p.source.key)).toContain('apkg:1');
    expect(officialPaths(merged)).toEqual(officialPaths(first));
  });

  it('zählt übernommene Karten nicht doppelt', () => {
    const own = { key: 'own', group: 'Eigene Sammlung', own: true, col: PACKS[0]!.col };
    const [mine] = topicList([], [own], {});
    const official = topicList(catalog, [], {}).find((t) => t.key === mine!.key)!;
    const merged = topicList(catalog, [own], {}).find((t) => t.key === mine!.key)!;
    expect(merged.notes).toBe(official.notes);
    expect(merged.direct).toEqual(official.direct);
    expect(merged.own).toBe(true);
    const [full] = topicEntries([own, ...PACKS], {}).filter((t) => t.key === mine!.key);
    const [plain] = topicEntries(PACKS, {}).filter((t) => t.key === mine!.key);
    expect(full!.notes).toBe(plain!.notes);
    expect(full!.derived).toEqual(plain!.derived);
    expect(full!.parts.map((p) => p.source.key)).toEqual(['own', ...plain!.parts.map((p) => p.source.key)]);
    expect(own.col.notes.length).toBe(PACKS[0]!.col.notes.length);
  });

  it('erkennt an den Aufgaben eines Blatts, welches Thema es benutzt', () => {
    const [full, other] = topicEntries(PACKS, {});
    const sheet = { id: 'a', blocks: [{ type: 'exercise', items: [full!.parts[0]!.items[0]!] }] } as never;
    const summaries = topicList(catalog, [], {});
    const usage = sheetUsage([sheet]);
    expect(sheetsOfSummary(summaries.find((t) => t.key === full!.key)!, [sheet], usage)).toEqual([sheet]);
    expect(sheetsOfSummary(summaries.find((t) => t.key === other!.key)!, [sheet], usage)).toEqual([]);
  });
});
