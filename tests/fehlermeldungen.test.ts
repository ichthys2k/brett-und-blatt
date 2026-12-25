import { describe, expect, it } from 'vitest';
import { ERROR_KEEP_DAYS, ERROR_ROUTES } from '../packages/online/src/errorReport';
// @ts-expect-error Skript ohne Typen
import { probeWeb as rawProbe } from '../scripts/web-probe.mjs';

const probe = rawProbe as (base: string, commit: string, get: (url: URL) => Promise<Response>) => Promise<string | null>;

// Ohne Node-Typen: das eingebaute Modul über `process` holen (wie in tests/repo.test.ts).
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const read = (path: string) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** Abschnitt eines Jobs aus ci.yml. */
function job(name: string): string {
  const text = read('.github/workflows/ci.yml');
  const start = text.indexOf(`\n  ${name}:\n`);
  expect(start, name).toBeGreaterThan(0);
  const rest = text.slice(start + 1);
  const end = rest.slice(1).search(/\n {2}[a-z][a-z-]*:\n/);
  return end < 0 ? rest : rest.slice(0, end + 1);
}

describe('Fehlermeldungen: Seiten, Workflow und Texte passen zusammen', () => {
  it('jede Seite des Routers steht in der Positivliste', () => {
    const used = [...read('apps/web/src/lib/router.ts').matchAll(/parts\[0\] === '([^']+)'/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(40);
    expect([...new Set(used)].filter((route) => !(ERROR_ROUTES as readonly string[]).includes(route))).toEqual([]);
  });

  it('die Meldung über die Veröffentlichung hängt an allen Schritten und darf nur Issues schreiben', () => {
    const text = job('veroeffentlichung-meldung');
    for (const need of ['umfang', 'pruefen', 'bauen', 'rauchtest', 'konsole', 'deploy-server', 'deploy-xr', 'deploy-web-cloudflare', 'deploy', 'web-probe']) expect(/needs: \[([^\]]*)\]/.exec(text)![1]!.split(', ')).toContain(need);
    expect(text).toContain('TITEL: Veröffentlichung gescheitert');
    expect(/permissions:\n((?: {6}.*\n)+)/.exec(text)![1]!.trim()).toBe('issues: write');
    expect(text.slice(text.indexOf('run: |'))).not.toContain('${{');
  });

  it('Fehler der App stehen in keiner öffentlichen Liste', () => {
    expect(read('.github/workflows/ci.yml')).not.toContain('/betreiber/fehler');
    expect(read('.github/workflows/ci.yml')).not.toContain('FEHLER_KEY');
  });

  it('Datenschutztext und Doku nennen dieselbe Frist wie der Code', () => {
    const start = read('apps/web/src/components/LegalTexts.tsx').split('<h2>Technische Fehlermeldungen</h2>')[1]!.split('<h2>')[0]!;
    for (const text of [start, read('docs/datenschutz-fehlermeldungen.md')]) {
      for (const part of [`${ERROR_KEEP_DAYS} Tage`, 'Geräteart', 'Version', 'IP-Adresse']) expect(text, part).toContain(part);
    }
  });
});

describe('Probe der Web-App', () => {
  const pages = (id: string, script = 'text/javascript') => async (url: URL) =>
    url.pathname === '/version.json'
      ? new Response(JSON.stringify({ id, time: 1 }))
      : url.pathname === '/'
        ? new Response(`<head><meta name="bub-build" content="${id},1"><script type="module" crossorigin src="/assets/index-a.js"></script></head>`)
        : new Response('', { headers: { 'Content-Type': script } });

  it('erkennt den eigenen Stand, einen alten Stand und ein fehlendes Skript', async () => {
    const base = 'https://spiele.example/';
    expect(await probe(base, '1a2b3c4d5e', pages('1a2b3c4'))).toBeNull();
    expect(await probe(base, '1a2b3c4d5e', pages('9999999'))).toContain('statt 1a2b3c4');
    expect(await probe(base, '1a2b3c4d5e', pages('1a2b3c4', 'text/html'))).toContain('Startskript');
    expect(await probe(base, '1a2b3c4d5e', async () => new Response('', { status: 503 }))).toContain('503');
  });
});
