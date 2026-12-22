import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GUID_MAX, sanitizeCollection } from '@brett-und-blatt/engine';
import { adoptContentPack, emptyCollection, readContentPack, type AnkiCollection } from '@brett-und-blatt/engine';
import { cleanDueReport } from '@brett-und-blatt/online';
import { packTaskNames } from '../src/lib/classTaskTopics';

const local = vi.hoisted(() => ({ col: null as unknown }));
vi.mock('../src/lib/ankiStore', () => ({ loadPackLight: async () => (local.col ? { collection: local.col } : null) }));

const content = join(__dirname, '../../../content');
const texts = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? texts(join(dir, e.name)) : e.name.endsWith('.txt') ? [join(dir, e.name)] : []));
const importContent = (file: string): AnkiCollection => adoptContentPack(emptyCollection(), readContentPack(readFileSync(join(content, file), 'utf8'), file.replace(/\.txt$/, '')), 1_800_000_000_000).col;
const FRACTIONS = 'mathe/sek6/02-brueche-addieren-subtrahieren/vorlagen.txt';

describe('lange Kennungen der mitgelieferten Notizen', () => {
  it('keine Notiz unter content/ hat eine längere guid als GUID_MAX', () => {
    const tooLong = texts(content).flatMap((path) => readContentPack(readFileSync(path, 'utf8'), path).notes.map((n) => n.guid).filter((g) => g.length > GUID_MAX));
    expect(tooLong).toEqual([]);
  });
  it('beim Prüfen der Sammlung geht keine Notiz verloren', () => {
    const col = importContent(FRACTIONS);
    expect(col.notes.some((n) => n.guid.length > 40)).toBe(true);
    expect(sanitizeCollection(JSON.parse(JSON.stringify(col))).notes).toHaveLength(col.notes.length);
  });
  it('die Meldung fälliger Karten nimmt lange Kennungen an', () => {
    const guid = importContent(FRACTIONS).notes.find((n) => n.guid.length > 40)!.guid;
    expect(cleanDueReport([guid])).toEqual([guid]);
  });
});

describe('Namen eines Klassenpakets für die Aufgabenzählung', () => {
  it('nennt neben dem Paketnamen die Themen im Paket', async () => {
    local.col = importContent(FRACTIONS);
    const names = await packTaskNames({ p1: 'l1' }, [{ id: 'p1', name: 'vorlagen' } as never]);
    expect(names.p1).toContain('vorlagen');
    expect(names.p1).toContain('Brüche addieren und subtrahieren');
  });
  it('ohne übernommenes Paket bleibt der Paketname', async () => {
    local.col = null;
    expect(await packTaskNames({}, [{ id: 'p1', name: 'Römer' } as never])).toEqual({ p1: ['Römer'] });
  });
});
