// Baut das Plasma-Widget (#1028) nach `apps/plasma/dist/de.lipponer.brezelbach`: QML und Bild aus `package/`, die Logik
// als `contents/ui/logic.js` (esbuild, ES2016 – die JavaScript-Umgebung von QML kennt weder `async` noch Objekt-Spread –,
// davor `.pragma library` und `src/polyfills.js`). Mit `--install` danach mit kpackagetool6 installieren bzw. erneuern.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { logicOptions, root } from './bundle.mjs';

export const PLUGIN_ID = 'de.lipponer.brezelbach';
const out = join(root, 'dist', PLUGIN_ID);

rmSync(join(root, 'dist'), { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'package'), out, { recursive: true });

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const metadata = JSON.parse(readFileSync(join(root, 'package/metadata.json'), 'utf8'));
metadata.KPlugin.Version = version;
writeFileSync(join(out, 'metadata.json'), `${JSON.stringify(metadata, null, 2)}\n`);

await build({ ...logicOptions(), outfile: join(out, 'contents/ui/logic.js') });
console.log(`Widget gebaut: ${out}`);

if (process.argv.includes('--install')) {
  const listed = execFileSync('kpackagetool6', ['-t', 'Plasma/Applet', '-l'], { encoding: 'utf8' });
  const mode = listed.split('\n').some((line) => line.trim() === PLUGIN_ID) ? '-u' : '-i';
  execFileSync('kpackagetool6', ['-t', 'Plasma/Applet', mode, out], { stdio: 'inherit' });
  console.log(mode === '-u' ? 'Widget erneuert. Plasma lädt es beim nächsten Anmelden oder nach „plasmashell --replace“ neu.' : 'Widget installiert: Rechtsklick auf die Leiste › Widgets hinzufügen › „Mutschelbach“.');
}
