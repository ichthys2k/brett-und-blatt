import { describe, expect, it } from 'vitest';
import { MAP_PURGE_KEY, queueMapPurge, runMapPurge } from '../src/mapData';

function storage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return { data, get: (k: string) => data.get(k) ?? null, set: (k: string, v: string) => void data.set(k, v) };
}

describe('Kartendaten entfernter Pässe', () => {
  it('merkt die Kennung vor und streicht sie erst nach dem Löschen', async () => {
    const s = storage({ 'brett-und-blatt:karte': '{"id":"abc","stamps":{}}', beiseite: '{"id":"def"}', kaputt: '{' });
    queueMapPurge(s);
    queueMapPurge(s);
    queueMapPurge(s, 'beiseite');
    queueMapPurge(s, 'kaputt');
    queueMapPurge(s, 'fehlt');
    expect(JSON.parse(s.data.get(MAP_PURGE_KEY)!)).toEqual(['abc', 'def']);
    const purged: string[] = [];
    await runMapPurge(s, async (id) => {
      purged.push(id);
      return id === 'abc';
    });
    expect(purged).toEqual(['abc', 'def']);
    expect(JSON.parse(s.data.get(MAP_PURGE_KEY)!)).toEqual(['def']);
  });
});
