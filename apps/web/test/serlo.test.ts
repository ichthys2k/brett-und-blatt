import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import links from '../src/lib/serloLinks.json';
import { serloLinkForSource, serloLinkForSources } from '../src/lib/serlo';

describe('Serlo-Verweise', () => {
  it('jeder Eintrag gehört zu einem Themenordner und hat eine Kennung', () => {
    for (const [folder, v] of Object.entries(links)) {
      expect(existsSync(new URL(`../../../content/mathe/${folder}`, import.meta.url)), folder).toBe(true);
      expect(Number.isInteger(v.id) && v.id > 0 && v.name.length > 0, folder).toBe(true);
    }
  });
  it('findet das Thema zu einer Quelle', () => {
    const [folder, v] = Object.entries(links)[0]!;
    const link = serloLinkForSource(`bub:mathe/${folder}/fragen`);
    expect(link).toEqual({ name: v.name, url: `https://de.serlo.org/${v.id}` });
    expect(serloLinkForSource('bub:wortspiele/verboten')).toBeNull();
    expect(serloLinkForSources(['bub:paare/tiere', `bub:mathe/${folder}/paare`])?.url).toBe(link!.url);
  });
});
