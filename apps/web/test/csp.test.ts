import { describe, expect, it, vi } from 'vitest';
import { csp } from '../csp';
import { AI_PROVIDERS, AI_PROVIDER_ORIGINS, googleRequest, openaiRequest } from '../src/lib/ai/providers';

function connectSrc(server: string): string[] {
  vi.stubEnv('VITE_GAME_SERVER', server);
  const tags = (csp().transformIndexHtml as unknown as () => { attrs: { content: string } }[])();
  vi.unstubAllEnvs();
  const directive = tags[0]!.attrs.content.split('; ').find((d) => d.startsWith('connect-src '))!;
  return directive.split(' ').slice(1);
}

describe('Content-Security-Policy der gebauten App', () => {
  it('erlaubt Verbindungen nur zur eigenen Seite, zum Spieleserver und zu den KI-Anbietern (#1151)', () => {
    expect(connectSrc('https://spiele.example/')).toEqual(["'self'", 'blob:', 'data:', 'https://api.anthropic.com', 'https://generativelanguage.googleapis.com', 'https://api.openai.com', 'https://spiele.example', 'wss://spiele.example']);
  });
  it('die Liste passt zu den Adressen, die die Anbieter-Anfragen wirklich nutzen', () => {
    const call = { model: 'm1', key: 'k', system: 'S', user: 'U', schema: {} };
    expect(new URL(googleRequest(call).url).origin).toBe(AI_PROVIDER_ORIGINS.google);
    expect(new URL(openaiRequest(call).url).origin).toBe(AI_PROVIDER_ORIGINS.openai);
    // Anthropic läuft über das SDK mit seiner Standardadresse.
    expect(Object.keys(AI_PROVIDER_ORIGINS).sort()).toEqual([...AI_PROVIDERS].sort());
  });
  it('erlaubt dem Vorleser, Audio vom Spieleserver zu laden (WEB-S-3)', () => {
    vi.stubEnv('VITE_GAME_SERVER', 'https://spiele.example/');
    const tags = (csp().transformIndexHtml as unknown as () => { attrs: { content: string } }[])();
    vi.unstubAllEnvs();
    const media = tags[0]!.attrs.content.split('; ').find((d) => d.startsWith('media-src '))!;
    expect(media.split(' ')).toContain('https://spiele.example');
  });
  it('schreibt dieselbe Richtlinie und die Schutzkopfzeilen als _headers (OPS-8)', () => {
    vi.stubEnv('VITE_GAME_SERVER', 'https://spiele.example/');
    const plugin = csp();
    const tags = (plugin.transformIndexHtml as unknown as () => { attrs: { content: string } }[])();
    const emitted: { fileName: string; source: string }[] = [];
    (plugin.generateBundle as unknown as (this: unknown) => void).call({ emitFile: (f: { fileName: string; source: string }) => emitted.push(f) });
    vi.unstubAllEnvs();
    expect(emitted[0]!.fileName).toBe('_headers');
    expect(emitted[0]!.source).toContain(`Content-Security-Policy: ${tags[0]!.attrs.content}`);
    expect(emitted[0]!.source).toContain('X-Content-Type-Options: nosniff');
  });
});
