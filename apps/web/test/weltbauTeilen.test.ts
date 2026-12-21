// @vitest-environment node
import { WELT_ID, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { leeresBau, setzen } from '@brett-und-blatt/weltbau';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aktuellerWeltbauLink, beendeWeltbauTeilen, holeGeteiltenWeltbau, teileWeltbau } from '../src/lib/weltbauTeilen';

/** Ein Mini-Server für `/pakete/<Kennung>`: legt Bytes ab, liefert sie, löscht sie mit dem Geheimnis. */
function serverNachbauen() {
  const ablage = new Map<string, { bytes: Uint8Array; secret: string }>();
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const m = /\/pakete\/([0-9a-f]{32})(\/loeschen)?$/.exec(input);
    if (!m) return new Response('', { status: 404 });
    const id = m[1]!;
    const geheimnis = (init?.headers as Record<string, string> | undefined)?.['X-Geheimnis'] ?? '';
    if (init?.method === 'PUT') {
      const alt = ablage.get(id);
      if (alt && alt.secret !== geheimnis) return new Response('', { status: 401 });
      ablage.set(id, { bytes: new Uint8Array(await new Response(init.body as BodyInit).arrayBuffer()), secret: geheimnis });
      return new Response('{}', { status: 200 });
    }
    if (m[2]) {
      const alt = ablage.get(id);
      if (!alt) return new Response('', { status: 404 });
      if (alt.secret !== geheimnis) return new Response('', { status: 401 });
      ablage.delete(id);
      return new Response('{}', { status: 200 });
    }
    const alt = ablage.get(id);
    return alt ? new Response(alt.bytes as BodyInit, { status: 200 }) : new Response('', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { ablage, fetchMock };
}

describe('Welt-Editor: Bau teilen (E4)', () => {
  const speicher: Record<string, string> = {};
  beforeEach(() => {
    for (const k of Object.keys(speicher)) delete speicher[k];
    vi.stubGlobal('window', {
      location: { origin: 'https://spiele.test', pathname: '/' },
      localStorage: {
        getItem: (k: string) => speicher[k] ?? null,
        setItem: (k: string, v: string) => void (speicher[k] = v),
        removeItem: (k: string) => void delete speicher[k],
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('legt verschlüsselt ab, holt per Schlüssel wieder und beendet das Teilen', async () => {
    const { ablage } = serverNachbauen();
    const doc = setzen(leeresBau(WELT_ID, WELT_SEED), [{ kit: 'fantasy-town-kit', model: 'lantern', pos: [1, 0, 2], rotY: 0 }]).doc;
    const link = await teileWeltbau(doc);
    expect(aktuellerWeltbauLink()).toBe(link);
    // Der Server sieht keinen Klartext.
    const [{ bytes }] = [...ablage.values()] as [{ bytes: Uint8Array }];
    expect(new TextDecoder().decode(bytes)).not.toContain('lantern');
    // Zweites Teilen ersetzt unter demselben Link.
    expect(await teileWeltbau(doc)).toBe(link);
    expect(ablage.size).toBe(1);
    const key = new URL(link.replace('#', '')).searchParams.get('k')!;
    const geholt = await holeGeteiltenWeltbau(key);
    expect(geholt).not.toBe('missing');
    expect(geholt).not.toBe('error');
    if (typeof geholt !== 'string') expect(geholt.doc.neu).toHaveLength(1);
    // Falscher Schlüssel: nichts da.
    expect(await holeGeteiltenWeltbau('A'.repeat(43))).toBe('missing');
    await beendeWeltbauTeilen();
    expect(ablage.size).toBe(0);
    expect(aktuellerWeltbauLink()).toBeNull();
    expect(await holeGeteiltenWeltbau(key)).toBe('missing');
  });
});
