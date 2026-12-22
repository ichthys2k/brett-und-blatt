import { describe, expect, it } from 'vitest';
import { onRequest } from '../cloudflare/functions/_middleware.js';

const ask = (range?: string) =>
  onRequest({
    request: new Request('https://example.test/klaenge/a.mp3', range ? { headers: { Range: range } } : {}),
    env: { ASSETS: { fetch: async () => new Response('0123456789') } },
  });

describe('Teilanfragen bei Cloudflare Pages', () => {
  it('liefert den angefragten Bereich', async () => {
    for (const [range, text, header] of [['bytes=0-1', '01', 'bytes 0-1/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=-2', '89', 'bytes 8-9/10']] as const) {
      const response = await ask(range);
      expect(response.status).toBe(206);
      expect(response.headers.get('Content-Range')).toBe(header);
      expect(await response.text()).toBe(text);
    }
  });
  it('liefert ohne Bereich die ganze Datei und lehnt Unerfüllbares ab', async () => {
    expect((await ask()).status).toBe(200);
    expect((await ask('bytes=20-')).status).toBe(416);
  });
});
