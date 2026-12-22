import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adoptContentPack, contentPackCollection, emptyCollection, readContentPack, type ApkgData } from '@brett-und-blatt/engine';
import { learnTopics } from '@brett-und-blatt/ui';
import { topicGuids, topicPack } from '../src/lib/classOfficial';

const content = join(__dirname, '../../../content/mathe/sek6/02-brueche-addieren-subtrahieren');
const data = (file: string): ApkgData => ({ version: 'legacy2', collection: adoptContentPack(emptyCollection(), readContentPack(readFileSync(join(content, file), 'utf8'), file.replace(/\.txt$/, ''))).col, cards: [], revlog: [], media: new Map([[`${file}.svg`, new Uint8Array([1])]]), conf: null, dconf: null, warnings: [] });
const source = (file: string) => ({ key: `bub:${file}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(readFileSync(join(content, file), 'utf8'), file.replace(/\.txt$/, ''))) });

describe('offizielles Thema für die Klasse', () => {
  const files = ['vorlagen.txt', 'fragen.txt'];
  const topic = learnTopics(files.map(source), {}, null, { counts: false }).find((t) => t.topic === 'Brüche addieren und subtrahieren')!;
  it('führt die Dateien zu einem Paket zusammen und behält die Notizen des Themas samt Karten', () => {
    const guids = topicGuids(topic, null);
    const pack = topicPack(files.map(data), guids);
    expect(pack.collection.notes).toHaveLength(guids.size);
    expect(guids.size).toBeGreaterThan(12);
    expect(pack.cards.length).toBeGreaterThanOrEqual(guids.size);
    expect(pack.media.size).toBe(2);
  });
  it('ein Niveau nimmt nur dessen Notizen (ohne Angabe gilt für alle)', () => {
    expect(topicGuids(topic, 'e').size).toBeLessThanOrEqual(topicGuids(topic, null).size);
  });
});
