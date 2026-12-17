import { describe, expect, it } from 'vitest';
import { compareInventory, formatReport, manifestDrift } from '../scripts/vorleser/abgleich.mjs';

const expected = new Map<string, readonly string[]>([
  ['aaa', ['gs1']],
  ['bbb', ['gs1', 'gym5']],
  ['ccc', ['sek7']],
]);

describe('Vorleser-Abgleich (#1506)', () => {
  it('meldet fehlende Dateien und zählt sie je Stufe', () => {
    const result = compareInventory({ expected, keys: ['aaa.mp3', 'vorleser/bbb.mp3'] });
    expect(result.total).toBe(3);
    expect(result.present).toBe(2);
    expect(result.missing).toEqual(['ccc']);
    expect(result.perLevel).toEqual([
      { stufe: 'gs1', total: 2, missing: 0 },
      { stufe: 'gym5', total: 1, missing: 0 },
      { stufe: 'sek7', total: 1, missing: 1 },
    ]);
  });

  it('erkennt Waisen, ohne sie als Fehler zu zählen', () => {
    const result = compareInventory({ expected, keys: ['aaa.mp3', 'bbb.mp3', 'ccc.mp3', 'zzz.mp3', 'notiz.txt'] });
    expect(result.missing).toEqual([]);
    expect(result.orphans).toEqual(['zzz']);
  });

  it('zählt eine Neuaufnahme „<hash>-2.mp3“ für ihren Hash', () => {
    const r = compareInventory({ expected: [{ hash: 'aaaaaaaaaaaaaaaa' }], keys: ['aaaaaaaaaaaaaaaa-2.mp3'] });
    expect(r.missing).toEqual([]);
    expect(r.orphans).toEqual([]);
  });

  it('ignoriert alles, was keine MP3 ist', () => {
    const result = compareInventory({ expected, keys: ['aaa.mp3', 'bbb.wav', 'ccc'] });
    expect(result.missing).toEqual(['bbb', 'ccc']);
  });

  it('nimmt auch eine Liste statt einer Map', () => {
    const result = compareInventory({ expected: [{ hash: 'aaa', stufen: ['gs1'] }], keys: ['aaa.mp3'] });
    expect(result.missing).toEqual([]);
    expect(result.perLevel[0]).toEqual({ stufe: 'gs1', total: 1, missing: 0 });
  });

  it('erkennt ein veraltetes Manifest', () => {
    const drift = manifestDrift({ contentHashes: ['aaa', 'bbb'], manifestHashes: ['bbb', 'ccc'] });
    expect(drift.missingInManifest).toEqual(['aaa']);
    expect(drift.staleInManifest).toEqual(['ccc']);
  });

  it('schreibt einen lesbaren Bericht', () => {
    const result = compareInventory({ expected, keys: ['aaa.mp3'] });
    const text = formatReport(result, { drift: { missingInManifest: ['neu'], staleInManifest: [] } });
    expect(text).toContain('2 fehlend');
    expect(text).toContain('gs1');
    expect(text).toContain('Manifest: 1 Texte fehlen');
    expect(text).toContain('neu');
  });
});
