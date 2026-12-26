import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { contentPackCollection, readContentPack } from '../packages/engine/src';
import { buildTopicCatalog } from '../packages/ui/src/packs/learnTopics';
import { mergedChoices } from '../packages/ui/src/packs/LearnPicker';

const source = (pfad: string) => ({ key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(readFileSync(resolve(__dirname, '../content', `${pfad}.txt`), 'utf8'), pfad)) });

describe('Themenverzeichnis der offiziellen Pakete', () => {
  const pfade = ['mathe/sek6/02-brueche-addieren-subtrahieren/fragen', 'mathe/sek6/02-brueche-addieren-subtrahieren/paare'];
  const catalog = buildTopicCatalog(pfade.map(source));

  it('nennt je Thema seine Pakete und die Anzahl je Lernart', () => {
    expect(catalog).toHaveLength(1);
    expect(catalog[0]!.packs).toEqual(pfade);
    expect(catalog[0]!.counts.keine.choice).toBeGreaterThan(20);
    expect(JSON.stringify(catalog[0]).length).toBeLessThan(1000);
  });

  it('die Auswahl zeigt das Thema, ohne ein Paket geladen zu haben', () => {
    const [choice] = mergedChoices([], catalog, ['choice'], 4, {});
    expect(choice).toMatchObject({ key: catalog[0]!.key, count: catalog[0]!.counts.keine.choice, packs: pfade, items: [] });
    expect(mergedChoices([], catalog, ['choice'], 100_000, {})).toEqual([]);
  });

  it('zählt in den Karteikasten übernommene Karten nicht noch einmal', () => {
    const own = { ...source(pfade[0]!), key: 'own', group: 'Eigene Sammlung', own: true };
    const [plain] = mergedChoices([], catalog, ['choice'], 4, {});
    const [adopted] = mergedChoices([own], catalog, ['choice'], 4, {});
    expect(adopted!.count).toBe(plain!.count);
  });
});
