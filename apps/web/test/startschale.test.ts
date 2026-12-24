import { describe, expect, it } from 'vitest';
import { CHUNK_GROUPS, shellEntries } from '../precache';

const html = '<link rel="modulepreload" href="/assets/fragenimport-a.js"><script src="/assets/index-b.js"></script><link href="/manifest.webmanifest">';

describe('Vollständigkeit der Startschale', () => {
  it('bricht ab, wenn eine fest geladene Datei nicht vorab gespeichert wird', () => {
    expect(() => shellEntries([{ url: 'index.html' }, { url: 'assets/index-b.js' }], html)).toThrow('assets/fragenimport-a.js');
  });
  it('liefert sonst genau die Startschale', () => {
    const entries = [{ url: 'index.html' }, { url: 'assets/index-b.js' }, { url: 'assets/fragenimport-a.js' }, { url: 'assets/spaeter-c.js' }];
    expect(shellEntries(entries, html).map((entry) => entry.url)).toEqual(['index.html', 'assets/index-b.js', 'assets/fragenimport-a.js']);
  });
  it('nimmt das beim Start nachgeladene Stück der Update-Anmeldung mit', () => {
    const entries = [{ url: 'assets/index-b.js' }, { url: 'assets/fragenimport-a.js' }, { url: 'assets/workbox-window.prod.es5-x.js' }];
    expect(shellEntries(entries, html)).toHaveLength(3);
  });
  it('gibt dem Nachlade-Helfer ein eigenes Stück mit Vorrang vor dem Fragen-Import', () => {
    const [helper, named] = CHUNK_GROUPS as [{ test: RegExp; priority: number }, { name: (id: string) => string | null; priority: number }];
    expect(helper.test.test('\0vite/preload-helper.js')).toBe(true);
    expect(helper.priority).toBeGreaterThan(named.priority);
    expect(named.name('/repo/node_modules/.pnpm/jszip@3/node_modules/jszip/lib/index.js')).toBe('fragenimport');
    expect(named.name('/repo/packages/games/skat/src/meta.ts')).toBe('katalog');
    expect(named.name('/repo/apps/web/src/main.tsx')).toBeNull();
  });
});
