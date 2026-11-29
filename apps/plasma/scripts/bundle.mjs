// Gemeinsame Einstellungen für die Logik-Datei des Widgets (#1028): `build.mjs` schreibt sie ins Paket,
// `test/bundle.test.ts` prüft dieselbe Datei ohne Web Crypto, `TextEncoder`, `fetch` und `BigInt`.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function logicOptions() {
  return {
    entryPoints: [join(root, 'src/logic.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'Bub',
    // QML (V4) kennt weder `async` noch Objekt-Spread: ES2016 schreibt beides um.
    target: 'es2016',
    legalComments: 'none',
    minify: true,
    logLevel: 'warning',
    banner: { js: `.pragma library\n${readFileSync(join(root, 'src/polyfills.js'), 'utf8')}` },
  };
}
