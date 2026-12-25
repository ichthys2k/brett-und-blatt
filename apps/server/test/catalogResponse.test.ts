import { describe, expect, it } from 'vitest';
import { catalogResponse } from '../src/catalogResponse';

describe('Antwort mit einem Fragenkatalog', () => {
  const catalog = { version: '1', questions: ['Wer?'] };

  it('liefert den Katalog mit Kennung und beim zweiten Mal nur 304', async () => {
    const first = catalogResponse(new Request('https://x.test/k'), catalog, { Vary: 'Origin' });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual(catalog);
    const etag = first.headers.get('ETag')!;
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=300');
    for (const value of [etag, `W/${etag}`, `"alt", ${etag}`]) {
      const again = catalogResponse(new Request('https://x.test/k', { headers: { 'If-None-Match': value } }), catalog, {});
      expect(again.status).toBe(304);
      expect(await again.text()).toBe('');
    }
    expect(catalogResponse(new Request('https://x.test/k', { headers: { 'If-None-Match': '"alt"' } }), catalog, {}).status).toBe(200);
  });
});
