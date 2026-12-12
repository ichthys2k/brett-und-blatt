import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const bundlePath = path.join(root, 'scripts/vorleser/_teile.mjs');

/** Bündelt die Engine-Funktionen selbst, damit der Katalog auch in der CI ohne Vorlauf läuft. */
async function loadEngine() {
  const { build } = await import(path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js'));
  await build({
    stdin: {
      contents: [
        "export { compileTemplate, instantiate, speechParts } from './packages/engine/src/math/template';",
        "export { mathToSpeech } from './packages/engine/src/anki/speech';",
        "export { fieldText } from './packages/engine/src/anki/learnItems';",
        "export { Rng } from './packages/engine/src/random';",
      ].join('\n'),
      resolveDir: root,
      sourcefile: 'katalog-einstieg.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundlePath,
    logLevel: 'error',
  });
  return import(bundlePath);
}

const { compileTemplate, instantiate, speechParts, fieldText, Rng, mathToSpeech } = await loadEngine();

/*
 * Sprechkatalog der Aufgabenvorlagen (#1505): Alle einzigartigen Bausteine, die `speechParts` aus den
 * Vorlagen schneidet, mit Sprechtext und Dateischlüssel. `texte-sammeln.mjs` nimmt die Liste ins Manifest
 * auf, `rendern.py` rendert sie. Ausgabe: `scripts/vorleser/katalog.json` (nicht im Repo).
 */

function fnv1a64(input) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

function parseAnkiTxt(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let columns = [];
  const rows = [];
  for (const line of lines) {
    if (line.startsWith('#columns:')) columns = line.slice('#columns:'.length).split('\t').map((s) => s.trim());
    else if (line.startsWith('#') || line.trim() === '') continue;
    else {
      const cells = line.split('\t');
      const row = {};
      columns.forEach((c, i) => { row[c] = cells[i] ?? ''; });
      rows.push(row);
    }
  }
  return rows;
}

const files = [];
for (const stufe of ['gs1','gs2','gs3','gs4','sek5','sek6','sek7','gym5','gym6','gym7']) {
  const dir = path.join(root, 'content/mathe', stufe);
  if (!fs.existsSync(dir)) continue;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'vorlagen.txt') files.push(p);
    }
  };
  walk(dir);
}

const items = [];
const seen = new Set();
/** Bereits bekannte Dateischlüssel; verschiedene Rohtexte können denselben Sprechtext ergeben. */
const byHash = new Set();

for (const file of files) {
  for (const row of parseAnkiTxt(file)) {
    const template = (() => { try { return compileTemplate({ prompt: fieldText(row.Vorlage ?? ''), variables: fieldText(row.Variablen ?? ''), solution: fieldText(row['Lösung'] ?? ''), format: fieldText(row.Format ?? ''), conditions: fieldText(row.Bedingungen ?? ''), errors: fieldText(row.Fehler ?? ''), figure: fieldText(row.Bild ?? ''), }); } catch { return null; } })();
    if (!template) continue;
    
    for (let i = 0; i < 100; i++) {
      const task = instantiate(template, Rng.fromSeed(`${row.guid}#${i}`, 'katalog'));
      if (!task) continue;
      
      const parts = speechParts(template, task);
      if (!parts) continue;
      
      for (const p of parts) {
        // Der Rohtext bleibt unverändert: Leerzeichen am Rand ändern den Sprechtext („+ _ <“ → „plus Lücke ist kleiner als“).
        if (!p.text.trim() || seen.has(p.text)) continue;
        seen.add(p.text);

        const spoken = mathToSpeech(p.text).replace(/\s+/g, ' ').trim();
        if (!spoken) continue;
        const hash = fnv1a64(`vorleser-kind\n${spoken}`);
        if (byHash.has(hash)) continue;
        byHash.add(hash);
        items.push({ hash, text: spoken });
      }
    }
  }
}

const katalog = {
  voice: 'vorleser-kind',
  generated: new Date().toISOString(),
  items,
};

const out = path.join(root, 'scripts/vorleser/katalog.json');
fs.writeFileSync(out, JSON.stringify(katalog, null, 1) + '\n');

console.log(`Katalog: ${items.length} unique parts → ${path.relative(root, out)} (Hashes gebaut, noch nicht gerendert).`);
