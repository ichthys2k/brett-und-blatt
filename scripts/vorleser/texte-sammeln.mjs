#!/usr/bin/env node
/**
 * Sammelt alle festen Vorlesetexte aus Mathe GS (gs1–gs4) und erzeugt das Manifest (#1444).
 *
 * Ausgabe:
 *   apps/web/src/lib/vorleser-manifest.json  – Hash -> Hash (für die Web-App)
 *   scripts/vorleser/arbeit.json              – Arbeitsliste für rendern.py (hash, text)
 *   scripts/vorleser/bericht.json             – Zahlen/Übersicht
 *
 * Aufruf: node scripts/vorleser/texte-sammeln.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// mathToSpeech und fieldText aus der Engine bündeln, damit das Skript ohne TS-Loader läuft.
// fieldText gehört dazu: die Web-App spricht den sauberen Text (ohne `<br>`/`&lt;`), also muss der
// Sprechtext hier aus derselben Eingabe entstehen – sonst passen die Hashes nicht.
const bundlePath = path.join(root, 'scripts/vorleser/_speech.mjs');
const { build } = await import(path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js'));
await build({
  stdin: {
    contents: "export { mathToSpeech } from './packages/engine/src/anki/speech';\nexport { fieldText } from './packages/engine/src/anki/learnItems';",
    resolveDir: root,
    sourcefile: 'sprech-einstieg.ts',
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundlePath,
  logLevel: 'error',
});
const { mathToSpeech, fieldText } = await import(bundlePath);

const VOICE = 'vorleser-kind';
// Standard: alle Mathe-Stufen. Per Argument einschränken: node ... gs1 gs2
const ALL_STUFEN = ['gs1', 'gs2', 'gs3', 'gs4', 'sek5', 'sek6', 'sek7', 'gym5', 'gym6', 'gym7'];
const STUFEN = process.argv.slice(2).length ? process.argv.slice(2) : ALL_STUFEN;

// Spalten, die vorgelesen werden (Frage/Antwort/Inhalt), keine Metadaten.
const SPEAKABLE = new Set([
  'Frage', 'Richtig', 'Falsch 1', 'Falsch 2', 'Falsch 3', 'Erklärung',
  'Vorderseite', 'Rückseite', 'Text', 'Extra',
  'Begriff', 'Erklärung', 'Hinweise', 'Auch richtig',
  'Merksatz', 'Titel', 'Beispiel',
  'Antwort', 'Hinweis', 'Aufgabe', 'Lösung', 'Kontext',
]);
// Aufgabenvorlagen mit Zufallszahlen werden bewusst übersprungen (Issue #1444).
const SKIP_NOTETYPES = new Set(['Brett & Blatt: Aufgabenvorlage']);

function fnv1a64(input) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

function speechText(text) {
  // Wie die Web-App: erst HTML zu Klartext (fieldText), dann aussprechen.
  return mathToSpeech(fieldText(String(text ?? ''))).replace(/\s+/g, ' ').trim();
}

function hashOf(spoken) {
  return fnv1a64(`${VOICE}\n${spoken}`);
}

function parseAnkiTxt(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split(/\r?\n/);
  let columns = [];
  let notetype = '';
  const rows = [];
  for (const line of lines) {
    if (line.startsWith('#columns:')) columns = line.slice('#columns:'.length).split('\t').map((s) => s.trim());
    else if (line.startsWith('#notetype:')) notetype = line.slice('#notetype:'.length).trim();
    else if (line.startsWith('#') || line.trim() === '') continue;
    else {
      const cells = line.split('\t');
      const row = {};
      columns.forEach((c, i) => { row[c] = cells[i] ?? ''; });
      rows.push(row);
    }
  }
  return { notetype, columns, rows };
}

function collectFiles() {
  const files = [];
  for (const stufe of STUFEN) {
    const dir = path.join(root, 'content/mathe', stufe);
    if (!fs.existsSync(dir)) continue;
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.txt')) files.push(p);
      }
    };
    walk(dir);
  }
  return files.sort();
}

const entries = new Map(); // hash -> {hash, text, sources}
let skippedTemplates = 0;
let scannedNotes = 0;
let scannedFiles = 0;

for (const file of collectFiles()) {
  scannedFiles++;
  const { notetype, columns, rows } = parseAnkiTxt(file);
  if (SKIP_NOTETYPES.has(notetype)) { skippedTemplates += rows.length; continue; }
  const speakCols = columns.filter((c) => SPEAKABLE.has(c));
  for (const row of rows) {
    scannedNotes++;
    for (const col of speakCols) {
      const value = (row[col] ?? '').trim();
      if (!value) continue;
      const spoken = speechText(value);
      if (!spoken) continue;
      const hash = hashOf(spoken);
      if (!entries.has(hash)) entries.set(hash, { hash, text: spoken, sources: [] });
      const e = entries.get(hash);
      if (e.sources.length < 3) e.sources.push(path.relative(root, file) + '#' + col);
    }
  }
}

// Feste Bausteine der Oberfläche (Quiz-Hülle, withQuizUi): Antwortbuchstaben und Rückmeldungen.
// Sie stehen in keinem Inhalt, werden aber genauso gesprochen – ohne Eintrag fiele die App auf die Browserstimme zurück.
const FIXED_TEXTS = ['A', 'B', 'C', 'D', 'Richtig.', 'Falsch.', 'Richtig war:'];
for (const value of FIXED_TEXTS) {
  const spoken = speechText(value);
  if (!spoken) continue;
  const hash = hashOf(spoken);
  if (!entries.has(hash)) entries.set(hash, { hash, text: spoken, sources: ['<feste Oberfläche>'] });
}

const list = [...entries.values()].sort((a, b) => a.hash.localeCompare(b.hash));
const manifest = { voice: VOICE, generated: new Date().toISOString().slice(0, 10), count: list.length, files: Object.fromEntries(list.map((e) => [e.hash, e.hash])) };
const work = { voice: VOICE, generated: manifest.generated, items: list.map(({ hash, text }) => ({ hash, text })) };
const report = {
  voice: VOICE,
  generated: manifest.generated,
  stufen: STUFEN,
  scannedFiles,
  scannedNotes,
  skippedTemplateNotes: skippedTemplates,
  uniqueTexts: list.length,
  sample: list.slice(0, 20).map((e) => ({ hash: e.hash, text: e.text.slice(0, 120) })),
};

fs.mkdirSync(path.join(root, 'scripts/vorleser'), { recursive: true });
fs.writeFileSync(path.join(root, 'apps/web/src/lib/vorleser-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'scripts/vorleser/arbeit.json'), JSON.stringify(work, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'scripts/vorleser/bericht.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ scannedFiles, scannedNotes, skippedTemplateNotes: skippedTemplates, uniqueTexts: list.length }, null, 2));
