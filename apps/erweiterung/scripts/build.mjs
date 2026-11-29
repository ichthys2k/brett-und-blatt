// Baut die Browser-Erweiterung (#1027) nach `apps/erweiterung/dist`: Hintergrund als ES-Modul, Brücke als klassisches
// Inhaltsskript, Manifest und Symbole. Mit `--dev` zusätzlich für die lokale Web-App (Vite 5173/4173) und den lokalen
// Spieleserver (Wrangler 8787, anderer mit `ERWEITERUNG_SERVER=http://127.0.0.1:8788`). Danach in Chrome/Edge unter `chrome://extensions` bzw. `edge://extensions` mit
// „Entpackte Erweiterung laden“ den Ordner `dist` wählen.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const out = join(root, dev ? 'dist-dev' : 'dist');
const devServer = process.env.ERWEITERUNG_SERVER || 'http://127.0.0.1:8787';

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const common = { bundle: true, target: 'chrome120', legalComments: 'none', define: { __DEV__: String(dev), __DEV_SERVER__: JSON.stringify(devServer) }, minify: !dev, logLevel: 'warning' };
await build({ ...common, entryPoints: [join(root, 'src/background.ts')], outfile: join(out, 'background.js'), format: 'esm' });
await build({ ...common, entryPoints: [join(root, 'src/bridge.ts')], outfile: join(out, 'bridge.js'), format: 'iife' });

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
manifest.version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
if (dev) {
  manifest.name += ' (lokal)';
  manifest.host_permissions.push(`${devServer}/*`, 'http://localhost:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:4173/*');
  manifest.content_scripts[0].matches.push('http://localhost:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:4173/*');
}
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
cpSync(join(root, 'icons'), join(out, 'icons'), { recursive: true });
console.log(`Erweiterung gebaut: ${out}`);
