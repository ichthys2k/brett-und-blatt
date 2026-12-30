/* Das Paket soll auf einem Server laufen: Es lädt ohne DOM, und nichts, was es lädt, braucht React, three oder die Web-App. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const src = resolve(root, 'packages/fabrik-gelaende/src');
const modules = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts')).map((f) => resolve(src, f));

const file = (base: string): string => [base, `${base}.ts`, `${base}/index.ts`].find((f) => /\.(tsx?|json)$/.test(f) && existsSync(f))!;

/** Datei zu einem Import; bei Arbeitspaketen über deren `exports`. */
function target(from: string, spec: string): string {
  if (spec.startsWith('.')) return file(resolve(dirname(from), spec.replace(/\.js$/, '')));
  const [, name, sub] = /^(@brett-und-blatt\/[^/]+)(?:\/(.+))?$/.exec(spec)!;
  // Der Ordner des Pakets, wie ihn das importierende Paket sieht.
  const paths = createRequire(pathToFileURL(from)).resolve.paths(name!)!;
  const dir = paths.map((p) => resolve(p, name!)).find((p) => existsSync(p))!;
  const exports = (JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')) as { exports: Record<string, string> }).exports;
  const key = sub ? `./${sub}` : '.';
  return resolve(dir, exports[key] ?? exports['./*']!.replace('*', sub!));
}

/** Fremde Pakete ohne Oberfläche; die Stadt (`stadt.ts`) zieht den Lernteil der Engine nach. */
const RECHNET = new Set(['ts-fsrs']);

describe('Paket ohne Browser', () => {
  it('lädt jedes Modul ohne DOM', async () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    for (const module of modules) await import(/* @vite-ignore */ module);
  });

  it('zieht weder React noch three noch die Web-App nach', () => {
    const seen = new Set<string>();
    const open = [...modules];
    const fremd: string[] = [];
    while (open.length > 0) {
      const from = open.pop()!;
      if (seen.has(from)) continue;
      seen.add(from);
      if (from.endsWith('.json')) continue;
      const source = readFileSync(from, 'utf8');
      // Ohne `import type`: Das verschwindet beim Übersetzen.
      for (const [, spec] of source.matchAll(/^(?:import|export)(?! type\b)(?:[^;'"]*?\bfrom)?\s*'([^']+)'/gm)) {
        if (spec!.startsWith('.') || spec!.startsWith('@brett-und-blatt/')) {
          const next = target(from, spec!);
          if (next.includes('/apps/')) fremd.push(`${from}: ${spec}`);
          else open.push(next);
        } else if (!RECHNET.has(spec!)) fremd.push(`${from}: ${spec}`);
      }
    }
    expect(seen.size).toBeGreaterThan(modules.length);
    expect(fremd).toEqual([]);
  });
});
