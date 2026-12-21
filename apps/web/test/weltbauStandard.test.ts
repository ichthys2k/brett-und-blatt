// @vitest-environment node
import { WELT_ID, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { leeresBau, setzen } from '@brett-und-blatt/weltbau';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holeStandardBau, veroeffentlicheStandardBau, zieheStandardBauZurueck } from '../src/lib/weltbauStandard';

/** Mini-Server für `/welt-standard/mutschelbach`: Schreiben nur mit dem richtigen Schlüssel, Lesen für alle. */
function serverNachbauen(schluessel: string) {
  let stand: string | null = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') return stand === null ? new Response('', { status: 404 }) : new Response(stand, { status: 200 });
      const auth = (init?.headers as Record<string, string>).Authorization;
      if (auth !== `Bearer ${schluessel}`) return new Response('', { status: 401 });
      if (method === 'DELETE') stand = null;
      else stand = init!.body as string;
      return new Response('{}', { status: 200 });
    }),
  );
}

describe('Standardstadt von Mutschelbach (Betreiber)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('veröffentlicht mit Schlüssel, liest für alle und zieht zurück', async () => {
    serverNachbauen('geheim-geheim-geheim-1234');
    const doc = setzen(leeresBau(WELT_ID, WELT_SEED), [{ kit: 'fantasy-town-kit', model: 'lantern', pos: [1, 0, 2], rotY: 0 }]).doc;
    expect(await holeStandardBau()).toBeNull();
    expect(await veroeffentlicheStandardBau(doc, 'falsch-falsch-falsch-1234')).toBe('schluessel');
    expect(await holeStandardBau()).toBeNull();
    expect(await veroeffentlicheStandardBau(doc, 'geheim-geheim-geheim-1234')).toBe('ok');
    const gelesen = await holeStandardBau();
    expect(gelesen?.doc.neu).toHaveLength(1);
    expect(await zieheStandardBauZurueck('falsch-falsch-falsch-1234')).toBe('schluessel');
    expect(await zieheStandardBauZurueck('geheim-geheim-geheim-1234')).toBe('ok');
    expect(await holeStandardBau()).toBeNull();
  });
});
