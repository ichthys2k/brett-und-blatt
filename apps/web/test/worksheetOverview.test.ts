import { addItemCommand, applyWorksheetCommand, contentPackCollection, createWorksheet, readContentPack, singleItemForms } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import einmaleinsText from '../../../content/paare/einmaleins.txt';
import { topicEntries } from '../src/lib/learnHub';
import { parseRoute, paths } from '../src/lib/router';
import { findSheets, groupBySeries, originOf, searchItems, seriesOf, sheetsOfTopic, sheetUsage } from '../src/lib/worksheetOverview';

const source = { key: 'bub:paare/einmaleins', group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(einmaleinsText, 'paare/einmaleins')) };
const topics = topicEntries([source], {});

describe('Werkstatt-Überblick (#2247)', () => {
  it('kennt die Herkunft eines Stoffs', () => {
    const classPacks = new Set(['k1']);
    expect(['bub:x', 'own', 'apkg:a', 'apkg:k1'].map((key) => originOf({ key }, classPacks))).toEqual(['official', 'own', 'own', 'class']);
  });

  it('durchsucht die Aufgaben selbst und filtert nach Lernart', () => {
    const all = searchItems(topics, '');
    expect(all.length).toBeGreaterThan(5);
    const item = all[0]!.item as { kind: string; a: string; b: string };
    expect(item.kind).toBe('pair');
    const hits = searchItems(topics, `  ${item.b} `);
    expect(hits.some((h) => h.item === all[0]!.item)).toBe(true);
    expect(searchItems(topics, `${item.b} gibtesnicht`)).toEqual([]);
    expect(searchItems(topics, '', 'cloze')).toEqual([]);
  });

  it('findet Themen und Einträge auf den Blättern wieder', () => {
    const topic = topics[0]!;
    const items = topic.parts.flatMap((p) => p.items);
    let sheet = createWorksheet('blatt', 1, { title: 'Mal' });
    expect(sheetsOfTopic(topic, sheetUsage([sheet]))).toEqual([]);
    const form = singleItemForms(items[0]!, items, topic.key)[0]!;
    sheet = applyWorksheetCommand(sheet, addItemCommand(sheet, form.form, form.item, 'b1')!, 2);
    expect(sheetsOfTopic(topic, sheetUsage([sheet]))).toEqual([sheet]);
  });

  it('ordnet Blätter nach Reihe und durchsucht sie', () => {
    const make = (id: string, title: string, series?: string) => applyWorksheetCommand(createWorksheet(id, 1, { title }), { type: 'setMeta', patch: series ? { series } : { subject: 'Mathe' } }, 2);
    const sheets = [make('a', 'Lose'), make('b', 'Kürzen', 'Brüche'), make('c', 'Winkel', 'Geometrie'), make('d', 'Erweitern', ' Brüche ')];
    expect(seriesOf(sheets)).toEqual(['Brüche', 'Geometrie']);
    expect(groupBySeries(sheets).map((g) => [g.series, g.sheets.map((s) => s.id)])).toEqual([['Brüche', ['b', 'd']], ['Geometrie', ['c']], ['', ['a']]]);
    expect(findSheets(sheets, 'brüche erwei').map((s) => s.id)).toEqual(['d']);
    expect(findSheets(sheets, 'mathe').map((s) => s.id)).toEqual(['a']);
  });

  it('führt die Ansicht in der Adresse', () => {
    expect(parseRoute(paths.worksheetStuff)).toEqual({ name: 'learnHub', part: 'blaetter', stuff: true });
    expect(parseRoute(paths.learnHub('blaetter'))).toEqual({ name: 'learnHub', part: 'blaetter' });
  });
});
