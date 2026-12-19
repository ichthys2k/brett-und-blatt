import { buildApkg, emptyCollection, readApkg, type ApkgDeps } from '@brett-und-blatt/engine';
import { unzipSync, zipSync } from 'fflate';
import { decompress } from 'fzstd';
import initSqlJs from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { sqlDeps } from '../src/lib/ankiSql';

/** Audit Runde 4 (ANK-1, ANK-2, ANK-4): Medienliste, Prozent-Kodierung und Feldtrenner beim .apkg-Rundlauf. */
let deps: ApkgDeps;
beforeAll(async () => {
  const SQL = await initSqlJs();
  deps = sqlDeps(SQL, decompress);
});

const note = (fields: string[]) => {
  const col = emptyCollection();
  col.notes.push({ id: 1_700_000_000_001, guid: 'g1', mid: col.notetypes[0]!.id, did: 1, mod: 1, tags: [], fields } as never);
  return col;
};
const roundTrip = (files: Record<string, Uint8Array>) => readApkg(unzipSync(zipSync(Object.fromEntries(Object.entries(files).map(([n, d]) => [n, [d, { level: 0 }]])))), deps);

describe('Anki-Paket Runde 4', () => {
  it('ANK-1: ungültige Prozent-Kodierung im Medienverweis wirft nicht', () => {
    const col = note(['<img src="a%ffb.png">', 'x']);
    expect(() => buildApkg({ collection: col, media: new Map([['a%ffb.png', new Uint8Array([1])]]) }, { scheduling: false, media: true, now: 1_764_000_000_000 }, deps)).not.toThrow();
  });

  it('ANK-2: Medienliste mit __proto__ liefert keine Nicht-Bytes', () => {
    const files = buildApkg({ collection: note(['a', 'b']) }, { scheduling: false, media: false, now: 1_764_000_000_000 }, deps);
    files.media = new TextEncoder().encode('{"__proto__":"a.png","constructor":"b.png"}');
    const data = roundTrip(files);
    for (const bytes of data.media.values()) expect(bytes).toBeInstanceOf(Uint8Array);
    expect(data.media.size).toBe(0);
  });

  it('ANK-4: Feldtrenner im Feld lässt die Notiz nicht verschwinden', () => {
    const files = buildApkg({ collection: note(['q\x1fx', 'b']) }, { scheduling: false, media: false, now: 1_764_000_000_000 }, deps);
    const data = roundTrip(files);
    expect(data.collection.notes).toHaveLength(1);
    expect(data.collection.notes[0]!.fields).toEqual(['qx', 'b']);
  });
});
