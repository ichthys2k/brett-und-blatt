import { parseVoiceMark, voiceReviewToken } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { mayReview, voiceReviewRoute } from '../src/vorleserPruefung';

const KEY = 'ein-langes-geheimwort-fuer-den-test';
const request = (method: string, token: string, body?: string) => new Request('https://x/betreiber/vorleser', { method, headers: { Authorization: `Bearer ${token}` }, ...(body ? { body } : {}) });
const mark = { id: '0123456789abcdef', kind: 'vorleser', text: 'drei Viertel', files: ['aaaaaaaaaaaaaaaa'], reason: 'aussprache', page: '#/neu/x', at: '2026-12-30T05:00:00Z' };

function bucket() {
  const data = new Map<string, string>();
  return {
    data,
    put: async (key: string, value: string) => void data.set(key, value),
    delete: async (key: string) => void data.delete(key),
    list: async () => ({ objects: [...data.keys()].map((key) => ({ key })), truncated: false }),
    get: async (key: string) => (data.has(key) ? { json: async () => JSON.parse(data.get(key)!) as unknown } : null),
  };
}

describe('Vorleser prüfen', () => {
  it('lässt Betreiber-Schlüssel und abgeleiteten Schlüssel durch, sonst nichts', async () => {
    expect(await mayReview(request('GET', KEY), KEY)).toBe(true);
    expect(await mayReview(request('GET', await voiceReviewToken(KEY)), KEY)).toBe(true);
    expect(await mayReview(request('GET', await voiceReviewToken('ein-anderes-geheimwort')), KEY)).toBe(false);
  });

  it('legt Markierungen ab, listet und löscht sie', async () => {
    const store = bucket();
    const r2 = store;
    expect((await voiceReviewRoute(request('POST', KEY, JSON.stringify({ ...mark, extra: 1 })), undefined, r2)).status).toBe(200);
    expect(store.data.has(`pruefung/${mark.id}.json`)).toBe(true);
    expect((await voiceReviewRoute(request('GET', KEY), undefined, r2)).body.marks).toEqual([mark]);
    await voiceReviewRoute(request('DELETE', KEY), mark.id, r2);
    expect(store.data.size).toBe(0);
  });

  it('nimmt nichts Fremdes an', async () => {
    expect(parseVoiceMark({ ...mark, files: ['a b'] })).toBeNull();
    expect(parseVoiceMark({ ...mark, id: '../x' })).toBeNull();
    expect((await voiceReviewRoute(request('POST', KEY, 'kein json'), undefined, bucket())).status).toBe(400);
  });
});
